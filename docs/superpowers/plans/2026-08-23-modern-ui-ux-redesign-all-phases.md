# Modern UI/UX Redesign Implementation Plan (All Phases)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform MQTTGo from a custom industrial monitoring dashboard into a dense, quiet, keyboard-first developer desktop tool (inspired by VS Code, Raycast, and shadcn/ui) featuring a Zinc-based dark theme, a structured sidebar with quiet broker cards, a hierarchical topic tree, compact log-style message streams with segmented topic syntax highlighting, a right-side message inspection Sheet with Pretty/Raw/Tree JSON viewers, a bottom publish drawer, and power-user search syntax.

**Architecture:** Update the design tokens to shadcn's Zinc palette (`#09090b`, `#18181b`, `#27272a`, `#a1a1aa`, `#fafafa`), add missing Radix primitives (`dropdown-menu`, `sheet`, `tabs`, `separator`, `input`, `textarea`, `switch`), and systematically redesign components: `Sidebar` navigation, quiet broker cards with `⋮` dropdowns, an interactive collapsible `TopicTree`, compact log-style `MessageStream` rows, right-side `MessageDetailSheet`, and a clean `PublisherDrawer`.

**Tech Stack:** React 18, Vite, TypeScript, Tailwind CSS, Radix UI primitives, Lucide React, Zustand 5, react-resizable-panels, cmdk, sonner, react-virtuoso.

## Global Constraints

- Backend binding contracts (`frontend/wailsjs/go/main/App.*` and `frontend/wailsjs/go/models.ts`) must remain untouched.
- Zero CGO dependencies on the Go backend; pure TypeScript/React/Tailwind changes in `frontend/`.
- `npm run build` (`tsc && vite build`) must pass cleanly after every task with 0 errors.
- Respect the Impeccable Product Register guidelines: dense, quiet, sharp (`rounded-md`), consistent 1px borders, no neon blurs, no side-stripe borders, no decorative animations.
- Ensure all interactive elements have keyboard accessibility, `aria-label` tags, and visible focus rings.

---

### Task 1: Zinc Dark Theme Tokens & Extended Radix UI Primitives

**Files:**
- Modify: `frontend/src/style.css`
- Modify: `frontend/tailwind.config.js`
- Create: `frontend/src/components/ui/dropdown-menu.tsx`
- Create: `frontend/src/components/ui/sheet.tsx`
- Create: `frontend/src/components/ui/tabs.tsx`
- Create: `frontend/src/components/ui/separator.tsx`
- Create: `frontend/src/components/ui/input.tsx`
- Create: `frontend/src/components/ui/textarea.tsx`
- Create: `frontend/src/components/ui/switch.tsx`

**Interfaces:**
- Consumes: `@radix-ui/react-dropdown-menu`, `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-separator`, `@radix-ui/react-switch`, `@/lib/utils`
- Produces: Zinc CSS variables, `DropdownMenu`, `Sheet`, `Tabs`, `Separator`, `Input`, `Textarea`, `Switch` components

- [ ] **Step 1: Update frontend/src/style.css and frontend/tailwind.config.js with Zinc theme tokens**

In `frontend/src/style.css`, configure:
```css
@import "tailwindcss";

@layer base {
  :root {
    --background: 240 10% 3.9%;
    --foreground: 0 0% 98%;
    --card: 240 10% 4.9%;
    --card-foreground: 0 0% 98%;
    --popover: 240 10% 4.9%;
    --popover-foreground: 0 0% 98%;
    --primary: 217 91% 60%;
    --primary-foreground: 0 0% 100%;
    --secondary: 240 3.7% 15.9%;
    --secondary-foreground: 0 0% 98%;
    --muted: 240 3.7% 15.9%;
    --muted-foreground: 240 5% 64.9%;
    --accent: 240 3.7% 15.9%;
    --accent-foreground: 0 0% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 3.7% 15.9%;
    --input: 240 3.7% 15.9%;
    --ring: 217 91% 60%;
    --radius: 0.375rem;
  }
}
```

In `frontend/tailwind.config.js`, update `colors` mapping to link semantic tokens (`background`, `card`, `border`, `muted`, `primary`, `secondary`, `destructive`) with `borderRadius: { DEFAULT: "0.375rem", md: "0.375rem", sm: "0.25rem", lg: "0.5rem" }`.

- [ ] **Step 2: Create frontend/src/components/ui/dropdown-menu.tsx**

Implement Radix `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator`, `DropdownMenuLabel`, `DropdownMenuGroup` with Zinc styling.

- [ ] **Step 3: Create frontend/src/components/ui/sheet.tsx**

Implement Radix `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription` supporting `side="right"`.

- [ ] **Step 4: Create frontend/src/components/ui/tabs.tsx, separator.tsx, input.tsx, textarea.tsx, switch.tsx**

Implement standard shadcn components:
- `tabs.tsx` (`Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`)
- `separator.tsx` (`Separator`)
- `input.tsx` (`Input`)
- `textarea.tsx` (`Textarea`)
- `switch.tsx` (`Switch`)

- [ ] **Step 5: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/style.css frontend/tailwind.config.js frontend/src/components/ui/
git commit -m "feat(ui): add Zinc dark theme tokens and core shadcn primitives (DropdownMenu, Sheet, Tabs, Input, Textarea, Switch, Separator)"
```

---

### Task 2: Modern shadcn Sidebar & Quiet Broker Cards

**Files:**
- Create: `frontend/src/components/AppSidebar.tsx`
- Modify: `frontend/src/components/ConnectionSidebar.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `@/components/ui/dropdown-menu`, `@/components/ui/badge`, `@/components/ui/button`, `useMqttStore`
- Produces: Quiet left navigation with active broker badges, global view switch, and broker cards with `⋮` dropdown menu (Edit, Duplicate, Disconnect, Delete)

- [ ] **Step 1: Implement frontend/src/components/AppSidebar.tsx**

Build a clean sidebar matching the shadcn layout:
- Header: App logo + Title (`MQTTGO`) with subtle local instance badge.
- Main Menu: `Brokers` (with count badge) and `Global Stream`.
- Workspace Section: Active connection summary, quick stats (`In: X msgs`, `Out: Y msgs`).
- Footer: `Settings` trigger with subtle tooltip.

- [ ] **Step 2: Refactor ConnectionSidebar.tsx with Quiet Cards and DropdownMenu**

In `frontend/src/components/ConnectionSidebar.tsx`:
- Render quiet broker items:
  - Active indicator dot (`●` emerald if connected, `○` gray if offline, `●` blue pulsing if connecting).
  - Broker name (`text-xs font-medium text-foreground`) and host:port (`text-[11px] font-mono text-muted-foreground`).
  - Single `⋮` button opening a `DropdownMenu` with:
    - Connect / Disconnect
    - Edit Configuration
    - Duplicate Broker
    - Clear Broker Buffer
    - Delete Broker
- Clean empty state with Lucide `ServerOff` icon.

- [ ] **Step 3: Update App.tsx to use AppSidebar**

Replace `SideNavBar` with `AppSidebar`.

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/AppSidebar.tsx frontend/src/components/ConnectionSidebar.tsx frontend/src/App.tsx
git commit -m "refactor(sidebar): implement shadcn AppSidebar and quiet broker cards with DropdownMenu"
```

---

### Task 3: Clean Broker Header & Compact Metrics Strip

**Files:**
- Modify: `frontend/src/components/MetricsGrid.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `@/components/ui/badge`, `@/components/ui/button`, `@/components/ui/dropdown-menu`, `useMqttStore`
- Produces: Minimalist broker header with status badge and compact 32px IDE-style metrics strip

- [ ] **Step 1: Refactor Broker Header in App.tsx**

In `frontend/src/App.tsx`:
- Header displays:
  - Broker Name + Host (`text-xs font-semibold text-foreground` & `text-[11px] font-mono text-muted-foreground`).
  - Status `Badge`: `<Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live (v5.0)</Badge>`.
  - Header actions: `[ Quick Publish ]` button and `[⋮]` broker actions dropdown.

- [ ] **Step 2: Redesign MetricsGrid.tsx into a Compact Strip**

In `frontend/src/components/MetricsGrid.tsx`:
- Height reduced from bulky cards to a sleek 36px metrics strip with thin dividers:
  - `BROKERS` `1 / 1`
  - `THROUGHPUT` `11.2 KB/s`
  - `CONNECTION` `Connected`
  - `CACHE` `200 msgs`
- Use `text-[10px] uppercase font-mono tracking-wider text-muted-foreground` for labels and `text-xs font-mono font-medium text-foreground` for values.

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/MetricsGrid.tsx frontend/src/App.tsx
git commit -m "refactor(header): streamline broker header with live status badge and compact metrics strip"
```

---

### Task 4: Dynamic Hierarchical Topic Tree

**Files:**
- Create: `frontend/src/components/TopicTree.tsx`
- Modify: `frontend/src/components/SubscriptionSidebar.tsx`
- Modify: `frontend/src/store/useMqttStore.ts`

**Interfaces:**
- Consumes: `useMqttStore` (`messages`, `subscriptions`)
- Produces: Interactive collapsible topic hierarchy (`Segment > Subsegment > Leaf`), topic search, topic message counters, and stream filtering by selected topic node

- [ ] **Step 1: Add activeTopicFilter to store in useMqttStore.ts**

In `frontend/src/store/useMqttStore.ts`:
- Add `selectedTopicFilter: string | null` and `setSelectedTopicFilter: (topic: string | null) => void`.

- [ ] **Step 2: Implement frontend/src/components/TopicTree.tsx**

- Parse active topics from subscriptions and incoming messages into a nested tree structure:
  ```typescript
  interface TopicNode {
    name: string;
    fullPath: string;
    count: number;
    children: Record<string, TopicNode>;
  }
  ```
- Render collapsible nodes with Lucide `ChevronRight` / `ChevronDown` and `Folder` / `Hash` icons.
- Display message count badge per leaf/branch.
- Support search input at top of tree (`⌕ Filter topics...`).
- Clicking any node filters the stream to `selectedTopicFilter`.

- [ ] **Step 3: Update SubscriptionSidebar.tsx to integrate TopicTree**

In `frontend/src/components/SubscriptionSidebar.tsx`:
- Render `TopicTree` with `+ Subscribe` button in header.
- Allow pause/resume stream per subscription topic.

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/TopicTree.tsx frontend/src/components/SubscriptionSidebar.tsx frontend/src/store/useMqttStore.ts
git commit -m "feat(topics): implement dynamic hierarchical TopicTree navigation with collapsible nodes and filtering"
```

---

### Task 5: Compact Log-Style Message Stream & Segmented Topic Highlighting

**Files:**
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/components/GlobalStream.tsx`

**Interfaces:**
- Consumes: `useMqttStore`, `react-virtuoso`, `@/components/ui/context-menu`, `@/components/ui/button`, `@/components/ui/badge`
- Produces: Ultra-compact, scannable developer log viewer for MQTT messages with segmented topic syntax highlighting

- [ ] **Step 1: Redesign Message Stream Rows in MessageStream.tsx**

In `frontend/src/components/MessageStream.tsx`:
- Replace speech bubbles with high-density log row design:
  - Top line:
    - Direction dot (`● IN` emerald, `▲ OUT` blue).
    - Segmented topic highlighting: split by `/`, dim slashes `text-muted-foreground/40`, highlight leaf `font-semibold text-foreground`.
    - Badges: `QoS 0/1/2`, `Retain` (if true).
    - Monospace timestamp (`18:41:17.169` in `text-[11px] text-muted-foreground`).
  - Payload preview:
    - Clean 1–3 line formatted preview with `font-mono text-xs text-foreground/90 bg-muted/30 p-2 rounded-sm border border-border/40`.
    - Single click opens the Inspection Sheet (Task 6).
    - Right click opens `ContextMenu`.

- [ ] **Step 2: Update Toolbar in MessageStream.tsx & GlobalStream.tsx**

- Search input with `⌘K` badge.
- Action buttons styled as ghost/outline buttons with Lucide icons:
  - `[ ⏱ Timeline ]`
  - `[ ↓ Export ]`
  - `[ Ⅱ Pause / ▶ Resume ]`
  - `[ ⌫ Clear ]`

- [ ] **Step 3: Update GlobalStream.tsx with Matching Log Style**

Apply the same high-density row styling to `GlobalStream.tsx`, including broker source badges (`[BrokerName]`).

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx
git commit -m "refactor(stream): redesign MessageStream and GlobalStream into high-density log viewers with segmented topic highlighting"
```

---

### Task 6: Right-Side Message Inspection Sheet & JSON Tree Explorer

**Files:**
- Create: `frontend/src/components/JsonTreeViewer.tsx`
- Create: `frontend/src/components/MessageDetailSheet.tsx`
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/components/GlobalStream.tsx`

**Interfaces:**
- Consumes: `@/components/ui/sheet`, `@/components/ui/tabs`, `mqtt.MQTTMessage`
- Produces: Right-side inspection drawer with metadata breakdown and `[ Pretty ]`, `[ Raw ]`, `[ Tree ]` JSON views

- [ ] **Step 1: Implement frontend/src/components/JsonTreeViewer.tsx**

Build a fast, interactive JSON Tree explorer component:
- Expand/collapse nested objects and arrays with chevron toggles.
- Syntax coloring: strings (emerald), numbers (amber), booleans/null (blue), keys (foreground).
- Copy key path or value on click.

- [ ] **Step 2: Implement frontend/src/components/MessageDetailSheet.tsx**

Build the slide-out inspection Sheet:
- Header: Topic path + Timestamp + Direction badge.
- Metadata Grid: QoS, Retain, Payload Size (bytes), Content-Type, User Properties (MQTT v5).
- Tabs for Payload View:
  - `Pretty`: Syntax-highlighted formatted JSON.
  - `Raw`: Raw plain text / hex representation.
  - `Tree`: Interactive `JsonTreeViewer`.
- Footer: Quick actions (`[ Copy Payload ]`, `[ Copy Topic ]`, `[ Load into Publisher ]`, `[ Re-send ]`).

- [ ] **Step 3: Connect MessageDetailSheet in MessageStream and GlobalStream**

When a message is clicked in `MessageStream` or `GlobalStream`, open `MessageDetailSheet` with the selected message.

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/JsonTreeViewer.tsx frontend/src/components/MessageDetailSheet.tsx frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx
git commit -m "feat(sheet): add right-side MessageDetailSheet with JSON Pretty/Raw/Tree tabs and metadata inspection"
```

---

### Task 7: Redesigned Bottom Publish Drawer / Card

**Files:**
- Create: `frontend/src/components/PublisherDrawer.tsx`
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `@/components/ui/input`, `@/components/ui/textarea`, `@/components/ui/button`, `@/components/ui/switch`, `useMqttStore`
- Produces: Polished bottom publish card with topic autocomplete, JSON format helper, QoS selector pill group, and retain toggle

- [ ] **Step 1: Implement frontend/src/components/PublisherDrawer.tsx**

In `frontend/src/components/PublisherDrawer.tsx`:
- Collapsible/expandable bottom panel with clean header (`Publish Message`).
- Topic input with recent topic suggestions dropdown.
- Payload textarea with:
  - Line numbers / monospace font.
  - `[ Format JSON ]` button to auto-prettify payloads.
- Controls row:
  - QoS selector: pill button group `[ 0 ] [ 1 ] [ 2 ]`.
  - Retain toggle: `<Switch />` with `Retain` label.
  - Publish button: `<Button variant="default" className="gap-2"><Send className="h-3.5 w-3.5" /> Publish</Button>`.

- [ ] **Step 2: Replace old publisher area in MessageStream.tsx with PublisherDrawer**

Mount `PublisherDrawer` at the bottom of `MessageStream.tsx`.

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/PublisherDrawer.tsx frontend/src/components/MessageStream.tsx frontend/src/App.tsx
git commit -m "refactor(publisher): implement clean PublisherDrawer with JSON formatting, QoS pills, and retain switch"
```

---

### Task 8: Advanced Search Syntax & Command Palette Filters

**Files:**
- Modify: `frontend/src/components/CommandMenu.tsx`
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/components/GlobalStream.tsx`

**Interfaces:**
- Consumes: `useMqttStore`, `cmdk`
- Produces: Query parser for `topic:`, `payload:`, `qos:`, `dir:` filter prefixes in search bar and `⌘K` palette

- [ ] **Step 1: Implement Filter Query Parser in MessageStream & GlobalStream**

Parse search inputs supporting syntax:
- `topic:fanuc/cnc` -> matches topic substring
- `payload:active` -> matches payload substring
- `qos:1` -> matches exact QoS level
- `dir:in` or `dir:out` -> matches message direction
- Plain text -> searches across topic and payload.

- [ ] **Step 2: Enhance CommandMenu.tsx with Quick Filter Actions**

Add search filters directly in `CommandMenu`:
- "Filter by Topic..."
- "Filter by QoS 0 / 1 / 2"
- "Show Incoming Only / Outgoing Only"

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/CommandMenu.tsx frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx
git commit -m "feat(search): add advanced query parser (topic:, payload:, qos:, dir:) and CommandMenu filter shortcuts"
```

---

### Task 9: IDE Status Bar & Telemetry Polish

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/TopicTree.tsx`

**Interfaces:**
- Consumes: `useMqttStore`, `sysStats`, `appVersion`
- Produces: IDE-grade bottom status bar (28px) with CPU, MEM, broker connection signal, and live message counter badges

- [ ] **Step 1: Refactor Footer in App.tsx to IDE Status Bar**

In `frontend/src/App.tsx`:
- 28px height, `bg-card border-t border-border/40 px-3 flex items-center justify-between text-[11px] font-mono text-muted-foreground`.
- Left: Live status dot (`● OPERATIONAL`), CPU usage, Memory footprint with subtle dividers.
- Right: Version tag, local instance identifier, active topic count.

- [ ] **Step 2: Add Real-time Message Rate Badges in TopicTree**

In `frontend/src/components/TopicTree.tsx`:
- Show incoming message frequency indicator per topic (e.g. `12 msg/s` badge when actively streaming).

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/App.tsx frontend/src/components/TopicTree.tsx
git commit -m "polish(status): refine bottom IDE status bar and live topic throughput indicators"
```

---

### Task 10: End-to-End Verification and Production Build

**Files:**
- Verify: Full repository integrity across Go backend and Vite frontend

- [ ] **Step 1: Clean frontend typecheck and build (`npm run build` in `frontend/`)**
- [ ] **Step 2: Go vet and build without UI (`go vet ./... && go build ./...`)**
- [ ] **Step 3: Final sanity verification and summary**
