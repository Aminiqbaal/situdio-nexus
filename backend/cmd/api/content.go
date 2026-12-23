package main

import (
	"context"
	"fmt"
	"log"
	"slices"
	"strconv"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/firestore/apiv1/firestorepb"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"situdio-nexus/backend/internal/tenant"
)

var kinds = []string{"articles", "pages", "categories", "tags"}

type contentInput struct {
	Title          string     `json:"title" binding:"required,max=160"`
	Content        string     `json:"content" binding:"max=200000"`
	Status         string     `json:"status" binding:"omitempty,oneof=draft published scheduled"`
	PublishAt      *time.Time `json:"publish_at"`
	Featured       bool       `json:"featured"`
	CategoryID     string     `json:"category_id" binding:"omitempty,alphanum"`
	TagIDs         []string   `json:"tag_ids" binding:"max=20,dive,alphanum"`
	ParentID       string     `json:"parent_id" binding:"omitempty,alphanum"`
	FeaturedImage  string     `json:"featured_image" binding:"omitempty,alphanum"`
	Author         string     `json:"author" binding:"max=80"`
	Template       string     `json:"template" binding:"omitempty,oneof=default wide plain"`
	SEOTitle       string     `json:"seo_title" binding:"max=160"`
	SEODescription string     `json:"seo_description" binding:"max=320"`
}

func contentRoutes(api, admin *gin.RouterGroup, db *firestore.Client) {
	// Every route below first proves the caller may use this website.
	g := api.Group("/websites/:id", func(c *gin.Context) {
		doc, err := db.Collection("websites").Doc(c.Param("id")).Get(c)
		u := c.MustGet("user").(tenant.User)
		if err != nil || !tenant.CanAccess(u, str(doc.Data(), "client_id")) {
			fail(c, 404, "not found")
			return
		}
		c.Set("client_id", str(doc.Data(), "client_id"))
		// Module switches set by Admin are enforced here, not only in the UI.
		module := c.Param("kind")
		if strings.HasSuffix(c.FullPath(), "/settings") {
			module = "settings"
		}
		if strings.Contains(c.FullPath(), "/comments") {
			module = "comments"
		}
		if strings.Contains(c.FullPath(), "/media") {
			module = "media"
		}
		if strings.Contains(c.FullPath(), "/users") {
			module = "users"
		}
		if !tenant.CanManage(u) && (module == "users" || (module == "settings" && c.Request.Method != "GET")) {
			fail(c, 403, "owner only")
			return
		}
		if module != "" && !tenant.IsAdmin(u) {
			cl, err := db.Collection("clients").Doc(u.ClientID).Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			off, _ := cl.Data()["disabled_modules"].([]any)
			if slices.Contains(off, any(module)) {
				fail(c, 403, "module disabled")
				return
			}
		}
	})
	// find returns an item only if it belongs to the website in the URL.
	find := func(c *gin.Context, kind, id string) *firestore.DocumentSnapshot {
		if !slices.Contains(kinds, kind) || id == "" {
			return nil
		}
		d, err := db.Collection(kind).Doc(id).Get(c)
		if err != nil || str(d.Data(), "website_id") != c.Param("id") {
			return nil
		}
		return d
	}

	extraRoutes(admin, g, db)
	g.GET("/dashboard", func(c *gin.Context) {
		out := gin.H{}
		count := func(name string, q firestore.Query) bool {
			res, err := q.NewAggregationQuery().WithCount("n").Get(c)
			if err != nil {
				serverError(c, err)
				return false
			}
			out[name] = res["n"].(*firestorepb.Value).GetIntegerValue()
			return true
		}
		for _, k := range kinds {
			if !count(k, db.Collection(k).Where("website_id", "==", c.Param("id"))) {
				return
			}
		}
		for _, k := range []string{"media", "comments"} {
			if !count(k, db.Collection(k).Where("website_id", "==", c.Param("id"))) {
				return
			}
		}
		for _, s := range []string{"published", "draft"} {
			if !count(s, db.Collection("articles").Where("website_id", "==", c.Param("id")).Where("status", "==", s)) {
				return
			}
		}
		ok(c, out)
	})

	// Document IDs start with an inverted timestamp, so ID order is newest first.
	g.GET("/content/:kind", func(c *gin.Context) {
		kind := c.Param("kind")
		if !slices.Contains(kinds, kind) {
			fail(c, 404, "not found")
			return
		}
		docs, err := db.Collection(kind).Where("website_id", "==", c.Param("id")).Limit(500).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		search, state := strings.ToLower(c.Query("q")), c.Query("status")
		out := []map[string]any{}
		for _, d := range docs {
			m := d.Data()
			m["id"] = d.Ref.ID
			if strings.Contains(strings.ToLower(str(m, "title")), search) && (state == "" || str(m, "status") == state) {
				out = append(out, m)
			}
		}
		// IDs start with an inverted timestamp: ascending ID means newest first.
		slices.SortFunc(out, func(a, b map[string]any) int {
			switch c.Query("sort") {
			case "title":
				return strings.Compare(strings.ToLower(str(a, "title")), strings.ToLower(str(b, "title")))
			case "oldest":
				return strings.Compare(str(b, "id"), str(a, "id"))
			}
			return strings.Compare(str(a, "id"), str(b, "id"))
		})
		if kind == "articles" || kind == "pages" {
			page, _ := strconv.Atoi(c.Query("page"))
			start := min(max(page, 0)*10, len(out))
			out = out[start:min(start+10, len(out))]
		}
		ok(c, out)
	})

	write := func(c *gin.Context) {
		kind, itemID := c.Param("kind"), c.Param("item")
		var in contentInput
		if !slices.Contains(kinds, kind) || c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "invalid input")
			return
		}
		var old *firestore.DocumentSnapshot
		if itemID != "" {
			if old = find(c, kind, itemID); old == nil {
				fail(c, 404, "not found")
				return
			}
		}
		// References must point inside the same website.
		if in.CategoryID != "" && find(c, "categories", in.CategoryID) == nil {
			fail(c, 400, "unknown category")
			return
		}
		for _, t := range in.TagIDs {
			if find(c, "tags", t) == nil {
				fail(c, 400, "unknown tag")
				return
			}
		}
		if in.ParentID != "" {
			p := find(c, "categories", in.ParentID)
			if p == nil || in.ParentID == itemID || str(p.Data(), "parent_id") != "" {
				fail(c, 400, "parent must be another top-level category")
				return
			}
			if itemID != "" {
				children, err := db.Collection("categories").Where("parent_id", "==", itemID).Limit(1).Documents(c).GetAll()
				if err != nil || len(children) > 0 {
					fail(c, 400, "a category with subcategories cannot have a parent")
					return
				}
			}
		}
		if kind == "articles" || kind == "pages" {
			in.Content = htmlPolicy.Sanitize(in.Content)
		}
		if in.FeaturedImage != "" {
			m, err := db.Collection("media").Doc(in.FeaturedImage).Get(c)
			if err != nil || str(m.Data(), "website_id") != c.Param("id") || !strings.HasPrefix(str(m.Data(), "type"), "image/") {
				fail(c, 400, "unknown image")
				return
			}
		}
		now := time.Now()
		if in.Status == "" {
			in.Status = "draft"
		}
		if in.Status == "scheduled" && (in.PublishAt == nil || !in.PublishAt.After(now)) {
			fail(c, 400, "schedule time must be in the future")
			return
		}
		data := map[string]any{"title": in.Title, "content": in.Content, "status": in.Status, "publish_at": in.PublishAt,
			"featured": in.Featured, "category_id": in.CategoryID, "tag_ids": in.TagIDs, "parent_id": in.ParentID,
			"featured_image": in.FeaturedImage, "author": in.Author, "template": in.Template,
			"seo_title": in.SEOTitle, "seo_description": in.SEODescription,
			"updated_at": now, "updated_by": c.MustGet("user").(tenant.User).UID}
		if in.Status == "published" {
			data["publish_at"] = now
			if old != nil && old.Data()["status"] == "published" {
				data["publish_at"] = old.Data()["publish_at"]
			}
		}
		var err error
		if old != nil {
			_, err = old.Ref.Set(c, data, firestore.MergeAll)
		} else {
			slug := tenant.Slug(in.Title)
			if slug == "" {
				fail(c, 400, "title needs letters or numbers")
				return
			}
			col := db.Collection(kind)
			itemID = fmt.Sprintf("%013d%s", 9999999999999-now.UnixMilli(), col.NewDoc().ID)
			data["slug"], data["website_id"], data["client_id"] = slug, c.Param("id"), c.GetString("client_id")
			data["created_at"], data["created_by"] = now, data["updated_by"]
			err = db.RunTransaction(c, func(_ context.Context, tx *firestore.Transaction) error {
				key := c.Param("id") + "_" + kind + "_" + slug
				if err := tx.Create(db.Collection("slugs").Doc(key), map[string]any{"item_id": itemID}); err != nil {
					return err
				}
				return tx.Create(col.Doc(itemID), data)
			})
		}
		if status.Code(err) == codes.AlreadyExists {
			fail(c, 409, "title already used")
		} else if err != nil {
			serverError(c, err)
		} else {
			action := "update"
			if old == nil {
				action = "create"
			}
			c.Set("log_title", in.Title)
			logContent(c, db, kind+"."+action)
			ok(c, gin.H{"id": itemID})
		}
	}
	g.POST("/content/:kind", write)
	g.PUT("/content/:kind/:item", write)
	g.DELETE("/content/:kind/:item", func(c *gin.Context) {
		kind := c.Param("kind")
		d := find(c, kind, c.Param("item"))
		if d == nil {
			fail(c, 404, "not found")
			return
		}
		if err := unlink(c, db, kind, d.Ref.ID); err != nil {
			serverError(c, err)
			return
		}
		b := db.Batch()
		b.Delete(d.Ref)
		b.Delete(db.Collection("slugs").Doc(c.Param("id") + "_" + kind + "_" + str(d.Data(), "slug")))
		if _, err := b.Commit(c); err != nil {
			serverError(c, err)
			return
		}
		c.Set("log_title", str(d.Data(), "title"))
		logContent(c, db, kind+".delete")
		ok(c, nil)
	})

	// Publishes due items once a minute while the API is running.
	go func() {
		for range time.Tick(time.Minute) {
			for _, k := range kinds[:2] {
				docs, err := db.Collection(k).Where("status", "==", "scheduled").Documents(context.Background()).GetAll()
				if err != nil {
					log.Println(err)
					continue
				}
				for _, d := range docs {
					if at, valid := d.Data()["publish_at"].(time.Time); valid && !at.After(time.Now()) {
						if _, err := d.Ref.Update(context.Background(), []firestore.Update{{Path: "status", Value: "published"}}); err != nil {
							log.Println(err)
						}
					}
				}
			}
		}
	}()
}

// logContent records who changed content. A logging failure does not undo the change.
func logContent(c *gin.Context, db *firestore.Client, action string) {
	if _, _, err := db.Collection("activity_logs").Add(c, map[string]any{"action": action, "client_id": c.GetString("client_id"),
		"website_id": c.Param("id"), "title": c.GetString("log_title"), "created_by": c.MustGet("user").(tenant.User).UID, "created_at": time.Now()}); err != nil {
		log.Println(err)
	}
}
