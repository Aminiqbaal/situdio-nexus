package main

import (
	"context"
	"log"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/firestore/apiv1/firestorepb"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"situdio-nexus/backend/internal/tenant"
)

type clientInput struct {
	Organization string `json:"organization" binding:"required,max=120"`
	Email        string `json:"email" binding:"required,email"`
	ContactName  string `json:"contact_name" binding:"max=80"`
	Phone        string `json:"phone" binding:"max=30"`
	Address      string `json:"address" binding:"max=300"`
	Plan         string `json:"plan" binding:"omitempty,oneof=basic pro enterprise"`
	QuotaMB      int    `json:"quota_mb" binding:"min=0,max=100000"`
}

func serverError(c *gin.Context, err error) {
	log.Println(err)
	fail(c, 500, "request failed")
}

func rows(c *gin.Context, q firestore.Query) {
	docs, err := q.Documents(c).GetAll()
	if err != nil {
		serverError(c, err)
		return
	}
	out := []map[string]any{}
	for _, d := range docs {
		m := d.Data()
		m["id"] = d.Ref.ID
		out = append(out, m)
	}
	ok(c, out)
}

func routes(api, admin *gin.RouterGroup, db *firestore.Client) {
	contentRoutes(api, admin, db)
	user := func(c *gin.Context) tenant.User { return c.MustGet("user").(tenant.User) }
	clients, websites := db.Collection("clients"), db.Collection("websites")
	audit := func(tx *firestore.Transaction, c *gin.Context, action, clientID string) error {
		return tx.Create(db.Collection("activity_logs").NewDoc(), map[string]any{
			"action": action, "client_id": clientID, "created_by": user(c).UID, "created_at": time.Now()})
	}
	// save writes the fields and the audit log atomically.
	save := func(c *gin.Context, ref *firestore.DocumentRef, data map[string]any, action, clientID string, isNew bool) {
		data["updated_at"], data["updated_by"] = time.Now(), user(c).UID
		err := db.RunTransaction(c, func(_ context.Context, tx *firestore.Transaction) error {
			var err error
			if isNew {
				data["created_at"], data["created_by"] = data["updated_at"], data["updated_by"]
				err = tx.Create(ref, data)
			} else {
				err = tx.Set(ref, data, firestore.MergeAll)
			}
			if err != nil {
				return err
			}
			return audit(tx, c, action, clientID)
		})
		if status.Code(err) == codes.NotFound {
			fail(c, 404, "not found")
		} else if err != nil {
			serverError(c, err)
		} else {
			ok(c, gin.H{"id": ref.ID})
		}
	}

	admin.GET("/dashboard", func(c *gin.Context) {
		out := gin.H{}
		for name, q := range map[string]firestore.Query{
			"clients":  clients.Query,
			"active":   clients.Where("status", "==", "active"),
			"inactive": clients.Where("status", "==", "inactive"),
			"websites": websites.Query,
		} {
			res, err := q.NewAggregationQuery().WithCount("n").Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			out[name] = res["n"].(*firestorepb.Value).GetIntegerValue()
		}
		ok(c, out)
	})

	// ?status= filters, ?q= is a name prefix, ?after= is the last name of the previous page.
	admin.GET("/clients", func(c *gin.Context) {
		direction := firestore.Asc
		if c.Query("sort") == "desc" {
			direction = firestore.Desc
		}
		q := clients.OrderBy("name_lower", direction)
		if s := c.Query("status"); s != "" {
			q = q.Where("status", "==", s)
		}
		if s := strings.ToLower(c.Query("q")); s != "" {
			q = q.Where("name_lower", ">=", s).Where("name_lower", "<", s+"\uf8ff")
		}
		if a := c.Query("after"); a != "" {
			q = q.StartAfter(a)
		}
		rows(c, q.Limit(10))
	})
	writeClient := func(c *gin.Context) {
		var in clientInput
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "organization and a valid email are required")
			return
		}
		data := map[string]any{"organization": in.Organization, "name_lower": strings.ToLower(in.Organization), "email": in.Email,
			"contact_name": in.ContactName, "phone": in.Phone, "address": in.Address, "plan": in.Plan, "quota_mb": in.QuotaMB}
		if id := c.Param("id"); id != "" {
			if _, err := clients.Doc(id).Get(c); err != nil {
				fail(c, 404, "not found")
				return
			}
			save(c, clients.Doc(id), data, "client.update", id, false)
			return
		}
		ref := clients.NewDoc()
		data["status"] = "active"
		save(c, ref, data, "client.create", ref.ID, true)
	}
	admin.POST("/clients", writeClient)
	admin.PUT("/clients/:id", writeClient)
	admin.PUT("/clients/:id/status", func(c *gin.Context) {
		var in struct {
			Status string `json:"status" binding:"required,oneof=active inactive archived"`
		}
		id := c.Param("id")
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "invalid status")
		} else if _, err := clients.Doc(id).Get(c); err != nil {
			fail(c, 404, "not found")
		} else {
			save(c, clients.Doc(id), map[string]any{"status": in.Status}, "client."+in.Status, id, false)
		}
	})

	api.GET("/websites", func(c *gin.Context) {
		u, id := user(c), c.Query("client_id")
		if !tenant.IsAdmin(u) {
			id = u.ClientID // the browser's value is ignored
		}
		if !tenant.CanAccess(u, id) {
			fail(c, 403, "forbidden")
			return
		}
		rows(c, websites.Where("client_id", "==", id).Limit(50))
	})
	admin.POST("/websites", func(c *gin.Context) {
		var in struct {
			ClientID string `json:"client_id" binding:"required,alphanum"`
			Name     string `json:"name" binding:"required,max=120"`
			Domain   string `json:"domain"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "client and name are required")
			return
		}
		domain, valid := tenant.Domain(in.Domain)
		valid = valid || domain == "" // custom domain is optional
		path := tenant.SitePath(in.Name)
		if path == "" {
			fail(c, 400, "website name cannot be used as an address")
			return
		}
		cl, err := clients.Doc(in.ClientID).Get(c)
		if !valid || err != nil || str(cl.Data(), "status") != "active" {
			fail(c, 400, "invalid domain or client not active")
			return
		}
		ref, now := websites.NewDoc(), time.Now()
		err = db.RunTransaction(c, func(_ context.Context, tx *firestore.Transaction) error {
			owner := map[string]any{"website_id": ref.ID, "client_id": in.ClientID}
			if err := tx.Create(db.Collection("paths").Doc(strings.ToLower(path)), owner); err != nil {
				return err
			}
			if domain != "" {
				if err := tx.Create(db.Collection("domains").Doc(domain), owner); err != nil {
					return err
				}
			}
			if err := tx.Create(ref, map[string]any{"client_id": in.ClientID, "name": in.Name, "domain": domain, "path": path,
				"created_at": now, "updated_at": now, "created_by": user(c).UID}); err != nil {
				return err
			}
			return audit(tx, c, "website.create", in.ClientID)
		})
		if status.Code(err) == codes.AlreadyExists {
			fail(c, 409, "website name or domain already used")
		} else if err != nil {
			serverError(c, err)
		} else {
			ok(c, gin.H{"id": ref.ID})
		}
	})
	api.GET("/websites/:id", func(c *gin.Context) {
		doc, err := websites.Doc(c.Param("id")).Get(c)
		if err != nil || !tenant.CanAccess(user(c), str(doc.Data(), "client_id")) {
			fail(c, 404, "not found")
			return
		}
		ok(c, doc.Data())
	})
	api.PUT("/websites/:id", func(c *gin.Context) {
		var in struct {
			Name string `json:"name" binding:"required,max=120"`
		}
		doc, err := websites.Doc(c.Param("id")).Get(c)
		if err != nil || !tenant.CanAccess(user(c), str(doc.Data(), "client_id")) {
			fail(c, 404, "not found")
		} else if !tenant.CanManage(user(c)) {
			fail(c, 403, "owner only")
		} else if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "name is required")
		} else {
			save(c, doc.Ref, map[string]any{"name": in.Name}, "website.update", str(doc.Data(), "client_id"), false)
		}
	})
}
