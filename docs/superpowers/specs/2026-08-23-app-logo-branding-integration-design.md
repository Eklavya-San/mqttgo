# Design Spec: App Logo & Branding Integration

**Date:** 2026-08-23  
**Status:** Approved by User  
**Goal:** Integrate the new square `app_icon.png` and horizontal `landscape_logo.png` across the desktop application build assets and frontend UI.

---

## 1. Background & Objectives
MQTTGO previously used generic Lucide icons (`<Radio />`, `<Network />`, `<Cpu />`) as temporary placeholders in the UI, and default template icons for Wails builds. With custom branding assets provided (`app_icon.png` and `landscape_logo.png`), this change establishes a consistent visual identity across macOS/Windows/Linux builds and within the webview UI.

---

## 2. Asset Organization & OS Build Files
1. **Desktop App Icon (`build/appicon.png`)**:
   - Source: `frontend/app_icon.png` (high-res square icon with rounded styling and dark background).
   - Target: `build/appicon.png`.
   - Effect: Used by Wails CLI when generating macOS `.icns` (dock/finder icon), Windows `.ico` (taskbar/installer), and Linux icons during `wails build`.
2. **Frontend Asset Library (`frontend/src/assets/images/`)**:
   - `frontend/src/assets/images/app_icon.png`: Main square icon for webview components and favicon.
   - `frontend/src/assets/images/landscape_logo.png`: Full horizontal logo with typography for headers.
3. **Webview Favicon (`frontend/index.html`)**:
   - Add `<link rel="icon" type="image/png" href="/src/assets/images/app_icon.png" />` to the HTML `<head>`.

---

## 3. UI Component Integration

### A. Icon Rail (`frontend/src/components/AppSidebar.tsx`)
- Top branding slot:
  - Replace `<Radio className="w-4 h-4" />` inside the top container with an image element:
    ```tsx
    <img src={appIcon} alt="MQTTGO" className="w-7 h-7 rounded-md object-contain" />
    ```
  - Maintain tooltip `MQTTGO` on hover.

### B. Broker Sidebar Header (`frontend/src/components/BrokerNavigationSidebar.tsx`)
- In the top header bar (`h-12`), display `landscape_logo.png` prominently (height ~24px, crisp aspect ratio) alongside the broker count badge and the "Add Broker" button.

### C. Empty State Workspace (`frontend/src/App.tsx`)
- In the "No Broker Selected" central workspace placeholder:
  - Replace the generic `<Network />` icon with `app_icon.png` (48×48px with subtle border/glow) to reinforce branding on empty/first-launch states.

---

## 4. Verification & Testing
- Run `npm run build` inside `frontend/` to confirm TypeScript type-checking and asset bundling pass cleanly without errors.
- Run `go build ./...` from repo root to verify Go embedding of `frontend/dist` remains functional.
- Validate that all images render with correct aspect ratios, sharp scaling, and dark/light theme compatibility.
