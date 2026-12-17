package updater

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCheckLatestUpdateAvailable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"tag_name": "v1.2.0",
			"html_url": "https://github.com/Eklavya-MachineWise/mqttgo/releases/tag/v1.2.0",
			"body": "Release notes",
			"published_at": "2026-12-16T00:00:00Z"
		}`))
	}))
	defer srv.Close()

	info, err := CheckLatest(context.Background(), srv.URL, "1.1.0")
	if err != nil {
		t.Fatalf("CheckLatest error: %v", err)
	}
	if !info.UpdateAvailable {
		t.Fatalf("expected UpdateAvailable=true, got false")
	}
	if info.LatestVersion != "1.2.0" {
		t.Fatalf("LatestVersion = %q, want 1.2.0", info.LatestVersion)
	}
}

func TestCheckLatestUpToDate(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name": "v1.1.0", "html_url": "https://example.com"}`))
	}))
	defer srv.Close()

	info, err := CheckLatest(context.Background(), srv.URL, "1.1.0")
	if err != nil {
		t.Fatalf("CheckLatest error: %v", err)
	}
	if info.UpdateAvailable {
		t.Fatalf("expected UpdateAvailable=false, got true")
	}
}
