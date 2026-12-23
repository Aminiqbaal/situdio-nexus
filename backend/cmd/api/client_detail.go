package main

import (
	"fmt"
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/firestore/apiv1/firestorepb"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func clientRoutes(admin, site *gin.RouterGroup, db *firestore.Client) {
	admin.GET("/clients/:id/detail", func(c *gin.Context) {
		out := gin.H{}
		for _, k := range []string{"websites", "articles", "pages", "media"} {
			q := db.Collection(k).Where("client_id", "==", c.Param("id"))
			query := q.NewAggregationQuery().WithCount("n")
			if k == "media" {
				query = query.WithSum("size", "s")
			}
			res, err := query.Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			out[k] = res["n"].(*firestorepb.Value).GetIntegerValue()
			if v, found := res["s"].(*firestorepb.Value); found {
				out["storage"] = v.GetIntegerValue()
			}
		}
		ok(c, out)
	})
	admin.PUT("/clients/:id/logo", func(c *gin.Context) {
		var in struct {
			Logo string `json:"logo" binding:"max=200000"`
		}
		if c.ShouldBindJSON(&in) != nil || (in.Logo != "" && !logoData.MatchString(in.Logo)) {
			fail(c, 400, "invalid logo")
			return
		}
		if _, err := db.Collection("clients").Doc(c.Param("id")).Update(c, []firestore.Update{{Path: "logo", Value: in.Logo}}); err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
	// Fills a website with starter pages. Existing pages and settings are never overwritten.
	admin.POST("/websites/:id/template", func(c *gin.Context) {
		web, err := db.Collection("websites").Doc(c.Param("id")).Get(c)
		if err != nil {
			fail(c, 404, "not found")
			return
		}
		client, now := str(web.Data(), "client_id"), time.Now()
		for _, p := range [][2]string{{"Beranda", "beranda"}, {"Tentang Kami", "tentang-kami"}, {"Kontak", "kontak"}} {
			id := fmt.Sprintf("%013d%s", 9999999999999-now.UnixMilli(), db.Collection("pages").NewDoc().ID)
			b := db.Batch()
			b.Create(db.Collection("slugs").Doc(web.Ref.ID+"_pages_"+p[1]), map[string]any{"item_id": id})
			b.Create(db.Collection("pages").Doc(id), map[string]any{"website_id": web.Ref.ID, "client_id": client, "title": p[0], "slug": p[1],
				"content": "<p>Silakan ubah isi halaman " + p[0] + ".</p>", "status": "published", "publish_at": now, "created_at": now, "updated_at": now})
			if _, err := b.Commit(c); err != nil && status.Code(err) != codes.AlreadyExists {
				serverError(c, err)
				return
			}
		}
		menu := []menuItem{{Label: "Beranda", URL: "/"}, {Label: "Tentang Kami", URL: "/pages/tentang-kami"}, {Label: "Kontak", URL: "/pages/kontak"}}
		_, err = db.Collection("website_settings").Doc(web.Ref.ID).Create(c, map[string]any{"website_id": web.Ref.ID, "client_id": client, "header": menu, "home": "beranda"})
		if err != nil && status.Code(err) != codes.AlreadyExists {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
	site.GET("/overview", func(c *gin.Context) {
		docs, err := db.Collection("activity_logs").Where("website_id", "==", c.Param("id")).
			OrderBy("created_at", firestore.Desc).Limit(200).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		recent, daily := []gin.H{}, map[string]int{}
		for _, d := range docs {
			m := d.Data()
			at, _ := m["created_at"].(time.Time)
			if time.Since(at) < 7*24*time.Hour {
				daily[at.Local().Format("2006-01-02")]++
			}
			if len(recent) < 8 {
				recent = append(recent, gin.H{"action": m["action"], "title": m["title"], "at": at})
			}
		}
		web, err := db.Collection("websites").Doc(c.Param("id")).Get(c)
		if err != nil {
			serverError(c, err)
			return
		}
		ok(c, gin.H{"recent": recent, "daily": daily, "path": web.Data()["path"], "domain": web.Data()["domain"], "created_at": web.Data()["created_at"]})
	})
}
