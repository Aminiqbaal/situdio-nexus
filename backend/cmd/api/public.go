package main

import (
	"slices"
	"strings"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"
)

// publicRoutes serve visitors without login, so they return only published, whitelisted fields.
func publicRoutes(r *gin.Engine, db *firestore.Client) {
	pick := func(m map[string]any, keys ...string) gin.H {
		out := gin.H{}
		for _, k := range keys {
			out[k] = m[k]
		}
		return out
	}
	publicComments(r, db)
	r.GET("/api/v1/public/sites/:path", func(c *gin.Context) {
		p, err := db.Collection("paths").Doc(strings.ToLower(c.Param("path"))).Get(c)
		if err != nil {
			fail(c, 404, "website not found")
			return
		}
		id := str(p.Data(), "website_id")
		site, err1 := db.Collection("websites").Doc(id).Get(c)
		cl, err2 := db.Collection("clients").Doc(str(p.Data(), "client_id")).Get(c)
		if err1 != nil || err2 != nil || str(cl.Data(), "status") != "active" {
			fail(c, 404, "website not found")
			return
		}
		off, _ := cl.Data()["disabled_modules"].([]any)
		out := gin.H{"name": site.Data()["name"], "path": site.Data()["path"], "settings": gin.H{}}
		if !slices.Contains(off, any("settings")) {
			if s, err := db.Collection("website_settings").Doc(id).Get(c); err == nil {
				out["settings"] = pick(s.Data(), "tagline", "description", "email", "phone", "color", "logo", "footer_text", "address", "keywords", "instagram", "facebook", "youtube", "secondary", "timezone", "language", "favicon", "font", "layout", "header_align", "home", "header", "footer")
			}
		}
		for _, kind := range []string{"articles", "pages"} {
			list := []gin.H{}
			if !slices.Contains(off, any(kind)) {
				docs, err := db.Collection(kind).Where("website_id", "==", id).Where("status", "==", "published").
					OrderBy(firestore.DocumentID, firestore.Asc).Limit(50).Documents(c).GetAll()
				if err != nil {
					serverError(c, err)
					return
				}
				for _, d := range docs {
					list = append(list, pick(d.Data(), "title", "slug", "content", "publish_at", "featured", "category_id", "tag_ids", "featured_image", "author", "template", "seo_title", "seo_description"))
				}
			}
			out[kind] = list
		}
		for _, kind := range []string{"categories", "tags"} {
			names := gin.H{}
			if !slices.Contains(off, any(kind)) {
				docs, err := db.Collection(kind).Where("website_id", "==", id).Limit(200).Documents(c).GetAll()
				if err != nil {
					serverError(c, err)
					return
				}
				for _, d := range docs {
					names[d.Ref.ID] = d.Data()["title"]
				}
			}
			out[kind] = names
		}
		ok(c, out)
	})
}
