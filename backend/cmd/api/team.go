package main

import (
	"time"

	"firebase.google.com/go/v4/auth"

	"cloud.google.com/go/firestore"
	"github.com/gin-gonic/gin"
)

var authClient *auth.Client

// teamRoutes let a client owner manage editor accounts. The group already checks ownership and permission.
func teamRoutes(site *gin.RouterGroup, db *firestore.Client) {
	users := db.Collection("users")
	site.GET("/users", func(c *gin.Context) {
		rows(c, users.Where("client_id", "==", c.GetString("client_id")).Where("permission", "==", "editor").Limit(50))
	})
	site.POST("/users", func(c *gin.Context) {
		var in struct {
			Email    string `json:"email" binding:"required,email"`
			Password string `json:"password" binding:"required,min=8,max=72"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "valid email and password of 8 characters required")
			return
		}
		u, err := authClient.CreateUser(c, (&auth.UserToCreate{}).Email(in.Email).Password(in.Password))
		if auth.IsEmailAlreadyExists(err) {
			fail(c, 409, "email already has an account")
			return
		}
		if err != nil {
			serverError(c, err)
			return
		}
		if _, err := users.Doc(u.UID).Create(c, map[string]any{"role": "client", "permission": "editor", "status": "active",
			"client_id": c.GetString("client_id"), "email": in.Email, "created_at": time.Now()}); err != nil {
			if delErr := authClient.DeleteUser(c, u.UID); delErr != nil {
				c.Error(delErr)
			}
			serverError(c, err)
			return
		}
		c.Set("log_title", in.Email)
		logContent(c, db, "users.create")
		ok(c, nil)
	})
	site.DELETE("/users/:uid", func(c *gin.Context) {
		d, err := users.Doc(c.Param("uid")).Get(c)
		// Only editors of this client can be removed here, never the owner or an Admin.
		if err != nil || str(d.Data(), "client_id") != c.GetString("client_id") || str(d.Data(), "permission") != "editor" {
			fail(c, 404, "not found")
			return
		}
		if err := authClient.DeleteUser(c, d.Ref.ID); err != nil && !auth.IsUserNotFound(err) {
			serverError(c, err)
			return
		}
		if _, err := d.Ref.Delete(c); err != nil {
			serverError(c, err)
			return
		}
		c.Set("log_title", str(d.Data(), "email"))
		logContent(c, db, "users.delete")
		ok(c, nil)
	})
}
