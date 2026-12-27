#!/bin/zsh
# 重新製作 知萃.app。用法：app/build.sh [專案位置] [安裝位置]
set -e
HERE="${0:A:h}"; PROJECT="${1:-${HERE:h}}"; DEST="${2:-/Applications}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
APP="$TMP/知萃.app"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O -swift-version 5 "$HERE/main.swift" "$HERE/window.swift" -o "$APP/Contents/MacOS/Synaplex"
swiftc -swift-version 5 "$HERE/icon.swift" -o "$TMP/icon" && "$TMP/icon" "$HERE/icon.svg" "$TMP/icon.iconset"
iconutil -c icns "$TMP/icon.iconset" -o "$APP/Contents/Resources/icon.icns"
P="$APP/Contents/Info.plist"; pb() { /usr/libexec/PlistBuddy -c "$1" "$P" >/dev/null; }
pb "Add :CFBundleIdentifier string local.synaplex.app"; pb "Add :CFBundleName string 知萃"; pb "Add :CFBundleDisplayName string 知萃"
pb "Add :CFBundleExecutable string Synaplex"; pb "Add :CFBundleIconFile string icon"; pb "Add :CFBundlePackageType string APPL"
pb "Add :CFBundleShortVersionString string 1.1"; pb "Add :CFBundleVersion string 2"; pb "Add :LSMinimumSystemVersion string 13.0"; pb "Add :NSHighResolutionCapable bool true"
pb "Add :NSDocumentsFolderUsageDescription string 知萃的程式和影片庫放在這個資料夾裡，需要讀寫它。"
pb "Add :NSAppTransportSecurity dict"; pb "Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true"
plutil -insert SynaplexProject -string "$PROJECT" "$P" # 路徑可能含空白或引號，不能經過 PlistBuddy
codesign --force --sign - "$APP"
rm -rf "$DEST/知萃.app"; ditto "$APP" "$DEST/知萃.app"; touch "$DEST/知萃.app"
echo "已安裝：$DEST/知萃.app（專案位置：$PROJECT）"
