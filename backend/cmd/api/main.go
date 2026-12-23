package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	firebase "firebase.google.com/go/v4"
	"github.com/gin-gonic/gin"
	"google.golang.org/api/option"

	"situdio-nexus/backend/internal/limit"
	"situdio-nexus/backend/internal/tenant"
)

func fail(c *gin.Context, code int, msg string) {
	c.AbortWithStatusJSON(code, gin.H{"success": false, "error": msg})
}
func ok(c *gin.Context, data any)           { c.JSON(http.StatusOK, gin.H{"success": true, "data": data}) }
func str(m map[string]any, k string) string { s, _ := m[k].(string); return s }

func main() {
	ctx := context.Background()
	// Hosts without Google credentials (such as Vercel) pass the key as a secret variable.
	opts := []option.ClientOption{}
	if key := os.Getenv("FIREBASE_CREDENTIALS_JSON"); key != "" {
		opts = append(opts, option.WithCredentialsJSON([]byte(key)))
	}
	app, err := firebase.NewApp(ctx, &firebase.Config{ProjectID: os.Getenv("FIREBASE_PROJECT_ID")}, opts...)
	if err != nil {
		log.Fatal(err)
	}
	au, err := app.Auth(ctx)
	if err != nil {
		log.Fatal(err)
	}
	db, err := app.Firestore(ctx)
	if err != nil {
		log.Fatal(err)
	}

	authn := func(c *gin.Context) {
		raw, found := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer ")
		if !found {
			fail(c, 401, "missing token")
			return
		}
		tok, err := au.VerifyIDTokenAndCheckRevoked(c, raw)
		if err != nil {
			fail(c, 401, "invalid token")
			return
		}
		doc, err := db.Collection("users").Doc(tok.UID).Get(c)
		if err != nil {
			fail(c, 403, "account not registered")
			return
		}
		d := doc.Data()
		u := tenant.User{UID: tok.UID, Role: str(d, "role"), ClientID: str(d, "client_id"), Status: str(d, "status"), Permission: str(d, "permission")}
		if u.Status != "active" {
			fail(c, 403, "account inactive")
			return
		}
		if u.Role == "client" {
			cl, err := db.Collection("clients").Doc(u.ClientID).Get(c)
			if err != nil || str(cl.Data(), "status") != "active" {
				fail(c, 403, "client inactive")
				return
			}
		}
		c.Set("user", u)
	}
	user := func(c *gin.Context) tenant.User { return c.MustGet("user").(tenant.User) }

	r := gin.Default()
	r.Use(func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("Access-Control-Allow-Origin", os.Getenv("ALLOWED_ORIGIN"))
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(204)
		}
	})
	if err := r.SetTrustedProxies(nil); err != nil {
		log.Fatal(err)
	}
	// Behind Vercel's proxy the visitor address is in X-Real-IP.
	if os.Getenv("VERCEL") != "" {
		r.TrustedPlatform = "X-Real-IP"
	}
	limiter := limit.New(300, time.Minute)
	r.Use(func(c *gin.Context) {
		if !limiter.Allow(c.ClientIP(), time.Now()) {
			fail(c, 429, "too many requests")
		}
	})
	r.POST("/api/v1/auth/register-admin", registerAdmin(au, db))
	initStore(ctx, app)
	publicMedia(r, db)
	publicRoutes(r, db)
	api := r.Group("/api/v1", authn)
	api.GET("/auth/me", func(c *gin.Context) {
		u := user(c)
		ok(c, gin.H{"uid": u.UID, "role": u.Role, "client_id": u.ClientID, "permission": u.Permission})
	})
	admin := api.Group("/admin", func(c *gin.Context) {
		if !tenant.IsAdmin(user(c)) {
			fail(c, 403, "admin only")
		}
	})
	seoRoutes(r, admin, db)
	statsRoutes(admin, db)
	authClient = au
	accountRoutes(admin, au, db)
	presenceRoutes(api, admin, db)
	routes(api, admin, db)
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Fatal(r.Run(":" + port))
}
