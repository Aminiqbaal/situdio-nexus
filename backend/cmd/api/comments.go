package main

import (
	"fmt"
	"slices"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"

	"situdio-nexus/backend/internal/limit"
)

func publicComments(r *gin.Engine, db *firestore.Client) {
	// target finds the published article named in the URL, if comments are allowed.
	target := func(c *gin.Context) (site, client, article string, found bool) {
		p, err := db.Collection("paths").Doc(strings.ToLower(c.Param("path"))).Get(c)
		if err != nil {
			return
		}
		site, client = str(p.Data(), "website_id"), str(p.Data(), "client_id")
		cl, err := db.Collection("clients").Doc(client).Get(c)
		if err != nil || str(cl.Data(), "status") != "active" {
			return
		}
		off, _ := cl.Data()["disabled_modules"].([]any)
		if slices.Contains(off, any("comments")) || slices.Contains(off, any("articles")) {
			return
		}
		key, err := db.Collection("slugs").Doc(site + "_articles_" + c.Param("slug")).Get(c)
		if err != nil {
			return
		}
		article = str(key.Data(), "item_id")
		a, err := db.Collection("articles").Doc(article).Get(c)
		found = err == nil && str(a.Data(), "status") == "published"
		return
	}
	const url = "/api/v1/public/sites/:path/comments/:slug"
	r.GET(url, func(c *gin.Context) {
		_, _, article, found := target(c)
		if !found {
			fail(c, 404, "comments unavailable")
			return
		}
		docs, err := db.Collection("comments").Where("article_id", "==", article).Where("status", "==", "approved").Limit(100).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		out := []gin.H{}
		for _, d := range docs {
			m := d.Data()
			out = append(out, gin.H{"name": m["name"], "body": m["body"], "reply": m["reply"]})
		}
		ok(c, out)
	})
	strict := limit.New(5, time.Minute)
	r.POST(url, func(c *gin.Context) {
		var in struct {
			Name string `json:"name" binding:"required,max=60"`
			Body string `json:"body" binding:"required,max=1000"`
		}
		if !strict.Allow(c.ClientIP(), time.Now()) {
			fail(c, 429, "too many comments")
			return
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "name and comment are required")
			return
		}
		site, client, article, found := target(c)
		if !found {
			fail(c, 404, "comments unavailable")
			return
		}
		now := time.Now()
		id := fmt.Sprintf("%013d%s", 9999999999999-now.UnixMilli(), db.Collection("comments").NewDoc().ID)
		_, err := db.Collection("comments").Doc(id).Create(c, map[string]any{"website_id": site, "client_id": client,
			"article_id": article, "slug": c.Param("slug"), "name": in.Name, "body": in.Body, "status": "pending", "created_at": now})
		if err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
}

// commentRoutes run behind the website ownership check of the site group.
func commentRoutes(admin, site *gin.RouterGroup, db *firestore.Client) {
	admin.GET("/activity", func(c *gin.Context) {
		activityFeed(c, db)
	})
	site.GET("/comments", func(c *gin.Context) {
		q := db.Collection("comments").Where("website_id", "==", c.Param("id"))
		if s := c.Query("status"); s != "" {
			q = q.Where("status", "==", s)
		}
		rows(c, q.OrderBy(firestore.DocumentID, firestore.Asc).Limit(50))
	})
	own := func(c *gin.Context) *firestore.DocumentRef {
		d, err := db.Collection("comments").Doc(c.Param("item")).Get(c)
		if err != nil || str(d.Data(), "website_id") != c.Param("id") {
			fail(c, 404, "not found")
			return nil
		}
		return d.Ref
	}
	site.PUT("/comments/:item", func(c *gin.Context) {
		var in struct {
			Status string `json:"status" binding:"required,oneof=approved rejected spam"`
			Reply  string `json:"reply" binding:"max=1000"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "invalid input")
			return
		}
		if ref := own(c); ref != nil {
			if _, err := ref.Update(c, []firestore.Update{{Path: "status", Value: in.Status}, {Path: "reply", Value: in.Reply}}); err != nil {
				serverError(c, err)
				return
			}
			ok(c, nil)
		}
	})
	site.DELETE("/comments/:item", func(c *gin.Context) {
		if ref := own(c); ref != nil {
			if _, err := ref.Delete(c); err != nil {
				serverError(c, err)
				return
			}
			ok(c, nil)
		}
	})
}
