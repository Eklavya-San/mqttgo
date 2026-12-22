# Precision Telemetry UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `mqttgo`'s frontend into a "Precision Telemetry Instrument" 3-pane studio with neutral surface tokens, isolated status bar telemetry, unified virtualized message streams, a docked Hex/Diff payload inspector, a virtualized topic tree, and a collapsible template-ready publisher pane.

**Architecture:** Incremental 6-task migration inside `frontend/src/` using existing `react-resizable-panels`, `react-virtuoso`, `zustand`, and `tailwindcss` without changing any Go backend code or Wails `App.*` bindings. Each task ends with a clean `cd frontend && npm run build` (`tsc && vite build`) and `go build ./...` check.

**Tech Stack:** React 18, TypeScript, Zustand, Tailwind CSS, shadcn/ui (Radix), `react-resizable-panels`, `react-virtuoso`, `lucide-react`, Wails v2.

## Global Constraints

- Keep all existing Wails `App.*` bindings (`frontend/wailsjs/go/main/App.d.ts`) and `EventsOn` channels (`sys:stats`, `mqtt:status:*`, `mqtt:message:*`) unchanged.
- Do not edit generated Wails bindings (`frontend/wailsjs/go/*`) manually.
- Support all 4 theme modes (`light`, `dark`, `oled`, `system`) with >=4.5:1 text contrast.
- Use `font-variant-numeric: tabular-nums` on all timestamps, counters, throughput, and system stats.
- Match existing minimal comment style.

---

### Task 1: Precision Telemetry Token System & Contrast Fixes

**Files:**
- Modify: `frontend/src/style.css:4-86`
- Modify: `frontend/src/components/TopicTree.tsx:121`
- Modify: `frontend/src/components/MessageDetailSheet.tsx:126,156,469`
- Modify: `frontend/src/components/PublisherDrawer.tsx:358,363`

**Interfaces:**
- Produces: Neutral obsidian/graphite/paper CSS variables in `frontend/src/style.css`, `.tabular-nums` utility enforcement, and theme-safe contrast in `TopicTree`, `MessageDetailSheet`, and `PublisherDrawer`.

- [ ] **Step 1: Update `frontend/src/style.css` CSS variables for Light, Dark, and OLED**

Replace lines 4-72 of `frontend/src/style.css` with neutral, 1px hairline-ruled surface tokens:

```css
@layer base {
  :root {
    --background: 210 17% 98%;
    --foreground: 221 39% 11%;
    --card: 0 0% 100%;
    --card-foreground: 221 39% 11%;
    --popover: 0 0% 100%;
    --popover-foreground: 221 39% 11%;
    --primary: 240 6% 10%;
    --primary-foreground: 0 0% 100%;
    --secondary: 210 16% 95%;
    --secondary-foreground: 221 39% 11%;
    --muted: 210 16% 95%;
    --muted-foreground: 220 9% 36%;
    --accent: 210 16% 93%;
    --accent-foreground: 221 39% 11%;
    --destructive: 0 72% 51%;
    --destructive-foreground: 0 0% 100%;
    --border: 220 13% 91%;
    --input: 220 13% 83%;
    --ring: 221 83% 53%;
    --radius: 0.375rem;
  }

  /* Default Dark: Neutral Obsidian (#0E0E10 ground, #141417 surface) */
  .dark {
    --background: 240 7% 6%;
    --foreground: 0 0% 98%;
    --card: 240 7% 8.5%;
    --card-foreground: 0 0% 98%;
    --popover: 240 7% 10%;
    --popover-foreground: 0 0% 98%;
    --primary: 0 0% 98%;
    --primary-foreground: 240 7% 6%;
    --secondary: 240 6% 12%;
    --secondary-foreground: 0 0% 98%;
    --muted: 240 6% 12%;
    --muted-foreground: 240 5% 65%;
    --accent: 240 6% 14%;
    --accent-foreground: 0 0% 98%;
    --destructive: 0 63% 42%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 6% 16%;
    --input: 240 6% 22%;
    --ring: 217 91% 60%;
  }

  /* AMOLED / Pitch Black Theme */
  .dark.theme-oled {
    --background: 0 0% 0%;
    --foreground: 0 0% 100%;
    --card: 240 5% 4.5%;
    --card-foreground: 0 0% 100%;
    --popover: 240 5% 6%;
    --popover-foreground: 0 0% 100%;
    --primary: 0 0% 100%;
    --primary-foreground: 0 0% 0%;
    --secondary: 240 4% 9%;
    --secondary-foreground: 0 0% 100%;
    --muted: 240 4% 9%;
    --muted-foreground: 240 4% 67%;
    --accent: 240 4% 11%;
    --accent-foreground: 0 0% 100%;
    --destructive: 0 63% 42%;
    --destructive-foreground: 0 0% 100%;
    --border: 240 5% 11%;
    --input: 240 5% 18%;
    --ring: 217 91% 60%;
  }
```

- [ ] **Step 2: Fix hardcoded `text-zinc-*` and low-contrast `sub` badge**

1. In `frontend/src/components/TopicTree.tsx:121`, replace `bg-secondary/15 text-secondary` with `bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20`.
2. In `frontend/src/components/MessageDetailSheet.tsx:126,156,469`, replace hardcoded `text-zinc-200`, `text-zinc-500`, `text-zinc-600` with `text-foreground` and `text-muted-foreground`.
3. In `frontend/src/components/PublisherDrawer.tsx:358,363`, replace hardcoded `text-zinc-*` with `text-foreground` / `text-muted-foreground`.

- [ ] **Step 3: Verify build**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` exits 0.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/style.css frontend/src/components/TopicTree.tsx frontend/src/components/MessageDetailSheet.tsx frontend/src/components/PublisherDrawer.tsx
git commit -m "style(theme): adopt neutral precision telemetry tokens and fix contrast"
```

---

### Task 2: Store Telemetry Optimization, Layout State & Isolated `StatusBar`

**Files:**
- Modify: `frontend/src/store/useMqttStore.ts`
- Create: `frontend/src/components/StatusBar.tsx`
- Modify: `frontend/src/App.tsx:43-140,381-461`

**Interfaces:**
- Produces:
  - `MqttMessage` with pre-computed `timestampMs: number` and `payloadBytes: number`
  - `useMqttStore` layout state: `selectedMessageId: string | null`, `setSelectedMessageId`, `isExplorerOpen: boolean`, `toggleExplorer`, `isInspectorOpen: boolean`, `setInspectorOpen`, `toggleInspector`
  - `StatusBar` component reading `sys:stats`, `connections`, `statuses`, `activeConnectionId`, and `messages` independently of `App.tsx`.

- [ ] **Step 1: Add layout state & pre-computed `timestampMs` / `payloadBytes` in `frontend/src/store/useMqttStore.ts`**

Add `timestampMs?: number; payloadBytes?: number;` to `MqttMessage` (or normalize on `addMessage`, `batchMessages`, `loadHistory`, `setReplayTime`):

```ts
function normalizeMessage(msg: any): any {
  const payload = decodePayload(msg.payload);
  const timestampMs = msg.timestamp ? new Date(msg.timestamp).getTime() : Date.now();
  const payloadBytes = new TextEncoder().encode(payload).length;
  return { ...msg, payload, timestampMs, payloadBytes };
}
```

Add to `MqttState` interface and store:

```ts
  selectedMessageId: string | null;
  setSelectedMessageId: (id: string | null) => void;
  isExplorerOpen: boolean;
  toggleExplorer: () => void;
  isInspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;
```

- [ ] **Step 2: Create `frontend/src/components/StatusBar.tsx`**

Move the `footer` (`App.tsx:382-460`) and `sys:stats` listener (`App.tsx:63-80`) into `frontend/src/components/StatusBar.tsx`:
- Add a 1-second `setInterval` (only ticking when recent messages exist within 5s) so `throughput` decays cleanly to `0 B/s` when traffic stops.
- Use `m.timestampMs` and `m.payloadBytes` for O(1)-per-message windowing.
- Replace hardcoded `127.0.0.1 • LOCAL` with `${activeConn.host}:${activeConn.port} • ${activeConn.protocol.toUpperCase()}` when `activeConn` is selected (or `NO BROKER` when none).
- Apply `tabular-nums` to all numeric readouts.

- [ ] **Step 3: Wire `StatusBar` into `frontend/src/App.tsx` and remove `allOrActiveMessages` / `messageStats` / `throughput` from `App.tsx`**

Replace the inline `<footer>` in `App.tsx:381-460` with `<StatusBar appVersion={appVersion} />`, and remove `sysStats`, `allOrActiveMessages`, `messageStats`, and `throughput` from `App.tsx` so `App.tsx` no longer re-renders on every 100ms message batch.

- [ ] **Step 4: Verify build**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` exits 0.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/store/useMqttStore.ts frontend/src/components/StatusBar.tsx frontend/src/App.tsx
git commit -m "perf(ui): isolate StatusBar telemetry, add layout state, and precompute message timestamps"
```

---

### Task 3: Unified `VirtualizedMessageList` & Honest Empty/Error States

**Files:**
- Create: `frontend/src/components/VirtualizedMessageList.tsx`
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/components/GlobalStream.tsx`

**Interfaces:**
- Produces: `VirtualizedMessageList` (`messages`, `selectedId`, `onSelect`, `emptyState`, `showBrokerBadge`, `connections`, `onCopyTopic`, `onCopyPayload`, `onLoadIntoPublisher`).

- [ ] **Step 1: Create `frontend/src/components/VirtualizedMessageList.tsx`**

Build a shared, `React.memo`-ized `Virtuoso` list component:
- 32–36px single-line rows (`tabular-nums` timestamp `HH:MM:SS.mmm`, `IN`/`OUT` signal pill, `QoS` badge, `R` retained badge, segmented topic path with muted prefix + high-contrast leaf, and 240-char mono payload preview).
- Clicking a row selects it (`onSelect(msg)`) **without** expanding a conflicting inline action bar; hover reveals compact copy-topic / copy-payload / load-in-publisher icon buttons.
- Track `atBottomStateChange` on `Virtuoso` and render a floating `"Jump to Latest (N new)"` pill when scrolled up while new messages arrive.
- Render honest, single-frame empty states passed via `emptyState` (`disconnected`, `error` with error string + Retry button, `filtered-empty` with "Clear Filters" button, or `listening` when connected with 0 messages).

- [ ] **Step 2: Refactor `MessageStream.tsx` and `GlobalStream.tsx` to use `VirtualizedMessageList`**

- Pass `selectedMessageId` and `setSelectedMessageId` + `setInspectorOpen(true)` to `VirtualizedMessageList`.
- Remove the duplicated `Virtuoso` row rendering and `formattedMsgs` state from `MessageStream.tsx` and `GlobalStream.tsx`.

- [ ] **Step 3: Verify build**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` exits 0.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/VirtualizedMessageList.tsx frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx
git commit -m "feat(stream): unify MessageStream and GlobalStream on VirtualizedMessageList with honest states"
```

---

### Task 4: Docked `PayloadInspector` with `Hex` & `Diff` Tabs

**Files:**
- Create: `frontend/src/components/PayloadInspector.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `selectedMessageId`, `isInspectorOpen`, `setInspectorOpen`, `messages` from `useMqttStore`.
- Produces: Docked right-hand `ResizablePanel` (`⌘I`, `Sheet` fallback `<1100px`) with `Pretty`, `Tree`, `Hex`, `Raw`, and `Diff` tabs, `↑`/`↓` message navigation, and `Load in Publisher`.

- [ ] **Step 1: Create `frontend/src/components/PayloadInspector.tsx`**

Implement:
- **Header:** Topic breadcrumb, `IN`/`OUT` + `QoS` + `Retained` + byte size (`tabular-nums`), `Pin as Diff Baseline` button, `Load in Publisher` button, and Close (`×`) button.
- **Tabs:**
  - `Pretty`: Memoized syntax-highlighted JSON (using theme tokens, no hardcoded `text-zinc-*`).
  - `Tree`: Reuses `JsonTreeViewer`.
  - `Hex`: 16-byte-per-row offset (`00000000`), hex bytes, and ASCII gutter rendered in `JetBrains Mono` `tabular-nums`.
  - `Raw`: Plain monospace payload with line wrap toggle.
  - `Diff`: Line-by-line diff against either a user-pinned baseline message or the previous message on the same topic.
- **Keyboard navigation:** `ArrowUp` / `ArrowDown` steps to adjacent messages in the active stream when focus is inside the inspector or stream.

- [ ] **Step 2: Dock `PayloadInspector` as a right `ResizablePanel` in `frontend/src/App.tsx`**

- Add `⌘I` shortcut to toggle `isInspectorOpen`.
- Render `<PayloadInspector />` in a collapsible right `ResizablePanel` (`defaultSize={30} minSize={22} maxSize={45}`) on viewports `>= 1100px`, and inside a `Sheet` below `1100px`.

- [ ] **Step 3: Verify build**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` exits 0.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/PayloadInspector.tsx frontend/src/App.tsx
git commit -m "feat(inspector): add docked PayloadInspector with Hex and Diff views"
```

---

### Task 5: Virtualized `TopicTree` with Separated Rate Tick

**Files:**
- Modify: `frontend/src/components/TopicTree.tsx`

**Interfaces:**
- Produces: Flattened `FlatTreeNode[]` visible node list rendered via `react-virtuoso` (`fixedItemHeight={28}`), decoupling 1s rate calculation from tree topology construction.

- [ ] **Step 1: Flatten `TopicTree` visible nodes and render via `Virtuoso`**

In `frontend/src/components/TopicTree.tsx`:
- Keep `rootTree` `useMemo` dependent only on `[activeMessages]` (topology + counts + timestamps).
- Compute `visibleNodes: FlatTreeNode[]` in a `useMemo` over `[rootTree, expandedPaths, searchTerm]`, with `depth`, `node`, `fullPath`, `hasChildren`, `isExpanded`.
- Compute `topicRates` in a separate `useMemo` keyed on `[rootTree, now]`, with the 1s `setInterval` stopping itself when `Date.now() - newestMessageTime > 15000`.
- Replace the recursive `<TreeNode>` render with `<Virtuoso data={visibleNodes} fixedItemHeight={28} itemContent={...} />`.

- [ ] **Step 2: Verify build**

Run: `cd frontend && npm run build`
Expected: `tsc && vite build` exits 0.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/TopicTree.tsx
git commit -m "perf(tree): virtualize TopicTree with Virtuoso and decouple rate ticks"
```

---

### Task 6: Resizable `PublisherPane` (Collapsed by Default), `CommandMenu` & Header Cleanup

**Files:**
- Modify: `frontend/src/components/PublisherDrawer.tsx`
- Modify: `frontend/src/components/CommandMenu.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Produces: `PublisherDrawer` collapsed by default (`isExpanded = false`), payload templates with `{{timestamp}}` / `{{uuid}}` / `{{iso}}` substitution on publish, `⌘↵` send shortcut, and `⌘B` / `⌘I` / `⌘P` commands in `CommandMenu`.

- [ ] **Step 1: Upgrade `PublisherDrawer.tsx` default state, templates, and dynamic tokens**

- Change initial `isExpanded` state (`PublisherDrawer.tsx:72`) from `true` to `false` so `MessageStream` gets maximum vertical space on launch.
- Add `expandTokens(raw: string): string` helper replacing `{{timestamp}}` (`Date.now()`), `{{iso}}` (`new Date().toISOString()`), and `{{uuid}}` (`crypto.randomUUID()`) right before calling `publish(...)`.
- Add `⌘↵` / `Ctrl+↵` `onKeyDown` handler on the payload `<textarea>` to trigger `handlePublish()`.
- Show a subtle `"Disconnected — connect to publish"` indicator and disable the Send button when `!isLive`.

- [ ] **Step 2: Expand `CommandMenu.tsx` and deduplicate `App.tsx` header**

- Add `Toggle Explorer (⌘B)`, `Toggle Inspector (⌘I)`, `Toggle Publisher (⌘P)`, and theme switch commands (`Light`, `Dark`, `OLED`, `System`) to `CommandMenu.tsx`.
- Wire `⌘B`, `⌘I`, and `⌘P` global keyboard shortcuts in `App.tsx`.
- Remove duplicate `Clear Buffer` from `App.tsx` header (keep in `MessageStream` toolbar) and keep single `ConnectionModal` state in `App.tsx`.

- [ ] **Step 3: Full verification across Frontend & Go**

Run:
```bash
cd frontend && npm run build && cd .. && go vet ./... && go test -race ./... && go build ./...
```
Expected: All commands exit 0.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/PublisherDrawer.tsx frontend/src/components/CommandMenu.tsx frontend/src/App.tsx
git commit -m "feat(ui): default-collapsed PublisherPane with tokens, CommandMenu shortcuts, and header cleanup"
```
