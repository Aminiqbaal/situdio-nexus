// Package tenant holds the access rules. It has no dependencies so it is easy to test.
package tenant

import (
	"regexp"
	"strings"
)

type User struct {
	UID, Role, ClientID, Status, Permission string
}

func IsAdmin(u User) bool { return u.Status == "active" && u.Role == "admin" }

// CanAccess: owner is the client_id stored on the resource, never one sent by the browser.
func CanAccess(u User, owner string) bool {
	if IsAdmin(u) {
		return true
	}
	return u.Status == "active" && u.Role == "client" && u.ClientID != "" && u.ClientID == owner
}

var domainRe = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$`)

// Domain normalizes a host name and reports whether it is valid.
func Domain(s string) (string, bool) {
	s = strings.ToLower(strings.TrimSpace(s))
	return s, len(s) <= 253 && domainRe.MatchString(s)
}

// CanManage is false for editor accounts, which may only work on content.
func CanManage(u User) bool { return IsAdmin(u) || u.Permission != "editor" }
