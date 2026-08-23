# MQTTGo System Architecture 🏗️

This document outlines the technical architecture, data pipelines, and design decisions behind **MQTTGo**.

---

## High-Level Architecture Diagram

```
┌──────────────────────────────────────────────────────────┐
│                   React 18 + TypeScript                  │
│       (Zustand State, Radix UI Primitives, Lucide)       │
└────────────────────────────┬─────────────────────────────┘
                             │ Wails v2 IPC Bridge
                             │ (Go Bindings & Event Bus)
┌────────────────────────────▼─────────────────────────────┐
│                    Go Backend Core                       │
│    ┌──────────────────┐          ┌──────────────────┐    │
│    │ Connection Mgr   │◄────────►│ DB Storage       │    │
│    │ (Broker Pool)    │          │ (Pure-Go SQLite) │    │
│    └────────┬─────────┘          └──────────────────┘    │
│             │                                            │
│    ┌────────▼─────────┐                                  │
│    │ Paho Go Client   │                                  │
│    │ (MQTT v5 / v3.1) │                                  │
│    └────────┬─────────┘                                  │
└─────────────┼────────────────────────────────────────────┘
              │ TCP / TLS / WS / WSS
              ▼
   [ External MQTT Brokers ]
```

---

## Core Components

### 1. Go Backend Runtime (`main.go`, `app.go`)
- **Lifecycle Management:** Wails v2 embeds the compiled React frontend (`frontend/dist`) directly into the native Go binary.
- **Exported Binding Surface (`app.go`):** Exposes strongly typed Go methods to the frontend, including `Connect`, `Disconnect`, `Publish`, `Subscribe`, `GetHistory`, `SaveConnections`, and `ExportMessages`.
- **System Telemetry:** Periodic ticker measuring memory allocations (`runtime.ReadMemStats`) and emitting live metrics over `sys:stats` Wails events.

### 2. Connection Manager (`backend/connection/manager.go`)
- Manages the lifecycle of active `MqttClient` instances.
- Buffers and dispatches inbound messages to:
  1. The Wails frontend event pipeline (`mqtt:message`).
  2. The embedded SQLite storage system for persistence.
- Handles auto-reconnects, connection health transitions, and broker teardown.

### 3. Pure-Go SQLite Persistence (`backend/storage/db.go`)
- **Zero CGO:** Built with `modernc.org/sqlite` for 100% CGO-free, seamless cross-compilation across macOS, Windows, and Linux.
- **Database Location:** Local application data directory (`<UserConfigDir>/mqttgo/messages.db`).
- **Indexed Schema:** Optimized indexes on `connection_id`, `topic`, and `timestamp` to ensure instant historical queries and replay scrubbing without lag.

### 4. Frontend Architecture (`frontend/src/`)
- **Framework:** React 18 with TypeScript and Vite.
- **State Management (`store/useMqttStore.ts`):** Central Zustand store synchronizing active brokers, subscriptions, message rings, active filters, and current theme.
- **UI Components:**
  - `AppSidebar.tsx` & `BrokerNavigationSidebar.tsx`: Navigation and broker list.
  - `TopicTree.tsx`: Hierarchical prefix tree parsing.
  - `MessageStream.tsx` & `GlobalStream.tsx`: Virtualized list rendering via `react-virtuoso` to handle 10,000+ messages smoothly.
  - `MessageDetailSheet.tsx` & `JsonTreeViewer.tsx`: Deep JSON & payload inspection.
  - `PublisherDrawer.tsx`: Payload editor, QoS selection, and retain handling.
  - `CommandMenu.tsx`: Cmd+K command palette (`cmdk`).
- **Styling:** Tailwind CSS with custom CSS variables powering 4 dynamic color tokens (Zinc Dark, Slate Dark, OLED Pure Black, Light Mode).

---

## Memory & Performance Strategy

| Problem | Electron-based Tools | MQTTGo Solution |
| :--- | :--- | :--- |
| **Idle Memory Footprint** | 300MB – 600MB+ | **~4MB – 15MB** (Native Webview + Go) |
| **Active Traffic Memory** | Linear growth with message volume | **Ring buffer in RAM (500 items max)** + indexed SQLite offloading |
| **High Frequency Floods (>1000 msg/s)** | UI freezes & DOM crashes | **Virtualized rendering** (`react-virtuoso`) + batched IPC events |
| **Startup Latency** | 2s – 5s cold start | **<200ms instant startup** |
