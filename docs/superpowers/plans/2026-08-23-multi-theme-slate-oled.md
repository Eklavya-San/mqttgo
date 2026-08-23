# Multi-Theme Support (Slate Dark, AMOLED Black, Light & System) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a 4-tier theme system for MQTTGo offering a soft Slate Dark mode, high-contrast AMOLED Black mode, clean Light mode, and automatic System preference detection.

**Architecture:** CSS custom property tokens in `style.css` mapped to Tailwind semantic utility classes, managed by Zustand store `useMqttStore.ts` which synchronizes `.dark` and `.theme-oled` classes on `document.documentElement` and persists to `localStorage`.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Zustand, Lucide Icons, Shadcn UI tokens.

## Global Constraints
- Pure TypeScript & Tailwind CSS without external theme libraries.
- Standard HSL CSS variables for light, dark, and oled variants.
- Persistence key in `localStorage` is `'mqttgo-theme'`.
- All icons and badges must maintain WCAG AA contrast in all 3 visual themes.

---

### Task 1: Color Token Definitions in CSS

**Files:**
- Modify: `frontend/src/style.css:4-50`

**Interfaces:**
- Consumes: Tailwind configuration in `frontend/tailwind.config.js`
- Produces: CSS custom properties (`--background`, `--foreground`, `--card`, `--border`, `--muted`, `--accent`, etc.) for `:root`, `.dark`, and `.dark.theme-oled`

- [ ] **Step 1: Update `style.css` with Slate Dark and AMOLED Black token blocks**

Edit `frontend/src/style.css` to add the new tokens:
```css
@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 221.2 83.2% 53.3%;
    --primary-foreground: 210 40% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 210 40% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 221.2 83.2% 53.3%;
    --radius: 0.375rem;
  }

  /* Default Dark: Slate / Dim Dark (Soft, low-fatigue dark theme) */
  .dark {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;
    --card: 222.2 47.4% 11.2%;
    --card-foreground: 210 40% 98%;
    --popover: 222.2 47.4% 11.2%;
    --popover-foreground: 210 40% 98%;
    --primary: 217.2 91.2% 59.8%;
    --primary-foreground: 222.2 47.4% 11.2%;
    --secondary: 217.2 32.6% 17.5%;
    --secondary-foreground: 210 40% 98%;
    --muted: 217.2 32.6% 17.5%;
    --muted-foreground: 215 20.2% 65.1%;
    --accent: 217.2 32.6% 17.5%;
    --accent-foreground: 210 40% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 210 40% 98%;
    --border: 217.2 32.6% 17.5%;
    --input: 217.2 32.6% 17.5%;
    --ring: 217.2 91.2% 59.8%;
  }

  /* AMOLED / Pitch Black Theme (High-contrast true blacks) */
  .dark.theme-oled {
    --background: 240 10% 3.9%;
    --foreground: 0 0% 98%;
    --card: 240 10% 6.5%;
    --card-foreground: 0 0% 98%;
    --popover: 240 10% 6.5%;
    --popover-foreground: 0 0% 98%;
    --primary: 217.2 91.2% 59.8%;
    --primary-foreground: 222.2 47.4% 11.2%;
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
    --ring: 217.2 91.2% 59.8%;
  }
}
```

- [ ] **Step 2: Commit CSS token updates**

```bash
git add frontend/src/style.css
git commit -m "style: add slate dark and oled theme tokens"
```

---

### Task 2: Multi-Theme State & DOM Synchronization in Zustand Store

**Files:**
- Modify: `frontend/src/store/useMqttStore.ts:1-70`

**Interfaces:**
- Produces: `ThemeMode = 'light' | 'dark' | 'oled' | 'system'`, `theme`, `setTheme`, `applyTheme`

- [ ] **Step 1: Update `useMqttStore.ts` with `ThemeMode` type and multi-class DOM logic**

In `frontend/src/store/useMqttStore.ts`:
1. Update `ThemeMode` export:
```typescript
export type ThemeMode = 'light' | 'dark' | 'oled' | 'system';
```
2. Update `applyTheme` implementation:
```typescript
applyTheme: (theme: ThemeMode) => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-oled');
    
    if (theme === 'oled') {
        root.classList.add('dark', 'theme-oled');
    } else if (theme === 'dark') {
        root.classList.add('dark');
    } else if (theme === 'light') {
        // Keep root clean for light mode
    } else if (theme === 'system') {
        const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (isDark) {
            root.classList.add('dark');
        }
    }
},
```
3. Update `setTheme`:
```typescript
setTheme: (theme: ThemeMode) => {
    localStorage.setItem('mqttgo-theme', theme);
    set({ theme });
    get().applyTheme(theme);
},
```
4. Update `initialize`:
```typescript
initialize: async () => {
    const savedTheme = (localStorage.getItem('mqttgo-theme') as ThemeMode) || 'system';
    set({ theme: savedTheme });
    get().applyTheme(savedTheme);

    // Setup listener for system theme changes
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
        if (get().theme === 'system') {
            get().applyTheme('system');
        }
    });

    // Existing connection load logic...
}
```

- [ ] **Step 2: Verify TypeScript compiles without errors**

Run: `npm run build` in `frontend/`
Expected: PASS

- [ ] **Step 3: Commit store updates**

```bash
git add frontend/src/store/useMqttStore.ts
git commit -m "feat: add multi-theme state and DOM synchronizer in store"
```

---

### Task 3: Mini Rail Theme Switcher UI

**Files:**
- Modify: `frontend/src/components/AppSidebar.tsx:90-140`

**Interfaces:**
- Consumes: `theme`, `setTheme` from `useMqttStore.ts`
- Produces: Theme selector dropdown with Light, Slate Dark, OLED Black, and System choices

- [ ] **Step 1: Update `AppSidebar.tsx` theme dropdown**

In `frontend/src/components/AppSidebar.tsx`:
1. Import `CircleDot` or `MoonStar` from `lucide-react`.
2. Update the trigger icon:
```tsx
{theme === 'dark' ? (
    <Moon className="w-4 h-4 text-primary" />
) : theme === 'oled' ? (
    <CircleDot className="w-4 h-4 text-primary" />
) : theme === 'light' ? (
    <Sun className="w-4 h-4 text-amber-500" />
) : (
    <Laptop className="w-4 h-4" />
)}
```
3. Update dropdown options:
```tsx
<DropdownMenuContent side="right" align="end" className="w-40">
    <DropdownMenuItem onClick={() => setTheme('light')} className="cursor-pointer gap-2 text-xs">
        <Sun className="w-3.5 h-3.5 text-amber-500" />
        <span>Light</span>
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => setTheme('dark')} className="cursor-pointer gap-2 text-xs">
        <Moon className="w-3.5 h-3.5 text-primary" />
        <span>Slate Dark (Soft)</span>
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => setTheme('oled')} className="cursor-pointer gap-2 text-xs">
        <CircleDot className="w-3.5 h-3.5 text-zinc-400" />
        <span>Midnight (OLED)</span>
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => setTheme('system')} className="cursor-pointer gap-2 text-xs">
        <Laptop className="w-3.5 h-3.5" />
        <span>System</span>
    </DropdownMenuItem>
</DropdownMenuContent>
```

- [ ] **Step 2: Commit sidebar updates**

```bash
git add frontend/src/components/AppSidebar.tsx
git commit -m "feat: add 4-choice theme switcher in sidebar mini rail"
```

---

### Task 4: End-to-End Build & Verification

**Files:**
- Test all modified frontend components and verify Go compilation.

- [ ] **Step 1: Run frontend build**

Run: `npm run build` in `frontend/`
Expected: 0 errors

- [ ] **Step 2: Run backend verification**

Run: `go vet ./... && go build ./...` in root
Expected: 0 errors

- [ ] **Step 3: Commit walkthrough updates**

```bash
git add .
git commit -m "docs: document multi-theme slate and oled support walkthrough"
```
