# mqttgo Audit Loopholes & Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remediate the high-severity concurrency, security, lifecycle, data-integrity, and frontend state/memory loopholes identified in the codebase audit.

**Architecture:** Fix the Go backend bottom-up (storage layer -> MQTT client/benchmark/simulator -> connection manager & Wails `App` shutdown), then fix the React/Zustand frontend store, component memory/closure bugs, and query parser edge cases. Each task is independently testable via `go test ./...` / `go vet ./...` or `cd frontend && npm run build`.

**Tech Stack:** Go 1.25 (`database/sql`, `modernc.org/sqlite`, `github.com/eclipse/paho.golang/paho`), Wails v2, React 18, TypeScript, Zustand.

## Global Constraints

- Go module path is `mqttgo` (no domain prefix).
- Keep pure-Go SQLite driver `modernc.org/sqlite` (no CGO).
- `frontend/dist` must exist for `go build ./...` because of `//go:embed all:frontend/dist` in `main.go`.
- Do not edit generated Wails bindings (`frontend/wailsjs/go/*`) manually; run `wails generate module` only if `App` method signatures change (none of the tasks below change `App` exported signatures).
- Match existing minimal comment style.

---

### Task 1: Harden JSON & SQLite Storage Layer

**Files:**
- Modify: `backend/storage/json.go:17-40`
- Modify: `backend/storage/sqlite.go:15-141`
- Test: `backend/storage/storage_test.go`

**Interfaces:**
- Consumes: `mqtt.ConnectionConfig`, `mqtt.Message` from `mqttgo/backend/mqtt`
- Produces: `Storage` with `0700`/`0600` atomic writes; `DBStorage` with WAL mode, `busy_timeout=5000`, `SetMaxOpenConns(1)`, composite index `idx_conn_timestamp`, `rows.Err()` checks, `sql.NullTime.Valid` handling, and `[]mqtt.Message{}` non-nil empty slices.

- [ ] **Step 1: Write the failing tests**

Create `backend/storage/storage_test.go`:

```go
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./backend/storage/... -v`
Expected: FAIL with `undefined: newDBStorageAtPath`.

- [ ] **Step 3: Implement atomic `0600` writes in `backend/storage/json.go`**

Replace lines 17-40 of `backend/storage/json.go`:

```go
func NewStorage() *Storage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		return &Storage{}
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		return &Storage{}
	}

	return &Storage{
		filePath: filepath.Join(appDir, "connections.json"),
	}
}

func (s *Storage) SaveConnections(connections []mqtt.ConnectionConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.filePath == "" {
		return os.ErrInvalid
	}

	data, err := json.MarshalIndent(connections, "", "  ")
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
	return os.Rename(tmpPath, s.filePath)
}
```

Also guard `LoadConnections` when `s.filePath == ""`:

```go
func (s *Storage) LoadConnections() ([]mqtt.ConnectionConfig, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if s.filePath == "" {
		return []mqtt.ConnectionConfig{}, os.ErrInvalid
	}
```

- [ ] **Step 4: Harden `backend/storage/sqlite.go`**

Update `backend/storage/sqlite.go`:

```go
func NewDBStorage() *DBStorage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		return nil
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		return nil
	}
	db, err := newDBStorageAtPath(filepath.Join(appDir, "messages.db"))
	if err != nil {
		fmt.Printf("Error opening database: %v\n", err)
		return nil
	}
	return db
}

func newDBStorageAtPath(dbPath string) (*DBStorage, error) {
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)

	pragmas := `
	PRAGMA journal_mode=WAL;
	PRAGMA busy_timeout=5000;
	PRAGMA synchronous=NORMAL;
	`
	if _, err := db.Exec(pragmas); err != nil {
		_ = db.Close()
		return nil, err
	}

	query := `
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
	`
	if _, err := db.Exec(query); err != nil {
		_ = db.Close()
		return nil, err
	}

	_ = os.Chmod(dbPath, 0600)
	return &DBStorage{db: db}, nil
}
```

In `GetMessages` and `GetMessagesAtTime`, initialize `msgs := []mqtt.Message{}` (non-nil) and check `if err := rows.Err(); err != nil { return nil, err }` before returning. In `GetTimeRange`, check `Valid`:

```go
func (s *DBStorage) GetTimeRange(connID string) (time.Time, time.Time, error) {
	var start, end sql.NullTime
	err := s.db.QueryRow(
		"SELECT MIN(timestamp), MAX(timestamp) FROM messages WHERE connection_id = ?",
		connID,
	).Scan(&start, &end)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	var startTime, endTime time.Time
	if start.Valid {
		startTime = start.Time
	}
	if end.Valid {
		endTime = end.Time
	}
	return startTime, endTime, nil
}
```

Guard `ClearMessages`, `GetMessages`, `GetTimeRange`, `GetMessagesAtTime`, and `Close` with `s.mu.Lock()` / `defer s.mu.Unlock()` consistently with `SaveMessage`.

- [ ] **Step 5: Run tests to verify pass**

Run: `go test ./backend/storage/... -v`
Expected: PASS (`TestDBStorageEmptyAndRoundTrip`, `TestStorageAtomicWritePermissions`).

- [ ] **Step 6: Commit**

```bash
git add backend/storage/json.go backend/storage/sqlite.go backend/storage/storage_test.go
git commit -m "fix(storage): harden permissions, atomic config writes, and sqlite concurrency"
```

---

### Task 2: Fix Go MQTT Client Concurrency, TLS Validation & Benchmark/Simulator Lifecycles

**Files:**
- Modify: `backend/mqtt/client.go:54-256`
- Modify: `backend/mqtt/benchmark.go:17-64`
- Modify: `backend/mqtt/simulator.go:17-44`
- Test: `backend/mqtt/client_test.go`

**Interfaces:**
- Consumes: `github.com/eclipse/paho.golang/paho` and `github.com/eclipse/paho.golang/packets`
- Produces: Thread-safe `MqttClient` (no lock held across blocking I/O, `packets.NewThreadSafeConn`, `OnClientError`/`OnServerDisconnect` hooks, TLS CA & min-version checks, context reset on `Connect`, `RLock` in `RunBenchmark`, `c.ctx.Done()` in `StartSimulation`).

- [ ] **Step 1: Write the failing test**

Create `backend/mqtt/client_test.go`:

```go
package mqtt

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDialRejectsInvalidCAAndPartialClientCert(t *testing.T) {
	tmpDir := t.TempDir()
	badCA := filepath.Join(tmpDir, "bad-ca.pem")
	if err := os.WriteFile(badCA, []byte("not-a-pem"), 0600); err != nil {
		t.Fatal(err)
	}

	c := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     8883,
		Protocol: "tls",
		CAFile:   badCA,
	}, nil, nil)
	if _, err := c.dial(); err == nil {
		t.Fatalf("expected error for invalid CA PEM")
	}

	cPartial := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     8883,
		Protocol: "tls",
		CertFile: "/tmp/only-cert.pem",
	}, nil, nil)
	if _, err := cPartial.dial(); err == nil {
		t.Fatalf("expected error when only CertFile is provided without KeyFile")
	}
}

func TestDialRejectsUnknownProtocol(t *testing.T) {
	c := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     1883,
		Protocol: "ftp",
	}, nil, nil)
	if _, err := c.dial(); err == nil {
		t.Fatalf("expected error for unsupported protocol")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test ./backend/mqtt/... -v`
Expected: FAIL (invalid CA PEM / partial cert / unknown protocol currently do not return validation errors).

- [ ] **Step 3: Fix `dial()`, TLS, `Connect()`, `Disconnect()`, and `Publish`/`Subscribe`/`Unsubscribe` in `backend/mqtt/client.go`**

Add `"github.com/eclipse/paho.golang/packets"` to imports in `backend/mqtt/client.go`.

Update `dial()` (`client.go:54-93`):

```go
func (c *MqttClient) dial() (net.Conn, error) {
	if c.Config.Host == "" {
		return nil, fmt.Errorf("host is required")
	}
	if c.Config.Port < 1 || c.Config.Port > 65535 {
		return nil, fmt.Errorf("invalid port: %d", c.Config.Port)
	}
	address := net.JoinHostPort(c.Config.Host, strconv.Itoa(c.Config.Port))

	switch c.Config.Protocol {
	case "", "tcp":
		return net.DialTimeout("tcp", address, 10*time.Second)
	case "tls":
		tlsConfig := &tls.Config{
			ServerName: c.Config.Host,
			MinVersion: tls.VersionTLS12,
		}
		if c.Config.CAFile != "" {
			caCert, err := os.ReadFile(c.Config.CAFile)
			if err != nil {
				return nil, fmt.Errorf("failed to read CA file: %w", err)
			}
			caCertPool := x509.NewCertPool()
			if !caCertPool.AppendCertsFromPEM(caCert) {
				return nil, fmt.Errorf("failed to parse CA certificate PEM")
			}
			tlsConfig.RootCAs = caCertPool
		}
		if (c.Config.CertFile != "") != (c.Config.KeyFile != "") {
			return nil, fmt.Errorf("both client cert and key files must be provided")
		}
		if c.Config.CertFile != "" && c.Config.KeyFile != "" {
			cert, err := tls.LoadX509KeyPair(c.Config.CertFile, c.Config.KeyFile)
			if err != nil {
				return nil, fmt.Errorf("failed to load client cert/key: %w", err)
			}
			tlsConfig.Certificates = []tls.Certificate{cert}
		}
		return tls.DialWithDialer(&net.Dialer{Timeout: 10 * time.Second}, "tcp", address, tlsConfig)
	case "ws", "wss":
		return nil, fmt.Errorf("websocket (%s) protocol not yet fully implemented in dialer", c.Config.Protocol)
	default:
		return nil, fmt.Errorf("unsupported protocol: %s", c.Config.Protocol)
	}
}
```

In `Connect()` (`client.go:95-160`):
- Reset `c.ctx, c.cancel = context.WithCancel(context.Background())` under `c.mu.Lock()`, set `c.Status = StatusConnecting`, capture `ctx := c.ctx`, and **unlock `c.mu` before `c.dial()` and `client.Connect(ctx, cp)`**.
- Wrap `conn` with `packets.NewThreadSafeConn(conn)`.
- Add `OnClientError` and `OnServerDisconnect` in `paho.ClientConfig` to set `StatusError`/`StatusDisconnected` and call `c.emitStatus(...)`.
- On `Connect` success, re-lock `c.mu`, verify `ctx.Err() == nil` (in case `Disconnect` ran mid-connect), store `c.conn` and `c.Client`, set `c.Status = StatusConnected`, unlock, and emit status.

In `Publish`, `Subscribe`, `Unsubscribe` (`client.go:185-256`):
- Acquire `c.mu.RLock()`, snapshot `status := c.Status`, `client := c.Client`, `ctx := c.ctx`, then `c.mu.RUnlock()` **before** calling `client.Publish` / `client.Subscribe` / `client.Unsubscribe`.

- [ ] **Step 4: Fix `backend/mqtt/benchmark.go` and `backend/mqtt/simulator.go`**

In `backend/mqtt/benchmark.go`:
- Replace `if c.Status != StatusConnected` with:

```go
	c.mu.RLock()
	status := c.Status
	ctx := c.ctx
	c.mu.RUnlock()
	if status != StatusConnected {
		return nil, fmt.Errorf("client not connected")
	}
	if count <= 0 {
		return nil, fmt.Errorf("count must be positive")
	}
```

- Cap concurrency with a bounded semaphore (`sem := make(chan struct{}, 64)`) and check `ctx.Done()` before publishing.
- Only sleep `interval` when `i < count-1` and `interval > 0`.

In `backend/mqtt/simulator.go`:
- Return parsing error instead of `return` silently; check `c.ctx.Done()` alongside `stopCtx.Done()` in `select`:

```go
	select {
	case <-stopCtx.Done():
		return
	case <-c.ctx.Done():
		return
	case <-ticker.C:
```

- [ ] **Step 5: Run tests & vet**

Run: `go test ./backend/mqtt/... -v && go vet ./backend/mqtt/...`
Expected: PASS and `go vet` exits 0.

- [ ] **Step 6: Commit**

```bash
git add backend/mqtt/client.go backend/mqtt/benchmark.go backend/mqtt/simulator.go backend/mqtt/client_test.go
git commit -m "fix(mqtt): prevent TLS write races, lock-over-IO deadlocks, and validate TLS/protocols"
```

---

### Task 3: Fix Manager Lifecycle, App Shutdown & Export Safety

**Files:**
- Modify: `backend/connection/manager.go:26-135`
- Modify: `app.go:45-65,124-184`
- Modify: `main.go:27-32`

**Interfaces:**
- Produces: `Manager.DisconnectAll()`, atomic per-ID `Manager.Connect`, `App.shutdown(ctx context.Context)` wired to `options.App.OnShutdown`, `defer ticker.Stop()`, and validated `ExportMessages`.

- [ ] **Step 1: Update `backend/connection/manager.go`**

Guard `Startup` with `m.mu.Lock()`, add `DisconnectAll()`, and guard `Connect` against concurrent connects for the same `config.ID` using a `connecting map[string]struct{}` (or per-ID lock):

```go
func (m *Manager) Startup(ctx context.Context, db *storage.DBStorage) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.ctx = ctx
	m.db = db
}

func (m *Manager) DisconnectAll() {
	m.mu.Lock()
	clients := make([]*mqtt.MqttClient, 0, len(m.clients))
	for id, c := range m.clients {
		clients = append(clients, c)
		delete(m.clients, id)
	}
	m.mu.Unlock()

	for _, c := range clients {
		_ = c.Disconnect()
	}
}
```

In `Manager.Connect`, track in-flight connection attempts so two simultaneous `Connect` calls for the same `config.ID` cannot overwrite/leak a live client, and log `SaveMessage` errors (`fmt.Printf("SaveMessage error: %v\n", err)`).

- [ ] **Step 2: Fix `statsTicker`, `shutdown`, and `ExportMessages` in `app.go` and `main.go`**

In `app.go`:
1. Add `defer ticker.Stop()` at line 47 in `statsTicker()`.
2. Add `shutdown(ctx context.Context)` method:

```go
func (a *App) shutdown(ctx context.Context) {
	a.manager.DisconnectAll()
	if a.db != nil {
		_ = a.db.Close()
	}
}
```

3. In `ExportMessages` (`app.go:124-184`), validate `format` before opening the dialog, check `writer.Write` / `writer.Flush()` / `writer.Error()`, and escape CSV formula prefixes (`=`, `+`, `-`, `@`):

```go
	if format != "json" && format != "csv" {
		return fmt.Errorf("unsupported export format: %s", format)
	}
```

And for CSV:

```go
	if format == "csv" {
		writer := csv.NewWriter(f)
		if err := writer.Write([]string{"ID", "Topic", "Payload", "QoS", "Retain", "Timestamp", "Direction"}); err != nil {
			return err
		}
		for _, m := range msgs {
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
	}
```

Where `sanitizeCSVCell` prefixes `' '` if a string starts with `=`, `+`, `-`, `@`, `\t`, or `\r`.

In `main.go`, add `OnShutdown: app.shutdown,` right below `OnStartup: app.startup,`.

- [ ] **Step 3: Verify Go build & vet**

Run: `go vet ./... && go test ./...`
Expected: Exits 0, all tests pass.

- [ ] **Step 4: Commit**

```bash
git add backend/connection/manager.go app.go main.go
git commit -m "fix(app): add OnShutdown cleanup, stop statsTicker, and harden ExportMessages"
```

---

### Task 4: Fix Frontend Store Races, `decodePayload`, & History Clearing

**Files:**
- Modify: `frontend/src/store/useMqttStore.ts:90-99,248-304,353-355,527-544`

**Interfaces:**
- Produces: Safe `decodePayload` (no base64-corrupting plain strings), `clearMessages` calling `App.ClearMessageHistory`, sequence-guarded `loadHistory` and `setReplayTime`, and `startReplay` returning `{ start, end } | null`.

- [ ] **Step 1: Fix `decodePayload` in `frontend/src/store/useMqttStore.ts:90-99`**

Note that Wails serializes Go `[]byte` as standard base64 strings, whereas plain strings may also be passed. Validate canonical base64 round-trip and UTF-8 validity before decoding:

```ts
function decodePayload(payload: unknown): string {
  if (typeof payload === "string") {
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    if (payload.length > 0 && payload.length % 4 === 0 && base64Regex.test(payload)) {
      try {
        const binary = atob(payload);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        return payload;
      }
    }
    return payload;
  }
```

- [ ] **Step 2: Wire `App.ClearMessageHistory` in `clearMessages` (`useMqttStore.ts:248-254`)**

```ts
  clearMessages: (connectionId) => {
    set((state) => ({
      messages: {
        ...state.messages,
        [connectionId]: [],
      },
    }));
    App.ClearMessageHistory(connectionId).catch((err) => {
      console.error("Clear message history error:", err);
    });
  },
```

- [ ] **Step 3: Add sequence guards to `loadHistory` & `setReplayTime`, and return range from `startReplay`**

Add module-level sequence counters `const historySeq: Record<string, number> = {};` and `const replaySeq: Record<string, number> = {};`:

```ts
  loadHistory: async (id: string) => {
    const seq = (historySeq[id] = (historySeq[id] || 0) + 1);
    try {
      const history = await App.GetMessageHistory(id, 200, 0);
      if (historySeq[id] !== seq) return;
      if (history) {
        const loaded = history
          .map((m: any) => ({
            ...m,
            payload: decodePayload(m.payload),
          }))
          .reverse();
        set((state) => {
          const existing = state.messages[id] || [];
          const capacity = state.bufferCapacity || 500;
          const seen = new Set(loaded.map((m: any) => m.id));
          const merged = [...loaded, ...existing.filter((m: any) => !seen.has(m.id))].slice(-capacity);
          return { messages: { ...state.messages, [id]: merged } };
        });
      }
    } catch (err) {
      console.error("Load history error:", err);
    }
  },
```

Apply the same `replaySeq[connectionId]` check in `setReplayTime`, and update `startReplay` to return `range` when `range && (range as any).start > 0` (or `null` otherwise). Also surface `data?.error` in `mqtt:status:<id>` listener (`L353-355`).

- [ ] **Step 4: Typecheck frontend**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` succeeds with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/store/useMqttStore.ts
git commit -m "fix(store): prevent history/replay races, decodePayload corruption, and sync ClearMessageHistory"
```

---

### Task 5: Fix Frontend Memory Leaks, Stale Closures & Broken Actions

**Files:**
- Modify: `frontend/src/components/MessageStream.tsx:102,171-182`
- Modify: `frontend/src/components/GlobalStream.tsx:88,451-457`
- Modify: `frontend/src/components/CommandMenu.tsx:190-191`
- Modify: `frontend/src/components/PublisherDrawer.tsx:73-81`

- [ ] **Step 1: Prune `formattedMsgs` in `MessageStream.tsx` and `GlobalStream.tsx`**

In both `MessageStream.tsx` (around line 102) and `GlobalStream.tsx` (around line 88), add a `useEffect` that removes keys from `formattedMsgs` whose IDs are no longer in `messages`:

```tsx
useEffect(() => {
  const activeIds = new Set(messages.map((m) => m.id));
  setFormattedMsgs((prev) => {
    const keys = Object.keys(prev);
    if (keys.every((k) => activeIds.has(k))) return prev;
    const next: Record<string, string> = {};
    for (const k of keys) {
      if (activeIds.has(k)) next[k] = prev[k];
    }
    return next;
  });
}, [messages]);
```

- [ ] **Step 2: Fix `handleReplayToggle` in `MessageStream.tsx:171-182`**

Use the returned range from `await startReplay(activeConnectionId)` instead of reading stale `replayTimeRange[activeConnectionId]`:

```tsx
const range = await startReplay(activeConnectionId);
if (range) {
  setSliderValue(range.end);
  toast.info("Timeline replay started");
} else {
  toast.error("No message history available for replay");
}
```

- [ ] **Step 3: Fix `GlobalStream.tsx:451-457`, `CommandMenu.tsx:190-191`, and `PublisherDrawer.tsx:73-81`**

- In `GlobalStream.tsx:451-457`, forward `(topic, payload)` into `PublisherDrawer` / store state or open the publisher with those values instead of dropping arguments.
- In `CommandMenu.tsx:190-191`, `await exportMessages(activeConnectionId, format)` inside `try/catch` before showing `toast.success(...)`.
- In `PublisherDrawer.tsx:73-81`, key the focus `useEffect` on `[isPublisherOpen, isExpanded]` so `textareaRef.current?.focus()` runs after the drawer expands.

- [ ] **Step 4: Typecheck & build frontend**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` succeeds with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx frontend/src/components/CommandMenu.tsx frontend/src/components/PublisherDrawer.tsx
git commit -m "fix(ui): prune formattedMsgs cache, fix replay closure, await export, and fix publisher focus"
```

---

### Task 6: Fix `filterQuery` Parsing Edge Cases & `TopicTree` Idle Interval

**Files:**
- Modify: `frontend/src/lib/filterQuery.ts:140-149,308-312`
- Modify: `frontend/src/components/TopicTree.tsx:203-210`

- [ ] **Step 1: Fix strict `qos:` parsing and `removeTokenFromQuery` in `frontend/src/lib/filterQuery.ts`**

In `filterQuery.ts:141`:

```ts
      } else if (key === 'qos' || key === 'q') {
        const parsedQos = /^[0-2]$/.test(val) ? Number(val) : NaN;
```

In `filterQuery.ts:308-312`, preserve quoted tokens when removing a token:

```ts
export function removeTokenFromQuery(query: string, tokenRaw: string): string {
  const rawTokens = query.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const remaining = rawTokens.filter((t) => t !== tokenRaw && t !== `"${tokenRaw}"` && t !== `'${tokenRaw}'`);
  return remaining.join(' ');
}
```

- [ ] **Step 2: Gate `TopicTree.tsx:203-210` 1s `setInterval` on active recent messages**

Only run the 1-second `setNow(Date.now())` interval when `messages.length > 0` and the newest message is within the last 15 seconds, avoiding idle tree rebuilds every second.

- [ ] **Step 3: Full verification across Go & Frontend**

Run:
```bash
cd frontend && npm run build && cd .. && go vet ./... && go test ./... && go build ./...
```
Expected: All commands exit 0.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/filterQuery.ts frontend/src/components/TopicTree.tsx
git commit -m "fix(filter,tree): strict qos parsing, quote-safe token removal, and idle TopicTree interval"
```
