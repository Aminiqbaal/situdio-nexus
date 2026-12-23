package limit

import (
	"testing"
	"time"
)

func TestAllow(t *testing.T) {
	l, now := New(2, time.Minute), time.Now()
	if !l.Allow("a", now) || !l.Allow("a", now) || l.Allow("a", now) || !l.Allow("b", now) {
		t.Fatal("limit not applied per key")
	}
	if !l.Allow("a", now.Add(time.Minute)) {
		t.Fatal("window did not reset")
	}
}
