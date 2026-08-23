# App Logo & Branding Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate `app_icon.png` and `landscape_logo.png` into Wails desktop build assets and frontend UI components.

**Architecture:** Copy asset files to canonical locations (`build/appicon.png` for OS builds and `frontend/src/assets/images/` for frontend bundler), then update `index.html`, `AppSidebar.tsx`, `BrokerNavigationSidebar.tsx`, and `App.tsx` to render the branded images with dark/light mode compatibility.

**Tech Stack:** React, Vite, TypeScript, Tailwind CSS, Wails v2 (Go)

## Global Constraints

- Wails desktop app icon must be located at `build/appicon.png` (used by Wails to generate OS icons).
- Frontend assets bundled by Vite should reside in `frontend/src/assets/images/` and imported as standard module imports.
- TypeScript build (`npm run build` in `frontend/`) and Go build (`go build ./...`) must pass cleanly without warnings/errors.

---

### Task 1: Asset Placement & Favicon Configuration

**Files:**
- Create: `build/appicon.png` (overwrite with `frontend/app_icon.png`)
- Create: `frontend/src/assets/images/app_icon.png`
- Create: `frontend/src/assets/images/landscape_logo.png`
- Modify: `frontend/index.html`

- [ ] **Step 1: Copy asset files into destination paths**

Run:
```bash
cp frontend/app_icon.png build/appicon.png
cp frontend/app_icon.png frontend/src/assets/images/app_icon.png
cp frontend/landscape_logo.png frontend/src/assets/images/landscape_logo.png
```

- [ ] **Step 2: Update `frontend/index.html` with app favicon**

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8"/>
    <meta content="width=device-width, initial-scale=1.0" name="viewport"/>
    <title>MQTTGO - Observational Engine</title>
    <link rel="icon" type="image/png" href="/src/assets/images/app_icon.png" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=Space+Grotesk:wght@500;700;900&family=JetBrains+Mono&display=swap" rel="stylesheet"/>
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"/>
</head>
<body>
<div id="root"></div>
<script src="./src/main.tsx" type="module"></script>
</body>
</html>
```

- [ ] **Step 3: Verify assets exist and are valid PNGs**

Run:
```bash
file build/appicon.png frontend/src/assets/images/app_icon.png frontend/src/assets/images/landscape_logo.png
```

---

### Task 2: Icon Rail & Empty State UI Branding

**Files:**
- Modify: `frontend/src/components/AppSidebar.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Update `frontend/src/components/AppSidebar.tsx`**

Import `appIcon` and replace the placeholder icon:
```tsx
import appIcon from '../assets/images/app_icon.png';
```
In the top branding element:
```tsx
            {/* Top: App Logo / Branding */}
            <div className="flex flex-col items-center gap-4">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center cursor-default overflow-hidden">
                            <img src={appIcon} alt="MQTTGO" className="w-8 h-8 rounded-lg object-contain" />
                        </div>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="font-semibold">
                        MQTTGO
                    </TooltipContent>
                </Tooltip>
```

- [ ] **Step 2: Update `frontend/src/App.tsx` empty state branding**

Import `appIcon`:
```tsx
import appIcon from './assets/images/app_icon.png';
```
In the "No Broker Selected" workspace empty state:
```tsx
                                        {!activeConnectionId ? (
                                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-card/20">
                                                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-md bg-card/40 border border-border p-2">
                                                    <img src={appIcon} alt="MQTTGO" className="w-full h-full object-contain rounded-xl" />
                                                </div>
                                                <h2 className="text-sm font-semibold text-foreground mb-1 tracking-tight">No Broker Selected</h2>
                                                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed mb-4">
                                                    Select a configured connection from the sidebar or add a new broker to begin monitoring MQTT streams.
                                                </p>
                                                <Button
                                                    size="sm"
                                                    onClick={() => setIsAddBrokerModalOpen(true)}
                                                    className="gap-1.5"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                    <span>Add New Broker</span>
                                                </Button>
                                            </div>
```

- [ ] **Step 3: Run TypeScript check**

Run: `cd frontend && npm run build`
Expected: Passes without TS errors.

---

### Task 3: Broker Navigation Sidebar Header Branding

**Files:**
- Modify: `frontend/src/components/BrokerNavigationSidebar.tsx`

- [ ] **Step 1: Update `frontend/src/components/BrokerNavigationSidebar.tsx` header**

Import `landscapeLogo`:
```tsx
import landscapeLogo from '../assets/images/landscape_logo.png';
```
In the header section (lines 150-174):
```tsx
            {/* Header: Logo / Title, Count, Add Button */}
            <div className="h-12 px-3 border-b border-border flex items-center justify-between shrink-0 bg-card/60">
                <div className="flex items-center gap-2 min-w-0">
                    <img src={landscapeLogo} alt="MQTTGO" className="h-6 w-auto object-contain shrink-0" />
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-mono shrink-0">
                        {connections.length}
                    </Badge>
                </div>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setIsAddBrokerOpen(true)}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                            aria-label="Add Broker"
                        >
                            <Plus className="w-4 h-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Add Broker</TooltipContent>
                </Tooltip>
            </div>
```

- [ ] **Step 2: Run TypeScript build**

Run: `cd frontend && npm run build`
Expected: Build passes.

---

### Task 4: Verification & End-to-End Build

- [ ] **Step 1: Run frontend typecheck and build**

Run:
```bash
cd /Users/eklavya/git-personal/mqttgo/frontend && npm run build
```
Expected: `tsc && vite build` succeeds and produces `dist/`.

- [ ] **Step 2: Run Go vet and build**

Run:
```bash
cd /Users/eklavya/git-personal/mqttgo && go vet ./... && go build ./...
```
Expected: Exits with code 0 without errors.
