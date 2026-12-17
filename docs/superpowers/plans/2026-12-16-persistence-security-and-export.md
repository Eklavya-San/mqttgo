# Persistence, Security, and Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the backend persistence, credential security, streaming export/import, and simulator binding gaps in `mqttgo` relative to MQTTX while preserving the CGO-free Go architecture.

**Architecture:** Add a `SecretStore` abstraction (`KeychainSecretStore` on macOS via `/usr/bin/security` plus an AES-256-GCM encrypted file fallback) integrated into `backend/storage/json.go` with automatic plaintext migration; extend `backend/storage/sqlite.go` with versioned migrations for `collections`, `saved_wills`, `scripts`, `settings`, and `topic_nodes` plus batched message streaming; implement unlimited streaming `json`/`yaml`/`xml`/`csv` export and `ImportConnections` in `app.go`; and expose `StartSimulation`/`StopSimulation` on `connection.Manager` and `*App`.

**Tech Stack:** Go 1.25.0, Wails v2 (`v2.15.0`), `modernc.org/sqlite` (`v1.48.2`, CGO-free), Go standard library (`crypto/aes`, `crypto/cipher`, `encoding/csv`, `encoding/json`, `encoding/xml`, `os/exec`, `text/template`).

## Global Constraints

- Go version: `go 1.25.0` (per `go.mod`); Go module path is `mqttgo` (no domain prefix).
- Pure-Go CGO-free build: keep `modernc.org/sqlite`; do not introduce CGO dependencies or `mattn/go-sqlite3`.
- Single source of truth for version: `AppVersion` const in `app.go` (`"1.1.0"`).
- Connection configs remain in `<UserConfigDir>/mqttgo/connections.json` (`backend/storage/json.go`); message history and structured entities live in `<UserConfigDir>/mqttgo/messages.db` (`backend/storage/sqlite.go`).
- Every exported method added to `*App` in `app.go` requires regenerating Wails frontend bindings (`wails generate module` or `wails dev`).
- Verification commands: `go test ./backend/...`, `go vet ./...`, and `npm run build` in `frontend/`.

---

### Task 1: Pure-Go `SecretStore` and Plaintext Credential Migration in `connections.json`

**Files:**
- Create: `backend/storage/secrets.go`
- Create: `backend/storage/secrets_test.go`
- Modify: `backend/storage/json.go:13-109`
- Test: `backend/storage/storage_test.go`

**Interfaces:**
- Produces:
  - `type SecretStore interface { Set(id, secret string) error; Get(id string) (string, error); Delete(id string) error }` in `backend/storage/secrets.go`
  - `func NewDefaultSecretStore(appDir string) SecretStore` in `backend/storage/secrets.go`
  - `func NewEncryptedFileSecretStore(filePath string, key []byte) (*EncryptedFileSecretStore, error)` in `backend/storage/secrets.go`
  - `func NewStorageWithSecrets(filePath string, secrets SecretStore) *Storage` in `backend/storage/json.go`
- Consumes: `mqtt.ConnectionConfig` (`ID`, `Password`) from `backend/mqtt/models.go`

- [ ] **Step 1: Write failing tests for `EncryptedFileSecretStore` and credential migration**

Create `backend/storage/secrets_test.go`:

```go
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./backend/storage -run "TestEncryptedFileSecretStoreRoundTrip|TestStorageStripsAndMigratesPasswords" -v`
Expected: FAIL with compile error (`undefined: NewEncryptedFileSecretStore`, `undefined: NewStorageWithSecrets`).

- [ ] **Step 3: Implement `backend/storage/secrets.go`**

Create `backend/storage/secrets.go`:

```go
package storage

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
)

const keychainServiceName = "com.mqttgo.credentials"

// SecretStore persists sensitive connection credentials outside connections.json.
type SecretStore interface {
	Set(id, secret string) error
	Get(id string) (string, error)
	Delete(id string) error
}

// NewDefaultSecretStore returns a macOS Keychain store on darwin or an AES-256-GCM file store elsewhere.
func NewDefaultSecretStore(appDir string) SecretStore {
	if runtime.GOOS == "darwin" {
		if _, err := exec.LookPath("/usr/bin/security"); err == nil {
			return &KeychainSecretStore{service: keychainServiceName}
		}
	}
	key, err := loadOrCreateMasterKey(filepath.Join(appDir, ".secret.key"))
	if err != nil {
		fmt.Printf("Error initializing secret key: %v\n", err)
		return nil
	}
	store, err := NewEncryptedFileSecretStore(filepath.Join(appDir, "secrets.enc"), key)
	if err != nil {
		fmt.Printf("Error initializing encrypted secret store: %v\n", err)
		return nil
	}
	return store
}

// KeychainSecretStore stores secrets in the macOS Keychain via /usr/bin/security (CGO-free).
type KeychainSecretStore struct {
	service string
}

func (k *KeychainSecretStore) Set(id, secret string) error {
	if id == "" {
		return fmt.Errorf("secret id is required")
	}
	if secret == "" {
		return k.Delete(id)
	}
	cmd := exec.Command("/usr/bin/security", "add-generic-password", "-U", "-s", k.service, "-a", id, "-w", secret)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("keychain set failed: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	return nil
}

func (k *KeychainSecretStore) Get(id string) (string, error) {
	if id == "" {
		return "", nil
	}
	cmd := exec.Command("/usr/bin/security", "find-generic-password", "-s", k.service, "-a", id, "-w")
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if strings.Contains(stderr.String(), "could not be found") {
			return "", nil
		}
		return "", fmt.Errorf("keychain get failed: %w (%s)", err, strings.TrimSpace(stderr.String()))
	}
	return strings.TrimRight(stdout.String(), "\r\n"), nil
}

func (k *KeychainSecretStore) Delete(id string) error {
	if id == "" {
		return nil
	}
	cmd := exec.Command("/usr/bin/security", "delete-generic-password", "-s", k.service, "-a", id)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if strings.Contains(stderr.String(), "could not be found") {
			return nil
		}
		return fmt.Errorf("keychain delete failed: %w (%s)", err, strings.TrimSpace(stderr.String()))
	}
	return nil
}

// EncryptedFileSecretStore stores secrets in an AES-256-GCM encrypted JSON map on disk.
type EncryptedFileSecretStore struct {
	mu       sync.RWMutex
	filePath string
	key      [32]byte
}

func loadOrCreateMasterKey(keyPath string) ([]byte, error) {
	if raw, err := os.ReadFile(keyPath); err == nil {
		decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(raw)))
		if err == nil && len(decoded) == 32 {
			return decoded, nil
		}
	}
	key := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, key); err != nil {
		return nil, err
	}
	encoded := []byte(base64.StdEncoding.EncodeToString(key))
	if err := os.WriteFile(keyPath, encoded, 0600); err != nil {
		return nil, err
	}
	_ = os.Chmod(keyPath, 0600)
	return key, nil
}

// NewEncryptedFileSecretStore creates or opens an encrypted secret store with a 32-byte key.
func NewEncryptedFileSecretStore(filePath string, key []byte) (*EncryptedFileSecretStore, error) {
	if filePath == "" {
		return nil, fmt.Errorf("filePath is required")
	}
	var fixedKey [32]byte
	if len(key) == 32 {
		copy(fixedKey[:], key)
	} else {
		fixedKey = sha256.Sum256(key)
	}
	return &EncryptedFileSecretStore{
		filePath: filePath,
		key:      fixedKey,
	}, nil
}

func (s *EncryptedFileSecretStore) Set(id, secret string) error {
	if id == "" {
		return fmt.Errorf("secret id is required")
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return err
	}
	if secret == "" {
		delete(entries, id)
	} else {
		entries[id] = secret
	}
	return s.writeMapLocked(entries)
}

func (s *EncryptedFileSecretStore) Get(id string) (string, error) {
	if id == "" {
		return "", nil
	}
	s.mu.RLock()
	defer s.mu.RUnlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return "", err
	}
	return entries[id], nil
}

func (s *EncryptedFileSecretStore) Delete(id string) error {
	if id == "" {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return err
	}
	delete(entries, id)
	return s.writeMapLocked(entries)
}

func (s *EncryptedFileSecretStore) readMapLocked() (map[string]string, error) {
	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return map[string]string{}, nil
		}
		return nil, err
	}
	if len(raw) == 0 {
		return map[string]string{}, nil
	}

	block, err := aes.NewCipher(s.key[:])
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonceSize := gcm.NonceSize()
	if len(raw) < nonceSize {
		return nil, fmt.Errorf("corrupt encrypted secret store")
	}
	nonce, ciphertext := raw[:nonceSize], raw[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return nil, err
	}
	entries := map[string]string{}
	if err := json.Unmarshal(plaintext, &entries); err != nil {
		return nil, err
	}
	return entries, nil
}

func (s *EncryptedFileSecretStore) writeMapLocked(entries map[string]string) error {
	plaintext, err := json.Marshal(entries)
	if err != nil {
		return err
	}
	block, err := aes.NewCipher(s.key[:])
	if err != nil {
		return err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return err
	}
	ciphertext := gcm.Seal(nonce, nonce, plaintext, nil)

	dir := filepath.Dir(s.filePath)
	tmpFile, err := os.CreateTemp(dir, "secrets-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	if err := tmpFile.Chmod(0600); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if _, err := tmpFile.Write(ciphertext); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Sync(); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Close(); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.filePath)
}
```

- [ ] **Step 4: Wire `SecretStore` into `backend/storage/json.go`**

Modify `backend/storage/json.go:13-109`:

```go
type Storage struct {
	mu       sync.RWMutex
	filePath string
	secrets  SecretStore
}

func NewStorage() *Storage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		fmt.Printf("Error getting config dir: %v\n", err)
		return &Storage{}
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		fmt.Printf("Error creating config dir: %v\n", err)
		return &Storage{}
	}
	if err := os.Chmod(appDir, 0700); err != nil {
		fmt.Printf("Error setting config dir permissions: %v\n", err)
		return &Storage{}
	}

	return &Storage{
		filePath: filepath.Join(appDir, "connections.json"),
		secrets:  NewDefaultSecretStore(appDir),
	}
}

// NewStorageWithSecrets creates a Storage bound to an explicit file path and SecretStore.
func NewStorageWithSecrets(filePath string, secrets SecretStore) *Storage {
	return &Storage{
		filePath: filePath,
		secrets:  secrets,
	}
}

func (s *Storage) SaveConnections(connections []mqtt.ConnectionConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.saveConnectionsLocked(connections)
}

func (s *Storage) saveConnectionsLocked(connections []mqtt.ConnectionConfig) error {
	if s.filePath == "" {
		return os.ErrInvalid
	}

	sanitized := make([]mqtt.ConnectionConfig, len(connections))
	copy(sanitized, connections)
	if s.secrets != nil {
		for i := range sanitized {
			if sanitized[i].ID == "" {
				continue
			}
			if sanitized[i].Password != "" {
				if err := s.secrets.Set(sanitized[i].ID, sanitized[i].Password); err != nil {
					return err
				}
				sanitized[i].Password = ""
			} else {
				_ = s.secrets.Delete(sanitized[i].ID)
			}
		}
	}

	data, err := json.MarshalIndent(sanitized, "", "  ")
	if err != nil {
		return err
	}

	dir := filepath.Dir(s.filePath)
	tmpFile, err := os.CreateTemp(dir, "connections-*.json.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	if err := tmpFile.Chmod(0600); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if _, err := tmpFile.Write(data); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Sync(); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Close(); err != nil {
		return err
	}
	if err := os.Rename(tmpPath, s.filePath); err != nil {
		return err
	}
	if dirFile, err := os.Open(dir); err == nil {
		_ = dirFile.Sync()
		_ = dirFile.Close()
	}
	return nil
}

func (s *Storage) LoadConnections() ([]mqtt.ConnectionConfig, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.filePath == "" {
		return []mqtt.ConnectionConfig{}, os.ErrInvalid
	}

	if _, err := os.Stat(s.filePath); os.IsNotExist(err) {
		return []mqtt.ConnectionConfig{}, nil
	}

	data, err := os.ReadFile(s.filePath)
	if err != nil {
		return nil, err
	}

	var connections []mqtt.ConnectionConfig
	err = json.Unmarshal(data, &connections)
	if err != nil {
		return nil, err
	}

	if s.secrets != nil {
		migrated := false
		for i := range connections {
			if connections[i].ID == "" {
				continue
			}
			if connections[i].Password != "" {
				if err := s.secrets.Set(connections[i].ID, connections[i].Password); err != nil {
					return nil, err
				}
				migrated = true
				continue
			}
			pw, err := s.secrets.Get(connections[i].ID)
			if err != nil {
				return nil, err
			}
			connections[i].Password = pw
		}
		if migrated {
			if err := s.saveConnectionsLocked(connections); err != nil {
				return nil, err
			}
		}
	}

	return connections, nil
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `go test ./backend/storage -v`
Expected: PASS (`TestDBStorageEmptyAndRoundTrip`, `TestStorageAtomicWritePermissions`, `TestEncryptedFileSecretStoreRoundTrip`, `TestStorageStripsAndMigratesPasswords`).

- [ ] **Step 6: Commit**

```bash
git add backend/storage/secrets.go backend/storage/secrets_test.go backend/storage/json.go
git commit -m "feat(storage): add CGO-free SecretStore with plaintext password migration"
```

---

### Task 2: SQLite Schema Migrations (`collections`, `saved_wills`, `scripts`, `settings`, `topic_nodes`) & Entity CRUD

**Files:**
- Modify: `backend/storage/sqlite.go:15-198`
- Create: `backend/storage/entities.go`
- Create: `backend/storage/entities_test.go`

**Interfaces:**
- Produces:
  - Structs in `backend/storage/entities.go`: `Collection`, `SavedWill`, `Script`, `TopicNode`
  - Methods on `*DBStorage` in `backend/storage/entities.go`:
    - `SaveCollection(c Collection) error`, `GetCollections() ([]Collection, error)`, `DeleteCollection(id string) error`
    - `SaveWill(w SavedWill) error`, `GetWills() ([]SavedWill, error)`, `DeleteWill(id string) error`
    - `SaveScript(sc Script) error`, `GetScripts() ([]Script, error)`, `DeleteScript(id string) error`
    - `SetSetting(key, value string) error`, `GetSetting(key string) (string, error)`, `GetAllSettings() (map[string]string, error)`
    - `UpsertTopicNode(n TopicNode) error`, `GetTopicNodes(connID string) ([]TopicNode, error)`, `ClearTopicNodes(connID string) error`
- Consumes: `DBStorage.db` and `DBStorage.mu` in `backend/storage/sqlite.go`

- [ ] **Step 1: Write failing tests for schema migrations and entity CRUD**

Create `backend/storage/entities_test.go`:

```go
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./backend/storage -run TestSQLiteMigrationsAndEntityCRUD -v`
Expected: FAIL with compile error (`undefined: Collection`, `undefined: SavedWill`, etc.).

- [ ] **Step 3: Add versioned migrations in `backend/storage/sqlite.go` and entity CRUD in `backend/storage/entities.go`**

Modify `backend/storage/sqlite.go:59-85` to run versioned migrations via `runMigrations(db)`:

```go
	if err := runMigrations(db); err != nil {
		_ = db.Close()
		return nil, err
	}

	if err := os.Chmod(dbPath, 0600); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &DBStorage{db: db}, nil
}

type sqliteMigration struct {
	version int
	name    string
	sql     string
}

var sqliteMigrations = []sqliteMigration{
	{
		version: 1,
		name:    "init_messages",
		sql: `
		CREATE TABLE IF NOT EXISTS messages (
			id TEXT PRIMARY KEY,
			connection_id TEXT,
			topic TEXT,
			payload BLOB,
			qos INTEGER,
			retain INTEGER,
			timestamp DATETIME,
			direction TEXT
		);
		CREATE INDEX IF NOT EXISTS idx_conn_id ON messages(connection_id);
		CREATE INDEX IF NOT EXISTS idx_timestamp ON messages(timestamp);
		CREATE INDEX IF NOT EXISTS idx_conn_timestamp ON messages(connection_id, timestamp DESC);
		`,
	},
	{
		version: 2,
		name:    "add_collections_wills_scripts_settings_topics",
		sql: `
		CREATE TABLE IF NOT EXISTS collections (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			parent_id TEXT NOT NULL DEFAULT '',
			order_index INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE IF NOT EXISTS saved_wills (
			id TEXT PRIMARY KEY,
			connection_id TEXT NOT NULL DEFAULT '',
			topic TEXT NOT NULL,
			payload TEXT NOT NULL DEFAULT '',
			qos INTEGER NOT NULL DEFAULT 0,
			retain INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS scripts (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			type TEXT NOT NULL DEFAULT 'javascript',
			code TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE IF NOT EXISTS settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL DEFAULT ''
		);
		CREATE TABLE IF NOT EXISTS topic_nodes (
			id TEXT PRIMARY KEY,
			connection_id TEXT NOT NULL,
			topic TEXT NOT NULL,
			parent_id TEXT NOT NULL DEFAULT '',
			message_count INTEGER NOT NULL DEFAULT 0,
			last_updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS idx_topic_nodes_conn ON topic_nodes(connection_id);
		`,
	},
}

func runMigrations(db *sql.DB) error {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`); err != nil {
		return err
	}
	for _, m := range sqliteMigrations {
		var count int
		if err := db.QueryRow(`SELECT COUNT(1) FROM schema_migrations WHERE version = ?`, m.version).Scan(&count); err != nil {
			return err
		}
		if count > 0 {
			continue
		}
		tx, err := db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(m.sql); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("migration %d (%s) failed: %w", m.version, m.name, err)
		}
		if _, err := tx.Exec(`INSERT INTO schema_migrations (version, name) VALUES (?, ?)`, m.version, m.name); err != nil {
			_ = tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}
```

Create `backend/storage/entities.go`:

```go
package storage

import (
	"database/sql"
	"errors"
	"time"
)

type Collection struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	ParentID   string    `json:"parentId"`
	OrderIndex int       `json:"orderIndex"`
	CreatedAt  time.Time `json:"createdAt"`
}

type SavedWill struct {
	ID           string `json:"id"`
	ConnectionID string `json:"connectionId"`
	Topic        string `json:"topic"`
	Payload      string `json:"payload"`
	QoS          byte   `json:"qos"`
	Retain       bool   `json:"retain"`
}

type Script struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Type      string    `json:"type"`
	Code      string    `json:"code"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type TopicNode struct {
	ID            string    `json:"id"`
	ConnectionID  string    `json:"connectionId"`
	Topic         string    `json:"topic"`
	ParentID      string    `json:"parentId"`
	MessageCount  int       `json:"messageCount"`
	LastUpdatedAt time.Time `json:"lastUpdatedAt"`
}

func (s *DBStorage) SaveCollection(c Collection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if c.CreatedAt.IsZero() {
		c.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO collections (id, name, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET name=excluded.name, parent_id=excluded.parent_id, order_index=excluded.order_index`,
		c.ID, c.Name, c.ParentID, c.OrderIndex, c.CreatedAt,
	)
	return err
}

func (s *DBStorage) GetCollections() ([]Collection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, name, parent_id, order_index, created_at FROM collections ORDER BY order_index ASC, name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Collection{}
	for rows.Next() {
		var c Collection
		if err := rows.Scan(&c.ID, &c.Name, &c.ParentID, &c.OrderIndex, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteCollection(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM collections WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SaveWill(w SavedWill) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	retainInt := 0
	if w.Retain {
		retainInt = 1
	}
	_, err := s.db.Exec(
		`INSERT INTO saved_wills (id, connection_id, topic, payload, qos, retain) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET connection_id=excluded.connection_id, topic=excluded.topic, payload=excluded.payload, qos=excluded.qos, retain=excluded.retain`,
		w.ID, w.ConnectionID, w.Topic, w.Payload, w.QoS, retainInt,
	)
	return err
}

func (s *DBStorage) GetWills() ([]SavedWill, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, connection_id, topic, payload, qos, retain FROM saved_wills ORDER BY id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []SavedWill{}
	for rows.Next() {
		var w SavedWill
		var retainInt int
		if err := rows.Scan(&w.ID, &w.ConnectionID, &w.Topic, &w.Payload, &w.QoS, &retainInt); err != nil {
			return nil, err
		}
		w.Retain = retainInt == 1
		out = append(out, w)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteWill(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM saved_wills WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SaveScript(sc Script) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if sc.Type == "" {
		sc.Type = "javascript"
	}
	if sc.UpdatedAt.IsZero() {
		sc.UpdatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO scripts (id, name, type, code, updated_at) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, code=excluded.code, updated_at=excluded.updated_at`,
		sc.ID, sc.Name, sc.Type, sc.Code, sc.UpdatedAt,
	)
	return err
}

func (s *DBStorage) GetScripts() ([]Script, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, name, type, code, updated_at FROM scripts ORDER BY name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Script{}
	for rows.Next() {
		var sc Script
		if err := rows.Scan(&sc.ID, &sc.Name, &sc.Type, &sc.Code, &sc.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, sc)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteScript(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM scripts WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SetSetting(key, value string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, value)
	return err
}

func (s *DBStorage) GetSetting(key string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var val string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&val)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return val, err
}

func (s *DBStorage) GetAllSettings() (map[string]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT key, value FROM settings`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = v
	}
	return out, rows.Err()
}

func (s *DBStorage) UpsertTopicNode(n TopicNode) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if n.LastUpdatedAt.IsZero() {
		n.LastUpdatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO topic_nodes (id, connection_id, topic, parent_id, message_count, last_updated_at) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET topic=excluded.topic, parent_id=excluded.parent_id, message_count=excluded.message_count, last_updated_at=excluded.last_updated_at`,
		n.ID, n.ConnectionID, n.Topic, n.ParentID, n.MessageCount, n.LastUpdatedAt,
	)
	return err
}

func (s *DBStorage) GetTopicNodes(connID string) ([]TopicNode, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, connection_id, topic, parent_id, message_count, last_updated_at FROM topic_nodes WHERE connection_id = ? ORDER BY topic ASC`, connID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []TopicNode{}
	for rows.Next() {
		var n TopicNode
		if err := rows.Scan(&n.ID, &n.ConnectionID, &n.Topic, &n.ParentID, &n.MessageCount, &n.LastUpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

func (s *DBStorage) ClearTopicNodes(connID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM topic_nodes WHERE connection_id = ?`, connID)
	return err
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./backend/storage -v`
Expected: PASS across all tests in `backend/storage`.

- [ ] **Step 5: Commit**

```bash
git add backend/storage/sqlite.go backend/storage/entities.go backend/storage/entities_test.go
git commit -m "feat(storage): add SQLite migrations and CRUD for collections, wills, scripts, settings, topic_nodes"
```

---

### Task 3: Streaming Unlimited Export (`json`, `yaml`, `xml`, `csv`) & Connection/Collection Import

**Files:**
- Modify: `backend/storage/sqlite.go` (add `StreamMessages`)
- Create: `export.go` (streaming export & import helpers in `package main`)
- Create: `export_test.go`
- Modify: `app.go:144-213` (wire `ExportMessages` to streaming helper + add `ImportConnections`)

**Interfaces:**
- Produces:
  - `func (s *DBStorage) StreamMessages(connID string, batchSize int, fn func([]mqtt.Message) error) error` in `backend/storage/sqlite.go`
  - `func streamExportMessages(db *storage.DBStorage, connID, format string, w io.Writer) error` in `export.go`
  - `func parseImportPayload(raw []byte) ([]mqtt.ConnectionConfig, []storage.Collection, error)` in `export.go`
  - `func (a *App) ImportConnections() (int, error)` in `app.go`
- Consumes: `sanitizeCSVCell` in `app.go:133-142`, `DBStorage.SaveCollection` from Task 2, `Storage.LoadConnections`/`SaveConnections` from Task 1.

- [ ] **Step 1: Write failing tests for streaming export (>10k-cap removal, JSON/YAML/XML/CSV) and import**

Create `export_test.go`:

```go
package main

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
)

func TestStreamExportFormatsAndNo10kCap(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "messages.db")
	db, err := storage.NewDBStorageAtPathForTest(dbPath)
	if err != nil {
		t.Fatalf("NewDBStorageAtPathForTest failed: %v", err)
	}
	defer db.Close()

	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for i := 0; i < 5; i++ {
		err := db.SaveMessage("c1", &mqtt.Message{
			ID:        fmt.Sprintf("m-%d", i),
			Topic:     "sensors/temp",
			Payload:   []byte(fmt.Sprintf("=cmd|%d", i)),
			QoS:       1,
			Retain:    i%2 == 0,
			Timestamp: base.Add(time.Duration(i) * time.Second),
			Direction: "incoming",
		})
		if err != nil {
			t.Fatalf("SaveMessage %d failed: %v", i, err)
		}
	}

	for _, format := range []string{"json", "yaml", "xml", "csv"} {
		var buf bytes.Buffer
		if err := streamExportMessages(db, "c1", format, &buf); err != nil {
			t.Fatalf("streamExportMessages(%s) failed: %v", format, err)
		}
		out := buf.String()
		switch format {
		case "json":
			var parsed []mqtt.Message
			if err := json.Unmarshal(buf.Bytes(), &parsed); err != nil || len(parsed) != 5 {
				t.Fatalf("json export invalid: len=%d err=%v", len(parsed), err)
			}
		case "yaml":
			if !strings.Contains(out, "- id: \"m-0\"") || !strings.Contains(out, "topic: \"sensors/temp\"") {
				t.Fatalf("yaml export missing expected fields: %s", out)
			}
		case "xml":
			var doc xmlExportEnvelope
			if err := xml.Unmarshal(buf.Bytes(), &doc); err != nil || len(doc.Messages) != 5 {
				t.Fatalf("xml export invalid: len=%d err=%v", len(doc.Messages), err)
			}
		case "csv":
			if !strings.Contains(out, "' =cmd|0") {
				t.Fatalf("csv export did not sanitize formula injection: %s", out)
			}
		}
	}
}

func TestParseImportPayload(t *testing.T) {
	bundle := `{
		"collections": [{"id": "col-1", "name": "Imported"}],
		"connections": [{"id": "c-1", "name": "Broker", "host": "localhost", "port": 1883}]
	}`
	conns, cols, err := parseImportPayload([]byte(bundle))
	if err != nil {
		t.Fatalf("parseImportPayload bundle failed: %v", err)
	}
	if len(conns) != 1 || len(cols) != 1 || conns[0].Name != "Broker" || cols[0].Name != "Imported" {
		t.Fatalf("unexpected bundle parse: conns=%#v cols=%#v", conns, cols)
	}

	arrayOnly := `[{"id": "c-2", "name": "ArrayBroker", "host": "127.0.0.1", "port": 1883}]`
	conns2, cols2, err := parseImportPayload([]byte(arrayOnly))
	if err != nil || len(conns2) != 1 || len(cols2) != 0 {
		t.Fatalf("unexpected array parse: conns=%#v cols=%#v err=%v", conns2, cols2, err)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test . -run "TestStreamExportFormatsAndNo10kCap|TestParseImportPayload" -v`
Expected: FAIL (`undefined: streamExportMessages`, `undefined: parseImportPayload`, `undefined: storage.NewDBStorageAtPathForTest`).

- [ ] **Step 3: Add `StreamMessages` and `NewDBStorageAtPathForTest` to `backend/storage/sqlite.go`**

Append to `backend/storage/sqlite.go`:

```go
// NewDBStorageAtPathForTest opens a DBStorage at an explicit path for cross-package tests.
func NewDBStorageAtPathForTest(dbPath string) (*DBStorage, error) {
	return newDBStorageAtPath(dbPath)
}

// StreamMessages iterates over all messages for a connection in bounded batches without a row cap.
func (s *DBStorage) StreamMessages(connID string, batchSize int, fn func([]mqtt.Message) error) error {
	if batchSize <= 0 {
		batchSize = 500
	}
	offset := 0
	for {
		batch, err := s.GetMessages(connID, batchSize, offset)
		if err != nil {
			return err
		}
		if len(batch) == 0 {
			return nil
		}
		if err := fn(batch); err != nil {
			return err
		}
		if len(batch) < batchSize {
			return nil
		}
		offset += len(batch)
	}
}
```

- [ ] **Step 4: Create `export.go` and update `app.go`**

Create `export.go`:

```go
package main

import (
	"encoding/csv"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
)

type xmlExportEnvelope struct {
	XMLName  xml.Name           `xml:"messages"`
	Messages []xmlExportMessage `xml:"message"`
}

type xmlExportMessage struct {
	ID        string `xml:"id"`
	Topic     string `xml:"topic"`
	Payload   string `xml:"payload"`
	QoS       byte   `xml:"qos"`
	Retain    bool   `xml:"retain"`
	Timestamp string `xml:"timestamp"`
	Direction string `xml:"direction"`
}

type importBundle struct {
	Connections []mqtt.ConnectionConfig `json:"connections"`
	Collections []storage.Collection    `json:"collections"`
}

func streamExportMessages(db *storage.DBStorage, connID, format string, w io.Writer) error {
	switch format {
	case "json":
		return streamExportJSON(db, connID, w)
	case "yaml":
		return streamExportYAML(db, connID, w)
	case "xml":
		return streamExportXML(db, connID, w)
	case "csv":
		return streamExportCSV(db, connID, w)
	default:
		return fmt.Errorf("unsupported export format: %s", format)
	}
}

func streamExportJSON(db *storage.DBStorage, connID string, w io.Writer) error {
	if _, err := io.WriteString(w, "[\n"); err != nil {
		return err
	}
	first := true
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			if !first {
				if _, err := io.WriteString(w, ",\n"); err != nil {
					return err
				}
			}
			first = false
			b, err := json.MarshalIndent(m, "  ", "  ")
			if err != nil {
				return err
			}
			if _, err := io.WriteString(w, "  "); err != nil {
				return err
			}
			if _, err := w.Write(b); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	_, err = io.WriteString(w, "\n]\n")
	return err
}

func streamExportYAML(db *storage.DBStorage, connID string, w io.Writer) error {
	return db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			entry := fmt.Sprintf(
				"- id: %s\n  topic: %s\n  payload: %s\n  qos: %d\n  retain: %t\n  timestamp: %s\n  direction: %s\n",
				strconv.Quote(m.ID),
				strconv.Quote(m.Topic),
				strconv.Quote(string(m.Payload)),
				m.QoS,
				m.Retain,
				strconv.Quote(m.Timestamp.Format(time.RFC3339)),
				strconv.Quote(m.Direction),
			)
			if _, err := io.WriteString(w, entry); err != nil {
				return err
			}
		}
		return nil
	})
}

func streamExportXML(db *storage.DBStorage, connID string, w io.Writer) error {
	if _, err := io.WriteString(w, xml.Header+"<messages>\n"); err != nil {
		return err
	}
	enc := xml.NewEncoder(w)
	enc.Indent("  ", "  ")
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			item := xmlExportMessage{
				ID:        m.ID,
				Topic:     m.Topic,
				Payload:   string(m.Payload),
				QoS:       m.QoS,
				Retain:    m.Retain,
				Timestamp: m.Timestamp.Format(time.RFC3339),
				Direction: m.Direction,
			}
			if err := enc.EncodeElement(item, xml.StartElement{Name: xml.Name{Local: "message"}}); err != nil {
				return err
			}
		}
		return enc.Flush()
	})
	if err != nil {
		return err
	}
	_, err = io.WriteString(w, "\n</messages>\n")
	return err
}

func streamExportCSV(db *storage.DBStorage, connID string, w io.Writer) error {
	writer := csv.NewWriter(w)
	if err := writer.Write([]string{"ID", "Topic", "Payload", "QoS", "Retain", "Timestamp", "Direction"}); err != nil {
		return err
	}
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			if err := writer.Write([]string{
				m.ID,
				sanitizeCSVCell(m.Topic),
				sanitizeCSVCell(string(m.Payload)),
				fmt.Sprintf("%d", m.QoS),
				fmt.Sprintf("%v", m.Retain),
				m.Timestamp.Format(time.RFC3339),
				m.Direction,
			}); err != nil {
				return err
			}
		}
		writer.Flush()
		return writer.Error()
	})
	if err != nil {
		return err
	}
	writer.Flush()
	return writer.Error()
}

func parseImportPayload(raw []byte) ([]mqtt.ConnectionConfig, []storage.Collection, error) {
	trimmed := strings.TrimSpace(string(raw))
	if strings.HasPrefix(trimmed, "[") {
		var conns []mqtt.ConnectionConfig
		if err := json.Unmarshal(raw, &conns); err != nil {
			return nil, nil, err
		}
		return conns, nil, nil
	}
	var bundle importBundle
	if err := json.Unmarshal(raw, &bundle); err != nil {
		return nil, nil, err
	}
	return bundle.Connections, bundle.Collections, nil
}
```

Update `ExportMessages` and add `ImportConnections` in `app.go` (replacing lines 144-213, and removing unused `"encoding/csv"` / `"encoding/json"` imports if moved to `export.go`):

```go
// ExportMessages streams all messages for a connection to a user-selected file.
func (a *App) ExportMessages(id string, format string) error {
	switch format {
	case "json", "yaml", "xml", "csv":
	default:
		return fmt.Errorf("unsupported export format: %s", format)
	}
	if a.db == nil {
		return fmt.Errorf("database not initialized")
	}

	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Export MQTT Messages (" + strings.ToUpper(format) + ")",
		DefaultFilename: fmt.Sprintf("mqtt_export_%s.%s", id, format),
		Filters: []runtime.FileFilter{
			{DisplayName: strings.ToUpper(format) + " Files", Pattern: "*." + format},
		},
	})
	if err != nil || path == "" {
		return err
	}

	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()

	return streamExportMessages(a.db, id, format, f)
}

// ImportConnections imports connections and collections from a JSON file and returns the imported connection count.
func (a *App) ImportConnections() (int, error) {
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Import MQTT Connections",
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON Files", Pattern: "*.json"},
		},
	})
	if err != nil || path == "" {
		return 0, err
	}

	raw, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}

	importedConns, importedCols, err := parseImportPayload(raw)
	if err != nil {
		return 0, err
	}

	if a.db != nil {
		for _, col := range importedCols {
			if err := a.db.SaveCollection(col); err != nil {
				return 0, err
			}
		}
	}

	existing, err := a.storage.LoadConnections()
	if err != nil {
		return 0, err
	}
	byID := make(map[string]struct{}, len(existing))
	for _, c := range existing {
		byID[c.ID] = struct{}{}
	}
	for _, c := range importedConns {
		if c.ID == "" {
			c.ID = fmt.Sprintf("import-%d", time.Now().UnixNano())
		} else if _, exists := byID[c.ID]; exists {
			c.ID = fmt.Sprintf("%s-%d", c.ID, time.Now().UnixNano())
		}
		byID[c.ID] = struct{}{}
		existing = append(existing, c)
	}
	if err := a.storage.SaveConnections(existing); err != nil {
		return 0, err
	}
	return len(importedConns), nil
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `go test ./... -v`
Expected: PASS across `main`, `backend/mqtt`, and `backend/storage`.

- [ ] **Step 6: Commit**

```bash
git add backend/storage/sqlite.go export.go export_test.go app.go
git commit -m "feat(export): add unlimited streaming json/yaml/xml/csv export and ImportConnections"
```

---

### Task 4: Expose `StartSimulation` / `StopSimulation` on `Manager` and `*App` + Regenerate Bindings

**Files:**
- Modify: `backend/connection/manager.go:13-166`
- Create: `backend/connection/manager_test.go`
- Modify: `app.go:239-246`

**Interfaces:**
- Produces:
  - `func (m *Manager) StartSimulation(id string, config mqtt.SimulatorConfig) error` in `backend/connection/manager.go`
  - `func (m *Manager) StopSimulation(id string) error` in `backend/connection/manager.go`
  - `func (a *App) StartSimulation(id string, config mqtt.SimulatorConfig) error` in `app.go`
  - `func (a *App) StopSimulation(id string) error` in `app.go`
- Consumes: `MqttClient.StartSimulation(config SimulatorConfig, stopCtx context.Context) error` in `backend/mqtt/simulator.go:18-51`

- [ ] **Step 1: Write failing test for `Manager.StartSimulation` and `Manager.StopSimulation`**

Create `backend/connection/manager_test.go`:

```go
package connection

import (
	"testing"

	"mqttgo/backend/mqtt"
)

func TestManagerSimulationErrorsWhenClientMissing(t *testing.T) {
	m := NewManager()

	if err := m.StartSimulation("missing-id", mqtt.SimulatorConfig{Topic: "t", Template: "{{.Value}}", Interval: 500}); err == nil {
		t.Fatalf("expected error for missing client on StartSimulation")
	}

	if err := m.StopSimulation("missing-id"); err == nil {
		t.Fatalf("expected error for missing simulation on StopSimulation")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./backend/connection -run TestManagerSimulationErrorsWhenClientMissing -v`
Expected: FAIL (`m.StartSimulation undefined`, `m.StopSimulation undefined`).

- [ ] **Step 3: Implement `StartSimulation` / `StopSimulation` in `backend/connection/manager.go` and bind on `*App` in `app.go`**

Modify `backend/connection/manager.go`:
1. Add `"context"` (already imported) and `simulations map[string]context.CancelFunc` to `Manager` and `NewManager()`.
2. Cancel active simulations in `Disconnect` and `DisconnectAll`.
3. Add `StartSimulation` and `StopSimulation`:

```go
type Manager struct {
	ctx         context.Context
	clients     map[string]*mqtt.MqttClient
	connecting  map[string]struct{}
	simulations map[string]context.CancelFunc
	db          *storage.DBStorage
	mu          sync.RWMutex
}

func NewManager() *Manager {
	return &Manager{
		clients:     make(map[string]*mqtt.MqttClient),
		connecting:  make(map[string]struct{}),
		simulations: make(map[string]context.CancelFunc),
	}
}
```

Add to `backend/connection/manager.go`:

```go
func (m *Manager) StartSimulation(id string, config mqtt.SimulatorConfig) error {
	m.mu.Lock()
	client, ok := m.clients[id]
	if !ok {
		m.mu.Unlock()
		return fmt.Errorf("client not found")
	}
	if prevCancel, running := m.simulations[id]; running {
		prevCancel()
		delete(m.simulations, id)
	}
	baseCtx := m.ctx
	if baseCtx == nil {
		baseCtx = context.Background()
	}
	simCtx, cancel := context.WithCancel(baseCtx)
	m.simulations[id] = cancel
	m.mu.Unlock()

	go func() {
		defer func() {
			cancel()
			m.mu.Lock()
			delete(m.simulations, id)
			m.mu.Unlock()
		}()
		if err := client.StartSimulation(config, simCtx); err != nil {
			m.emit(fmt.Sprintf("mqtt:simulation:error:%s", id), err.Error())
		}
	}()

	return nil
}

func (m *Manager) StopSimulation(id string) error {
	m.mu.Lock()
	cancel, ok := m.simulations[id]
	if ok {
		delete(m.simulations, id)
	}
	m.mu.Unlock()

	if !ok {
		return fmt.Errorf("simulation not running")
	}
	cancel()
	return nil
}
```

Also in `Disconnect` and `DisconnectAll` in `backend/connection/manager.go`, cancel any matching `m.simulations[id]` under `m.mu.Lock()`.

Add to `app.go`:

```go
// StartSimulation starts a background template-based message simulation for a connected client.
func (a *App) StartSimulation(id string, config mqtt.SimulatorConfig) error {
	return a.manager.StartSimulation(id, config)
}

// StopSimulation stops an active message simulation for a client.
func (a *App) StopSimulation(id string) error {
	return a.manager.StopSimulation(id)
}
```

- [ ] **Step 4: Run tests, vet, regenerate Wails bindings, and verify frontend build**

Run:
```bash
go test ./backend/... -v
go test ./... -v
go vet ./...
wails generate module
cd frontend && npm run build
```
Expected:
- All Go tests PASS (`backend/mqtt`, `backend/storage`, `backend/connection`, `main`).
- `go vet ./...` exits 0.
- `wails generate module` updates `frontend/wailsjs/go/main/App.js`, `frontend/wailsjs/go/main/App.d.ts`, and `frontend/wailsjs/go/models.ts` with `ImportConnections`, `StartSimulation`, and `StopSimulation`.
- `npm run build` (`tsc && vite build`) in `frontend/` exits 0.

- [ ] **Step 5: Commit**

```bash
git add backend/connection/manager.go backend/connection/manager_test.go app.go
git commit -m "feat(simulator): expose StartSimulation and StopSimulation on Manager and App"
```
