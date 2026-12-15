package storage

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"mqttgo/backend/mqtt"
)

func TestDBStorageEmptyAndRoundTrip(t *testing.T) {
	tmpDir := t.TempDir()
	dbPath := filepath.Join(tmpDir, "messages.db")

	db, err := newDBStorageAtPath(dbPath)
	if err != nil {
		t.Fatalf("newDBStorageAtPath failed: %v", err)
	}
	defer db.Close()

	msgs, err := db.GetMessages("conn-1", 50, 0)
	if err != nil {
		t.Fatalf("GetMessages failed: %v", err)
	}
	if msgs == nil || len(msgs) != 0 {
		t.Fatalf("expected non-nil empty slice, got %#v", msgs)
	}

	start, end, err := db.GetTimeRange("conn-1")
	if err != nil {
		t.Fatalf("GetTimeRange failed: %v", err)
	}
	if !start.IsZero() || !end.IsZero() {
		t.Fatalf("expected zero times on empty DB, got %v .. %v", start, end)
	}

	now := time.Now().UTC().Truncate(time.Millisecond)
	err = db.SaveMessage("conn-1", &mqtt.Message{
		ID:        "msg-1",
		Topic:     "test/topic",
		Payload:   []byte("hello"),
		QoS:       1,
		Retain:    true,
		Timestamp: now,
		Direction: "incoming",
	})
	if err != nil {
		t.Fatalf("SaveMessage failed: %v", err)
	}

	msgs, err = db.GetMessages("conn-1", 50, 0)
	if err != nil || len(msgs) != 1 || msgs[0].ID != "msg-1" {
		t.Fatalf("unexpected GetMessages result: %#v, err=%v", msgs, err)
	}
}

func TestStorageAtomicWritePermissions(t *testing.T) {
	tmpDir := t.TempDir()
	s := &Storage{filePath: filepath.Join(tmpDir, "connections.json")}
	if err := s.SaveConnections([]mqtt.ConnectionConfig{{ID: "c1", Name: "Test"}}); err != nil {
		t.Fatalf("SaveConnections failed: %v", err)
	}
	info, err := os.Stat(s.filePath)
	if err != nil {
		t.Fatalf("Stat failed: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0600 {
		t.Fatalf("expected 0600 permissions, got %o", perm)
	}
}
