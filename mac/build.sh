#!/bin/bash
# Compila o deCloud.app.  Uso: ./mac/build.sh            (gera build/deCloud.app)
#                              ./mac/build.sh --instalar (e copia para /Applications)
set -euo pipefail
MAC="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$MAC/.." && pwd)"
APP="$RAIZ/build/deCloud.app"
TMP="$(mktemp -d)"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

echo "• compilando"
swiftc -O -o "$APP/Contents/MacOS/deCloud" "$MAC/deCloud.swift" -framework Cocoa -framework WebKit

echo "• ícone"
swift "$MAC/icone.swift" "$TMP/icone.png"
mkdir "$TMP/AppIcon.iconset"
for t in 16 32 128 256 512; do
  sips -z $t $t "$TMP/icone.png" --out "$TMP/AppIcon.iconset/icon_${t}x${t}.png" >/dev/null
  sips -z $((t * 2)) $((t * 2)) "$TMP/icone.png" --out "$TMP/AppIcon.iconset/icon_${t}x${t}@2x.png" >/dev/null
done
iconutil -c icns "$TMP/AppIcon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"

echo "• Info.plist"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>deCloud</string>
  <key>CFBundleDisplayName</key><string>deCloud</string>
  <key>CFBundleIdentifier</key><string>com.denoise.decloud</string>
  <key>CFBundleExecutable</key><string>deCloud</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
  <key>DeCloudPasta</key><string>$RAIZ</string>
</dict>
</plist>
PLIST

codesign --force --deep -s - "$APP" 2>/dev/null
rm -rf "$TMP"
echo "✓ $APP"

if [[ "${1:-}" == "--instalar" ]]; then
  ditto "$APP" "/Applications/deCloud.app"
  echo "✓ instalado em /Applications/deCloud.app"
fi
