APP_BUNDLE := build/bin/mqttgo.app
DARWIN_ZIP := build/bin/mqttgo-darwin-universal.zip
ENTITLEMENTS := build/darwin/entitlements.plist
CODESIGN_IDENTITY ?= -
NOTARY_PROFILE ?= mqttgo-notary

.PHONY: build-darwin sign-darwin verify-signing notarize-darwin cli-build

build-darwin:
	wails build -platform darwin/universal

sign-darwin:
	codesign --force --deep --options runtime --timestamp \
		--entitlements $(ENTITLEMENTS) \
		--sign "$(CODESIGN_IDENTITY)" \
		$(APP_BUNDLE)

verify-signing:
	codesign --verify --deep --strict --verbose=2 $(APP_BUNDLE)
	codesign -d --entitlements :- $(APP_BUNDLE)

notarize-darwin: sign-darwin
	ditto -c -k --keepParent $(APP_BUNDLE) $(DARWIN_ZIP)
	xcrun notarytool submit $(DARWIN_ZIP) --keychain-profile "$(NOTARY_PROFILE)" --wait
	xcrun stapler staple $(APP_BUNDLE)
	spctl -a -t exec -vv $(APP_BUNDLE)

cli-build:
	go build -o build/bin/mqttgo-cli ./cmd/mqttgo-cli
