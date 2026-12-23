// Package presence tracks who sent a heartbeat recently (in memory, one server instance).
package presence

import (
	"sync"
	"time"
)

// TTL is long enough for background tabs, whose timers browsers slow to once a minute.
const TTL = 90 * time.Second

type Entry struct {
	Email  string `json:"email"`
	Client string `json:"client"`
	seen   time.Time
}

type Tracker struct {
	mu    sync.Mutex
	users map[string]Entry
}

func New() *Tracker { return &Tracker{users: map[string]Entry{}} }

// Refresh updates a known user and reports false if the user still has to be added.
func (t *Tracker) Refresh(uid string, now time.Time) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	e, found := t.users[uid]
	if found {
		e.seen = now
		t.users[uid] = e
	}
	return found
}

func (t *Tracker) Add(uid string, e Entry, now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	e.seen = now
	t.users[uid] = e
}

func (t *Tracker) Remove(uid string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.users, uid)
}

// Online drops expired entries and returns the rest.
func (t *Tracker) Online(now time.Time) []Entry {
	t.mu.Lock()
	defer t.mu.Unlock()
	out := []Entry{}
	for uid, e := range t.users {
		if now.Sub(e.seen) > TTL {
			delete(t.users, uid)
			continue
		}
		out = append(out, e)
	}
	return out
}
