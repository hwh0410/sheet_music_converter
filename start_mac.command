#!/bin/zsh
set -e
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null; then
  echo "請先安裝 Python 3"
  exit 1
fi
if [ ! -d .venv ]; then python3 -m venv .venv; fi
source .venv/bin/activate
if [ "${1:-}" = "--browser" ]; then
  python -m pip install -r requirements.txt
  python app.py
else
  python -m pip install -r requirements-desktop.txt
  python desktop.py
fi
