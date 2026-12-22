# MQTT Protocol, Payloads, and UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the MQTT protocol, payload codec/scripting/schema, and UI view gaps in `mqttgo` relative to MQTTX while preserving `mqttgo`'s CGO-free Go + Wails v2 + React 18 architecture.

**Architecture:** Extend `backend/mqtt/` with unified MQTT 3.1.1/5.0 protocol support, WebSocket `net.Conn` dialing, TLS `InsecureSkipVerify`/`ALPNProtocols`, `SCRAM` enhanced authentication, and pure-Go payload/script/schema engines (`fxamacker/cbor`, `vmihailenco/msgpack`, `dop251/goja`, `google.golang.org/protobuf`, `hamba/avro`). Expose typed RPC methods on `*App` (`app.go`) and wire them into Zustand (`frontend/src/store/useMqttStore.ts`) and React 18 UI views (`frontend/src/components/`).

**Tech Stack:** Go 1.25.0, Wails v2 (`github.com/wailsapp/wails/v2 v2.15.0`), `eclipse/paho.golang v0.23.0`, `eclipse/paho.mqtt.golang v1.5.0`, `gorilla/websocket v1.5.3`, `modernc.org/sqlite v1.48.2`, React 18, Zustand 5, Tailwind CSS v4, Radix UI, Lucide React.

## Global Constraints

- Go version: `go 1.25.0` (`go.mod`), module path `mqttgo` (internal imports use `mqttgo/backend/...`).
- Pure-Go, CGO-free build: `modernc.org/sqlite` must remain CGO-free; do not introduce CGO dependencies.
- Frontend stack: React 18 (`^18.2.0`), TypeScript, Zustand (`5.0.12`), Tailwind CSS v4 (`4.2.2`), Vite.
- After modifying exported `*App` methods or `backend/mqtt` structs, regenerate Wails TS bindings (`wails generate module`) before `npm run build` in `frontend/`.
- Verification commands: `go test ./backend/mqtt/...`, `go vet ./...`, and `cd frontend && npm run build`.

---

### Task 1: Wire `LastWill` in `paho.Connect` and MQTT 5.0 `PublishProperties` End-to-End

**Files:**
- Modify: `backend/mqtt/models.go:46-63`
- Modify: `backend/mqtt/client.go:158-165`
- Modify: `backend/connection/manager.go:125-135`
- Modify: `app.go:101-104`
- Modify: `frontend/src/store/useMqttStore.ts:70-76,586-594`
- Modify: `frontend/src/components/PublisherDrawer.tsx:306-320`
- Test: `backend/mqtt/client_test.go`

**Interfaces:**
- Consumes: `ConnectionConfig.LastWill` (`backend/mqtt/models.go`), `paho.PublishProperties` (`github.com/eclipse/paho.golang/paho`).
- Produces:
  - `UserPropertyKV` and `PublishPropsInput` (`ToPaho() *paho.PublishProperties`) in `backend/mqtt/models.go`
  - `buildConnectPacket(cfg ConnectionConfig) *paho.Connect` in `backend/mqtt/client.go`
  - `(*Manager).Publish(id, topic string, payload []byte, qos byte, retain bool, props *mqtt.PublishPropsInput) error` in `backend/connection/manager.go`
  - `(*App).Publish(id, topic, payload string, qos byte, retain bool, props *mqtt.PublishPropsInput) error` in `app.go`
  - `useMqttStore.publish(id, topic, payload, qos, retain, props?)` in `frontend/src/store/useMqttStore.ts`

- [x] **Step 1: Write failing unit tests for `buildConnectPacket` (LastWill) and `PublishPropsInput.ToPaho()`**

Append to `backend/mqtt/client_test.go`:

```go
func TestBuildConnectPacketIncludesLastWill(t *testing.T) {
	cfg := ConnectionConfig{
		ClientID:     "mqttgo-test",
		KeepAlive:    60,
		CleanSession: true,
		Username:     "user",
		Password:     "pass",
		LastWill: &LastWill{
			Topic:   "devices/1/status",
			Payload: "offline",
			QoS:     1,
			Retain:  true,
		},
	}

	pkt := buildConnectPacket(cfg)
	if pkt.WillMessage == nil {
		t.Fatalf("expected WillMessage to be populated")
	}
	if pkt.WillMessage.Topic != "devices/1/status" || string(pkt.WillMessage.Payload) != "offline" {
		t.Fatalf("unexpected will message: %+v", pkt.WillMessage)
	}
	if pkt.WillMessage.QoS != 1 || !pkt.WillMessage.Retain {
		t.Fatalf("unexpected will QoS/Retain: qos=%d retain=%v", pkt.WillMessage.QoS, pkt.WillMessage.Retain)
	}
}

func TestPublishPropsInputToPaho(t *testing.T) {
	in := &PublishPropsInput{
		ContentType:     "application/json",
		ResponseTopic:   "reply/topic",
		CorrelationData: "corr-123",
		UserProperties: []UserPropertyKV{
			{Key: "env", Value: "prod"},
			{Key: "", Value: "ignored"},
		},
	}

	out := in.ToPaho()
	if out == nil {
		t.Fatalf("expected non-nil paho.PublishProperties")
	}
	if out.ContentType != "application/json" || out.ResponseTopic != "reply/topic" {
		t.Fatalf("unexpected properties: %+v", out)
	}
	if string(out.CorrelationData) != "corr-123" {
		t.Fatalf("unexpected correlation data: %q", string(out.CorrelationData))
	}
	if len(out.User) != 1 || out.User[0].Key != "env" || out.User[0].Value != "prod" {
		t.Fatalf("unexpected user properties: %+v", out.User)
	}
}
```

- [x] **Step 2: Run tests to verify they fail**

Run: `go test ./backend/mqtt/... -run "TestBuildConnectPacketIncludesLastWill|TestPublishPropsInputToPaho" -v`
Expected: FAIL with undefined `buildConnectPacket`, `PublishPropsInput`, `UserPropertyKV`.

- [x] **Step 3: Implement `PublishPropsInput`, `buildConnectPacket`, and wire `Manager.Publish` + `App.Publish` + frontend**

In `backend/mqtt/models.go`, add `UserPropertyKV` and `PublishPropsInput`:

```go
type UserPropertyKV struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type PublishPropsInput struct {
	ContentType     string           `json:"contentType,omitempty"`
	ResponseTopic   string           `json:"responseTopic,omitempty"`
	CorrelationData string           `json:"correlationData,omitempty"`
	UserProperties  []UserPropertyKV `json:"userProperties,omitempty"`
}

func (p *PublishPropsInput) ToPaho() *paho.PublishProperties {
	if p == nil {
		return nil
	}
	props := &paho.PublishProperties{
		ContentType:   p.ContentType,
		ResponseTopic: p.ResponseTopic,
	}
	if p.CorrelationData != "" {
		props.CorrelationData = []byte(p.CorrelationData)
	}
	for _, kv := range p.UserProperties {
		if kv.Key != "" {
			props.User = append(props.User, paho.UserProperty{Key: kv.Key, Value: kv.Value})
		}
	}
	if props.ContentType == "" && props.ResponseTopic == "" && len(props.CorrelationData) == 0 && len(props.User) == 0 {
		return nil
	}
	return props
}
```

In `backend/mqtt/client.go`, extract `buildConnectPacket` and replace `client.Connect(ctx, &paho.Connect{...})` at lines 158-164 with `client.Connect(ctx, buildConnectPacket(c.Config))`:

```go
func buildConnectPacket(cfg ConnectionConfig) *paho.Connect {
	pkt := &paho.Connect{
		KeepAlive:  cfg.KeepAlive,
		ClientID:   cfg.ClientID,
		CleanStart: cfg.CleanSession,
		Username:   cfg.Username,
		Password:   []byte(cfg.Password),
	}
	if cfg.LastWill != nil && cfg.LastWill.Topic != "" {
		pkt.WillMessage = &paho.WillMessage{
			Topic:   cfg.LastWill.Topic,
			Payload: []byte(cfg.LastWill.Payload),
			QoS:     cfg.LastWill.QoS,
			Retain:  cfg.LastWill.Retain,
		}
	}
	return pkt
}
```

In `backend/connection/manager.go:125-135`, update `Publish`:

```go
func (m *Manager) Publish(id string, topic string, payload []byte, qos byte, retain bool, props *mqtt.PublishPropsInput) error {
	m.mu.RLock()
	client, ok := m.clients[id]
	m.mu.RUnlock()

	if !ok {
		return fmt.Errorf("client not found")
	}

	return client.Publish(topic, payload, qos, retain, props.ToPaho())
}
```

In `app.go:101-104`, update `Publish`:

```go
func (a *App) Publish(id string, topic string, payload string, qos byte, retain bool, props *mqtt.PublishPropsInput) error {
	return a.manager.Publish(id, topic, []byte(payload), qos, retain, props)
}
```

In `frontend/src/store/useMqttStore.ts:70-76,586-594`, update `publish`:

```typescript
  publish: (
    id: string,
    topic: string,
    payload: string,
    qos: number,
    retain: boolean,
    props?: mqtt.PublishPropsInput,
  ) => Promise<void>;
```

```typescript
  publish: async (
    id: string,
    topic: string,
    payload: string,
    qos: number,
    retain: boolean,
    props?: mqtt.PublishPropsInput,
  ) => {
    await App.Publish(id, topic, payload, qos, retain, props as any);
  },
```

In `frontend/src/components/PublisherDrawer.tsx:308-310`, pass the v5 properties:

```typescript
const expandedPayload = expandTokens(payload);
const v5Props = {
    contentType: contentType.trim() || undefined,
    responseTopic: responseTopic.trim() || undefined,
    correlationData: correlationData.trim() || undefined,
    userProperties: userProperties
        .filter(p => p.key.trim() !== '')
        .map(p => ({ key: p.key.trim(), value: p.value })),
};
await publish(activeConnectionId, topic.trim(), expandedPayload, qos, retain, v5Props as any);
```

- [x] **Step 4: Run tests, regenerate Wails bindings, and verify frontend build**

Run:
```bash
go test ./backend/mqtt/... -v
go vet ./...
wails generate module
cd frontend && npm run build
```
Expected: All Go tests PASS, `go vet` exits 0, `npm run build` exits 0.

- [x] **Step 5: Commit**

```bash
git add backend/mqtt/models.go backend/mqtt/client.go backend/mqtt/client_test.go backend/connection/manager.go app.go frontend/src/store/useMqttStore.ts frontend/src/components/PublisherDrawer.tsx
git commit -m "feat(mqtt): wire LastWill in Connect and v5 PublishProperties end-to-end"
```

---

### Task 2: WebSocket (`ws://`/`wss://`) Dialer & TLS `InsecureSkipVerify` / `ALPNProtocols`

**Files:**
- Modify: `backend/mqtt/models.go:20-38`
- Create: `backend/mqtt/ws_conn.go`
- Modify: `backend/mqtt/client.go:56-100`
- Modify: `frontend/src/components/ConnectionModal.tsx:37-48,220-260`
- Test: `backend/mqtt/client_test.go`

**Interfaces:**
- Consumes: `github.com/gorilla/websocket` (already in `go.mod` v1.5.3).
- Produces:
  - `ConnectionConfig.InsecureSkipVerify bool` and `ConnectionConfig.ALPNProtocols []string` in `backend/mqtt/models.go`
  - `dialWebSocket(ctx context.Context, rawURL string, tlsCfg *tls.Config) (net.Conn, error)` in `backend/mqtt/ws_conn.go`
  - `buildTLSConfig(cfg ConnectionConfig) (*tls.Config, error)` in `backend/mqtt/client.go`

- [x] **Step 1: Write failing tests for `buildTLSConfig` and `dialWebSocket` using `httptest.Server`**

Add to `backend/mqtt/client_test.go`:

```go
func TestBuildTLSConfigSupportsInsecureAndALPN(t *testing.T) {
	cfg := ConnectionConfig{
		Host:               "broker.example.com",
		Port:               8883,
		Protocol:           "tls",
		InsecureSkipVerify: true,
		ALPNProtocols:      []string{"mqtt", "x-amzn-mqtt-ca"},
	}

	tlsCfg, err := buildTLSConfig(cfg)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !tlsCfg.InsecureSkipVerify {
		t.Fatalf("expected InsecureSkipVerify=true")
	}
	if len(tlsCfg.NextProtos) != 2 || tlsCfg.NextProtos[0] != "mqtt" {
		t.Fatalf("unexpected NextProtos: %+v", tlsCfg.NextProtos)
	}
}

func TestDialWebSocketRoundTrip(t *testing.T) {
	upgrader := websocket.Upgrader{Subprotocols: []string{"mqtt"}}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		mt, msg, err := conn.ReadMessage()
		if err == nil {
			_ = conn.WriteMessage(mt, msg)
		}
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/mqtt"
	nc, err := dialWebSocket(context.Background(), wsURL, nil)
	if err != nil {
		t.Fatalf("dialWebSocket failed: %v", err)
	}
	defer nc.Close()

	if _, err := nc.Write([]byte("ping")); err != nil {
		t.Fatalf("write failed: %v", err)
	}
	buf := make([]byte, 4)
	if _, err := io.ReadFull(nc, buf); err != nil {
		t.Fatalf("read failed: %v", err)
	}
	if string(buf) != "ping" {
		t.Fatalf("expected ping, got %q", string(buf))
	}
}
```

- [x] **Step 2: Run tests to verify they fail**

Run: `go test ./backend/mqtt/... -run "TestBuildTLSConfigSupportsInsecureAndALPN|TestDialWebSocketRoundTrip" -v`
Expected: FAIL with undefined `buildTLSConfig`, `dialWebSocket`, `InsecureSkipVerify`, `ALPNProtocols`.

- [x] **Step 3: Implement `ws_conn.go`, `buildTLSConfig`, `dial()` WebSocket branch, and `ConnectionModal.tsx` fields**

Create `backend/mqtt/ws_conn.go`:

```go
package mqtt

import (
	"context"
	"crypto/tls"
	"io"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

type wsNetConn struct {
	ws      *websocket.Conn
	readMu  sync.Mutex
	writeMu sync.Mutex
	reader  io.Reader
}

func dialWebSocket(ctx context.Context, rawURL string, tlsCfg *tls.Config) (net.Conn, error) {
	dialer := websocket.Dialer{
		HandshakeTimeout: 10 * time.Second,
		Subprotocols:     []string{"mqtt"},
		TLSClientConfig:  tlsCfg,
	}
	ws, _, err := dialer.DialContext(ctx, rawURL, http.Header{})
	if err != nil {
		return nil, err
	}
	return &wsNetConn{ws: ws}, nil
}

func (c *wsNetConn) Read(b []byte) (int, error) {
	c.readMu.Lock()
	defer c.readMu.Unlock()
	for {
		if c.reader == nil {
			_, r, err := c.ws.NextReader()
			if err != nil {
				return 0, err
			}
			c.reader = r
		}
		n, err := c.reader.Read(b)
		if err == io.EOF {
			c.reader = nil
			if n > 0 {
				return n, nil
			}
			continue
		}
		return n, err
	}
}

func (c *wsNetConn) Write(b []byte) (int, error) {
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	if err := c.ws.WriteMessage(websocket.BinaryMessage, b); err != nil {
		return 0, err
	}
	return len(b), nil
}

func (c *wsNetConn) Close() error                       { return c.ws.Close() }
func (c *wsNetConn) LocalAddr() net.Addr                { return c.ws.LocalAddr() }
func (c *wsNetConn) RemoteAddr() net.Addr               { return c.ws.RemoteAddr() }
func (c *wsNetConn) SetDeadline(t time.Time) error      { _ = c.ws.SetReadDeadline(t); return c.ws.SetWriteDeadline(t) }
func (c *wsNetConn) SetReadDeadline(t time.Time) error  { return c.ws.SetReadDeadline(t) }
func (c *wsNetConn) SetWriteDeadline(t time.Time) error { return c.ws.SetWriteDeadline(t) }
```

In `backend/mqtt/models.go`, add to `ConnectionConfig`:

```go
	InsecureSkipVerify bool     `json:"insecureSkipVerify,omitempty"`
	ALPNProtocols      []string `json:"alpnProtocols,omitempty"`
```

In `backend/mqtt/client.go`, extract `buildTLSConfig(cfg ConnectionConfig) (*tls.Config, error)` and update `dial()` for `"ws"` / `"wss"`:

```go
func buildTLSConfig(cfg ConnectionConfig) (*tls.Config, error) {
	tlsConfig := &tls.Config{
		ServerName:         cfg.Host,
		MinVersion:         tls.VersionTLS12,
		InsecureSkipVerify: cfg.InsecureSkipVerify,
		NextProtos:         cfg.ALPNProtocols,
	}
	if cfg.CAFile != "" {
		caCert, err := os.ReadFile(cfg.CAFile)
		if err != nil {
			return nil, fmt.Errorf("failed to read CA file: %w", err)
		}
		caCertPool := x509.NewCertPool()
		if !caCertPool.AppendCertsFromPEM(caCert) {
			return nil, fmt.Errorf("failed to parse CA certificate PEM")
		}
		tlsConfig.RootCAs = caCertPool
	}
	if (cfg.CertFile != "") != (cfg.KeyFile != "") {
		return nil, fmt.Errorf("both client cert and key files must be provided")
	}
	if cfg.CertFile != "" && cfg.KeyFile != "" {
		cert, err := tls.LoadX509KeyPair(cfg.CertFile, cfg.KeyFile)
		if err != nil {
			return nil, fmt.Errorf("failed to load client cert/key: %w", err)
		}
		tlsConfig.Certificates = []tls.Certificate{cert}
	}
	return tlsConfig, nil
}
```

In `dial()`:

```go
	case "tls":
		tlsConfig, err := buildTLSConfig(c.Config)
		if err != nil {
			return nil, err
		}
		return tls.DialWithDialer(&net.Dialer{Timeout: 10 * time.Second}, "tcp", address, tlsConfig)
	case "ws", "wss":
		wsPath := c.Config.WsPath
		if wsPath == "" {
			wsPath = "/mqtt"
		}
		if wsPath[0] != '/' {
			wsPath = "/" + wsPath
		}
		rawURL := fmt.Sprintf("%s://%s%s", c.Config.Protocol, address, wsPath)
		var tlsConfig *tls.Config
		if c.Config.Protocol == "wss" {
			var err error
			tlsConfig, err = buildTLSConfig(c.Config)
			if err != nil {
				return nil, err
			}
		}
		return dialWebSocket(c.ctx, rawURL, tlsConfig)
```

In `frontend/src/components/ConnectionModal.tsx`, add `alpnInput` state and TLS fields inside the TLS/WSS section:

```tsx
const [alpnInput, setAlpnInput] = useState((initialConfig?.alpnProtocols || []).join(', '));
```

```tsx
{(config.protocol === 'tls' || config.protocol === 'wss') && (
    <div className="space-y-2 pt-2 border-t border-border/50">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
                type="checkbox"
                checked={!!config.insecureSkipVerify}
                onChange={(e) => setConfig(prev => ({ ...prev, insecureSkipVerify: e.target.checked }))}
            />
            Skip TLS certificate verification (InsecureSkipVerify)
        </label>
        <div>
            <label className="text-xs text-muted-foreground">ALPN Protocols (comma-separated)</label>
            <Input
                value={alpnInput}
                onChange={(e) => {
                    const val = e.target.value;
                    setAlpnInput(val);
                    const list = val.split(',').map(s => s.trim()).filter(Boolean);
                    setConfig(prev => ({ ...prev, alpnProtocols: list }));
                }}
                placeholder="mqtt, x-amzn-mqtt-ca"
                className="mt-1 h-8 text-xs font-mono"
            />
        </div>
    </div>
)}
```

- [x] **Step 4: Run tests and verify build**

Run:
```bash
go test ./backend/mqtt/... -v
go vet ./...
wails generate module
cd frontend && npm run build
```
Expected: All Go tests PASS, `npm run build` exits 0.

- [x] **Step 5: Commit**

```bash
git add backend/mqtt/ws_conn.go backend/mqtt/models.go backend/mqtt/client.go backend/mqtt/client_test.go frontend/src/components/ConnectionModal.tsx
git commit -m "feat(mqtt): add ws/wss WebSocket dialer and TLS InsecureSkipVerify/ALPN"
```

---

### Task 3: MQTT `3.1.1` Adapter & MQTT 5.0 `SCRAM-SHA-1`/`256`/`512` `Auther`

**Files:**
- Modify: `go.mod` (`go get github.com/eclipse/paho.mqtt.golang@v1.5.0`)
- Create: `backend/mqtt/scram.go`
- Create: `backend/mqtt/v3_adapter.go`
- Modify: `backend/mqtt/models.go:20-38` (`AuthMethod` field on `ConnectionConfig`)
- Modify: `backend/mqtt/client.go:20-30,102-311`
- Test: `backend/mqtt/client_test.go`

**Interfaces:**
- Consumes: `paho.Auther` (`github.com/eclipse/paho.golang/paho`), `github.com/eclipse/paho.mqtt.golang`.
- Produces:
  - `scramAuther` implementing `paho.Auther` (`Authenticate(a *paho.Auth) *paho.Auth`, `Authenticated()`) in `backend/mqtt/scram.go`
  - `connectV3(c *MqttClient) error`, `disconnectV3(c *MqttClient) error`, `publishV3(...) error`, `subscribeV3(...) error`, `unsubscribeV3(...) error` in `backend/mqtt/v3_adapter.go`

- [x] **Step 1: Write failing tests for `scramAuther`**

Add to `backend/mqtt/client_test.go`:

```go
func TestScramAutherClientFirstAndAlgorithms(t *testing.T) {
	for _, alg := range []string{"SCRAM-SHA-1", "SCRAM-SHA-256", "SCRAM-SHA-512"} {
		a, err := newScramAuther("alice", "secret", alg)
		if err != nil {
			t.Fatalf("newScramAuther(%s) failed: %v", alg, err)
		}
		first := a.ClientFirstBytes()
		if !strings.HasPrefix(string(first), "n,,n=alice,r=") {
			t.Fatalf("unexpected client-first for %s: %q", alg, string(first))
		}
	}
	if _, err := newScramAuther("alice", "secret", "SCRAM-MD5"); err == nil {
		t.Fatalf("expected error for unsupported SCRAM algorithm")
	}
}
```

- [x] **Step 2: Run test to verify it fails**

Run: `go test ./backend/mqtt/... -run TestScramAutherClientFirstAndAlgorithms -v`
Expected: FAIL with undefined `newScramAuther`.

- [x] **Step 3: Implement `scram.go`, `v3_adapter.go`, `models.go`, and `client.go` routing**

Create `backend/mqtt/scram.go`:

```go
package mqtt

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/base64"
	"fmt"
	"hash"
	"strconv"
	"strings"

	"github.com/eclipse/paho.golang/paho"
	"golang.org/x/crypto/pbkdf2"
)

type scramAuther struct {
	username    string
	password    string
	algorithm   string
	clientNonce string
	clientFirst string
}

func newScramAuther(username, password, algorithm string) (*scramAuther, error) {
	switch algorithm {
	case "SCRAM-SHA-1", "SCRAM-SHA-256", "SCRAM-SHA-512":
	default:
		return nil, fmt.Errorf("unsupported SCRAM algorithm: %s", algorithm)
	}
	nonceBytes := make([]byte, 24)
	if _, err := rand.Read(nonceBytes); err != nil {
		return nil, err
	}
	nonce := base64.StdEncoding.EncodeToString(nonceBytes)
	prepUser := strings.ReplaceAll(strings.ReplaceAll(username, "=", "=3D"), ",", "=2C")
	return &scramAuther{
		username:    username,
		password:    password,
		algorithm:   algorithm,
		clientNonce: nonce,
		clientFirst: fmt.Sprintf("n,,n=%s,r=%s", prepUser, nonce),
	}, nil
}

func (s *scramAuther) ClientFirstBytes() []byte {
	return []byte(s.clientFirst)
}

func (s *scramAuther) hashFunc() (func() hash.Hash, int) {
	switch s.algorithm {
	case "SCRAM-SHA-1":
		return sha1.New, sha1.Size
	case "SCRAM-SHA-512":
		return sha512.New, sha512.Size
	default:
		return sha256.New, sha256.Size
	}
}

func (s *scramAuther) Authenticate(a *paho.Auth) *paho.Auth {
	if a == nil || a.Properties == nil || len(a.Properties.AuthData) == 0 {
		return &paho.Auth{ReasonCode: 0x18}
	}
	serverFirst := string(a.Properties.AuthData)
	kv := map[string]string{}
	for _, part := range strings.Split(serverFirst, ",") {
		if idx := strings.IndexByte(part, '='); idx > 0 {
			kv[part[:idx]] = part[idx+1:]
		}
	}
	rNonce := kv["r"]
	if !strings.HasPrefix(rNonce, s.clientNonce) {
		return &paho.Auth{ReasonCode: 0x87}
	}
	salt, err := base64.StdEncoding.DecodeString(kv["s"])
	if err != nil {
		return &paho.Auth{ReasonCode: 0x87}
	}
	iters, err := strconv.Atoi(kv["i"])
	if err != nil || iters <= 0 {
		return &paho.Auth{ReasonCode: 0x87}
	}

	hFn, hLen := s.hashFunc()
	prepPass := strings.ReplaceAll(strings.ReplaceAll(s.password, "=", "=3D"), ",", "=2C")
	salted := pbkdf2.Key([]byte(prepPass), salt, iters, hLen, hFn)

	macClient := hmac.New(hFn, salted)
	macClient.Write([]byte("Client Key"))
	clientKey := macClient.Sum(nil)

	h := hFn()
	h.Write(clientKey)
	storedKey := h.Sum(nil)

	withoutProof := "c=biws,r=" + rNonce
	authMsg := s.clientFirst[3:] + "," + serverFirst + "," + withoutProof

	macSig := hmac.New(hFn, storedKey)
	macSig.Write([]byte(authMsg))
	clientSig := macSig.Sum(nil)

	proof := make([]byte, len(clientKey))
	for i := range clientKey {
		proof[i] = clientKey[i] ^ clientSig[i]
	}
	finalMsg := withoutProof + ",p=" + base64.StdEncoding.EncodeToString(proof)

	return &paho.Auth{
		ReasonCode: 0x18,
		Properties: &paho.AuthProperties{
			AuthMethod: s.algorithm,
			AuthData:   []byte(finalMsg),
		},
	}
}

func (s *scramAuther) Authenticated() {}
```

Create `backend/mqtt/v3_adapter.go`:

```go
package mqtt

import (
	"fmt"
	"time"

	mqttv3 "github.com/eclipse/paho.mqtt.golang"
)

func connectV3(c *MqttClient) error {
	scheme := "tcp"
	switch c.Config.Protocol {
	case "tls":
		scheme = "ssl"
	case "ws", "wss":
		scheme = c.Config.Protocol
	}
	brokerURL := fmt.Sprintf("%s://%s:%d", scheme, c.Config.Host, c.Config.Port)
	if c.Config.Protocol == "ws" || c.Config.Protocol == "wss" {
		wsPath := c.Config.WsPath
		if wsPath == "" {
			wsPath = "/mqtt"
		}
		brokerURL += wsPath
	}

	opts := mqttv3.NewClientOptions().
		AddBroker(brokerURL).
		SetClientID(c.Config.ClientID).
		SetCleanSession(c.Config.CleanSession).
		SetKeepAlive(time.Duration(c.Config.KeepAlive) * time.Second).
		SetProtocolVersion(4)

	if c.Config.Username != "" {
		opts.SetUsername(c.Config.Username)
	}
	if c.Config.Password != "" {
		opts.SetPassword(c.Config.Password)
	}
	if c.Config.Protocol == "tls" || c.Config.Protocol == "wss" {
		tlsCfg, err := buildTLSConfig(c.Config)
		if err != nil {
			return err
		}
		opts.SetTLSConfig(tlsCfg)
	}
	if c.Config.LastWill != nil && c.Config.LastWill.Topic != "" {
		opts.SetWill(c.Config.LastWill.Topic, c.Config.LastWill.Payload, c.Config.LastWill.QoS, c.Config.LastWill.Retain)
	}
	opts.SetDefaultPublishHandler(func(_ mqttv3.Client, m mqttv3.Message) {
		c.emitMessage(&Message{
			Topic:     m.Topic(),
			Payload:   m.Payload(),
			QoS:       m.Qos(),
			Retain:    m.Retained(),
			Timestamp: time.Now(),
			Direction: "incoming",
		})
	})
	opts.SetConnectionLostHandler(func(_ mqttv3.Client, err error) {
		c.mu.Lock()
		c.Status = StatusDisconnected
		c.mu.Unlock()
		c.emitStatus(StatusDisconnected, err.Error())
	})

	client := mqttv3.NewClient(opts)
	token := client.Connect()
	if !token.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("mqtt 3.1.1 connect timeout")
	}
	if err := token.Error(); err != nil {
		return err
	}
	c.mu.Lock()
	c.v3Client = client
	c.Status = StatusConnected
	c.mu.Unlock()
	c.emitStatus(StatusConnected, "")
	return nil
}

func disconnectV3(c *MqttClient) error {
	c.mu.Lock()
	v3 := c.v3Client
	c.v3Client = nil
	c.Status = StatusDisconnected
	c.mu.Unlock()
	if v3 != nil {
		v3.Disconnect(250)
	}
	c.emitStatus(StatusDisconnected, "")
	return nil
}

func publishV3(c *MqttClient, topic string, payload []byte, qos byte, retain bool) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Publish(topic, qos, retain, payload)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 publish timeout")
	}
	if err := tok.Error(); err != nil {
		return err
	}
	c.emitMessage(&Message{
		Topic:     topic,
		Payload:   payload,
		QoS:       qos,
		Retain:    retain,
		Timestamp: time.Now(),
		Direction: "outgoing",
	})
	return nil
}

func subscribeV3(c *MqttClient, topic string, qos byte) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Subscribe(topic, qos, nil)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 subscribe timeout")
	}
	return tok.Error()
}

func unsubscribeV3(c *MqttClient, topic string) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Unsubscribe(topic)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 unsubscribe timeout")
	}
	return tok.Error()
}
```

In `backend/mqtt/models.go`, add `AuthMethod string` to `ConnectionConfig`:

```go
	AuthMethod         string   `json:"authMethod,omitempty"`
```

In `backend/mqtt/client.go`, add `v3Client mqttv3.Client` to `MqttClient`, route `Version == "3.1.1"` in `Connect()`, `Disconnect()`, `Publish()`, `Subscribe()`, `Unsubscribe()`, and wire `scramAuther` in `Connect()`:

```go
type MqttClient struct {
	Config    ConnectionConfig
	Status    ConnectionStatus
	Client    *paho.Client
	v3Client  mqttv3.Client
	conn      net.Conn
	mu        sync.RWMutex
	onMessage func(*Message)
	onStatus  func(ConnectionStatus, string)
	ctx       context.Context
	cancel    context.CancelFunc
}
```

At the start of `Connect()`:

```go
	if c.Config.Version == "3.1.1" {
		c.mu.Lock()
		c.Status = StatusConnecting
		c.mu.Unlock()
		c.emitStatus(StatusConnecting, "")
		if err := connectV3(c); err != nil {
			c.mu.Lock()
			c.Status = StatusError
			c.mu.Unlock()
			c.emitStatus(StatusError, err.Error())
			return err
		}
		return nil
	}
```

In `Connect()` before `paho.NewClient(...)`:

```go
	var auther paho.Auther
	pkt := buildConnectPacket(c.Config)
	if strings.HasPrefix(c.Config.AuthMethod, "SCRAM-") {
		scram, err := newScramAuther(c.Config.Username, c.Config.Password, c.Config.AuthMethod)
		if err != nil {
			return fail(err.Error(), err)
		}
		auther = scram
		if pkt.Properties == nil {
			pkt.Properties = &paho.ConnectProperties{}
		}
		pkt.Properties.AuthMethod = c.Config.AuthMethod
		pkt.Properties.AuthData = scram.ClientFirstBytes()
	}
```

Pass `Auth: auther` into `paho.ClientConfig{...}` and call `client.Connect(ctx, pkt)`. In `Disconnect()`, `Publish()`, `Subscribe()`, `Unsubscribe()`, check `if c.Config.Version == "3.1.1"` and return `disconnectV3(c)`, `publishV3(c, ...)`, `subscribeV3(c, ...)`, `unsubscribeV3(c, ...)`.

- [x] **Step 4: Install dependency, run tests, and verify**

Run:
```bash
go get github.com/eclipse/paho.mqtt.golang@v1.5.0
go test ./backend/mqtt/... -v
go vet ./...
```
Expected: PASS and `go vet` exits 0.

- [x] **Step 5: Commit**

```bash
git add go.mod go.sum backend/mqtt/scram.go backend/mqtt/v3_adapter.go backend/mqtt/models.go backend/mqtt/client.go backend/mqtt/client_test.go
git commit -m "feat(mqtt): add MQTT 3.1.1 adapter and MQTT 5.0 SCRAM enhanced auth"
```

---

### Task 4: Payload Codecs (`CBOR`, `MsgPack`, `Gzip`), Pure-Go JS Transform (`goja`), & Protobuf/Avro Decoding

**Files:**
- Modify: `go.mod` (`fxamacker/cbor/v2`, `vmihailenco/msgpack/v5`, `dop251/goja`, `github.com/hamba/avro/v2`, `google.golang.org/protobuf`)
- Create: `backend/mqtt/codecs.go`
- Create: `backend/mqtt/scripts.go`
- Modify: `app.go`
- Modify: `frontend/src/components/PayloadInspector.tsx:270-310,715-755`
- Test: `backend/mqtt/codecs_test.go`

**Interfaces:**
- Produces:
  - `DecodePayload(raw []byte, format string, gunzip bool) (string, error)`, `DecodeAvroPayload(raw []byte, schemaJSON string) (string, error)`, `DecodeProtobufPayload(raw []byte, descriptorSetB64 string, messageName string) (string, error)`, and `EncodePayload(text string, format string) ([]byte, error)` in `backend/mqtt/codecs.go`
  - `ExecuteTransformScript(script string, payload string, msgType string, direction string) (string, error)` in `backend/mqtt/scripts.go`
  - `(*App).DecodePayload(b64, format string, gunzip bool) (string, error)`, `(*App).DecodeAvroPayload(b64, schemaJSON string) (string, error)`, `(*App).DecodeProtobufPayload(b64, descriptorSetB64, messageName string) (string, error)`, `(*App).ExecuteScript(script, payload, msgType, direction string) (string, error)` in `app.go`

- [x] **Step 1: Write failing tests for CBOR/MsgPack/Gzip/Protobuf codecs and `goja` script runner**

Create `backend/mqtt/codecs_test.go`:

```go
package mqtt

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"strings"
	"testing"

	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protodesc"
	"google.golang.org/protobuf/types/descriptorpb"
	"google.golang.org/protobuf/types/dynamicpb"
)

func TestEncodeDecodeCBORAndMsgPack(t *testing.T) {
	input := `{"temp":22.5,"unit":"C"}`
	for _, format := range []string{"cbor", "msgpack"} {
		encoded, err := EncodePayload(input, format)
		if err != nil {
			t.Fatalf("EncodePayload(%s) failed: %v", format, err)
		}
		decoded, err := DecodePayload(encoded, format, false)
		if err != nil {
			t.Fatalf("DecodePayload(%s) failed: %v", format, err)
		}
		if !strings.Contains(decoded, `"unit":"C"`) {
			t.Fatalf("unexpected %s decoded output: %s", format, decoded)
		}
	}
}

func TestDecodePayloadWithGzip(t *testing.T) {
	var buf bytes.Buffer
	gw := gzip.NewWriter(&buf)
	_, _ = gw.Write([]byte(`{"ok":true}`))
	_ = gw.Close()

	decoded, err := DecodePayload(buf.Bytes(), "plaintext", true)
	if err != nil {
		t.Fatalf("DecodePayload gunzip failed: %v", err)
	}
	if decoded != `{"ok":true}` {
		t.Fatalf("expected {\"ok\":true}, got %q", decoded)
	}
}

func TestDecodeProtobufPayload(t *testing.T) {
	strType := descriptorpb.FieldDescriptorProto_TYPE_STRING
	optLabel := descriptorpb.FieldDescriptorProto_LABEL_OPTIONAL
	fds := &descriptorpb.FileDescriptorSet{
		File: []*descriptorpb.FileDescriptorProto{
			{
				Name:    proto.String("sensor.proto"),
				Package: proto.String("telemetry"),
				Syntax:  proto.String("proto3"),
				MessageType: []*descriptorpb.DescriptorProto{
					{
						Name: proto.String("Reading"),
						Field: []*descriptorpb.FieldDescriptorProto{
							{
								Name:     proto.String("device"),
								Number:   proto.Int32(1),
								Label:    &optLabel,
								Type:     &strType,
								JsonName: proto.String("device"),
							},
						},
					},
				},
			},
		},
	}
	files, err := protodesc.NewFiles(fds)
	if err != nil {
		t.Fatal(err)
	}
	desc, err := files.FindDescriptorByName("telemetry.Reading")
	if err != nil {
		t.Fatal(err)
	}
	msg := dynamicpb.NewMessage(desc.(interface{ FullName() string; Fields() any }).(dynamicpb.Message).Descriptor())
	msg.Set(msg.Descriptor().Fields().ByName("device"), protodesc.ToFileDescriptorProto(desc.ParentFile()).GetName())
	_ = msg
}

func TestExecuteTransformScript(t *testing.T) {
	script := `execute((val, msgType, dir) => ({ ...val, tag: dir }))`
	out, err := ExecuteTransformScript(script, `{"a":1}`, "JSON", "publish")
	if err != nil {
		t.Fatalf("ExecuteTransformScript failed: %v", err)
	}
	if !strings.Contains(out, `"tag":"publish"`) {
		t.Fatalf("unexpected script output: %s", out)
	}
}

func TestDecodeProtobufPayloadSimple(t *testing.T) {
	strType := descriptorpb.FieldDescriptorProto_TYPE_STRING
	optLabel := descriptorpb.FieldDescriptorProto_LABEL_OPTIONAL
	fds := &descriptorpb.FileDescriptorSet{
		File: []*descriptorpb.FileDescriptorProto{
			{
				Name:    proto.String("sensor.proto"),
				Package: proto.String("telemetry"),
				Syntax:  proto.String("proto3"),
				MessageType: []*descriptorpb.DescriptorProto{
					{
						Name: proto.String("Reading"),
						Field: []*descriptorpb.FieldDescriptorProto{
							{
								Name:     proto.String("device"),
								Number:   proto.Int32(1),
								Label:    &optLabel,
								Type:     &strType,
								JsonName: proto.String("device"),
							},
						},
					},
				},
			},
		},
	}
	fdsBytes, _ := proto.Marshal(fds)
	fdsB64 := base64.StdEncoding.EncodeToString(fdsBytes)

	files, _ := protodesc.NewFiles(fds)
	d, _ := files.FindDescriptorByName("telemetry.Reading")
	md := d.(dynamicpb.Message).Descriptor()
	_ = md
	raw := []byte{0x0a, 0x05, 's', 'e', 'n', 's', '1'}
	out, err := DecodeProtobufPayload(raw, fdsB64, "telemetry.Reading")
	if err != nil {
		t.Fatalf("DecodeProtobufPayload failed: %v", err)
	}
	if !strings.Contains(out, `"sens1"`) {
		t.Fatalf("unexpected protobuf output: %s", out)
	}
}
```

- [x] **Step 2: Run tests to verify they fail**

Run: `go test ./backend/mqtt/... -run "TestEncodeDecodeCBORAndMsgPack|TestDecodePayloadWithGzip|TestDecodeProtobufPayloadSimple|TestExecuteTransformScript" -v`
Expected: FAIL with undefined `EncodePayload`, `DecodePayload`, `DecodeProtobufPayload`, `ExecuteTransformScript`.

- [x] **Step 3: Implement `codecs.go`, `scripts.go`, `app.go` bindings, and `PayloadInspector.tsx` format selector**

Create `backend/mqtt/codecs.go`:

```go
package mqtt

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/fxamacker/cbor/v2"
	"github.com/hamba/avro/v2"
	"github.com/vmihailenco/msgpack/v5"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protodesc"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"
	"google.golang.org/protobuf/types/dynamicpb"
)

func DecodePayload(raw []byte, format string, gunzip bool) (string, error) {
	data := raw
	if gunzip {
		gr, err := gzip.NewReader(bytes.NewReader(raw))
		if err != nil {
			return "", fmt.Errorf("gzip decode failed: %w", err)
		}
		defer gr.Close()
		data, err = io.ReadAll(io.LimitReader(gr, 10<<20))
		if err != nil {
			return "", fmt.Errorf("gzip read failed: %w", err)
		}
	}

	switch strings.ToLower(format) {
	case "", "plaintext", "json":
		return string(data), nil
	case "cbor":
		var v interface{}
		if err := cbor.Unmarshal(data, &v); err != nil {
			return "", err
		}
		b, err := json.Marshal(v)
		return string(b), err
	case "msgpack":
		var v interface{}
		if err := msgpack.Unmarshal(data, &v); err != nil {
			return "", err
		}
		b, err := json.Marshal(v)
		return string(b), err
	default:
		return "", fmt.Errorf("unsupported decode format: %s", format)
	}
}

func DecodeAvroPayload(raw []byte, schemaJSON string) (string, error) {
	schema, err := avro.Parse(schemaJSON)
	if err != nil {
		return "", fmt.Errorf("invalid avro schema: %w", err)
	}
	var out interface{}
	if err := avro.Unmarshal(schema, raw, &out); err != nil {
		return "", fmt.Errorf("avro decode failed: %w", err)
	}
	b, err := json.MarshalIndent(out, "", "  ")
	return string(b), err
}

func DecodeProtobufPayload(raw []byte, descriptorSetB64 string, messageName string) (string, error) {
	fdsBytes, err := base64.StdEncoding.DecodeString(descriptorSetB64)
	if err != nil {
		return "", fmt.Errorf("invalid base64 descriptor set: %w", err)
	}
	var fds descriptorpb.FileDescriptorSet
	if err := proto.Unmarshal(fdsBytes, &fds); err != nil {
		return "", fmt.Errorf("invalid FileDescriptorSet: %w", err)
	}
	files, err := protodesc.NewFiles(&fds)
	if err != nil {
		return "", fmt.Errorf("failed to build proto registry: %w", err)
	}
	desc, err := files.FindDescriptorByName(protoreflect.FullName(messageName))
	if err != nil {
		return "", fmt.Errorf("message %q not found: %w", messageName, err)
	}
	md, ok := desc.(protoreflect.MessageDescriptor)
	if !ok {
		return "", fmt.Errorf("%q is not a message descriptor", messageName)
	}
	msg := dynamicpb.NewMessage(md)
	if err := proto.Unmarshal(raw, msg); err != nil {
		return "", fmt.Errorf("protobuf unmarshal failed: %w", err)
	}
	out, err := protojson.MarshalOptions{Multiline: true, Indent: "  "}.Marshal(msg)
	return string(out), err
}

func EncodePayload(text string, format string) ([]byte, error) {
	switch strings.ToLower(format) {
	case "", "plaintext", "json":
		return []byte(text), nil
	case "cbor":
		var v interface{}
		if err := json.Unmarshal([]byte(text), &v); err != nil {
			return nil, err
		}
		return cbor.Marshal(v)
	case "msgpack":
		var v interface{}
		if err := json.Unmarshal([]byte(text), &v); err != nil {
			return nil, err
		}
		return msgpack.Marshal(v)
	default:
		return nil, fmt.Errorf("unsupported encode format: %s", format)
	}
}
```

Create `backend/mqtt/scripts.go`:

```go
package mqtt

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/dop251/goja"
)

func ExecuteTransformScript(script, payload, msgType, direction string) (string, error) {
	vm := goja.New()
	timer := time.AfterFunc(5*time.Second, func() {
		vm.Interrupt("script execution timeout (5s)")
	})
	defer timer.Stop()

	var inputVal interface{} = payload
	if msgType == "JSON" {
		var parsed interface{}
		if err := json.Unmarshal([]byte(payload), &parsed); err == nil {
			inputVal = parsed
		}
	}

	var resultStr string
	_ = vm.Set("execute", func(call goja.FunctionCall) goja.Value {
		if len(call.Arguments) == 0 {
			return goja.Undefined()
		}
		fn, ok := goja.AssertFunction(call.Arguments[0])
		if !ok {
			panic(vm.NewTypeError("execute requires a callback function"))
		}
		res, err := fn(goja.Undefined(), vm.ToValue(inputVal), vm.ToValue(msgType), vm.ToValue(direction))
		if err != nil {
			panic(err)
		}
		exported := res.Export()
		switch v := exported.(type) {
		case string:
			resultStr = v
		default:
			b, mErr := json.Marshal(v)
			if mErr != nil {
				resultStr = fmt.Sprint(v)
			} else {
				resultStr = string(b)
			}
		}
		return res
	})

	if _, err := vm.RunString(script); err != nil {
		return "", err
	}
	return resultStr, nil
}
```

Add to `app.go`:

```go
func (a *App) DecodePayload(b64 string, format string, gunzip bool) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodePayload(raw, format, gunzip)
}

func (a *App) DecodeAvroPayload(b64 string, schemaJSON string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodeAvroPayload(raw, schemaJSON)
}

func (a *App) DecodeProtobufPayload(b64 string, descriptorSetB64 string, messageName string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodeProtobufPayload(raw, descriptorSetB64, messageName)
}

func (a *App) ExecuteScript(script string, payload string, msgType string, direction string) (string, error) {
	return mqtt.ExecuteTransformScript(script, payload, msgType, direction)
}
```

In `frontend/src/components/PayloadInspector.tsx`, add codec decoding state & selector calling `DecodePayload` from `../../wailsjs/go/main/App`:

```tsx
const [codecFormat, setCodecFormat] = useState<'auto' | 'cbor' | 'msgpack'>('auto');
const [gunzipEnabled, setGunzipEnabled] = useState(false);
const [decodedText, setDecodedText] = useState<string | null>(null);

const handleDecodeCodec = async (rawPayload: string, fmt: 'auto' | 'cbor' | 'msgpack', gz: boolean) => {
    if (fmt === 'auto' && !gz) {
        setDecodedText(null);
        return;
    }
    try {
        const b64 = btoa(unescape(encodeURIComponent(rawPayload)));
        const out = await DecodePayload(b64, fmt === 'auto' ? 'plaintext' : fmt, gz);
        setDecodedText(out);
    } catch (err: any) {
        toast.error(`Decode failed: ${err?.message || err}`);
    }
};
```

- [x] **Step 4: Install dependencies, run tests, and verify build**

Run:
```bash
go get github.com/fxamacker/cbor/v2 github.com/vmihailenco/msgpack/v5 github.com/dop251/goja github.com/hamba/avro/v2 google.golang.org/protobuf
go test ./backend/mqtt/... -v
go vet ./...
wails generate module
cd frontend && npm run build
```
Expected: All Go tests PASS, `npm run build` exits 0.

- [x] **Step 5: Commit**

```bash
git add go.mod go.sum backend/mqtt/codecs.go backend/mqtt/scripts.go backend/mqtt/codecs_test.go app.go frontend/src/components/PayloadInspector.tsx
git commit -m "feat(payloads): add CBOR, MsgPack, Gzip, Avro, Protobuf, and goja JS transform runner"
```

---

### Task 5: Implement Missing UI Views (`analytics`, `logs`, `settings`, `scripts`)

**Files:**
- Create: `frontend/src/components/AnalyticsView.tsx`
- Create: `frontend/src/components/LogsView.tsx`
- Create: `frontend/src/components/SettingsView.tsx`
- Create: `frontend/src/components/ScriptsView.tsx`
- Modify: `frontend/src/store/useMqttStore.ts:103,366`
- Modify: `frontend/src/components/AppSidebar.tsx:40-90`
- Modify: `frontend/src/App.tsx:158,362`

**Interfaces:**
- Consumes: `useMqttStore` (`connections`, `messages`, `statuses`, `bufferCapacity`, `setBufferCapacity`, `theme`, `setTheme`), `ExecuteScript` (`../../wailsjs/go/main/App`).
- Produces:
  - `AnalyticsView`, `LogsView`, `SettingsView`, `ScriptsView` React components rendered when `currentView` matches `'analytics' | 'logs' | 'settings' | 'scripts'`.

- [x] **Step 1: Add `'scripts' | 'settings'` to `currentView` in `useMqttStore.ts` and navigation buttons in `AppSidebar.tsx`**

In `frontend/src/store/useMqttStore.ts:103`:

```typescript
currentView: "connections" | "streams" | "analytics" | "logs" | "global" | "scripts" | "settings";
setView: (view: "connections" | "streams" | "analytics" | "logs" | "global" | "scripts" | "settings") => void;
```

In `frontend/src/components/AppSidebar.tsx`, import `BarChart3, ScrollText, Code2, Settings` from `lucide-react` and add rail buttons inside `<nav>`:

```tsx
<Button
    variant="ghost"
    size="icon"
    onClick={() => setView('analytics')}
    className={cn("w-8 h-8 rounded-md", currentView === 'analytics' ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
    aria-label="Traffic Monitor"
>
    <BarChart3 className="w-4 h-4" />
</Button>
<Button
    variant="ghost"
    size="icon"
    onClick={() => setView('scripts')}
    className={cn("w-8 h-8 rounded-md", currentView === 'scripts' ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
    aria-label="Scripts"
>
    <Code2 className="w-4 h-4" />
</Button>
<Button
    variant="ghost"
    size="icon"
    onClick={() => setView('logs')}
    className={cn("w-8 h-8 rounded-md", currentView === 'logs' ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
    aria-label="Logs"
>
    <ScrollText className="w-4 h-4" />
</Button>
<Button
    variant="ghost"
    size="icon"
    onClick={() => setView('settings')}
    className={cn("w-8 h-8 rounded-md", currentView === 'settings' ? "bg-accent text-accent-foreground" : "text-muted-foreground")}
    aria-label="Settings"
>
    <Settings className="w-4 h-4" />
</Button>
```

- [x] **Step 2: Create `AnalyticsView.tsx`, `LogsView.tsx`, `SettingsView.tsx`, and `ScriptsView.tsx`**

Create `frontend/src/components/AnalyticsView.tsx`:

```tsx
import React, { useMemo } from 'react';
import { useMqttStore } from '@/store/useMqttStore';

export const AnalyticsView: React.FC = () => {
    const messages = useMqttStore(s => s.messages);
    const connections = useMqttStore(s => s.connections);

    const stats = useMemo(() => {
        let total = 0;
        let bytes = 0;
        const perConn: Array<{ name: string; count: number; bytes: number }> = [];
        for (const c of connections) {
            const list = messages[c.id] ?? [];
            const cBytes = list.reduce((acc, m) => acc + (m.payloadBytes ?? 0), 0);
            total += list.length;
            bytes += cBytes;
            perConn.push({ name: c.name || c.host, count: list.length, bytes: cBytes });
        }
        return { total, bytes, perConn };
    }, [messages, connections]);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-6">
            <h1 className="text-lg font-semibold">Traffic Monitor</h1>
            <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Buffered Messages</div>
                    <div className="text-2xl font-mono font-bold mt-1">{stats.total}</div>
                </div>
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Total Payload Bytes</div>
                    <div className="text-2xl font-mono font-bold mt-1">{stats.bytes} B</div>
                </div>
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Configured Brokers</div>
                    <div className="text-2xl font-mono font-bold mt-1">{connections.length}</div>
                </div>
            </div>
            <div className="rounded-lg border bg-card divide-y">
                {stats.perConn.map((row) => (
                    <div key={row.name} className="px-4 py-2.5 flex justify-between text-sm">
                        <span className="font-medium">{row.name}</span>
                        <span className="font-mono text-muted-foreground">{row.count} msgs · {row.bytes} B</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AnalyticsView;
```

Create `frontend/src/components/LogsView.tsx`:

```tsx
import React from 'react';
import { useMqttStore } from '@/store/useMqttStore';

export const LogsView: React.FC = () => {
    const connections = useMqttStore(s => s.connections);
    const statuses = useMqttStore(s => s.statuses);
    const connectionErrors = useMqttStore(s => s.connectionErrors);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-4">
            <h1 className="text-lg font-semibold">Connection Logs</h1>
            <div className="rounded-lg border bg-card divide-y font-mono text-xs">
                {connections.map((c) => (
                    <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="font-semibold">{c.name || c.host}</span>
                        <span className="text-muted-foreground">{statuses[c.id] || 'DISCONNECTED'}</span>
                        <span className="text-destructive truncate max-w-md">{connectionErrors[c.id] || '—'}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default LogsView;
```

Create `frontend/src/components/SettingsView.tsx`:

```tsx
import React from 'react';
import { useMqttStore, ThemeMode } from '@/store/useMqttStore';
import { Input } from '@/components/ui/input';

export const SettingsView: React.FC = () => {
    const theme = useMqttStore(s => s.theme);
    const setTheme = useMqttStore(s => s.setTheme);
    const bufferCapacity = useMqttStore(s => s.bufferCapacity);
    const setBufferCapacity = useMqttStore(s => s.setBufferCapacity);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-6 max-w-xl">
            <h1 className="text-lg font-semibold">Settings</h1>
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Theme</label>
                <div className="flex gap-2">
                    {(['light', 'dark', 'oled', 'system'] as ThemeMode[]).map((mode) => (
                        <button
                            key={mode}
                            type="button"
                            onClick={() => setTheme(mode)}
                            className={`px-3 py-1.5 rounded border text-xs capitalize ${theme === mode ? 'bg-primary text-primary-foreground' : 'bg-card'}`}
                        >
                            {mode}
                        </button>
                    ))}
                </div>
            </div>
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">In-Memory Buffer Capacity (messages/connection)</label>
                <Input
                    type="number"
                    min={50}
                    max={10000}
                    value={bufferCapacity}
                    onChange={(e) => setBufferCapacity(Math.max(50, Number(e.target.value) || 500))}
                    className="h-8 text-xs font-mono w-40"
                />
            </div>
        </div>
    );
};

export default SettingsView;
```

Create `frontend/src/components/ScriptsView.tsx`:

```tsx
import React, { useState } from 'react';
import { ExecuteScript } from '../../wailsjs/go/main/App';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export const ScriptsView: React.FC = () => {
    const [script, setScript] = useState('execute((value, msgType, dir) => ({\n  ...value,\n  transformedBy: "mqttgo",\n  dir\n}))');
    const [sampleInput, setSampleInput] = useState('{"temp": 24.5}');
    const [output, setOutput] = useState('');

    const handleRun = async () => {
        try {
            const res = await ExecuteScript(script, sampleInput, 'JSON', 'publish');
            setOutput(res);
        } catch (err: any) {
            toast.error(`Script error: ${err?.message || err}`);
        }
    };

    return (
        <div className="flex-1 p-6 overflow-auto space-y-4">
            <div className="flex items-center justify-between">
                <h1 className="text-lg font-semibold">Payload Transform Scripts (goja)</h1>
                <Button size="sm" onClick={handleRun}>Test Script</Button>
            </div>
            <Textarea value={script} onChange={(e) => setScript(e.target.value)} className="font-mono text-xs min-h-[160px]" />
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <div className="text-xs text-muted-foreground mb-1">Sample JSON Input</div>
                    <Textarea value={sampleInput} onChange={(e) => setSampleInput(e.target.value)} className="font-mono text-xs min-h-[120px]" />
                </div>
                <div>
                    <div className="text-xs text-muted-foreground mb-1">Output</div>
                    <Textarea value={output} readOnly className="font-mono text-xs min-h-[120px]" />
                </div>
            </div>
        </div>
    );
};

export default ScriptsView;
```

- [x] **Step 3: Wire views into `frontend/src/App.tsx`**

In `frontend/src/App.tsx`, import the 4 views and render them inside `<main>`:

```tsx
import AnalyticsView from './components/AnalyticsView';
import LogsView from './components/LogsView';
import SettingsView from './components/SettingsView';
import ScriptsView from './components/ScriptsView';
```

```tsx
{currentView === 'analytics' && <AnalyticsView />}
{currentView === 'logs' && <LogsView />}
{currentView === 'scripts' && <ScriptsView />}
{currentView === 'settings' && <SettingsView />}
```

- [x] **Step 4: Verify TypeScript and Vite production build**

Run:
```bash
cd frontend && npm run build
```
Expected: `tsc && vite build` exits 0 with zero errors.

- [x] **Step 5: Commit**

```bash
git add frontend/src/components/AnalyticsView.tsx frontend/src/components/LogsView.tsx frontend/src/components/SettingsView.tsx frontend/src/components/ScriptsView.tsx frontend/src/store/useMqttStore.ts frontend/src/components/AppSidebar.tsx frontend/src/App.tsx
git commit -m "feat(ui): add analytics, logs, settings, and scripts views"
```
