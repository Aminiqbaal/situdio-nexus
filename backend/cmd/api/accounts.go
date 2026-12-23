package main

import (
	"time"

	"cloud.google.com/go/firestore"
	"firebase.google.com/go/v4/auth"
	"github.com/gin-gonic/gin"

	"situdio-nexus/backend/internal/tenant"
)

// accountRoutes manage a client's login. Passwords go to Firebase Auth only and can never be read back.
func accountRoutes(admin *gin.RouterGroup, au *auth.Client, db *firestore.Client) {
	// find only returns accounts with role "client" that belong to this client.
	find := func(c *gin.Context) (*firestore.DocumentSnapshot, bool) {
		docs, err := db.Collection("users").Where("client_id", "==", c.Param("id")).Where("role", "==", "client").Limit(100).Documents(c).GetAll()
		if err != nil {
			serverError(c, err)
			return nil, false
		}
		for _, d := range docs {
			if str(d.Data(), "permission") != "editor" {
				return d, true
			}
		}
		return nil, true
	}
	audit := func(c *gin.Context, action string) {
		if _, _, err := db.Collection("activity_logs").Add(c, map[string]any{"action": action, "client_id": c.Param("id"),
			"created_by": c.MustGet("user").(tenant.User).UID, "created_at": time.Now()}); err != nil {
			c.Error(err)
		}
	}
	const url = "/clients/:id/login"
	admin.GET(url, func(c *gin.Context) {
		d, valid := find(c)
		if !valid {
			return
		}
		email := ""
		if d != nil {
			u, err := au.GetUser(c, d.Ref.ID)
			if err != nil {
				serverError(c, err)
				return
			}
			email = u.Email
		}
		ok(c, gin.H{"email": email})
	})
	admin.PUT(url, func(c *gin.Context) {
		var in struct {
			Password string `json:"password" binding:"required,min=8,max=72"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "password must be 8 to 72 characters")
			return
		}
		cl, err := db.Collection("clients").Doc(c.Param("id")).Get(c)
		if err != nil {
			fail(c, 404, "client not found")
			return
		}
		d, valid := find(c)
		if !valid {
			return
		}
		if d != nil {
			if _, err := au.UpdateUser(c, d.Ref.ID, (&auth.UserToUpdate{}).Password(in.Password)); err != nil {
				serverError(c, err)
				return
			}
			audit(c, "client.password")
			ok(c, nil)
			return
		}
		email := str(cl.Data(), "email")
		u, err := au.CreateUser(c, (&auth.UserToCreate{}).Email(email).Password(in.Password))
		if auth.IsEmailAlreadyExists(err) {
			// Never take over an existing account.
			fail(c, 409, "email already has an account")
			return
		}
		if err != nil {
			serverError(c, err)
			return
		}
		_, err = db.Collection("users").Doc(u.UID).Create(c, map[string]any{"role": "client", "status": "active",
			"client_id": c.Param("id"), "email": email, "created_at": time.Now()})
		if err != nil {
			if delErr := au.DeleteUser(c, u.UID); delErr != nil {
				c.Error(delErr)
			}
			serverError(c, err)
			return
		}
		audit(c, "client.login.create")
		ok(c, nil)
	})
	admin.DELETE(url, func(c *gin.Context) {
		d, valid := find(c)
		if !valid {
			return
		}
		if d == nil {
			fail(c, 404, "no login")
			return
		}
		if err := au.DeleteUser(c, d.Ref.ID); err != nil && !auth.IsUserNotFound(err) {
			serverError(c, err)
			return
		}
		if _, err := d.Ref.Delete(c); err != nil {
			serverError(c, err)
			return
		}
		audit(c, "client.login.delete")
		ok(c, nil)
	})
}
