package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"cloud.google.com/go/firestore"
	"cloud.google.com/go/storage"
	firebase "firebase.google.com/go/v4"
	"github.com/gin-gonic/gin"
)

const maxUpload = 5 << 20

// bucket is nil in local development: files then go to ./uploads.
var bucket *storage.BucketHandle

var allowedTypes = map[string]string{"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
	"image/gif": ".gif", "application/pdf": ".pdf", "video/mp4": ".mp4"}

func initStore(ctx context.Context, app *firebase.App) {
	name := os.Getenv("FIREBASE_STORAGE_BUCKET")
	if name == "" {
		log.Println("FIREBASE_STORAGE_BUCKET empty: using local ./uploads (development only)")
		return
	}
	s, err := app.Storage(ctx)
	if err != nil {
		log.Fatal(err)
	}
	if bucket, err = s.Bucket(name); err != nil {
		log.Fatal(err)
	}
}

func saveFile(ctx context.Context, key, kind string, data []byte) error {
	if bucket == nil {
		p := filepath.Join("uploads", filepath.FromSlash(key))
		if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
			return err
		}
		return os.WriteFile(p, data, 0o600)
	}
	w := bucket.Object(key).NewWriter(ctx)
	w.ContentType = kind
	if _, err := io.Copy(w, bytes.NewReader(data)); err != nil {
		w.Close()
		return err
	}
	return w.Close()
}

func openFile(ctx context.Context, key string) (io.ReadCloser, error) {
	if bucket == nil {
		return os.Open(filepath.Join("uploads", filepath.FromSlash(key)))
	}
	return bucket.Object(key).NewReader(ctx)
}

func publicMedia(r *gin.Engine, db *firestore.Client) {
	r.GET("/api/v1/public/media/:mid", func(c *gin.Context) {
		d, err := db.Collection("media").Doc(c.Param("mid")).Get(c)
		if err != nil {
			fail(c, 404, "not found")
			return
		}
		f, err := openFile(c, str(d.Data(), "object"))
		if err != nil {
			fail(c, 404, "not found")
			return
		}
		defer f.Close()
		size, _ := d.Data()["size"].(int64)
		c.DataFromReader(200, size, str(d.Data(), "type"), f, map[string]string{"X-Content-Type-Options": "nosniff"})
	})
}

// mediaRoutes run behind the website ownership check.
func mediaRoutes(site *gin.RouterGroup, db *firestore.Client) {
	media := db.Collection("media")
	own := func(c *gin.Context) *firestore.DocumentSnapshot {
		d, err := media.Doc(c.Param("item")).Get(c)
		if err != nil || str(d.Data(), "website_id") != c.Param("id") {
			fail(c, 404, "not found")
			return nil
		}
		return d
	}
	site.GET("/media", func(c *gin.Context) {
		rows(c, media.Where("website_id", "==", c.Param("id")).OrderBy(firestore.DocumentID, firestore.Asc).Limit(200))
	})
	site.POST("/media", func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxUpload+4096)
		h, err := c.FormFile("file")
		if err != nil || h.Size > maxUpload {
			fail(c, 400, "file required, maximum 5 MB")
			return
		}
		f, err := h.Open()
		if err != nil {
			serverError(c, err)
			return
		}
		defer f.Close()
		data, err := io.ReadAll(f)
		if err != nil {
			serverError(c, err)
			return
		}
		// The type comes from the file content, not from its name.
		kind := http.DetectContentType(data)
		ext, allowed := allowedTypes[kind]
		if !allowed {
			fail(c, 400, "only JPG, PNG, WebP, GIF, PDF or MP4")
			return
		}
		over, err := overQuota(c, db, c.GetString("client_id"), int64(len(data)))
		if err != nil {
			serverError(c, err)
			return
		}
		if over {
			fail(c, 409, "storage limit reached")
			return
		}
		now := time.Now()
		id := fmt.Sprintf("%013d%s", 9999999999999-now.UnixMilli(), media.NewDoc().ID)
		key := "clients/" + c.GetString("client_id") + "/websites/" + c.Param("id") + "/" + id + ext
		if err := saveFile(c, key, kind, data); err != nil {
			serverError(c, err)
			return
		}
		if _, err := media.Doc(id).Create(c, map[string]any{"website_id": c.Param("id"), "client_id": c.GetString("client_id"),
			"name": filepath.Base(h.Filename), "type": kind, "size": int64(len(data)), "object": key, "created_at": now}); err != nil {
			serverError(c, err)
			return
		}
		c.Set("log_title", filepath.Base(h.Filename))
		logContent(c, db, "media.upload")
		ok(c, gin.H{"id": id})
	})
	site.PUT("/media/:item", func(c *gin.Context) {
		var in struct {
			Name   string `json:"name" binding:"required,max=160"`
			Folder string `json:"folder" binding:"max=40"`
		}
		if c.ShouldBindJSON(&in) != nil {
			fail(c, 400, "name required")
		} else if d := own(c); d != nil {
			if _, err := d.Ref.Update(c, []firestore.Update{{Path: "name", Value: in.Name}, {Path: "folder", Value: in.Folder}}); err != nil {
				serverError(c, err)
				return
			}
			ok(c, nil)
		}
	})
	site.DELETE("/media/:item", func(c *gin.Context) {
		d := own(c)
		if d == nil {
			return
		}
		var err error
		if key := str(d.Data(), "object"); bucket == nil {
			err = os.Remove(filepath.Join("uploads", filepath.FromSlash(key)))
		} else {
			err = bucket.Object(key).Delete(c)
		}
		if err != nil {
			log.Println(err)
		}
		if _, err := d.Ref.Delete(c); err != nil {
			serverError(c, err)
			return
		}
		c.Set("log_title", str(d.Data(), "name"))
		logContent(c, db, "media.delete")
		ok(c, nil)
	})
}
