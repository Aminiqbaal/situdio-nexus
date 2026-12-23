package tenant

import "testing"

func TestCanAccess(t *testing.T) {
	a := User{Role: "client", ClientID: "A", Status: "active"}
	cases := []struct {
		name  string
		u     User
		owner string
		want  bool
	}{
		{"own data", a, "A", true},
		{"other tenant", a, "B", false},
		{"unowned", a, "", false},
		{"no client id", User{Role: "client", Status: "active"}, "", false},
		{"disabled admin", User{Role: "admin", Status: "inactive"}, "A", false},
		{"admin", User{Role: "admin", Status: "active"}, "B", true},
		{"unknown role", User{Role: "x", ClientID: "A", Status: "active"}, "A", false},
	}
	for _, c := range cases {
		if got := CanAccess(c.u, c.owner); got != c.want {
			t.Errorf("%s: got %v", c.name, got)
		}
	}
}

func TestDomain(t *testing.T) {
	for in, want := range map[string]bool{"Toko.co.id": true, "a/b.com": false, "localhost": false, "-a.com": false, "": false} {
		if _, got := Domain(in); got != want {
			t.Errorf("%q: got %v", in, got)
		}
	}
}

func TestCanManage(t *testing.T) {
	if CanManage(User{Role: "client", Permission: "editor", Status: "active"}) || !CanManage(User{Role: "client", Status: "active"}) {
		t.Fatal("editor permission not enforced")
	}
}
