# MQTTGo Feature Guide 📖

**MQTTGo** is an industrial-grade, ultra-lightweight MQTT monitoring and debugging desktop suite. This guide explores the core features, workflows, and advanced capabilities available in MQTTGo.

---

## 1. Professional 3-Column Workspace

MQTTGo features a clean, responsive layout designed for high productivity during heavy IoT and MQTT debugging sessions:

- **Broker Sidebar (Left Column):** Manage multiple broker connections with live status indicators, message counts, and one-click quick actions.
- **Topic Tree & Subscriptions Sub-panel:** Toggle between a hierarchical topic tree and active subscription rules.
- **Message Stream (Center View):** High-density, virtualized message log viewer with segmented topic pills, timestamps, and payload previews.
- **Message Inspector & Publisher Drawers (Slide-overs):** Zero-clutter drawers that slide in when inspecting messages or authoring payloads.

---

## 2. 4-Tier Multi-Theme System

Switch instantly between four purpose-built themes to match your environment:

| Theme | Description | Ideal For |
| :--- | :--- | :--- |
| **Zinc Dark** | Balanced neutral dark theme with refined grey tones | General low-light work |
| **Slate Dark** | Deep blue-slate tinted dark mode with cool contrast | Long monitoring sessions |
| **OLED Black** | Pure black (`#000000`) background with ultra-high contrast | OLED screens & battery saving |
| **Light Mode** | Crisp, high-clarity daylight theme with clean borders | Bright environments & presentations |

> **Tip:** Toggle themes instantly using the bottom-left theme button or via the Command Palette (`⌘K` → `Theme`).

---

## 3. Dynamic Hierarchical TopicTree

Instead of flat lists, MQTTGo parses topic delimiters (`/`) into an interactive collapsible tree:

- **Path Collapsing:** Drill down into sub-namespaces (e.g., `factory/line1/sensor/temperature`).
- **Live Counter Badges:** See message throughput per topic node in real-time.
- **Quick Subscription:** Right-click or click on any branch to create an instant wildcard subscription (e.g., `factory/line1/#`).

---

## 4. Deep Message Inspection Sheet

Clicking any message opens the **Message Detail Sheet** on the right side of the screen:

- **JSON Pretty Tab:** Formatted and syntax-highlighted JSON representation with one-click copy.
- **Raw View Tab:** Exact string payload as received over the wire.
- **Interactive JSON Tree Tab:** Expandable and collapsible tree viewer for nested JSON objects and arrays.
- **Metadata Inspector:**
  - Topic path with copy action
  - QoS Level (`0`, `1`, `2`)
  - Retain flag status
  - Direction (`IN` vs `OUT`)
  - Precise millisecond timestamp
  - Payload size (bytes)

---

## 5. Publisher Drawer with JSON Validation

Click **Publish** or press `⌘P` to open the publisher drawer:

- **Topic Input:** Topic path with auto-completion from recently used topics.
- **Smart JSON Editor:**
  - Live JSON validation indicator (`✓ Valid JSON` / `⚠ Invalid JSON`)
  - Payload byte counter
  - One-click **Format JSON** beautifier
  - Built-in payload templates / snippets
- **QoS Selector:** Instant toggle between QoS `0`, `1`, and `2`.
- **Retain Switch:** Set the retained message flag.
- **MQTT v5 User Properties:** Add custom key-value metadata headers for MQTT v5 brokers.
- **Keyboard Shortcut:** Press `⌘ + Enter` (or `Ctrl + Enter`) inside the payload editor to instantly publish.

---

## 6. Advanced Query Filtering Engine

Filter through thousands of messages in real-time using structured query syntax in the top filter bar:

### Supported Filter Directives

| Directive | Example | Description |
| :--- | :--- | :--- |
| `topic:<pattern>` | `topic:sensors/#` or `topic:factory/*/temp` | Filter by topic wildcard or path |
| `payload:<text>` | `payload:temperature` or `payload:error` | Match substring within message payload |
| `qos:<level>` | `qos:1` or `qos:2` | Filter messages by QoS level |
| `dir:<direction>` | `dir:in` or `dir:out` | Filter by message direction |
| Free Text | `offline` | Matches anywhere in topic or payload |

### Combining Directives
Directives can be combined seamlessly:
```text
topic:factory/# qos:1 payload:alarm dir:in
```

---

## 7. Command Palette (`⌘K` / `Ctrl+K`)

Keyboard-driven command menu for rapid navigation without taking your hands off the keyboard:

- **Switch Connections:** Jump directly between configured brokers.
- **Trigger Actions:** Quick access to Clear, Export, Pause, Replay, and Publish.
- **Filter Presets:** Instant filter shortcuts (`Show Only Errors`, `Filter QoS 2`, `Show Inbound Only`).
- **Theme Switcher:** Switch between Zinc, Slate, OLED, and Light themes.

---

## 8. Time-Travel Timeline Debugging

Scrub backwards in time through historical MQTT messages:

- **Interactive Timeline Slider:** Move the scrubber to replay past events sequentially.
- **SQLite-Backed Persistence:** All traffic is saved to a local SQLite database without consuming system RAM.
- **Data Export:** Export captured logs and telemetry to **CSV** or **JSON** for external auditing or data science pipelines.

---

## 9. Industrial Connectivity & Security

Enterprise-ready security options for connecting to cloud, edge, and on-premise MQTT brokers:

- **Protocols:** `tcp://` (Standard MQTT), `tls://` / `ssl://` (Encrypted), `ws://` (WebSocket), `wss://` (Secure WebSocket).
- **TLS/SSL Profiles:**
  - Custom CA Certificate file
  - Client Certificate file
  - Client Private Key file
  - Server Name Indication (SNI) & Skip TLS Verification option for development
- **MQTT Standards:** Full support for MQTT **v5.0** and **v3.1.1**.
- **Authentication:** Username / Password and Client ID customization.
