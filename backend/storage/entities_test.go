package storage

import (
	"path/filepath"
	"testing"
	"time"
)

func TestSQLiteMigrationsAndEntityCRUD(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "messages.db")
	db, err := newDBStorageAtPath(dbPath)
	if err != nil {
		t.Fatalf("newDBStorageAtPath failed: %v", err)
	}
	defer db.Close()

	// Verify all expected tables exist.
	tables := []string{"schema_migrations", "messages", "collections", "saved_wills", "scripts", "settings", "topic_nodes"}
	for _, tbl := range tables {
		var name string
		err := db.db.QueryRow("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", tbl).Scan(&name)
		if err != nil || name != tbl {
			t.Fatalf("expected table %q, got %q (err=%v)", tbl, name, err)
		}
	}

	// Collections CRUD
	if err := db.SaveCollection(Collection{ID: "col-1", Name: "Production", ParentID: "", OrderIndex: 1}); err != nil {
		t.Fatalf("SaveCollection failed: %v", err)
	}
	cols, err := db.GetCollections()
	if err != nil || len(cols) != 1 || cols[0].Name != "Production" {
		t.Fatalf("unexpected GetCollections: %#v (err=%v)", cols, err)
	}
	if err := db.DeleteCollection("col-1"); err != nil {
		t.Fatalf("DeleteCollection failed: %v", err)
	}

	// SavedWills CRUD
	if err := db.SaveWill(SavedWill{ID: "will-1", ConnectionID: "conn-1", Topic: "status/lwt", Payload: "offline", QoS: 1, Retain: true}); err != nil {
		t.Fatalf("SaveWill failed: %v", err)
	}
	wills, err := db.GetWills()
	if err != nil || len(wills) != 1 || wills[0].Topic != "status/lwt" || !wills[0].Retain {
		t.Fatalf("unexpected GetWills: %#v (err=%v)", wills, err)
	}
	if err := db.DeleteWill("will-1"); err != nil {
		t.Fatalf("DeleteWill failed: %v", err)
	}

	// Scripts CRUD
	if err := db.SaveScript(Script{ID: "scr-1", Name: "Upper", Type: "javascript", Code: "return payload.toUpperCase()"}); err != nil {
		t.Fatalf("SaveScript failed: %v", err)
	}
	scripts, err := db.GetScripts()
	if err != nil || len(scripts) != 1 || scripts[0].Name != "Upper" {
		t.Fatalf("unexpected GetScripts: %#v (err=%v)", scripts, err)
	}
	if err := db.DeleteScript("scr-1"); err != nil {
		t.Fatalf("DeleteScript failed: %v", err)
	}

	// Settings CRUD
	if err := db.SetSetting("theme", "oled"); err != nil {
		t.Fatalf("SetSetting failed: %v", err)
	}
	val, err := db.GetSetting("theme")
	if err != nil || val != "oled" {
		t.Fatalf("expected setting %q, got %q (err=%v)", "oled", val, err)
	}
	all, err := db.GetAllSettings()
	if err != nil || all["theme"] != "oled" {
		t.Fatalf("unexpected GetAllSettings: %#v (err=%v)", all, err)
	}

	// TopicNodes CRUD
	now := time.Now().UTC().Truncate(time.Second)
	if err := db.UpsertTopicNode(TopicNode{ID: "tn-1", ConnectionID: "conn-1", Topic: "sensors/temp", ParentID: "", MessageCount: 3, LastUpdatedAt: now}); err != nil {
		t.Fatalf("UpsertTopicNode failed: %v", err)
	}
	nodes, err := db.GetTopicNodes("conn-1")
	if err != nil || len(nodes) != 1 || nodes[0].MessageCount != 3 {
		t.Fatalf("unexpected GetTopicNodes: %#v (err=%v)", nodes, err)
	}
	if err := db.ClearTopicNodes("conn-1"); err != nil {
		t.Fatalf("ClearTopicNodes failed: %v", err)
	}
}
