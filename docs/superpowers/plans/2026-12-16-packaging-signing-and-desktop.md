# Packaging, Signing, and Desktop Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the packaging, macOS signing/notarization, native desktop menu, update-checking, CLI, and i18n gaps identified between `mqttgo` and `MQTTX.app` while preserving `mqttgo`'s small, CGO-free Wails v2 footprint.

**Architecture:** Metadata and version synchronization is anchored to `AppVersion` in `app.go` and propagated via `wails.json` and `build/darwin/Info.plist`. macOS signing, Hardened Runtime, entitlements, and notarization are automated via `build/darwin/entitlements.plist` and `Makefile` targets. Native menus (`backend/menu`), a stdlib-only GitHub Releases update checker (`backend/updater`), a shared-backend CLI (`cmd/mqttgo-cli`), and a minimal zero-dependency frontend i18n module (`frontend/src/i18n/index.ts`) are added as focused, independently testable units.

**Tech Stack:** Go `1.25.0`, Wails v2 (`github.com/wailsapp/wails/v2 v2.15.0`), `modernc.org/sqlite v1.48.2`, `github.com/eclipse/paho.golang v0.23.0`, React `^18.2.0`, Zustand `5.0.12`, TypeScript, Vite `^3.0.7`.

## Global Constraints

- Go version: `go 1.25.0` (`go.mod`).
- Go module path: `mqttgo` (no domain prefix; internal imports use `mqttgo/...`).
- SQLite driver: pure-Go `modernc.org/sqlite` (CGO-free build; do not introduce CGO dependencies).
- Single source of truth for version: `AppVersion` const in `app.go` (`"1.1.0"`).
- Exported methods on `*App` in `app.go` require regenerating Wails TS bindings (`wails generate module` or `wails build`) for frontend calls.
- Verification commands: `go vet ./...`, `go test ./...`, and `npm run build` in `frontend/`.

---

### Task 1: Sync `wails.json` and `build/darwin/Info.plist` with `AppVersion`

**Files:**
- Modify: `wails.json:1-13`
- Modify: `build/darwin/Info.plist:1-63`
- Test: `app_version_test.go`

**Interfaces:**
- Consumes: `AppVersion` const in `app.go` (`"1.1.0"`).
- Produces: Synchronized `wails.json` `info.productVersion` (`"1.1.0"`) and `build/darwin/Info.plist` template with `NSAppTransportSecurity` (`NSAllowsLocalNetworking: true`).

- [ ] **Step 1: Write the failing version-sync test**

Create `app_version_test.go`:

```go
package main

import (
	"encoding/json"
	"os"
	"testing"
)

func TestVersionConsistency(t *testing.T) {
	wailsRaw, err := os.ReadFile("wails.json")
	if err != nil {
		t.Fatalf("read wails.json: %v", err)
	}
	var wailsCfg struct {
		Info struct {
			ProductVersion string `json:"productVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(wailsRaw, &wailsCfg); err != nil {
		t.Fatalf("parse wails.json: %v", err)
	}
	if wailsCfg.Info.ProductVersion != AppVersion {
		t.Fatalf("wails.json info.productVersion = %q, want %q", wailsCfg.Info.ProductVersion, AppVersion)
	}

	pkgRaw, err := os.ReadFile("frontend/package.json")
	if err != nil {
		t.Fatalf("read frontend/package.json: %v", err)
	}
	var pkgCfg struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(pkgRaw, &pkgCfg); err != nil {
		t.Fatalf("parse frontend/package.json: %v", err)
	}
	if pkgCfg.Version != AppVersion {
		t.Fatalf("frontend/package.json version = %q, want %q", pkgCfg.Version, AppVersion)
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test -v -run TestVersionConsistency .`
Expected: FAIL with `wails.json info.productVersion = "", want "1.1.0"`

- [ ] **Step 3: Update `wails.json` and `build/darwin/Info.plist`**

Update `wails.json`:

```json
{
  "$schema": "https://wails.io/schemas/config.v2.json",
  "name": "mqttgo",
  "outputfilename": "mqttgo",
  "frontend:install": "npm install",
  "frontend:build": "npm run build",
  "frontend:dev:watcher": "npm run dev",
  "frontend:dev:serverUrl": "auto",
  "author": {
    "name": "Eklavya-MachineWise",
    "email": "eklavya.g@wathare.com"
  },
  "info": {
    "companyName": "Eklavya-MachineWise",
    "productName": "mqttgo",
    "productVersion": "1.1.0",
    "copyright": "Copyright (c) 2026 Eklavya-MachineWise",
    "comments": "Lightweight MQTT 5.0 desktop client"
  }
}
```

Update `build/darwin/Info.plist` to explicitly include `NSAppTransportSecurity` (`NSAllowsLocalNetworking`) so local broker connections (`localhost` / `127.0.0.1`) are always permitted in release builds:

```xml
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
    <dict>
        <key>CFBundlePackageType</key>
        <string>APPL</string>
        <key>CFBundleName</key>
        <string>{{.Info.ProductName}}</string>
        <key>CFBundleExecutable</key>
        <string>{{.OutputFilename}}</string>
        <key>CFBundleIdentifier</key>
        <string>com.wails.{{.Name}}</string>
        <key>CFBundleVersion</key>
        <string>{{.Info.ProductVersion}}</string>
        <key>CFBundleGetInfoString</key>
        <string>{{.Info.Comments}}</string>
        <key>CFBundleShortVersionString</key>
        <string>{{.Info.ProductVersion}}</string>
        <key>CFBundleIconFile</key>
        <string>iconfile</string>
        <key>LSMinimumSystemVersion</key>
        <string>10.13.0</string>
        <key>NSHighResolutionCapable</key>
        <string>true</string>
        <key>NSHumanReadableCopyright</key>
        <string>{{.Info.Copyright}}</string>
        <key>NSAppTransportSecurity</key>
        <dict>
            <key>NSAllowsLocalNetworking</key>
            <true/>
        </dict>
        {{if .Info.FileAssociations}}
        <key>CFBundleDocumentTypes</key>
        <array>
          {{range .Info.FileAssociations}}
          <dict>
            <key>CFBundleTypeExtensions</key>
            <array>
              <string>{{.Ext}}</string>
            </array>
            <key>CFBundleTypeName</key>
            <string>{{.Name}}</string>
            <key>CFBundleTypeRole</key>
            <string>{{.Role}}</string>
            <key>CFBundleTypeIconFile</key>
            <string>{{.IconName}}</string>
          </dict>
          {{end}}
        </array>
        {{end}}
        {{if .Info.Protocols}}
        <key>CFBundleURLTypes</key>
        <array>
          {{range .Info.Protocols}}
            <dict>
                <key>CFBundleURLName</key>
                <string>com.wails.{{.Scheme}}</string>
                <key>CFBundleURLSchemes</key>
                <array>
                    <string>{{.Scheme}}</string>
                </array>
                <key>CFBundleTypeRole</key>
                <string>{{.Role}}</string>
            </dict>
          {{end}}
        </array>
        {{end}}
    </dict>
</plist>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test -v -run TestVersionConsistency .`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add wails.json build/darwin/Info.plist app_version_test.go
git commit -m "build: sync wails.json productVersion with AppVersion and Info.plist"
```

---

### Task 2: macOS Signing, Hardened Runtime, Entitlements, and Notarization Targets

**Files:**
- Create: `build/darwin/entitlements.plist`
- Create: `build/darwin/entitlements_test.go`
- Create: `Makefile`

**Interfaces:**
- Consumes: `build/bin/mqttgo.app` produced by `wails build -platform darwin/universal`.
- Produces: `build/darwin/entitlements.plist` (minimal WKWebView-safe entitlements without `allow-jit` or `disable-library-validation`) and `Makefile` targets (`build-darwin`, `sign-darwin`, `notarize-darwin`, `verify-signing`).

- [ ] **Step 1: Write the failing entitlements validation test**

Create `build/darwin/entitlements_test.go`:

```go
package darwin_test

import (
	"encoding/xml"
	"os"
	"strings"
	"testing"
)

func TestEntitlementsPlistValidAndMinimal(t *testing.T) {
	data, err := os.ReadFile("entitlements.plist")
	if err != nil {
		t.Fatalf("read entitlements.plist: %v", err)
	}
	var doc any
	if err := xml.Unmarshal(data, &doc); err != nil {
		t.Fatalf("invalid XML in entitlements.plist: %v", err)
	}
	text := string(data)
	for _, forbidden := range []string{
		"com.apple.security.cs.allow-jit",
		"com.apple.security.cs.allow-unsigned-executable-memory",
		"com.apple.security.cs.disable-library-validation",
	} {
		if strings.Contains(text, forbidden) {
			t.Fatalf("entitlements.plist must not contain %s", forbidden)
		}
	}
	if !strings.Contains(text, "com.apple.security.network.client") {
		t.Fatalf("entitlements.plist must declare com.apple.security.network.client")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test -v ./build/darwin/...`
Expected: FAIL with `open entitlements.plist: no such file or directory`

- [ ] **Step 3: Create `build/darwin/entitlements.plist` and `Makefile`**

Create `build/darwin/entitlements.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.network.client</key>
    <true/>
</dict>
</plist>
```

Create `Makefile`:

```makefile
APP_BUNDLE := build/bin/mqttgo.app
DARWIN_ZIP := build/bin/mqttgo-darwin-universal.zip
ENTITLEMENTS := build/darwin/entitlements.plist
CODESIGN_IDENTITY ?= -
NOTARY_PROFILE ?= mqttgo-notary

.PHONY: build-darwin sign-darwin verify-signing notarize-darwin cli-build

build-darwin:
	wails build -platform darwin/universal

sign-darwin:
	codesign --force --deep --options runtime --timestamp \
		--entitlements $(ENTITLEMENTS) \
		--sign "$(CODESIGN_IDENTITY)" \
		$(APP_BUNDLE)

verify-signing:
	codesign --verify --deep --strict --verbose=2 $(APP_BUNDLE)
	codesign -d --entitlements :- $(APP_BUNDLE)

notarize-darwin: sign-darwin
	ditto -c -k --keepParent $(APP_BUNDLE) $(DARWIN_ZIP)
	xcrun notarytool submit $(DARWIN_ZIP) --keychain-profile "$(NOTARY_PROFILE)" --wait
	xcrun stapler staple $(APP_BUNDLE)
	spctl -a -t exec -vv $(APP_BUNDLE)

cli-build:
	go build -o build/bin/mqttgo-cli ./cmd/mqttgo-cli
```

- [ ] **Step 4: Run test to verify it passes**

Run: `go test -v ./build/darwin/... && plutil -lint build/darwin/entitlements.plist`
Expected: PASS and `build/darwin/entitlements.plist: OK`

- [ ] **Step 5: Commit**

```bash
git add build/darwin/entitlements.plist build/darwin/entitlements_test.go Makefile
git commit -m "build: add macOS entitlements, hardened runtime signing, and notarization targets"
```

---

### Task 3: Native `ApplicationMenu` and Keyboard Shortcuts

**Files:**
- Create: `backend/menu/menu.go`
- Create: `backend/menu/menu_test.go`
- Modify: `main.go:1-37`
- Modify: `frontend/src/App.tsx:42-120`

**Interfaces:**
- Consumes: `github.com/wailsapp/wails/v2/pkg/menu`, `github.com/wailsapp/wails/v2/pkg/menu/keys`, `github.com/wailsapp/wails/v2/pkg/runtime`.
- Produces: `menu.BuildAppMenu(getCtx func() context.Context) *wailsmenu.Menu` emitting Wails events `menu:new-connection`, `menu:export-messages`, `menu:toggle-explorer`, `menu:toggle-inspector`, `menu:toggle-publisher`, and `menu:check-updates`, wired in `main.go` and subscribed in `frontend/src/App.tsx`.

- [ ] **Step 1: Write the failing menu structure test**

Create `backend/menu/menu_test.go`:

```go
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test -v ./backend/menu/...`
Expected: FAIL with package `mqttgo/backend/menu` not found

- [ ] **Step 3: Implement `backend/menu/menu.go`, wire into `main.go`, and subscribe in `frontend/src/App.tsx`**

Create `backend/menu/menu.go`:

```go
package menu

import (
	"context"
	stdruntime "runtime"

	wailsmenu "github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/menu/keys"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

func emit(getCtx func() context.Context, event string) func(*wailsmenu.CallbackData) {
	return func(_ *wailsmenu.CallbackData) {
		ctx := getCtx()
		if ctx != nil {
			wailsruntime.EventsEmit(ctx, event)
		}
	}
}

// BuildAppMenu constructs the native desktop application menu.
func BuildAppMenu(getCtx func() context.Context) *wailsmenu.Menu {
	appMenu := wailsmenu.NewMenu()
	if stdruntime.GOOS == "darwin" {
		appMenu.Append(wailsmenu.AppMenu())
	}

	fileMenu := appMenu.AddSubmenu("File")
	fileMenu.AddText("New Connection", keys.CmdOrCtrl("n"), emit(getCtx, "menu:new-connection"))
	fileMenu.AddText("Export Messages", keys.CmdOrCtrl("e"), emit(getCtx, "menu:export-messages"))
	fileMenu.AddSeparator()
	fileMenu.AddText("Quit", keys.CmdOrCtrl("q"), func(_ *wailsmenu.CallbackData) {
		if ctx := getCtx(); ctx != nil {
			wailsruntime.Quit(ctx)
		}
	})

	editMenu := appMenu.AddSubmenu("Edit")
	editMenu.Append(wailsmenu.EditMenu())

	viewMenu := appMenu.AddSubmenu("View")
	viewMenu.AddText("Toggle Explorer", keys.CmdOrCtrl("b"), emit(getCtx, "menu:toggle-explorer"))
	viewMenu.AddText("Toggle Inspector", keys.CmdOrCtrl("i"), emit(getCtx, "menu:toggle-inspector"))
	viewMenu.AddText("Toggle Publisher", keys.CmdOrCtrl("p"), emit(getCtx, "menu:toggle-publisher"))
	viewMenu.AddSeparator()
	viewMenu.AddText("Reload", keys.CmdOrCtrl("r"), func(_ *wailsmenu.CallbackData) {
		if ctx := getCtx(); ctx != nil {
			wailsruntime.WindowReloadApp(ctx)
		}
	})

	windowMenu := appMenu.AddSubmenu("Window")
	windowMenu.Append(wailsmenu.WindowMenu())

	helpMenu := appMenu.AddSubmenu("Help")
	helpMenu.AddText("Check for Updates", nil, emit(getCtx, "menu:check-updates"))

	return appMenu
}
```

Update `main.go` to pass `Menu: appmenu.BuildAppMenu(func() context.Context { return app.ctx })`:

```go
package main

import (
	"context"
	"embed"
	appmenu "mqttgo/backend/menu"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := NewApp()

	err := wails.Run(&options.App{
		Title:  "mqttgo",
		Width:  1024,
		Height: 768,
		Menu:   appmenu.BuildAppMenu(func() context.Context { return app.ctx }),
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 27, G: 38, B: 54, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
```

In `frontend/src/App.tsx`, import `EventsOn` from `../wailsjs/runtime/runtime` and add a `useEffect` listener for the menu events:

```tsx
import { EventsOn } from '../wailsjs/runtime/runtime';
```

Inside `App()` in `frontend/src/App.tsx`:

```tsx
    useEffect(() => {
        const unsubs = [
            EventsOn('menu:toggle-explorer', () => toggleExplorer()),
            EventsOn('menu:toggle-inspector', () => toggleInspector()),
            EventsOn('menu:toggle-publisher', () => togglePublisher()),
            EventsOn('menu:new-connection', () => setIsAddBrokerModalOpen(true)),
            EventsOn('menu:export-messages', () => {
                if (activeConnectionId) {
                    exportMessages(activeConnectionId, 'json');
                }
            }),
            EventsOn('menu:check-updates', () => {
                toast.info('Checking for updates...');
            }),
        ];
        return () => unsubs.forEach(unsub => unsub());
    }, [activeConnectionId, exportMessages, toggleExplorer, toggleInspector, togglePublisher]);
```

- [ ] **Step 4: Run tests and frontend build**

Run: `go test -v ./backend/menu/... && go vet ./...`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add backend/menu/menu.go backend/menu/menu_test.go main.go frontend/src/App.tsx
git commit -m "feat: add native ApplicationMenu with keyboard shortcuts"
```

---

### Task 4: Lightweight GitHub Releases Update Checker

**Files:**
- Create: `backend/updater/updater.go`
- Create: `backend/updater/updater_test.go`
- Modify: `app.go:1-246`

**Interfaces:**
- Consumes: `AppVersion` const in `app.go`.
- Produces: `updater.UpdateInfo`, `updater.CheckLatest(ctx context.Context, apiURL string, currentVersion string) (UpdateInfo, error)`, and `(*App).CheckForUpdates() (updater.UpdateInfo, error)` in `app.go`.

- [ ] **Step 1: Write the failing update-checker test**

Create `backend/updater/updater_test.go`:

```go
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test -v ./backend/updater/...`
Expected: FAIL with package `mqttgo/backend/updater` not found

- [ ] **Step 3: Implement `backend/updater/updater.go` and bind `CheckForUpdates` in `app.go`**

Create `backend/updater/updater.go`:

```go
package updater

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const DefaultReleaseURL = "https://api.github.com/repos/Eklavya-MachineWise/mqttgo/releases/latest"

type UpdateInfo struct {
	CurrentVersion  string `json:"currentVersion"`
	LatestVersion   string `json:"latestVersion"`
	UpdateAvailable bool   `json:"updateAvailable"`
	ReleaseURL      string `json:"releaseUrl"`
	ReleaseNotes    string `json:"releaseNotes"`
	PublishedAt     string `json:"publishedAt"`
}

type githubRelease struct {
	TagName     string `json:"tag_name"`
	HTMLURL     string `json:"html_url"`
	Body        string `json:"body"`
	PublishedAt string `json:"published_at"`
}

func CheckLatest(ctx context.Context, apiURL string, currentVersion string) (UpdateInfo, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		return UpdateInfo{}, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "mqttgo/"+currentVersion)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return UpdateInfo{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return UpdateInfo{}, fmt.Errorf("release check returned HTTP %d", resp.StatusCode)
	}

	var rel githubRelease
	if err := json.NewDecoder(resp.Body).Decode(&rel); err != nil {
		return UpdateInfo{}, err
	}

	latest := strings.TrimPrefix(strings.TrimSpace(rel.TagName), "v")
	current := strings.TrimPrefix(strings.TrimSpace(currentVersion), "v")

	return UpdateInfo{
		CurrentVersion:  current,
		LatestVersion:   latest,
		UpdateAvailable: compareSemver(latest, current) > 0,
		ReleaseURL:      rel.HTMLURL,
		ReleaseNotes:    rel.Body,
		PublishedAt:     rel.PublishedAt,
	}, nil
}

func compareSemver(a, b string) int {
	pa := parseParts(a)
	pb := parseParts(b)
	for i := 0; i < 3; i++ {
		if pa[i] > pb[i] {
			return 1
		}
		if pa[i] < pb[i] {
			return -1
		}
	}
	return 0
}

func parseParts(v string) [3]int {
	var out [3]int
	core := strings.SplitN(v, "-", 2)[0]
	parts := strings.Split(core, ".")
	for i := 0; i < 3 && i < len(parts); i++ {
		n, _ := strconv.Atoi(parts[i])
		out[i] = n
	}
	return out
}
```

Add `CheckForUpdates` to `app.go` (importing `"mqttgo/backend/updater"`):

```go
// CheckForUpdates checks GitHub Releases for a newer mqttgo version.
func (a *App) CheckForUpdates() (updater.UpdateInfo, error) {
	return updater.CheckLatest(a.ctx, updater.DefaultReleaseURL, AppVersion)
}
```

- [ ] **Step 4: Run tests**

Run: `go test -v ./backend/updater/... && go vet ./...`
Expected: PASS and exit code 0.

- [ ] **Step 5: Commit**

```bash
git add backend/updater/updater.go backend/updater/updater_test.go app.go
git commit -m "feat: add stdlib GitHub Releases update checker"
```

---

### Task 5: `mqttgo-cli` Binary Target and Minimal Frontend i18n Scaffolding

**Files:**
- Create: `cmd/mqttgo-cli/main.go`
- Create: `cmd/mqttgo-cli/main_test.go`
- Create: `frontend/src/i18n/index.ts`
- Modify: `frontend/src/store/useMqttStore.ts`

**Interfaces:**
- Consumes: `mqtt.ConnectionConfig`, `mqtt.NewMqttClient`, `mqtt.StatusConnected` from `mqttgo/backend/mqtt`.
- Produces: `cmd/mqttgo-cli` (`pub` and `sub` subcommands) and `frontend/src/i18n/index.ts` (`Locale`, `t(locale, key)`).

- [ ] **Step 1: Write the failing CLI flag-parsing test**

Create `cmd/mqttgo-cli/main_test.go`:

```go
package main

import "testing"

func TestParseCLIArgsPub(t *testing.T) {
	opts, err := parseArgs([]string{
		"pub", "--host", "broker.emqx.io", "--port", "1883",
		"--topic", "sensors/temp", "--message", "22.5", "--qos", "1", "--retain",
	})
	if err != nil {
		t.Fatalf("parseArgs failed: %v", err)
	}
	if opts.Mode != "pub" || opts.Config.Host != "broker.emqx.io" || opts.Config.Port != 1883 {
		t.Fatalf("unexpected opts: %+v", opts)
	}
	if opts.Topic != "sensors/temp" || opts.Message != "22.5" || opts.QoS != 1 || !opts.Retain {
		t.Fatalf("unexpected pub fields: %+v", opts)
	}
}

func TestParseCLIArgsMissingTopic(t *testing.T) {
	if _, err := parseArgs([]string{"sub", "--host", "localhost"}); err == nil {
		t.Fatal("expected error when --topic is missing")
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `go test -v ./cmd/mqttgo-cli/...`
Expected: FAIL with `parseArgs` undefined

- [ ] **Step 3: Implement `cmd/mqttgo-cli/main.go`, `frontend/src/i18n/index.ts`, and `locale` store state**

Create `cmd/mqttgo-cli/main.go`:

```go
package main

import (
	"flag"
	"fmt"
	"mqttgo/backend/mqtt"
	"os"
	"os/signal"
	"syscall"
	"time"
)

type cliOptions struct {
	Mode    string
	Config  mqtt.ConnectionConfig
	Topic   string
	Message string
	QoS     int
	Retain  bool
}

func parseArgs(args []string) (cliOptions, error) {
	if len(args) == 0 || (args[0] != "pub" && args[0] != "sub") {
		return cliOptions{}, fmt.Errorf("usage: mqttgo-cli <pub|sub> [flags]")
	}
	opts := cliOptions{Mode: args[0]}
	fs := flag.NewFlagSet(args[0], flag.ContinueOnError)
	fs.StringVar(&opts.Config.Host, "host", "localhost", "MQTT broker host")
	fs.IntVar(&opts.Config.Port, "port", 1883, "MQTT broker port")
	fs.StringVar(&opts.Config.Protocol, "protocol", "tcp", "Protocol: tcp or tls")
	fs.StringVar(&opts.Config.ClientID, "client-id", fmt.Sprintf("mqttgo-cli-%d", time.Now().UnixNano()), "Client ID")
	fs.StringVar(&opts.Config.Username, "username", "", "Username")
	fs.StringVar(&opts.Config.Password, "password", "", "Password")
	fs.StringVar(&opts.Config.CAFile, "ca", "", "CA certificate path")
	fs.StringVar(&opts.Config.CertFile, "cert", "", "Client certificate path")
	fs.StringVar(&opts.Config.KeyFile, "key", "", "Client private key path")
	fs.StringVar(&opts.Topic, "topic", "", "MQTT topic (required)")
	fs.IntVar(&opts.QoS, "qos", 0, "QoS level (0, 1, 2)")
	if opts.Mode == "pub" {
		fs.StringVar(&opts.Message, "message", "", "Payload message")
		fs.BoolVar(&opts.Retain, "retain", false, "Retain flag")
	}
	if err := fs.Parse(args[1:]); err != nil {
		return cliOptions{}, err
	}
	if opts.Topic == "" {
		return cliOptions{}, fmt.Errorf("--topic is required")
	}
	opts.Config.Version = "5.0"
	opts.Config.KeepAlive = 60
	opts.Config.CleanSession = true
	return opts, nil
}

func main() {
	opts, err := parseArgs(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}

	connected := make(chan error, 1)
	client := mqtt.NewMqttClient(
		opts.Config,
		func(msg *mqtt.Message) {
			fmt.Printf("[%s] %s: %s\n", msg.Timestamp.Format(time.RFC3339), msg.Topic, string(msg.Payload))
		},
		func(status mqtt.ConnectionStatus, errStr string) {
			if status == mqtt.StatusConnected {
				select {
				case connected <- nil:
				default:
				}
			} else if status == mqtt.StatusError {
				select {
				case connected <- fmt.Errorf("%s", errStr):
				default:
				}
			}
		},
	)

	if err := client.Connect(); err != nil {
		fmt.Fprintf(os.Stderr, "connect error: %v\n", err)
		os.Exit(1)
	}
	if err := <-connected; err != nil {
		fmt.Fprintf(os.Stderr, "connection failed: %v\n", err)
		os.Exit(1)
	}
	defer client.Disconnect()

	if opts.Mode == "pub" {
		if err := client.Publish(opts.Topic, []byte(opts.Message), byte(opts.QoS), opts.Retain, nil); err != nil {
			fmt.Fprintf(os.Stderr, "publish error: %v\n", err)
			os.Exit(1)
		}
		return
	}

	if err := client.Subscribe(opts.Topic, byte(opts.QoS)); err != nil {
		fmt.Fprintf(os.Stderr, "subscribe error: %v\n", err)
		os.Exit(1)
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh
}
```

Create `frontend/src/i18n/index.ts`:

```ts
export type Locale = 'en' | 'zh';

const dictionaries: Record<Locale, Record<string, string>> = {
    en: {
        'nav.connections': 'Connections',
        'nav.globalStream': 'Global Stream',
        'action.newConnection': 'New Connection',
        'action.exportMessages': 'Export Messages',
        'action.checkUpdates': 'Check for Updates',
        'status.connected': 'Connected',
        'status.disconnected': 'Disconnected',
    },
    zh: {
        'nav.connections': '连接管理',
        'nav.globalStream': '全局消息流',
        'action.newConnection': '新建连接',
        'action.exportMessages': '导出消息',
        'action.checkUpdates': '检查更新',
        'status.connected': '已连接',
        'status.disconnected': '未连接',
    },
};

export function t(locale: Locale, key: string): string {
    return dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
}
```

In `frontend/src/store/useMqttStore.ts`, add `locale: Locale` and `setLocale: (locale: Locale) => void` to `MqttState` (importing `type { Locale } from '../i18n'`):

```ts
    locale: (localStorage.getItem('mqttgo-locale') as Locale) || 'en',
    setLocale: (locale: Locale) => {
        localStorage.setItem('mqttgo-locale', locale);
        set({ locale });
    },
```

- [ ] **Step 4: Run all tests, vet, CLI build, and frontend build**

Run:
```bash
go test ./...
go vet ./...
make cli-build
cd frontend && npm run build
```
Expected: All Go tests PASS, `go vet` exits 0, `build/bin/mqttgo-cli` builds cleanly, and `tsc && vite build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add cmd/mqttgo-cli/main.go cmd/mqttgo-cli/main_test.go frontend/src/i18n/index.ts frontend/src/store/useMqttStore.ts
git commit -m "feat: add mqttgo-cli subcommand binary and minimal frontend i18n scaffolding"
```
