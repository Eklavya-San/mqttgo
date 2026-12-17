package storage

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"mqttgo/backend/mqtt"
)

func TestEncryptedFileSecretStoreRoundTrip(t *testing.T) {
	tmpDir := t.TempDir()
	storePath := filepath.Join(tmpDir, "secrets.enc")
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 1)
	}

	store, err := NewEncryptedFileSecretStore(storePath, key)
	if err != nil {
		t.Fatalf("NewEncryptedFileSecretStore failed: %v", err)
	}

	if err := store.Set("conn-1", "s3cr3t!"); err != nil {
		t.Fatalf("Set failed: %v", err)
	}

	got, err := store.Get("conn-1")
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if got != "s3cr3t!" {
		t.Fatalf("expected %q, got %q", "s3cr3t!", got)
	}

	// Reload from disk to verify persistence and file permissions.
	store2, err := NewEncryptedFileSecretStore(storePath, key)
	if err != nil {
		t.Fatalf("reload failed: %v", err)
	}
	got2, err := store2.Get("conn-1")
	if err != nil || got2 != "s3cr3t!" {
		t.Fatalf("expected %q after reload, got %q (err=%v)", "s3cr3t!", got2, err)
	}

	info, err := os.Stat(storePath)
	if err != nil {
		t.Fatalf("Stat failed: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0600 {
		t.Fatalf("expected 0600 permissions, got %o", perm)
	}

	if err := store2.Delete("conn-1"); err != nil {
		t.Fatalf("Delete failed: %v", err)
	}
	got3, err := store2.Get("conn-1")
	if err != nil {
		t.Fatalf("Get after Delete failed: %v", err)
	}
	if got3 != "" {
		t.Fatalf("expected empty secret after Delete, got %q", got3)
	}
}

func TestStorageStripsAndMigratesPasswords(t *testing.T) {
	tmpDir := t.TempDir()
	connPath := filepath.Join(tmpDir, "connections.json")
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(0xA5)
	}
	secrets, err := NewEncryptedFileSecretStore(filepath.Join(tmpDir, "secrets.enc"), key)
	if err != nil {
		t.Fatalf("NewEncryptedFileSecretStore failed: %v", err)
	}

	// Simulate legacy plaintext connections.json on disk.
	legacy := []mqtt.ConnectionConfig{
		{ID: "legacy-1", Name: "Legacy", Host: "broker.example", Port: 1883, Password: "legacy-password"},
	}
	raw, err := json.MarshalIndent(legacy, "", "  ")
	if err != nil {
		t.Fatalf("MarshalIndent failed: %v", err)
	}
	if err := os.WriteFile(connPath, raw, 0600); err != nil {
		t.Fatalf("WriteFile failed: %v", err)
	}

	s := NewStorageWithSecrets(connPath, secrets)
	loaded, err := s.LoadConnections()
	if err != nil {
		t.Fatalf("LoadConnections failed: %v", err)
	}
	if len(loaded) != 1 || loaded[0].Password != "legacy-password" {
		t.Fatalf("expected hydrated password %q, got %#v", "legacy-password", loaded)
	}

	// Verify connections.json on disk no longer contains plaintext password.
	diskBytes, err := os.ReadFile(connPath)
	if err != nil {
		t.Fatalf("ReadFile failed: %v", err)
	}
	var onDisk []mqtt.ConnectionConfig
	if err := json.Unmarshal(diskBytes, &onDisk); err != nil {
		t.Fatalf("Unmarshal failed: %v", err)
	}
	if onDisk[0].Password != "" {
		t.Fatalf("expected empty password in connections.json after migration, got %q", onDisk[0].Password)
	}

	// Verify SaveConnections also strips password from JSON while retaining it in SecretStore.
	loaded[0].Password = "rotated-password"
	if err := s.SaveConnections(loaded); err != nil {
		t.Fatalf("SaveConnections failed: %v", err)
	}
	loaded2, err := s.LoadConnections()
	if err != nil || loaded2[0].Password != "rotated-password" {
		t.Fatalf("expected %q after SaveConnections, got %#v (err=%v)", "rotated-password", loaded2, err)
	}
}
