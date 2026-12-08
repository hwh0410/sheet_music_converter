#!/bin/zsh
# Build a lightweight local-only macOS app. HOMR remains managed by uvx.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  echo "此打包腳本請在 Apple Silicon (arm64) Mac 執行。" >&2
  exit 1
fi

if [[ ! -f packaging/assets/icon_dock.png || ! -f packaging/assets/logo_transparent.png ]]; then
  echo "找不到 Logo 資源，請先執行 git pull。" >&2
  exit 1
fi

if [[ -e "dist/Piano Score Studio.app" ]]; then
  mkdir -p "build/old-apps"
  EXISTING_BACKUP="build/old-apps/Piano Score Studio-$(date +%Y%m%d-%H%M%S).app"
  mv "dist/Piano Score Studio.app" "$EXISTING_BACKUP"
  echo "已備份前一版建置：$EXISTING_BACKUP"
fi

if ! command -v uv >/dev/null; then
  echo "找不到 uv；請先安裝 uv（例如 brew install uv）。" >&2
  exit 1
fi

BUILD_ENV="$ROOT/.venv-packaging"
if [[ ! -d "$BUILD_ENV" ]]; then
  uv venv --python 3.12 "$BUILD_ENV"
fi
"$BUILD_ENV/bin/python" -c 'import platform,sys; assert platform.machine()=="arm64" and sys.version_info[:2]==(3,12), "打包環境須使用 arm64 Python 3.12"'
# uv is a build-time prerequisite only. The published .app ships its own
# uvx runtime so end users do not need Homebrew, uv, uvx or Python.
uv pip install --python "$BUILD_ENV/bin/python" -r requirements-desktop.txt 'pyinstaller>=6.0,<7' 'uv>=0.9,<1'
BUNDLED_UVX="$BUILD_ENV/bin/uvx"
BUNDLED_UV="$BUILD_ENV/bin/uv"
[[ -x "$BUNDLED_UVX" && -x "$BUNDLED_UV" ]] || { echo "找不到打包用 uvx/uv，無法建立免安裝 macOS App" >&2; exit 1; }
"$BUNDLED_UVX" --version

ICONSET="$ROOT/build/PianoScoreStudio.iconset"
mkdir -p "$ICONSET"
for SIZE in 16 32 128 256 512; do
  sips -s format png -z "$SIZE" "$SIZE" packaging/assets/icon_dock.png --out "$ICONSET/icon_${SIZE}x${SIZE}.png" >/dev/null
  DOUBLE=$((SIZE * 2))
  sips -s format png -z "$DOUBLE" "$DOUBLE" packaging/assets/icon_dock.png --out "$ICONSET/icon_${SIZE}x${SIZE}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$ROOT/build/PianoScoreStudio.icns"

"$BUILD_ENV/bin/pyinstaller" \
  --noconfirm --clean --windowed --onedir \
  --name 'Piano Score Studio' \
  --icon "$ROOT/build/PianoScoreStudio.icns" \
  --osx-bundle-identifier 'com.hwh0410.pianoscorestudio' \
  --add-data 'templates:templates' \
  --add-data 'static:static' \
  --add-data 'packaging/assets/logo_transparent.png:assets' \
  --add-binary "$BUNDLED_UVX:." \
  --add-binary "$BUNDLED_UV:." \
  --collect-all webview \
  --hidden-import editor_plugin \
  --hidden-import midi_first \
  --hidden-import midi_first_export \
  --hidden-import midi_first_commit \
  desktop.py

APP="$ROOT/dist/Piano Score Studio.app"
if [[ ! -d "$APP" ]]; then
  echo "找不到輸出 .app，請查看 PyInstaller 上方錯誤。" >&2
  exit 1
fi
# Assert uvx was bundled inside the app, even when the user has no
# Homebrew or uv installation on their own Mac.
if ! find "$APP/Contents" -type f -name uvx -print -quit | grep -q .; then
  echo "Mac .app 缺少內建 uvx，拒絕發布" >&2
  exit 1
fi
echo "✅ 已產生：$APP"
du -sh "$APP"
echo "開啟測試：open \"$APP\""
echo "下一步（安全取代舊版）：zsh packaging/install_mac.sh"
