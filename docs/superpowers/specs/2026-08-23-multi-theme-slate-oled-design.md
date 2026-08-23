# Design Specification: Multi-Theme Support (Slate Dark, AMOLED Black, Light & System)

- **Date:** 2026-08-23
- **Status:** Approved
- **Target Files:**
  - `frontend/src/style.css`
  - `frontend/src/store/useMqttStore.ts`
  - `frontend/src/components/AppSidebar.tsx`

---

## 1. Goal & Context

MQTTGo previously used pitch-black AMOLED dark mode tokens (`#09090b`), which can be overly high contrast and fatiguing for extended usage. This feature adds a softer **Slate / Dim Dark** mode as the primary dark theme, preserves the high-contrast **Midnight / AMOLED Black** mode as an option for users who want true blacks, and maintains clean **Light** and **System** mode support.

---

## 2. Architecture & Color Token Tiers

Color tokens are defined as HSL CSS custom properties in `frontend/src/style.css` and consumed by Tailwind CSS semantic classes (`bg-background`, `bg-card`, `border-border`, etc.).

### 2.1 Light Theme (`:root`)
- **Background**: `0 0% 100%` (`#ffffff`)
- **Card / Popover**: `0 0% 100%` (`#ffffff`)
- **Foreground**: `240 10% 3.9%` (`#09090b`)
- **Muted**: `240 4.8% 95.9%` (`#f4f4f5`)
- **Border / Input**: `240 5.9% 90%` (`#e4e4e7`)
- **Primary**: `221.2 83.2% 53.3%` (Royal Blue `#2563eb`)

### 2.2 Slate / Dim Dark Theme (`.dark`) — Default Dark
- **Background**: `222.2 84% 4.9%` (Deep navy/slate `#020817` / `#0f172a`)
- **Card / Popover**: `222.2 47.4% 11.2%` (Soft slate `#0f172a` / `#1e293b`)
- **Foreground**: `210 40% 98%` (Crisp light slate `#f8fafc`)
- **Muted**: `217.2 32.6% 17.5%` (`#1e293b` / `#334155`)
- **Muted Foreground**: `215 20.2% 65.1%` (`#94a3b8`)
- **Border / Input**: `217.2 32.6% 17.5%` (`#1e293b`)
- **Primary**: `217.2 91.2% 59.8%` (Vibrant Sky/Indigo `#38bdf8` / `#60a5fa`)

### 2.3 Midnight / AMOLED Black Theme (`.dark.theme-oled`)
- **Background**: `240 10% 3.9%` (AMOLED pitch black `#09090b`)
- **Card / Popover**: `240 10% 6.5%` (Deep black `#111113`)
- **Foreground**: `0 0% 98%` (`#fafafa`)
- **Muted**: `240 3.7% 15.9%` (`#27272a`)
- **Muted Foreground**: `240 5% 64.9%` (`#a1a1aa`)
- **Border / Input**: `240 3.7% 15.9%` (`#27272a`)
- **Primary**: `217.2 91.2% 59.8%`

---

## 3. State Management & DOM Synchronization

### 3.1 Store Definitions (`useMqttStore.ts`)
```typescript
export type ThemeMode = 'light' | 'dark' | 'oled' | 'system';

interface MqttState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  applyTheme: (theme: ThemeMode) => void;
}
```

### 3.2 DOM Synchronization Logic
1. **Clear Existing Theme Classes**:
   ```typescript
   const root = document.documentElement;
   root.classList.remove('dark', 'theme-oled');
   ```
2. **Apply Active Classes**:
   - `mode === 'light'`: no class added.
   - `mode === 'dark'`: `root.classList.add('dark')`.
   - `mode === 'oled'`: `root.classList.add('dark', 'theme-oled')`.
   - `mode === 'system'`: queries `window.matchMedia('(prefers-color-scheme: dark)').matches`. If true, adds `dark`.
3. **Persistence**:
   - `localStorage.setItem('mqttgo-theme', mode)` on every change.
   - Initialization loads stored mode, defaulting to `'system'`.

---

## 4. UI Controls & Switcher

### 4.1 Mini Icon Rail (`AppSidebar.tsx`)
- **Dynamic Icon Indicator**:
  - `theme === 'light'` $\rightarrow$ ☀️ `Sun` icon (amber)
  - `theme === 'dark'` $\rightarrow$ 🌙 `Moon` icon (indigo)
  - `theme === 'oled'` $\rightarrow$ 🌑 `MoonStar` / `CircleDot` icon (zinc)
  - `theme === 'system'` $\rightarrow$ 💻 `Laptop` icon
- **Dropdown Menu**:
  - ☀️ **Light**
  - 🌙 **Slate Dark** (Soft dim)
  - 🌑 **Midnight Black** (OLED)
  - 💻 **System**

---

## 5. Verification Plan

1. **Unit & Typecheck**:
   - Run `npm run build` in `frontend/` (`tsc && vite build`).
2. **Go Compilation**:
   - Run `go vet ./...` and `go build ./...` from repo root.
3. **Visual Verification**:
   - Toggle through each theme (Light, Slate Dark, OLED Black, System) in the sidebar dropdown.
   - Confirm background, cards, borders, text, and active buttons update smoothly without contrast regressions.
