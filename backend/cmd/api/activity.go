package main

import (
	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"
)

// activityFeed adds readable client names and actor emails to the latest log entries.
func activityFeed(c *gin.Context, db *firestore.Client) {
	docs, err := db.Collection("activity_logs").OrderBy("created_at", firestore.Desc).Limit(20).Documents(c).GetAll()
	if err != nil {
		serverError(c, err)
		return
	}
	cache := map[string]map[string]any{}
	lookup := func(col, id string) map[string]any {
		if id == "" {
			return nil
		}
		key := col + "/" + id
		if m, found := cache[key]; found {
			return m
		}
		d, err := db.Collection(col).Doc(id).Get(c)
		if err == nil {
			cache[key] = d.Data()
		} else {
			cache[key] = nil
		}
		return cache[key]
	}
	out := []map[string]any{}
	for _, d := range docs {
		m := d.Data()
		m["id"] = d.Ref.ID
		m["client_name"] = str(lookup("clients", str(m, "client_id")), "organization")
		m["actor"] = str(lookup("users", str(m, "created_by")), "email")
		out = append(out, m)
	}
	ok(c, out)
}
