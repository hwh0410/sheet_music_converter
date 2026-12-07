#!/bin/zsh
# Install a validated local build without touching user projects or workspace.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/Piano Score Studio.app"
DEST_DIR="${PIANO_SCORE_APPS_DIR:-/Applications}"
DEST="$DEST_DIR/Piano Score Studio.app"
BACKUP_DIR="$HOME/Downloads/PianoScoreStudio-App-Backups"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$BACKUP_DIR/Piano Score Studio-$STAMP.app"
if [[ ! -d "$APP" ]]; then
  echo "找不到新版本 $APP，請先執行 zsh packaging/build_mac.sh" >&2; exit 1
fi
if pgrep -f 'Piano Score Studio.app/Contents/MacOS' >/dev/null 2>&1; then
  echo "請先完全結束正在執行的 Piano Score Studio，再安裝。" >&2; exit 1
fi
mkdir -p "$BACKUP_DIR"
if [[ ! -w "$DEST_DIR" ]]; then
  echo "$DEST_DIR 無寫入權限；請改用 PIANO_SCORE_APPS_DIR=\"$HOME/Applications\" 安裝，或由 Finder 手動替換。" >&2
  exit 1
fi
mkdir -p "$DEST_DIR"
TMP="$DEST_DIR/.Piano Score Studio-install-$STAMP.app"
cleanup(){ if [[ -d "$TMP" ]]; then rm -rf "$TMP"; fi; }
trap cleanup EXIT
ditto "$APP" "$TMP"
if [[ -d "$DEST" ]]; then
  echo "備份現有 App 至：$BACKUP"
  ditto "$DEST" "$BACKUP"
  mv "$DEST" "$DEST_DIR/.Piano Score Studio-previous-$STAMP.app"
  OLD="$DEST_DIR/.Piano Score Studio-previous-$STAMP.app"
else
  OLD=""
fi
if mv "$TMP" "$DEST"; then
  if [[ -n "$OLD" ]]; then rm -rf "$OLD"; fi
  echo "✅ 已安裝：$DEST"
  echo "舊版 App 備份：${BACKUP:-無}"
  echo "專案檔與 ~/Library/Application Support/Piano Score Studio 均未刪除。"
  open "$DEST"
else
  if [[ -n "$OLD" && -d "$OLD" ]]; then mv "$OLD" "$DEST"; fi
  echo "新 App 安裝失敗；已嘗試恢復舊版。" >&2
  exit 1
fi
