# shadcn/ui Modernization & Component Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modernize the MQTTGo desktop frontend by introducing shadcn/ui components (built on Radix UI, Tailwind CSS, and Lucide icons), replacing manual DOM drag-resizing with `react-resizable-panels`, upgrading modals to accessible Radix dialogs, adding right-click context menus & toast notifications, and implementing a `Cmd+K` command palette.

**Architecture:** Install core Radix primitives and utilities (`clsx`, `tailwind-merge`, `cva`, `lucide-react`, `cmdk`, `react-resizable-panels`, `sonner`), set up the `@/` path alias in Vite and TypeScript, configure semantic CSS tokens in `style.css` / `tailwind.config.js`, and incrementally upgrade existing ad-hoc components (`ConnectionModal`, `SubscribeModal`, `ConnectionSidebar`, `SubscriptionSidebar`, `MessageStream`, `SideNavBar`, `App`) into accessible, composable UI units.

**Tech Stack:** React 18, Vite, TypeScript, Tailwind CSS, Radix UI primitives, Lucide React, Zustand 5, react-resizable-panels, cmdk, sonner.

## Global Constraints

- Backend binding contracts (`frontend/wailsjs/go/main/App.*` and `frontend/wailsjs/go/models.ts`) must not be broken.
- Zero CGO dependencies on the Go backend; pure TypeScript/React/Tailwind changes in `frontend/`.
- Frontend build `npm run build` (`tsc && vite build`) must pass cleanly after every task with zero type errors.
- Preserve existing dark cyber-industrial theme palette (`#0b1326`, `#adc6ff`, `#4edea3`, `#ffb3ad`, `#171f33`, `#131b2e`).
- Remove dependency on Google Material Symbols web font by migrating fully to bundled SVG icons (`lucide-react`).

---

### Task 1: Setup Shadcn Foundations, Dependencies, Path Aliases, and Utils

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/vite.config.ts`
- Modify: `frontend/tsconfig.json`
- Create: `frontend/src/lib/utils.ts`
- Modify: `frontend/src/style.css`

**Interfaces:**
- Consumes: Tailwind CSS, React
- Produces: `cn(...inputs: ClassValue[])` utility in `@/lib/utils`

- [ ] **Step 1: Update package.json with required dependencies**

Add to `frontend/package.json` dependencies:
- `"clsx": "^2.1.1"`
- `"tailwind-merge": "^3.0.2"`
- `"class-variance-authority": "^0.7.1"`
- `"@radix-ui/react-dialog": "^1.1.6"`
- `"@radix-ui/react-dropdown-menu": "^2.1.6"`
- `"@radix-ui/react-context-menu": "^2.2.6"`
- `"@radix-ui/react-tooltip": "^1.1.8"`
- `"@radix-ui/react-tabs": "^1.1.3"`
- `"cmdk": "^1.0.4"`
- `"react-resizable-panels": "^2.1.7"`
- `"sonner": "^2.0.1"`

- [ ] **Step 2: Run npm install in frontend directory**

Run: `npm install` inside `frontend/`
Expected: Dependencies installed successfully.

- [ ] **Step 3: Configure `@/` path alias in vite.config.ts and tsconfig.json**

In `frontend/vite.config.ts`:
```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
```

In `frontend/tsconfig.json`, add `"baseUrl": "."` and `"paths": { "@/*": ["src/*"] }` under `compilerOptions`.

- [ ] **Step 4: Create cn() utility in frontend/src/lib/utils.ts**

```typescript
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 5: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/vite.config.ts frontend/tsconfig.json frontend/src/lib/utils.ts
git commit -m "chore: setup shadcn base dependencies, aliases, and cn utility"
```

---

### Task 2: Build Base Shadcn Primitive Components (`Button`, `Badge`, `Dialog`, `Tooltip`)

**Files:**
- Create: `frontend/src/components/ui/button.tsx`
- Create: `frontend/src/components/ui/badge.tsx`
- Create: `frontend/src/components/ui/dialog.tsx`
- Create: `frontend/src/components/ui/tooltip.tsx`

**Interfaces:**
- Consumes: `@/lib/utils` (`cn`), `@radix-ui/react-dialog`, `@radix-ui/react-tooltip`, `class-variance-authority`
- Produces: `Button`, `Badge`, `Dialog`, `Tooltip`

- [ ] **Step 1: Implement frontend/src/components/ui/button.tsx**

```typescript
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-sm text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50 active:scale-95 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-br from-primary to-primary-container text-on-primary shadow-sm hover:brightness-110",
        secondary:
          "bg-secondary/10 text-secondary border border-secondary/20 hover:bg-secondary/20",
        tertiary:
          "bg-tertiary/10 text-tertiary border border-tertiary/20 hover:bg-tertiary/20",
        destructive:
          "bg-error-container text-on-error hover:brightness-110",
        outline:
          "border border-outline-variant/30 bg-transparent text-on-surface hover:bg-surface-container hover:text-primary",
        ghost:
          "text-outline hover:bg-surface-container-highest hover:text-on-surface",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3 py-1.5",
        sm: "h-6 px-2 text-[10px]",
        lg: "h-10 px-5 text-sm",
        icon: "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
```

- [ ] **Step 2: Implement frontend/src/components/ui/badge.tsx**

```typescript
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-sm px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase tracking-wider transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary/20 text-primary border border-primary/30",
        secondary: "bg-secondary/20 text-secondary border border-secondary/30",
        tertiary: "bg-tertiary/20 text-tertiary border border-tertiary/30",
        outline: "text-outline border border-outline-variant/30",
        muted: "bg-surface-container-highest text-outline-variant",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
```

- [ ] **Step 3: Implement frontend/src/components/ui/dialog.tsx**

```typescript
import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-surface-container-lowest/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-outline-variant/30 bg-surface-container p-5 shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 rounded-sm max-h-[90vh] overflow-y-auto",
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none text-outline hover:text-on-surface cursor-pointer">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-left border-b border-outline-variant/20 pb-3", className)}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex items-center justify-end space-x-2 pt-3 border-t border-outline-variant/20", className)}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-xs font-black text-primary font-headline tracking-widest uppercase", className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-xs text-outline leading-relaxed", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
```

- [ ] **Step 4: Implement frontend/src/components/ui/tooltip.tsx**

```typescript
import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider
const Tooltip = TooltipPrimitive.Root
const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Content
    ref={ref}
    sideOffset={sideOffset}
    className={cn(
      "z-50 overflow-hidden rounded-sm bg-surface-container-highest px-2 py-1 text-[10px] font-mono text-on-surface shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 border border-outline-variant/20",
      className
    )}
    {...props}
  />
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
```

- [ ] **Step 5: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/ui/button.tsx frontend/src/components/ui/badge.tsx frontend/src/components/ui/dialog.tsx frontend/src/components/ui/tooltip.tsx
git commit -m "feat(ui): add Button, Badge, Dialog, and Tooltip primitive components"
```

---

### Task 3: Modernize Navigation & Icons with Lucide (`SideNavBar.tsx`, `App.tsx` Shell)

**Files:**
- Modify: `frontend/src/components/SideNavBar.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `@/components/ui/tooltip`, `lucide-react`, `useMqttStore`
- Produces: Polished top-level layout with tooltip-enabled side navigation and offline SVG icons

- [ ] **Step 1: Refactor SideNavBar.tsx with Lucide icons and Tooltips**

Update `frontend/src/components/SideNavBar.tsx`:
- Import `Cpu`, `Server`, `Globe` from `lucide-react`.
- Import `Tooltip`, `TooltipTrigger`, `TooltipContent` from `@/components/ui/tooltip`.
- Wrap navigation buttons in `Tooltip` with clear labels ("Brokers View", "Global Stream").

- [ ] **Step 2: Refactor App.tsx Header and Footer with Lucide icons and Button primitives**

Update `frontend/src/App.tsx`:
- Replace Material icons with `Network`, `Power`, `Play`, `Settings`, `Activity`, `Cpu`, `HardDrive` from `lucide-react`.
- Use `Button` primitive for Connect/Disconnect toggle.
- Wrap the app in `<TooltipProvider>` at top level.

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/SideNavBar.tsx frontend/src/App.tsx
git commit -m "refactor(nav): migrate SideNavBar and App shell to Lucide icons and Tooltips"
```

---

### Task 4: Accessible Dialogs for Connections and Subscriptions

**Files:**
- Modify: `frontend/src/components/ConnectionModal.tsx`
- Modify: `frontend/src/components/SubscribeModal.tsx`

**Interfaces:**
- Consumes: `@/components/ui/dialog`, `@/components/ui/button`, `mqtt.ConnectionConfig`
- Produces: Standardized modal dialogs with form controls, validation, accessible focus trap, and escape key handling.

- [ ] **Step 1: Refactor ConnectionModal.tsx using Dialog primitives**

In `frontend/src/components/ConnectionModal.tsx`:
- Wrap modal in `<Dialog open={true} onOpenChange={(open) => !open && onClose()}>`
- Replace raw cancel and submit buttons with `<Button variant="outline">` and `<Button type="submit">`
- Add accessible field labels and helper text for TLS certificates and WebSocket paths.

- [ ] **Step 2: Refactor SubscribeModal.tsx using Dialog primitives**

In `frontend/src/components/SubscribeModal.tsx`:
- Wrap modal in `<Dialog open={true} onOpenChange={(open) => !open && onClose()}>`
- Use `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`, and `Button`.

- [ ] **Step 3: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/ConnectionModal.tsx frontend/src/components/SubscribeModal.tsx
git commit -m "refactor(dialogs): upgrade ConnectionModal and SubscribeModal to Radix Dialog"
```

---

### Task 5: Resizable Multi-Panel Layout (`react-resizable-panels`)

**Files:**
- Create: `frontend/src/components/ui/resizable.tsx`
- Modify: `frontend/src/components/ConnectionSidebar.tsx`
- Modify: `frontend/src/components/SubscriptionSidebar.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `react-resizable-panels`, `@/lib/utils`
- Produces: Smooth collapsible panels with persistence and drag handles

- [ ] **Step 1: Create frontend/src/components/ui/resizable.tsx**

```typescript
import * as React from "react"
import { GripVertical } from "lucide-react"
import * as ResizablePrimitive from "react-resizable-panels"
import { cn } from "@/lib/utils"

const ResizablePanelGroup = ({
  className,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.PanelGroup>) => (
  <ResizablePrimitive.PanelGroup
    className={cn(
      "flex h-full w-full data-[panel-group-direction=vertical]:flex-col",
      className
    )}
    {...props}
  />
)

const ResizablePanel = ResizablePrimitive.Panel

const ResizableHandle = ({
  withHandle,
  className,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.PanelResizeHandle> & {
  withHandle?: boolean
}) => (
  <ResizablePrimitive.PanelResizeHandle
    className={cn(
      "relative flex w-px items-center justify-center bg-outline-variant/10 transition-colors after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 hover:bg-primary/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-1 data-[panel-group-direction=vertical]:h-px data-[panel-group-direction=vertical]:w-full",
      className
    )}
    {...props}
  >
    {withHandle && (
      <div className="z-10 flex h-4 w-3 items-center justify-center rounded-xs bg-surface-container-highest border border-outline-variant/20">
        <GripVertical className="h-2.5 w-2.5 text-outline" />
      </div>
    )}
  </ResizablePrimitive.PanelResizeHandle>
)

export { ResizablePanelGroup, ResizablePanel, ResizableHandle }
```

- [ ] **Step 2: Refactor ConnectionSidebar.tsx and SubscriptionSidebar.tsx**

- Remove manual `isResizing`, `startResizing`, `mousemove`, `mouseup` event handlers.
- Update icon buttons with `lucide-react` icons (`PlusCircle`, `Edit2`, `Trash2`, `Play`, `Power`, `PauseCircle`, `PlayCircle`, `Trash`).

- [ ] **Step 3: Integrate ResizablePanelGroup into App.tsx**

Update `App.tsx` layout when `currentView === 'connections'`:
```tsx
<ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
  <ResizablePanel defaultSize={20} minSize={15} maxSize={35} collapsible>
    <ConnectionSidebar />
  </ResizablePanel>
  <ResizableHandle withHandle />
  <ResizablePanel defaultSize={20} minSize={15} maxSize={35} collapsible>
    <SubscriptionSidebar />
  </ResizablePanel>
  <ResizableHandle withHandle />
  <ResizablePanel defaultSize={60} minSize={40}>
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <MetricsGrid />
      <MessageStream />
    </div>
  </ResizablePanel>
</ResizablePanelGroup>
```

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ui/resizable.tsx frontend/src/components/ConnectionSidebar.tsx frontend/src/components/SubscriptionSidebar.tsx frontend/src/App.tsx
git commit -m "feat(layout): implement react-resizable-panels for sidebar and stream layouts"
```

---

### Task 6: Stream Enhancements with ContextMenu, Actions, and Toast Notifications

**Files:**
- Create: `frontend/src/components/ui/context-menu.tsx`
- Modify: `frontend/src/components/MessageStream.tsx`
- Modify: `frontend/src/components/GlobalStream.tsx`
- Modify: `frontend/src/components/MetricsGrid.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `@radix-ui/react-context-menu`, `sonner`, `useMqttStore`
- Produces: Right-click context menus on messages, toast notifications on copy/export, Lucide icons in stream toolbar

- [ ] **Step 1: Implement frontend/src/components/ui/context-menu.tsx**

```typescript
import * as React from "react"
import * as ContextMenuPrimitive from "@radix-ui/react-context-menu"
import { Check, ChevronRight, Circle } from "lucide-react"
import { cn } from "@/lib/utils"

const ContextMenu = ContextMenuPrimitive.Root
const ContextMenuTrigger = ContextMenuPrimitive.Trigger
const ContextMenuGroup = ContextMenuPrimitive.Group
const ContextMenuPortal = ContextMenuPrimitive.Portal
const ContextMenuSub = ContextMenuPrimitive.Sub
const ContextMenuRadioGroup = ContextMenuPrimitive.RadioGroup

const ContextMenuContent = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Content>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Portal>
    <ContextMenuPrimitive.Content
      ref={ref}
      className={cn(
        "z-50 min-w-[8rem] overflow-hidden rounded-sm border border-outline-variant/30 bg-surface-container p-1 text-on-surface shadow-md animate-in fade-in-80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
        className
      )}
      {...props}
    />
  </ContextMenuPrimitive.Portal>
))
ContextMenuContent.displayName = ContextMenuPrimitive.Content.displayName

const ContextMenuItem = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Item> & {
    inset?: boolean
  }
>(({ className, inset, ...props }, ref) => (
  <ContextMenuPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-pointer select-none items-center rounded-xs px-2 py-1.5 text-xs font-mono outline-none focus:bg-surface-container-highest focus:text-primary data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      inset && "pl-8",
      className
    )}
    {...props}
  />
))
ContextMenuItem.displayName = ContextMenuPrimitive.Item.displayName

const ContextMenuSeparator = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-outline-variant/20", className)}
    {...props}
  />
))
ContextMenuSeparator.displayName = ContextMenuPrimitive.Separator.displayName

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuGroup,
  ContextMenuPortal,
  ContextMenuSub,
  ContextMenuRadioGroup,
}
```

- [ ] **Step 2: Add Toaster to App.tsx**

Import `Toaster` from `sonner` and mount `<Toaster theme="dark" position="bottom-right" richColors />` in `App.tsx`.

- [ ] **Step 3: Refactor MessageStream.tsx and GlobalStream.tsx with ContextMenu and Toast notifications**

- Wrap message items in `ContextMenu` with options:
  - Copy Payload (`toast.success("Payload copied to clipboard")`)
  - Copy Topic (`toast.success("Topic copied")`)
  - Load into Publisher (sets publisher topic & payload)
  - Prettify JSON (formats JSON in place)
- Replace Material icons with `Search`, `History`, `Download`, `Play`, `Pause`, `Trash2`, `Send`, `Copy`, `Code` from `lucide-react`.

- [ ] **Step 4: Refactor MetricsGrid.tsx with Badges and Lucide icons**

- Replace raw text with clean `Badge` and styled metric cards.

- [ ] **Step 5: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/ui/context-menu.tsx frontend/src/components/MessageStream.tsx frontend/src/components/GlobalStream.tsx frontend/src/components/MetricsGrid.tsx frontend/src/App.tsx
git commit -m "feat(stream): add ContextMenu, Sonner toasts, and Lucide icons to message streams"
```

---

### Task 7: Command Palette (`Cmd+K` / `Ctrl+K`) for Desktop Power Navigation

**Files:**
- Create: `frontend/src/components/ui/command.tsx`
- Create: `frontend/src/components/CommandMenu.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `cmdk`, `useMqttStore`
- Produces: Global keyboard shortcut modal (`Cmd+K` / `Ctrl+K`) for quick broker switching, topic jumping, and app actions

- [ ] **Step 1: Implement frontend/src/components/ui/command.tsx**

```typescript
import * as React from "react"
import { type DialogProps } from "@radix-ui/react-dialog"
import { Command as CommandPrimitive } from "cmdk"
import { Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent } from "@/components/ui/dialog"

const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      "flex h-full w-full flex-col overflow-hidden rounded-sm bg-surface-container text-on-surface",
      className
    )}
    {...props}
  />
))
Command.displayName = CommandPrimitive.displayName

interface CommandDialogProps extends DialogProps {}

const CommandDialog = ({ children, ...props }: CommandDialogProps) => {
  return (
    <Dialog {...props}>
      <DialogContent className="overflow-hidden p-0 shadow-2xl border border-outline-variant/30 max-w-lg">
        <Command className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-outline [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-4 [&_[cmdk-input-wrapper]_svg]:w-4 [&_[cmdk-input]]:h-11 [&_[cmdk-item]]:px-3 [&_[cmdk-item]]:py-2 [&_[cmdk-item]]:text-xs [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  )
}

const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, ...props }, ref) => (
  <div className="flex items-center border-b border-outline-variant/20 px-3" cmdk-input-wrapper="">
    <Search className="mr-2 h-4 w-4 shrink-0 text-outline" />
    <CommandPrimitive.Input
      ref={ref}
      className={cn(
        "flex h-11 w-full rounded-md bg-transparent py-3 text-xs font-mono outline-none placeholder:text-outline/40 disabled:cursor-not-allowed disabled:opacity-50 text-on-surface",
        className
      )}
      {...props}
    />
  </div>
))
CommandInput.displayName = CommandPrimitive.Input.displayName

const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={cn("max-h-[300px] overflow-y-auto overflow-x-hidden p-2", className)}
    {...props}
  />
))
CommandList.displayName = CommandPrimitive.List.displayName

const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>((props, ref) => (
  <CommandPrimitive.Empty
    ref={ref}
    className="py-6 text-center text-xs font-mono text-outline"
    {...props}
  />
))
CommandEmpty.displayName = CommandPrimitive.Empty.displayName

const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "overflow-hidden p-1 text-on-surface [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-outline [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider",
      className
    )}
    {...props}
  />
))
CommandGroup.displayName = CommandPrimitive.Group.displayName

const CommandSeparator = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-outline-variant/20", className)}
    {...props}
  />
))
CommandSeparator.displayName = CommandPrimitive.Separator.displayName

const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-pointer select-none items-center rounded-xs px-2 py-1.5 text-xs font-mono outline-none aria-selected:bg-surface-container-highest aria-selected:text-primary data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  />
))
CommandItem.displayName = CommandPrimitive.Item.displayName

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
}
```

- [ ] **Step 2: Implement frontend/src/components/CommandMenu.tsx**

```typescript
import React, { useEffect, useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from '@/components/ui/command';
import { Server, Plus, History, Download, Trash2, Globe, Radio } from 'lucide-react';
import { toast } from 'sonner';

export const CommandMenu: React.FC<{ onOpenAddBroker: () => void }> = ({ onOpenAddBroker }) => {
  const [open, setOpen] = useState(false);
  const { connections, setActiveConnection, activeConnectionId, setView, clearMessages, exportMessages, isReplaying, startReplay, stopReplay } = useMqttStore();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command or search brokers..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Brokers">
          {connections.map((c) => (
            <CommandItem
              key={c.id}
              onSelect={() => {
                setActiveConnection(c.id);
                setView('connections');
                setOpen(false);
                toast.info(`Switched to broker: ${c.name || c.host}`);
              }}
            >
              <Server className="mr-2 h-4 w-4 text-primary" />
              <span>{c.name || c.host}:{c.port}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Views">
          <CommandItem onSelect={() => { setView('connections'); setOpen(false); }}>
            <Radio className="mr-2 h-4 w-4 text-secondary" />
            <span>Broker View</span>
          </CommandItem>
          <CommandItem onSelect={() => { setView('global'); setOpen(false); }}>
            <Globe className="mr-2 h-4 w-4 text-secondary" />
            <span>Global Multi-Broker Stream</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => { onOpenAddBroker(); setOpen(false); }}>
            <Plus className="mr-2 h-4 w-4 text-primary" />
            <span>Add New Broker</span>
          </CommandItem>
          {activeConnectionId && (
            <>
              <CommandItem onSelect={() => {
                if (isReplaying[activeConnectionId]) {
                  stopReplay(activeConnectionId);
                } else {
                  startReplay(activeConnectionId);
                }
                setOpen(false);
              }}>
                <History className="mr-2 h-4 w-4 text-primary" />
                <span>Toggle Timeline Replay</span>
              </CommandItem>
              <CommandItem onSelect={() => {
                exportMessages(activeConnectionId, 'csv');
                toast.success('Exporting messages to CSV');
                setOpen(false);
              }}>
                <Download className="mr-2 h-4 w-4 text-primary" />
                <span>Export Messages (CSV)</span>
              </CommandItem>
              <CommandItem onSelect={() => {
                clearMessages(activeConnectionId);
                toast.info('Cleared message log');
                setOpen(false);
              }}>
                <Trash2 className="mr-2 h-4 w-4 text-tertiary" />
                <span>Clear Message Stream</span>
              </CommandItem>
            </>
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};
```

- [ ] **Step 3: Mount CommandMenu in App.tsx**

Mount `<CommandMenu onOpenAddBroker={() => setIsAddBrokerModalOpen(true)} />` in `App.tsx`.

- [ ] **Step 4: Verify build**

Run: `npm run build` in `frontend/`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ui/command.tsx frontend/src/components/CommandMenu.tsx frontend/src/App.tsx
git commit -m "feat(command): add Cmd+K command palette for keyboard-driven desktop navigation"
```

---

### Task 8: End-to-End Verification and Production Build

**Files:**
- Verify: Full repository integrity across Go backend and Vite frontend

- [ ] **Step 1: Clean frontend typecheck and build (`npm run build` in `frontend/`)**
- [ ] **Step 2: Go vet and build without UI (`go vet ./... && go build ./...`)**
- [ ] **Step 3: Commit all remaining cleanups**
