package main

import (
	"encoding/json"
	"os"
	"testing"
)

func TestVersionConsistency(t *testing.T) {
	wailsRaw, err := os.ReadFile("wails.json")
	if err != nil {
		t.Fatalf("read wails.json: %v", err)
	}
	var wailsCfg struct {
		Info struct {
			ProductVersion string `json:"productVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(wailsRaw, &wailsCfg); err != nil {
		t.Fatalf("parse wails.json: %v", err)
	}
	if wailsCfg.Info.ProductVersion != AppVersion {
		t.Fatalf("wails.json info.productVersion = %q, want %q", wailsCfg.Info.ProductVersion, AppVersion)
	}

	pkgRaw, err := os.ReadFile("frontend/package.json")
	if err != nil {
		t.Fatalf("read frontend/package.json: %v", err)
	}
	var pkgCfg struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(pkgRaw, &pkgCfg); err != nil {
		t.Fatalf("parse frontend/package.json: %v", err)
	}
	if pkgCfg.Version != AppVersion {
		t.Fatalf("frontend/package.json version = %q, want %q", pkgCfg.Version, AppVersion)
	}
}
