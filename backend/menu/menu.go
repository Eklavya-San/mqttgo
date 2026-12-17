package menu

import (
	"context"
	stdruntime "runtime"

	wailsmenu "github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/menu/keys"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

func emit(getCtx func() context.Context, event string) func(*wailsmenu.CallbackData) {
	return func(_ *wailsmenu.CallbackData) {
		ctx := getCtx()
		if ctx != nil {
			wailsruntime.EventsEmit(ctx, event)
		}
	}
}

// BuildAppMenu constructs the native desktop application menu.
func BuildAppMenu(getCtx func() context.Context) *wailsmenu.Menu {
	appMenu := wailsmenu.NewMenu()
	if stdruntime.GOOS == "darwin" {
		appMenu.Append(wailsmenu.AppMenu())
	}

	fileMenu := appMenu.AddSubmenu("File")
	fileMenu.AddText("New Connection", keys.CmdOrCtrl("n"), emit(getCtx, "menu:new-connection"))
	fileMenu.AddText("Export Messages", keys.CmdOrCtrl("e"), emit(getCtx, "menu:export-messages"))
	fileMenu.AddSeparator()
	fileMenu.AddText("Quit", keys.CmdOrCtrl("q"), func(_ *wailsmenu.CallbackData) {
		if ctx := getCtx(); ctx != nil {
			wailsruntime.Quit(ctx)
		}
	})

	editMenu := appMenu.AddSubmenu("Edit")
	editMenu.Append(wailsmenu.EditMenu())

	viewMenu := appMenu.AddSubmenu("View")
	viewMenu.AddText("Toggle Explorer", keys.CmdOrCtrl("b"), emit(getCtx, "menu:toggle-explorer"))
	viewMenu.AddText("Toggle Inspector", keys.CmdOrCtrl("i"), emit(getCtx, "menu:toggle-inspector"))
	viewMenu.AddText("Toggle Publisher", keys.CmdOrCtrl("p"), emit(getCtx, "menu:toggle-publisher"))
	viewMenu.AddSeparator()
	viewMenu.AddText("Reload", keys.CmdOrCtrl("r"), func(_ *wailsmenu.CallbackData) {
		if ctx := getCtx(); ctx != nil {
			wailsruntime.WindowReloadApp(ctx)
		}
	})

	windowMenu := appMenu.AddSubmenu("Window")
	windowMenu.Append(wailsmenu.WindowMenu())

	helpMenu := appMenu.AddSubmenu("Help")
	helpMenu.AddText("Check for Updates", nil, emit(getCtx, "menu:check-updates"))

	return appMenu
}
