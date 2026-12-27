#!/bin/zsh -l
# 點兩下就能啟動知萃；關掉這個視窗就會停止。
cd "${0:A:h}" || exit 1
SITE="http://localhost:4711"
running() { curl -s -m 2 "$SITE/api/state" | grep -q '"mcp"'; }

if running; then
  echo "知萃已經在執行，正在打開網頁。這個視窗可以關掉。"
  open "$SITE"
  exit 0
fi
if ! command -v node >/dev/null; then
  echo "找不到 Node.js，知萃無法啟動。請先安裝 Node.js 24 以上的版本。"
  exit 1
fi
# 等程式準備好才打開瀏覽器，最多等 15 秒
( for _ in {1..60}; do running && { open "$SITE"; break; }; sleep 0.25; done ) &
echo "使用期間請保留這個視窗，關掉就會停止知萃。"
exec node server/index.mjs
