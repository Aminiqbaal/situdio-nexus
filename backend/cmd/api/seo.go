package main

import (
	"encoding/xml"
	"net/http"
	"os"
	"slices"
	"strings"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"
)

type sitemapURL struct {
	Loc string `xml:"loc"`
}
type urlSet struct {
	XMLName xml.Name     `xml:"urlset"`
	Xmlns   string       `xml:"xmlns,attr"`
	URLs    []sitemapURL `xml:"url"`
}

func seoRoutes(r *gin.Engine, admin *gin.RouterGroup, db *firestore.Client) {
	r.GET("/api/v1/public/sites/:path/sitemap.xml", func(c *gin.Context) {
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
		base := os.Getenv("PUBLIC_URL")
		if base == "" {
			base = os.Getenv("ALLOWED_ORIGIN")
		}
		base += "/" + str(site.Data(), "path")
		set := urlSet{Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9", URLs: []sitemapURL{{base}}}
		for _, kind := range []string{"articles", "pages"} {
			docs, err := db.Collection(kind).Where("website_id", "==", id).Where("status", "==", "published").Limit(1000).Documents(c).GetAll()
			if err != nil {
				serverError(c, err)
				return
			}
			for _, d := range docs {
				set.URLs = append(set.URLs, sitemapURL{base + "/" + kind + "/" + str(d.Data(), "slug")})
			}
		}
		c.XML(http.StatusOK, set)
	})

	// Only an empty website can be deleted, so no content is orphaned.
	admin.DELETE("/websites/:id", func(c *gin.Context) {
		site, err := db.Collection("websites").Doc(c.Param("id")).Get(c)
		if err != nil {
			fail(c, 404, "not found")
			return
		}
		for _, kind := range append(slices.Clone(kinds), "media") {
			docs, err := db.Collection(kind).Where("website_id", "==", site.Ref.ID).Limit(1).Documents(c).GetAll()
			if err != nil {
				serverError(c, err)
				return
			}
			if len(docs) > 0 {
				fail(c, 409, "delete the website content first")
				return
			}
		}
		b := db.Batch()
		b.Delete(site.Ref)
		b.Delete(db.Collection("website_settings").Doc(site.Ref.ID))
		if path := str(site.Data(), "path"); path != "" {
			b.Delete(db.Collection("paths").Doc(strings.ToLower(path)))
		}
		if domain := str(site.Data(), "domain"); domain != "" {
			b.Delete(db.Collection("domains").Doc(domain))
		}
		if _, err := b.Commit(c); err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
}
