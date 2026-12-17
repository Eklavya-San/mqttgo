package menu

import (
	"context"
	"testing"
)

func TestBuildAppMenuStructure(t *testing.T) {
	m := BuildAppMenu(func() context.Context { return context.Background() })
	if m == nil {
		t.Fatal("BuildAppMenu returned nil")
	}
	labels := make(map[string]bool)
	for _, item := range m.Items {
		labels[item.Label] = true
	}
	for _, want := range []string{"File", "Edit", "View", "Window", "Help"} {
		if !labels[want] {
			t.Errorf("missing top-level menu %q", want)
		}
	}
}
