#!/bin/zsh
# 從原始碼製作 知萃.app，程式和影片庫留在專案資料夾。用法：app/build.sh [專案位置] [安裝位置]
# app/package.sh 也用它製作下載版，並用 SYNAPLEX_PROGRAM 指定要放進 App 的程式。
set -e
HERE="${0:A:h}"; PROJECT="${1:-${HERE:h}}"; DEST="${2:-/Applications}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
APP="$TMP/知萃.app"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos13.5" "$HERE/main.swift" "$HERE/window.swift" "$HERE/language.swift" -o "$APP/Contents/MacOS/Synaplex"
swiftc -swift-version 5 "$HERE/icon.swift" -o "$TMP/icon" && "$TMP/icon" "$HERE/icon.svg" "$TMP/icon.iconset"
iconutil -c icns "$TMP/icon.iconset" -o "$APP/Contents/Resources/icon.icns"
P="$APP/Contents/Info.plist"; pb() { /usr/libexec/PlistBuddy -c "$1" "$P" >/dev/null; }
pb "Add :CFBundleIdentifier string local.synaplex.app"; pb "Add :CFBundleName string 知萃"; pb "Add :CFBundleDisplayName string 知萃"
pb "Add :CFBundleExecutable string Synaplex"; pb "Add :CFBundleIconFile string icon"; pb "Add :CFBundlePackageType string APPL"
VERSION="$(plutil -extract version raw -o - "$PROJECT/package.json")"
pb "Add :CFBundleShortVersionString string $VERSION"; pb "Add :CFBundleVersion string $VERSION"; pb "Add :LSMinimumSystemVersion string 13.5"; pb "Add :NSHighResolutionCapable bool true"
pb "Add :NSAppTransportSecurity dict"; pb "Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true"
# 讓系統的選檔、存檔視窗知道 App 有這兩種語言
pb "Add :CFBundleDevelopmentRegion string zh-Hant"; mkdir -p "$APP/Contents/Resources/"{zh-Hant,en}.lproj; touch "$APP/Contents/Resources/zh-Hant.lproj/InfoPlist.strings"
if [ -n "$SYNAPLEX_PROGRAM" ]; then ditto "$SYNAPLEX_PROGRAM" "$APP/Contents/Resources/program"; else
plutil -insert SynaplexProject -string "$PROJECT" "$P" # 路徑可能含空白或引號，不能經過 PlistBuddy
pb "Add :NSDocumentsFolderUsageDescription string 知萃的程式和影片庫放在這個資料夾裡，需要讀寫它。"
echo '"NSDocumentsFolderUsageDescription" = "Synaplex and your video library are in this folder, so the app needs to read and write it.";' > "$APP/Contents/Resources/en.lproj/InfoPlist.strings"
fi
codesign --force --sign - "$APP"
# 先完整複製再換掉舊的，中途失敗時舊的 App 還在
NEW="$DEST/.知萃.new.app"; rm -rf "$NEW"; ditto "$APP" "$NEW"; rm -rf "$DEST/知萃.app"; mv "$NEW" "$DEST/知萃.app"; touch "$DEST/知萃.app"
[ -n "$SYNAPLEX_PROGRAM" ] || echo "已安裝：$DEST/知萃.app（專案位置：$PROJECT）"
