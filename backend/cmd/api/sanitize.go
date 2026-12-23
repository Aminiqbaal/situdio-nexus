package main

import (
	"regexp"

	"github.com/microcosm-cc/bluemonday"
)

// htmlPolicy removes scripts, event handlers and unsafe URLs from editor content.
var htmlPolicy = func() *bluemonday.Policy {
	p := bluemonday.UGCPolicy()
	p.AllowAttrs("class").Matching(regexp.MustCompile(`^a[lcrj]$`)).Globally()
	return p
}()
