#!/bin/zsh
# 實際安裝、開啟、更新下載版的 Mac App，確認每一步都正常。先執行 app/package.sh 再執行這支。
# 用另一個家目錄、連接埠和鑰匙圈名稱，不會碰到這台 Mac 上的知萃和影片庫。過程中會短暫出現知萃的視窗。
set -e
HERE="${0:A:h}"; ROOT="${HERE:h}"; VERSION="$(plutil -extract version raw -o - "$ROOT/package.json")"; DMG="$ROOT/dist/Synaplex-Mac-$VERSION-arm64.dmg"
T="${$(mktemp -d):A}"; H="$T/home"; APP="$H/Applications/知萃.app"; LIB="$H/Library/Application Support/Synaplex/data"; PORT=4798; PAGE=4799; BASE="http://127.0.0.1:$PORT"
mkdir -p "$H/Applications" "$H/Library/Logs" "$T/page"; PIDS=()
eject() { for n in 1 2 3 4 5 6; do hdiutil detach -quiet -force "$1" 2>/dev/null && return; sleep 1; done; mount | grep -q " $1 " && return 1 || return 0; }
finish() { for p in $PIDS; do kill -9 $p 2>/dev/null || true; done; for m in "$T"/mount*(N); do eject "$m" || true; done; pkill -9 -f "$T/" 2>/dev/null || true; chmod -R u+w "$T"; rm -rf "$T"; }
trap finish EXIT
die() { echo "✖ $1" >&2; cat "$H/Library/Logs/知萃.log" 2>/dev/null >&2 || true; exit 1; }
ok() { echo "✔ $1"; }
api() { curl -s -m 120 -X "$1" -H 'x-synaplex: 1' "$BASE$2" "${@:3}"; }
get() { python3 -I -c 'import json,sys
d=json.load(sys.stdin)
for k in sys.argv[1].split("."): d=d[int(k)] if isinstance(d,list) else d[k]
print(json.dumps(d,ensure_ascii=False) if isinstance(d,(dict,list)) or d is None else d)' "$1" 2>/dev/null; }
until_ok() { local n=0; while ! eval "$1"; do n=$((n+1)); [ $n -gt 160 ] && die "$2"; sleep 0.25; done; }
# PATH 只留系統內建的，確認不靠 Homebrew；模擬從 Finder 打開
launch() { env -i HOME="$H" CFFIXED_USER_HOME="$H" TMPDIR="$T" USER="$USER" PATH=/usr/bin:/bin LANG=zh_TW.UTF-8 SYNAPLEX_PORT=$PORT SYNAPLEX_KEYCHAIN_SERVICE="Synaplex package test" SYNAPLEX_RELEASES="http://127.0.0.1:$PAGE/latest.json" "$1/Contents/MacOS/Synaplex" & PID=$!; PIDS+=$PID; }
quit() { osascript -l JavaScript -e "ObjC.import('AppKit'); \$.NSRunningApplication.runningApplicationWithProcessIdentifier($PID).terminate" >/dev/null; until_ok "! kill -0 $PID 2>/dev/null" "App 沒有結束"; until_ok "! lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null" "結束 App 後程式還在"; }
version() { api GET /api/state | get version; }

mkdir "$T/mount"; hdiutil attach -quiet -nobrowse -readonly -mountpoint "$T/mount" "$DMG"
[ -L "$T/mount/Applications" ] && [ -f "$T/mount/第一次打開 How to open.txt" ] || die "磁碟映像檔的內容不完整"
launch "$T/mount/知萃.app"; sleep 4; lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null && die "在磁碟映像檔裡不應該啟動"; kill -9 $PID; ok "直接在磁碟映像檔裡打開時，會請使用者先移到「應用程式」"
ditto "$T/mount/知萃.app" "$APP"; eject "$T/mount" || die "無法卸載磁碟映像檔"
codesign --verify --deep --strict "$APP" || die "簽章不正確"

launch "$APP"; until_ok '[ "$(version)" = "$VERSION" ]' "App 沒有啟動"; STATE="$(api GET /api/state)"
[ "$(echo "$STATE" | get mcp.node)" = "$APP/Contents/Resources/program/runtime/node" ] || die "沒有用內含的 Node.js"
[ "$(echo "$STATE" | get mcp.data)" = null ] && [ -f "$LIB/synaplex.db" ] || die "影片庫的位置不對"
ok "用內含的 Node.js 啟動，影片庫在 Application Support"
"$APP/Contents/Resources/program/runtime/ffmpeg" -v error -f lavfi -i testsrc=s=320x180:d=5 -f lavfi -i sine=300:d=5 -c:v mpeg4 -c:a libmp3lame "$T/clip.mkv"
ID="$(api POST /api/videos -H 'x-filename: clip.mkv' --data-binary @"$T/clip.mkv" | get id)"
until_ok '[ "$(api GET /api/videos/$ID | get playable)" = True ]' "內含的 ffmpeg 沒有完成轉檔"; ok "內含的 ffmpeg 可以檢查和轉檔"
[ -n "$SHOT" ] && { sleep 3; screencapture -x "$SHOT" || true; }

# 假的發佈頁：把同一個 App 改成更新的版本
( cd "$T/page" && exec python3 -I -m http.server $PAGE --bind 127.0.0.1 ) >/dev/null 2>&1 & PIDS+=$!
publish() { # 版本 [要加進伺服器的程式]
  local d="$T/disk-$1"; mkdir "$d"; ditto "$APP" "$d/知萃.app"; local p="$d/知萃.app/Contents/Resources/program"
  plutil -replace version -string "$1" "$p/package.json"; [ -z "$2" ] || echo "$2" >> "$p/server/time.mjs"; codesign -f -s - "$d/知萃.app" 2>/dev/null
  hdiutil create -quiet -volname 知萃 -srcfolder "$d" -fs HFS+ -format UDRO "$T/page/$1.dmg"; rm -rf "$d"
  printf '# x\n\n## %s\n\n- 測試版\n' "$1" > "$T/page/log.md"; announce "$1" "$(shasum -a 256 "$T/page/$1.dmg" | cut -c1-64)"
}
announce() { echo "{\"tag_name\":\"v$1\",\"assets\":[{\"name\":\"Synaplex-Mac-$1-arm64.dmg\",\"digest\":\"sha256:$2\",\"browser_download_url\":\"http://127.0.0.1:$PAGE/$1.dmg\"},{\"name\":\"CHANGELOG.md\",\"browser_download_url\":\"http://127.0.0.1:$PAGE/log.md\"}]}" > "$T/page/latest.json"; }
RUN="$(echo "$STATE" | get run)"
publish 9.0.0 'throw new Error("壞掉的版本");'
api POST /api/update/install | grep -q 已退回 || die "壞掉的新版沒有被擋下"
[ "$(api GET /api/state | get run)" = "$RUN" ] && [ "$(version)" = "$VERSION" ] || die "壞掉的新版影響了目前的 App"; ok "新版打不開時維持原本的版本，程式不中斷"
publish 9.1.0; announce 9.1.0 "$(printf '0%.0s' {1..64})"
api POST /api/update/install | grep -q 不完整 || die "雜湊值不符時應該拒絕"; ok "雜湊值不符時拒絕安裝"
announce 9.1.0 "$(shasum -a 256 "$T/page/9.1.0.dmg" | cut -c1-64)"
[ "$(api POST /api/update/install | get app)" = rebuilt ] || die "更新失敗"
until_ok '[ "$(version)" = 9.1.0 ]' "更新後沒有換成新版"; kill -0 $PID || die "更新時 App 不應該結束"
[ -z "$(ls -A "$H/Applications" | grep synaplex)" ] && [ ! -e "$LIB/update" ] && [ -f "$LIB/synaplex.before-update.db" ] || die "更新後留下了暫存檔，或沒有備份"
codesign --verify --deep --strict "$APP" || die "更新後的 App 簽章不正確"; ok "一鍵更新成功，舊版換成新版，資料庫有備份"
quit; ok "結束 App 後，背後的程式也結束"
launch "$APP"; until_ok '[ "$(version)" = 9.1.0 ]' "更新後的 App 打不開"
[ "$(api GET /api/videos | get 0.id)" = "$ID" ] || die "更新後影片不見了"; quit; ok "重新打開後是新版，影片還在"
echo "全部通過"
