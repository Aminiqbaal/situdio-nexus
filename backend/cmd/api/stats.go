package main

import (
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/firestore/apiv1/firestorepb"
	"github.com/gin-gonic/gin"
)

func statsRoutes(admin *gin.RouterGroup, db *firestore.Client) {
	started := time.Now()
	admin.GET("/stats", func(c *gin.Context) {
		out := gin.H{}
		for _, k := range []string{"articles", "pages", "media"} {
			q := db.Collection(k).NewAggregationQuery().WithCount("n")
			if k == "media" {
				q = q.WithSum("size", "s")
			}
			res, err := q.Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			out[k] = res["n"].(*firestorepb.Value).GetIntegerValue()
			if v, found := res["s"].(*firestorepb.Value); found {
				out["storage"] = v.GetIntegerValue()
			}
		}
		docs, err := db.Collection("clients").Select("created_at").Limit(1000).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		growth := map[string]int{}
		for _, d := range docs {
			if at, found := d.Data()["created_at"].(time.Time); found {
				growth[at.Format("2006-01")]++
			}
		}
		out["growth"] = growth
		logs, err := db.Collection("activity_logs").Where("created_at", ">=", time.Now().AddDate(0, 0, -7)).Limit(2000).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return
		}
		daily := map[string]int{}
		for _, d := range logs {
			if at, found := d.Data()["created_at"].(time.Time); found {
				daily[at.Local().Format("2006-01-02")]++
			}
		}
		out["daily"] = daily
		mode := "lokal (pengembangan)"
		if bucket != nil {
			mode = "Firebase Storage"
		}
		out["system"] = gin.H{"uptime_minutes": int(time.Since(started).Minutes()), "storage_mode": mode}
		ok(c, out)
	})
}
