package main

import (
	"cloud.google.com/go/firestore"
	"cloud.google.com/go/firestore/apiv1/firestorepb"
	"github.com/gin-gonic/gin"
)

// unlink removes references to a category or tag before it is deleted.
func unlink(c *gin.Context, db *firestore.Client, kind, id string) error {
	apply := func(q firestore.Query, u firestore.Update) error {
		docs, err := q.Documents(c).GetAll()
		if err != nil {
			return err
		}
		for _, d := range docs {
			if _, err := d.Ref.Update(c, []firestore.Update{u}); err != nil {
				return err
			}
		}
		return nil
	}
	switch kind {
	case "categories":
		if err := apply(db.Collection("articles").Where("category_id", "==", id), firestore.Update{Path: "category_id", Value: ""}); err != nil {
			return err
		}
		return apply(db.Collection("categories").Where("parent_id", "==", id), firestore.Update{Path: "parent_id", Value: ""})
	case "tags":
		return apply(db.Collection("articles").Where("tag_ids", "array-contains", id), firestore.Update{Path: "tag_ids", Value: firestore.ArrayRemove(id)})
	}
	return nil
}

// overQuota reports whether an upload would exceed the client's storage limit (0 = unlimited).
func overQuota(c *gin.Context, db *firestore.Client, clientID string, size int64) (bool, error) {
	cl, err := db.Collection("clients").Doc(clientID).Get(c)
	if err != nil {
		return false, err
	}
	quota, _ := cl.Data()["quota_mb"].(int64)
	if quota <= 0 {
		return false, nil
	}
	mediaQuery := db.Collection("media").Where("client_id", "==", clientID)
	res, err := mediaQuery.NewAggregationQuery().WithSum("size", "s").Get(c)
	if err != nil {
		return false, err
	}
	used := res["s"].(*firestorepb.Value).GetIntegerValue()
	return used+size > quota<<20, nil
}
