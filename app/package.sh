#!/bin/zsh
# 製作下載就能用的 Mac 版：App 內含 Node.js 和 ffmpeg，影片庫放在「資源庫/Application Support/Synaplex/data」。
# 用法：app/package.sh，產出 dist/Synaplex-Mac-<版本>-arm64.dmg。只能在 Apple 晶片的 Mac 上製作。
set -e
HERE="${0:A:h}"; ROOT="${HERE:h}"; CACHE="$HERE/.cache"; DIST="$ROOT/dist"; mkdir -p "$CACHE" "$DIST"
VERSION="$(plutil -extract version raw -o - "$ROOT/package.json")"
[ "$(uname -m)" = arm64 ] || { echo "請在 Apple 晶片的 Mac 上製作。" >&2; exit 1; }

# 釘住的第三方版本；升級時連同 SHA-256 和 app/THIRD-PARTY-NOTICES.md 一起改。
NODE=24.24.0
FFMPEG=https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1
fetch() { # 檔名 SHA-256 網址
  if [ ! -f "$CACHE/$1" ]; then echo "下載 $1"; curl -fsSL --retry 3 -o "$CACHE/$1.part" "$3"; mv "$CACHE/$1.part" "$CACHE/$1"; fi
  echo "$2  $CACHE/$1" | shasum -a 256 -c - >/dev/null 2>&1 || { echo "$1 的 SHA-256 不符，不要繼續製作。請刪除 $CACHE/$1 再試一次。" >&2; exit 1; }
}
fetch node.tar.gz a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 "https://nodejs.org/dist/v$NODE/node-v$NODE-darwin-arm64.tar.gz"
fetch ffmpeg.zip 1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1 "$FFMPEG/ffmpeg.zip"
fetch ffprobe.zip 6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd "$FFMPEG/ffprobe.zip"
fetch ffmpeg-LICENSE.txt 8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903 https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.1/COPYING.GPLv3

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
PROGRAM="$TMP/program"; DISK="$TMP/disk"; mkdir -p "$PROGRAM/runtime" "$PROGRAM/licenses" "$DISK"
cp -R "$ROOT/server" "$ROOT/public" "$ROOT/package.json" "$ROOT/LICENSE" "$HERE/THIRD-PARTY-NOTICES.md" "$PROGRAM/"
find "$PROGRAM" -name .DS_Store -delete
tar -xzf "$CACHE/node.tar.gz" -C "$PROGRAM/runtime" --strip-components 2 "node-v$NODE-darwin-arm64/bin/node"
tar -xzf "$CACHE/node.tar.gz" -C "$TMP" --strip-components 1 "node-v$NODE-darwin-arm64/LICENSE"; mv "$TMP/LICENSE" "$PROGRAM/licenses/Node.js-LICENSE.txt"
for tool in ffmpeg ffprobe; do ditto -x -k "$CACHE/$tool.zip" "$PROGRAM/runtime"; chmod 755 "$PROGRAM/runtime/$tool"; done
cp "$CACHE/ffmpeg-LICENSE.txt" "$PROGRAM/licenses/"
# 三個執行檔都保留原廠的簽章；確認它們沒有被改過，而且真的能執行
for tool in node ffmpeg ffprobe; do codesign --verify --strict "$PROGRAM/runtime/$tool"; done
"$PROGRAM/runtime/node" --version; "$PROGRAM/runtime/ffmpeg" -hide_banner -version | head -1

echo "製作 App"
SYNAPLEX_PROGRAM="$PROGRAM" "$HERE/build.sh" "$ROOT" "$DISK"
codesign --verify --deep --strict "$DISK/知萃.app"

echo "製作磁碟映像檔"
ln -s /Applications "$DISK/Applications"
cp "$HERE/first-open.txt" "$DISK/第一次打開 How to open.txt"
OUT="$DIST/Synaplex-Mac-$VERSION-arm64.dmg"; rm -f "$OUT"
# hdiutil 偶爾會因為系統正在索引而忙碌，稍等再試
for n in 1 2 3 4 5; do hdiutil create -quiet -volname "知萃 Synaplex" -srcfolder "$DISK" -fs HFS+ -format ULMO "$OUT" && break; [ $n = 5 ] && exit 1; sleep 5; done
hdiutil verify -quiet "$OUT"
echo "完成：$OUT（$(du -h "$OUT" | cut -f1 | tr -d ' ')）"; shasum -a 256 "$OUT"
