// Package limit is a small in-memory fixed-window rate limiter (per server instance).
package limit

import (
	"sync"
	"time"
)

type Limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	reset  time.Time
	hits   map[string]int
}

func New(max int, window time.Duration) *Limiter { return &Limiter{max: max, window: window} }

func (l *Limiter) Allow(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !now.Before(l.reset) {
		l.hits, l.reset = map[string]int{}, now.Add(l.window)
	}
	l.hits[key]++
	return l.hits[key] <= l.max
}
