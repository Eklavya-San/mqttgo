# MQTTGo Keyboard Shortcuts Reference ⌨️

Boost your debugging speed and workflow with built-in keyboard shortcuts.

---

## Global Navigation

| Action | macOS Shortcut | Windows / Linux Shortcut |
| :--- | :--- | :--- |
| **Open Command Palette** | <kbd>⌘</kbd> + <kbd>K</kbd> | <kbd>Ctrl</kbd> + <kbd>K</kbd> |
| **Focus Search / Filter Bar** | <kbd>⌘</kbd> + <kbd>F</kbd> | <kbd>Ctrl</kbd> + <kbd>F</kbd> |
| **New Broker Connection Dialog** | <kbd>⌘</kbd> + <kbd>N</kbd> | <kbd>Ctrl</kbd> + <kbd>N</kbd> |
| **Toggle Publisher Drawer** | <kbd>⌘</kbd> + <kbd>P</kbd> | <kbd>Ctrl</kbd> + <kbd>P</kbd> |
| **Close Open Modal / Sheet / Drawer** | <kbd>Esc</kbd> | <kbd>Esc</kbd> |

---

## Publishing

| Action | macOS Shortcut | Windows / Linux Shortcut |
| :--- | :--- | :--- |
| **Publish Message** *(while in publisher)* | <kbd>⌘</kbd> + <kbd>Enter</kbd> | <kbd>Ctrl</kbd> + <kbd>Enter</kbd> |
| **Format JSON Payload** | <kbd>Shift</kbd> + <kbd>Alt</kbd> + <kbd>F</kbd> | <kbd>Shift</kbd> + <kbd>Alt</kbd> + <kbd>F</kbd> |

---

## Message Stream Actions

| Action | Shortcut |
| :--- | :--- |
| **Scroll to Latest Messages** | <kbd>Home</kbd> / Click Stream Status Badge |
| **Copy Message Payload** | Right-click message row → Select **Copy Payload** |
| **Inspect Message Details** | Click message row to open slide-over detail sheet |
| **Filter by Clicked Topic** | Right-click message row → Select **Filter by Topic** |

---

## Command Palette Commands (`⌘K` / `Ctrl+K`)

Type any of the following inside the Command Palette to trigger actions instantly:

- `> Connect to [Broker Name]` — Switch active broker feed.
- `> Publish Message` — Open publisher drawer.
- `> Clear Stream` — Reset live stream ring buffer.
- `> Pause / Resume Stream` — Toggle live inbound message ingestion.
- `> Export Messages` — Export connection history to CSV or JSON.
- `> Theme: Zinc Dark` — Switch to Zinc neutral dark theme.
- `> Theme: Slate Dark` — Switch to Slate cool dark theme.
- `> Theme: OLED Black` — Switch to pure OLED black theme.
- `> Theme: Light` — Switch to daylight light mode.
- `> Filter: Inbound Only` — Apply `dir:in` filter.
- `> Filter: Outbound Only` — Apply `dir:out` filter.
- `> Filter: QoS 2` — Apply `qos:2` filter.
