package tenant

import "testing"

func TestSitePath(t *testing.T) {
	for in, want := range map[string]string{"Pagar Nusa Gresik": "PagarNusaGresik", "toko-a/..": "TokoA", "Admin": "", "!!": ""} {
		if got := SitePath(in); got != want {
			t.Errorf("%q: got %q", in, got)
		}
	}
}
