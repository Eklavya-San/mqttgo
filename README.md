<div align="center">

# MQTTGo 🚀

### Ultralight, Industrial-Grade MQTT Client & Debugging Suite

[![Release](https://img.shields.io/github/v/release/Eklavya-San/mqttgo?style=for-the-badge&color=2563EB&logo=github)](https://github.com/Eklavya-San/mqttgo/releases)
[![License](https://img.shields.io/badge/License-Apache%202.0-10B981?style=for-the-badge&logo=apache)](LICENSE)
[![Go Version](https://img.shields.io/badge/Go-1.25-00ADD8?style=for-the-badge&logo=go)](go.mod)
[![Wails v2](https://img.shields.io/badge/Wails-v2-DF1A29?style=for-the-badge)](https://wails.io/)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)](frontend/package.json)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)](frontend/tailwind.config.js)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-gray?style=for-the-badge)](#-installation--downloads)

<p align="center">
  <b>MQTTGo</b> is a high-performance desktop MQTT monitoring and development client built with Go and React. Designed as a lean, memory-efficient alternative to bloated Electron apps, MQTTGo delivers instant startups, <100MB RAM usage under heavy load, time-travel timeline replay, and deep message inspection.
</p>

</div>

---

## 📸 Preview

![MQTTGo Professional Studio](screenshots/mqttgo_screen_preview.png)

---

## ⚡ Why MQTTGo?

Standard MQTT desktop clients often consume **500MB to 1.5GB+ RAM**, lag under high-frequency topic streams (>500 msg/s), and suffer from slow cold starts. MQTTGo is engineered from the ground up for industrial speed and efficiency:

| Metric / Capability | MQTTGo 🚀 | Electron-based Clients (e.g., MQTTX) |
| :--- | :--- | :--- |
| **Idle Memory Footprint** | **~4 MB – 15 MB** | 350 MB – 600 MB+ |
| **Active Heavy Stream RAM** | **<100 MB** (Ring buffer + SQLite offloading) | 800 MB – 1.5 GB+ (Linear growth) |
| **Startup Latency** | **<200 ms** (Near-instant native launch) | 2.5 s – 5.0 s cold start |
| **High Frequency Traffic (>1000 msg/s)** | **Smooth 60 FPS** (Virtualized rendering) | Stutters, lagging DOM, occasional crash |
| **Historical Message Auditing** | **Pure-Go SQLite Engine** (Zero CGO) | In-memory log or bulky disk cache |
| **Time-Travel Replay** | **Built-in timeline scrubber** | Limited or non-existent |

---

## ✨ Key Features

### 🎨 4-Tier Multi-Theme System
Personalize your workspace with 4 handcrafted themes:
- **Zinc Dark:** Neutral, balanced dark theme for everyday development.
- **Slate Dark:** Deep cool-slate tones with soft blue contrast.
- **OLED Black:** Pure `#000000` deep black for OLED displays and maximum contrast.
- **Light Mode:** Daylight-optimized theme with crisp typography and clean borders.

### 🌲 Hierarchical TopicTree Navigation
- Automatically parses topic delimiters (`/`) into an interactive, collapsible directory tree.
- Live message counter badges per topic node.
- Instant right-click wildcard subscriptions (e.g. `factory/line1/#`).

### 🔍 Advanced Filter Query Engine
Type structured query filters into the top search bar for instant message isolation:
- `topic:<pattern>` — Wildcard topic matching (e.g. `topic:sensors/#`)
- `payload:<text>` — Search text inside JSON or string payloads
- `qos:<0|1|2>` — Filter by MQTT Quality of Service level
- `dir:<in|out>` — Filter by inbound vs outbound messages
- *Combine filters seamlessly:* `topic:factory/# qos:1 dir:in payload:error`

### 📋 Slide-Over Message Inspector Sheet
Click any message row in the stream to open the slide-over inspection drawer:
- **JSON Pretty:** Syntax-highlighted and formatted JSON with one-click copy.
- **Raw View:** Exact string payload as received over the network.
- **Interactive JSON Tree:** Expandable and collapsible tree viewer for deeply nested structures.
- **Full Metadata:** QoS, retain flag, topic path, payload byte size, direction, and millisecond timestamps.

### ⚡ Slide-Over Publisher Drawer
Author and publish payloads effortlessly with `⌘P` / `Ctrl+P`:
- Live JSON syntax validation indicator (`✓ Valid JSON` / `⚠ Invalid JSON`).
- Payload byte counter and one-click JSON formatting.
- Quick payload snippets and templates.
- QoS `0`, `1`, `2` pills and Retain flag switch.
- MQTT v5 User Property headers.
- Publish instantly with `⌘ + Enter` / `Ctrl + Enter`.

### ⌨️ Command Palette (`⌘K` / `Ctrl+K`)
Keyboard-driven command menu:
- Switch between active brokers.
- Trigger actions (Publish, Clear Stream, Pause/Resume, Export).
- Apply filter presets (`Inbound Only`, `Outbound Only`, `QoS 2 Only`).
- Switch UI themes instantly.

### 🕰️ Time-Travel Timeline Debugging
- Scrub through recorded history using an interactive timeline slider.
- SQLite-backed persistence captures every message without eating RAM.
- One-click export to **CSV** or **JSON** for reporting and analysis.

### 📊 Integrated IDE Status Bar
- Real-time CPU and RAM monitoring.
- Network throughput indicators (`B/s` or `kB/s`).
- Live inbound and outbound message counters.
- Active topic count and broker status health indicators.

### 🔒 Enterprise Industrial Connectivity
- Protocols: `tcp://`, `tls://` / `ssl://`, `ws://`, and `wss://`.
- Full TLS/SSL certificate support: CA Certificate, Client Certificate, and Client Key.
- Compatibility with MQTT **v5.0** and **v3.1.1** specifications.

---

## ⌨️ Keyboard Shortcuts Reference

| Action | macOS | Windows / Linux |
| :--- | :--- | :--- |
| **Command Palette** | <kbd>⌘</kbd> + <kbd>K</kbd> | <kbd>Ctrl</kbd> + <kbd>K</kbd> |
| **Focus Filter / Search** | <kbd>⌘</kbd> + <kbd>F</kbd> | <kbd>Ctrl</kbd> + <kbd>F</kbd> |
| **New Connection Modal** | <kbd>⌘</kbd> + <kbd>N</kbd> | <kbd>Ctrl</kbd> + <kbd>N</kbd> |
| **Toggle Publisher Drawer** | <kbd>⌘</kbd> + <kbd>P</kbd> | <kbd>Ctrl</kbd> + <kbd>P</kbd> |
| **Publish Message** *(in publisher)* | <kbd>⌘</kbd> + <kbd>Enter</kbd> | <kbd>Ctrl</kbd> + <kbd>Enter</kbd> |
| **Close Sheet / Modal / Drawer** | <kbd>Esc</kbd> | <kbd>Esc</kbd> |

---

## 📦 Installation & Downloads

Pre-built standalone releases are available on the [**GitHub Releases Page**](https://github.com/Eklavya-San/mqttgo/releases):

### macOS
- **Universal Package (Apple Silicon `M1/M2/M3/M4` + Intel):**
  Download `mqttgo-darwin-universal.zip` from the latest release, extract, and drag `mqttgo.app` to your `/Applications` folder.

### Windows
- **Standalone 64-bit Binary:**
  Download `mqttgo-windows-amd64.zip` or `mqttgo-windows-amd64.exe` and launch directly. No runtime installers or heavy prerequisites required.

### Linux
- **64-bit Tarball:**
  Download `mqttgo-linux-amd64.tar.gz`, extract, and execute `mqttgo`. Requires standard WebKitGTK packages (`libgtk-3`, `libwebkit2gtk-4.0`).

---

## 🛠 Building from Source

### Prerequisites
1. **[Go](https://golang.org/dl/)** (1.25 or newer)
2. **[Node.js](https://nodejs.org/en/download/)** (v18 or newer) & npm
3. **[Wails v2 CLI](https://wails.io/docs/gettingstarted/installation)**:
   ```bash
   go install github.com/wailsapp/wails/v2/cmd/wails@latest
   ```

### 1. Clone the Repository
```bash
git clone https://github.com/Eklavya-San/mqttgo.git
cd mqttgo
```

### 2. Live Development Mode (Hot Reload)
```bash
wails dev
```
This runs the Go backend and Vite frontend development server concurrently with live reloading.

### 3. Production Build
```bash
# Build for current host platform
wails build

# Build macOS Universal Bundle (arm64 + x86_64)
wails build -platform darwin/universal

# Build Windows x64 Executable
wails build -platform windows/amd64
```
The optimized binaries will be placed in `build/bin/`.

---

## 📚 Documentation

- **[Feature Guide](docs/FEATURES.md):** Deep-dive overview of topic trees, message inspection, search syntax, and publisher drawers.
- **[System Architecture](docs/ARCHITECTURE.md):** Detailed guide to the Wails bridge, Go backend, SQLite storage, and React/Zustand frontend state machine.
- **[Keyboard Shortcuts Guide](docs/KEYBOARD_SHORTCUTS.md):** Complete reference for all application shortcuts.

---

## 📄 License

This project is licensed under the **Apache License 2.0** - see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  Developed with ❤️ by <a href="https://github.com/Eklavya-San"><b>Eklavya-San</b></a> for the global IoT & MQTT engineering community.
</div>
