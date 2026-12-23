package tenant

import "testing"

func TestSlug(t *testing.T) {
	for in, want := range map[string]string{"Halo Dunia!": "halo-dunia", " A/../B ": "a-b", "???": ""} {
		if got := Slug(in); got != want {
			t.Errorf("%q: got %q", in, got)
		}
	}
}
