#!/bin/bash
# Builds CohhVOD.app next to this script. Requires: xcode-select --install
set -euo pipefail
cd "$(dirname "$0")"

APP="CohhVOD.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

swiftc -O -swift-version 5 \
  -target "$(uname -m)-apple-macos12.0" \
  main.swift -o "$APP/Contents/MacOS/CohhVOD" \
  -framework Cocoa -framework WebKit

cp layout.js "$APP/Contents/Resources/layout.js"
[ -f AppIcon.icns ] || swift icon.swift
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>CohhVOD</string>
  <key>CFBundleDisplayName</key><string>CohhVOD</string>
  <key>CFBundleIdentifier</key><string>local.cohhvod</string>
  <key>CFBundleExecutable</key><string>CohhVOD</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict>
</plist>
PLIST

codesign --force --sign - "$APP"
echo "Built $(pwd)/$APP"
echo "Drag it to /Applications, or run: open \"$APP\""
