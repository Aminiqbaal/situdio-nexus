package main

import (
	"slices"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"
)

type themeInput struct {
	Name        string   `json:"name" firestore:"name" binding:"required,max=60"`
	Color       string   `json:"color" firestore:"color" binding:"required,hexcolor"`
	Secondary   string   `json:"secondary" firestore:"secondary" binding:"required,hexcolor"`
	Font        string   `json:"font" firestore:"font" binding:"oneof=sans serif mono"`
	Layout      string   `json:"layout" firestore:"layout" binding:"oneof=narrow wide"`
	HeaderAlign string   `json:"header_align" firestore:"header_align" binding:"oneof=left center"`
	Active      bool     `json:"active" firestore:"active"`
	ClientIDs   []string `json:"client_ids" firestore:"client_ids" binding:"max=200,dive,alphanum"` // empty = all clients
}

func themeRoutes(admin, site *gin.RouterGroup, db *firestore.Client) {
	themes := db.Collection("themes")
	admin.GET("/themes", func(c *gin.Context) { rows(c, themes.Limit(100)) })
	write := func(c *gin.Context) {
		var in themeInput
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "invalid theme")
			return
		}
		ref := themes.NewDoc()
		if id := c.Param("tid"); id != "" {
			ref = themes.Doc(id)
		}
		if _, err := ref.Set(c, in); err != nil {
			serverError(c, err)
			return
		}
		ok(c, gin.H{"id": ref.ID, "at": time.Now()})
	}
	admin.POST("/themes", write)
	admin.PUT("/themes/:tid", write)
	admin.DELETE("/themes/:tid", func(c *gin.Context) {
		if _, err := themes.Doc(c.Param("tid")).Delete(c); err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
	// A client only sees active themes that Admin allows for it.
	site.GET("/themes", func(c *gin.Context) {
		docs, err := themes.Where("active", "==", true).Limit(100).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		out := []themeInput{}
		for _, d := range docs {
			var t themeInput
			if d.DataTo(&t) == nil && (len(t.ClientIDs) == 0 || slices.Contains(t.ClientIDs, c.GetString("client_id"))) {
				t.ClientIDs = nil
				out = append(out, t)
			}
		}
		ok(c, out)
	})
}
