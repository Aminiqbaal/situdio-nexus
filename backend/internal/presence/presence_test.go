package presence

import (
	"testing"
	"time"
)

func TestOnline(t *testing.T) {
	p, now := New(), time.Now()
	if p.Refresh("a", now) {
		t.Fatal("unknown user refreshed")
	}
	p.Add("a", Entry{}, now)
	p.Add("b", Entry{}, now)
	p.Refresh("a", now.Add(TTL))
	if got := len(p.Online(now.Add(TTL + time.Second))); got != 1 {
		t.Fatalf("want 1 online, got %d", got)
	}
	p.Remove("a")
	if len(p.Online(now.Add(TTL))) != 0 {
		t.Fatal("removed user still online")
	}
}
