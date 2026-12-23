package main

import (
	"time"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"

	"situdio-nexus/backend/internal/presence"
	"situdio-nexus/backend/internal/tenant"
)

func presenceRoutes(api, admin *gin.RouterGroup, db *firestore.Client) {
	online := presence.New()
	// The identity comes from the verified token, never from the request body.
	api.POST("/presence", func(c *gin.Context) {
		u := c.MustGet("user").(tenant.User)
		if u.Role == "client" && !online.Refresh(u.UID, time.Now()) {
			account, err := db.Collection("users").Doc(u.UID).Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			client, err := db.Collection("clients").Doc(u.ClientID).Get(c)
			if err != nil {
				serverError(c, err)
				return
			}
			online.Add(u.UID, presence.Entry{Email: str(account.Data(), "email"), Client: str(client.Data(), "organization")}, time.Now())
		}
		ok(c, nil)
	})
	api.DELETE("/presence", func(c *gin.Context) {
		online.Remove(c.MustGet("user").(tenant.User).UID)
		ok(c, nil)
	})
	admin.GET("/online", func(c *gin.Context) { ok(c, online.Online(time.Now())) })
}
