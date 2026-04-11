# MQTTGo 🚀

**MQTTGo** is a professional-grade, high-performance MQTT monitoring and debugging tool built with Go and React. Designed to be a lightweight alternative to MQTTX, it offers advanced industrial features while maintaining a minimal memory footprint (<100MB typical usage).

### ⚡ Why MQTTGo?
Unlike Electron-based tools like **MQTTX** which often consume 500MB+ of RAM and suffer from slow cold-starts, MQTTGo is engineered for speed:
- **Ultralight:** Typically uses **<100MB RAM** even with multiple active connections.
- **Instant Start:** Near-zero startup latency thanks to the native Go backend.
- **Efficient:** Virtualized rendering ensures smooth scrolling through millions of messages.

## 📸 Preview
![MQTTGo Professional Main View](screenshots/main_view.png)

## ✨ Key Features

### 🛠 Professional Workspace
- **3-Column Layout:** A flexible interface with resizable and collapsible sidebars for managing Brokers and Topics.
- **Global Multi-Stream:** Monitor real-time traffic from *all* active brokers simultaneously in a single, unified view.
- **Modern Message UI:** Beautiful, virtualized message bubbles that handle thousands of messages without slowing down the UI.

### 🕰 Timeline Replay (Time-Travel Debugging)
- **Scrub Through History:** Use the interactive slider to replay past MQTT messages directly from the local database.
- **Historical Snapshots:** Fetch state from any point in time to analyze sequences of events.

### 🔐 Industrial Connectivity
- **Advanced Security:** Full support for **TLS/SSL** including CA Certificate, Client Certificate, and Private Key authentication.
- **Flexible Protocols:** Supports `tcp://`, `tls://`, `ws://`, and `wss://` connections.
- **MQTT v5.0 & v3.1.1:** Full compatibility with the latest MQTT standards.

### 📊 Persistence & Auditing
- **SQLite Backend:** Every message sent or received is automatically logged to a local SQLite database for permanent history.
- **Smart RAM Management:** Keeps only the most recent messages in RAM (virtualized) while offloading the rest to disk.
- **Data Export:** One-click export of connection logs to professional **CSV** or **JSON** formats.

### 💻 System Insights
- **Real-time Monitoring:** Integrated status bar showing actual CPU and Memory usage of the application.
- **Zero-Lag Architecture:** Uses 100ms message batching and IPC throttling to remain responsive even during high-frequency traffic (>1000 msg/s).

## 🛠 Tech Stack
- **Backend:** Go 1.24+
- **Frontend:** React 18, TypeScript, Tailwind CSS 4.0
- **Framework:** [Wails v2](https://wails.io/) (Native Desktop bridge)
- **Database:** Pure-Go SQLite (`modernc.org/sqlite`)
- **MQTT:** [Paho Go](https://github.com/eclipse/paho.golang)

## 🚀 Getting Started

### Prerequisites
1. [Go](https://golang.org/dl/) (Latest version)
2. [Node.js](https://nodejs.org/en/download/) & npm
3. [Wails CLI](https://wails.io/docs/gettingstarted/installation) (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)

### Development
```bash
wails dev
```

### Build for Production
```bash
wails build
```
The optimized executable will be available in `build/bin/`.

## 📄 License
This project is licensed under the **Apache License 2.0** - see the [LICENSE](LICENSE) file for details.

---
Developed with ❤️ by [Eklavya-San](https://github.com/Eklavya-San) for the MQTT community.
