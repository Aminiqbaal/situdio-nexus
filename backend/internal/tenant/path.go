package tenant

import (
	"regexp"
	"strings"
)

var word = regexp.MustCompile(`[A-Za-z0-9]+`)

// SitePath turns "Pagar Nusa Gresik" into "PagarNusaGresik". "" means unusable or reserved.
func SitePath(name string) string {
	var b strings.Builder
	for _, w := range word.FindAllString(name, -1) {
		b.WriteString(strings.ToUpper(w[:1]) + w[1:])
	}
	p := b.String()
	switch strings.ToLower(p) {
	case "login", "register", "admin", "client", "api", "assets":
		return ""
	}
	return p
}
