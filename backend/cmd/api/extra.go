package main

import (
	"os"
	"regexp"
	"slices"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"firebase.google.com/go/v4/auth"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"situdio-nexus/backend/internal/tenant"
)

// registerAdmin lets exactly one configured, email-verified address become Admin.
func registerAdmin(au *auth.Client, db *firestore.Client) gin.HandlerFunc {
	allowed := os.Getenv("ADMIN_EMAIL")
	if allowed == "" {
		allowed = "aminiqbaal@outlook.com"
	}
	return func(c *gin.Context) {
		raw, _ := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer ")
		tok, err := au.VerifyIDTokenAndCheckRevoked(c, raw)
		if err != nil {
			fail(c, 401, "invalid token")
			return
		}
		email, _ := tok.Claims["email"].(string)
		verified, _ := tok.Claims["email_verified"].(bool)
		if !strings.EqualFold(email, allowed) || !verified {
			fail(c, 403, "email not allowed or not verified")
			return
		}
		ref := db.Collection("users").Doc(tok.UID)
		_, err = ref.Create(c, map[string]any{"role": "admin", "status": "active", "email": email, "created_at": time.Now()})
		if status.Code(err) == codes.AlreadyExists {
			// Never change an existing account.
			d, getErr := ref.Get(c)
			if getErr != nil || str(d.Data(), "role") != "admin" {
				fail(c, 409, "account already has another role")
				return
			}
		} else if err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	}
}

var logoData = regexp.MustCompile(`^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$`)

var modules = []string{"articles", "pages", "categories", "tags", "settings", "comments", "media", "users"}

type menuItem struct {
	Label string `json:"label" firestore:"label" binding:"required,max=60"`
	URL   string `json:"url" firestore:"url" binding:"required,max=300"`
	Child bool   `json:"child" firestore:"child"`
}

func extraRoutes(admin, site *gin.RouterGroup, db *firestore.Client) {
	commentRoutes(admin, site, db)
	mediaRoutes(site, db)
	themeRoutes(admin, site, db)
	teamRoutes(site, db)
	clientRoutes(admin, site, db)
	admin.PUT("/clients/:id/modules", func(c *gin.Context) {
		var in struct {
			Disabled []string `json:"disabled"`
		}
		if c.ShouldBindJSON(&in) != nil || slices.ContainsFunc(in.Disabled, func(m string) bool { return !slices.Contains(modules, m) }) {
			fail(c, 400, "unknown module")
			return
		}
		_, err := db.Collection("clients").Doc(c.Param("id")).Update(c, []firestore.Update{
			{Path: "disabled_modules", Value: in.Disabled},
			{Path: "updated_by", Value: c.MustGet("user").(tenant.User).UID},
			{Path: "updated_at", Value: time.Now()}})
		if err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
	site.GET("/settings", func(c *gin.Context) {
		d, err := db.Collection("website_settings").Doc(c.Param("id")).Get(c)
		if status.Code(err) == codes.NotFound {
			ok(c, gin.H{})
		} else if err != nil {
			serverError(c, err)
		} else {
			ok(c, d.Data())
		}
	})
	site.PUT("/settings", func(c *gin.Context) {
		var in struct {
			Tagline     string     `json:"tagline" binding:"max=160"`
			Description string     `json:"description" binding:"max=1000"`
			Email       string     `json:"email" binding:"omitempty,email"`
			Phone       string     `json:"phone" binding:"max=30"`
			Timezone    string     `json:"timezone" binding:"max=60"`
			Language    string     `json:"language" binding:"omitempty,oneof=id en"`
			Color       string     `json:"color" binding:"omitempty,hexcolor"`
			Logo        string     `json:"logo" binding:"max=200000"`
			FooterText  string     `json:"footer_text" binding:"max=120"`
			Address     string     `json:"address" binding:"max=300"`
			Keywords    string     `json:"keywords" binding:"max=300"`
			Instagram   string     `json:"instagram" binding:"omitempty,url,startswith=https://"`
			Facebook    string     `json:"facebook" binding:"omitempty,url,startswith=https://"`
			Youtube     string     `json:"youtube" binding:"omitempty,url,startswith=https://"`
			Secondary   string     `json:"secondary" binding:"omitempty,hexcolor"`
			Favicon     string     `json:"favicon" binding:"max=50000"`
			Font        string     `json:"font" binding:"omitempty,oneof=sans serif mono"`
			Layout      string     `json:"layout" binding:"omitempty,oneof=narrow wide"`
			HeaderAlign string     `json:"header_align" binding:"omitempty,oneof=left center"`
			Home        string     `json:"home" binding:"max=100"`
			Header      []menuItem `json:"header" binding:"max=20,dive"`
			Footer      []menuItem `json:"footer" binding:"max=20,dive"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "invalid settings")
			return
		}
		if in.Logo != "" && !logoData.MatchString(in.Logo) {
			fail(c, 400, "logo must be a PNG, JPEG or WebP image")
			return
		}
		if in.Favicon != "" && !logoData.MatchString(in.Favicon) {
			fail(c, 400, "invalid favicon")
			return
		}
		for _, m := range append(slices.Clone(in.Header), in.Footer...) {
			internal := strings.HasPrefix(m.URL, "/") && !strings.HasPrefix(m.URL, "//")
			if !internal && !strings.HasPrefix(m.URL, "https://") {
				fail(c, 400, "menu URL must start with / or https://")
				return
			}
		}
		_, err := db.Collection("website_settings").Doc(c.Param("id")).Set(c, map[string]any{
			"website_id": c.Param("id"), "client_id": c.GetString("client_id"), "tagline": in.Tagline,
			"description": in.Description, "email": in.Email, "phone": in.Phone, "timezone": in.Timezone,
			"language": in.Language, "color": in.Color, "logo": in.Logo, "footer_text": in.FooterText, "secondary": in.Secondary, "address": in.Address, "keywords": in.Keywords,
			"instagram": in.Instagram, "facebook": in.Facebook, "youtube": in.Youtube, "favicon": in.Favicon,
			"font": in.Font, "layout": in.Layout, "header_align": in.HeaderAlign, "home": in.Home, "header": in.Header, "footer": in.Footer,
			"updated_at": time.Now(), "updated_by": c.MustGet("user").(tenant.User).UID})
		if err != nil {
			serverError(c, err)
			return
		}
		ok(c, nil)
	})
}
