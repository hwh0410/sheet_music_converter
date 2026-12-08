#!/usr/bin/env python3
"""Development-only macOS desktop window for Piano Score Studio."""
from __future__ import annotations
import sys

HOST="127.0.0.1"
PORT=8765

def main():
    if sys.platform!="darwin":
        print("桌面視窗模式目前僅支援 macOS。", file=sys.stderr)
        return 2
    if "--uvx-smoke-test" in sys.argv:
        # Test the actual bundled uvx, not the CI runner's Homebrew version.
        import subprocess
        from pathlib import Path
        from app import get_uvx
        uvx = get_uvx()
        if not uvx or not Path(uvx).is_file():
            print("打包版找不到內建 uvx", file=sys.stderr)
            return 2
        if getattr(sys, "frozen", False):
            app_contents = Path(sys.executable).resolve().parent.parent
            if app_contents not in Path(uvx).resolve().parents:
                print("App 使用外部 uvx，無法通過免安裝驗收", file=sys.stderr)
                return 2
        result = subprocess.run([uvx, "--version"], capture_output=True, text=True, timeout=20)
        print(f"bundled uvx: {uvx}: {result.stdout.strip()}", flush=True)
        return result.returncode
    try:
        import webview
    except ImportError:
        print("請先安裝 requirements-desktop.txt", file=sys.stderr)
        return 2
    from werkzeug.serving import make_server
    from app import app
    try:
        server=make_server(HOST,PORT,app,threaded=True)
    except OSError as exc:
        print(f"無法使用 {HOST}:{PORT}：{exc}，請先關閉其他版本。", file=sys.stderr)
        return 1
    from threading import Thread
    thread=Thread(target=server.serve_forever,daemon=True)
    thread.start()
    print(f"Piano Score Studio：http://{HOST}:{PORT}",flush=True)
    try:
        webview.create_window("Piano Score Studio — 樂譜辨識工作室",f"http://{HOST}:{PORT}",width=1400,height=900,min_size=(1000,650))
        webview.start(gui="cocoa",debug=False)
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
