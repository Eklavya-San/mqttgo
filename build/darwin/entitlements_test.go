package darwin_test

import (
	"encoding/xml"
	"os"
	"strings"
	"testing"
)

func TestEntitlementsPlistValidAndMinimal(t *testing.T) {
	data, err := os.ReadFile("entitlements.plist")
	if err != nil {
		t.Fatalf("read entitlements.plist: %v", err)
	}
	var doc any
	if err := xml.Unmarshal(data, &doc); err != nil {
		t.Fatalf("invalid XML in entitlements.plist: %v", err)
	}
	text := string(data)
	for _, forbidden := range []string{
		"com.apple.security.cs.allow-jit",
		"com.apple.security.cs.allow-unsigned-executable-memory",
		"com.apple.security.cs.disable-library-validation",
	} {
		if strings.Contains(text, forbidden) {
			t.Fatalf("entitlements.plist must not contain %s", forbidden)
		}
	}
	if !strings.Contains(text, "com.apple.security.network.client") {
		t.Fatalf("entitlements.plist must declare com.apple.security.network.client")
	}
}
