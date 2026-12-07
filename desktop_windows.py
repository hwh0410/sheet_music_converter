#!/usr/bin/env python3
"""Windows desktop launcher. Flask is bound to loopback."""
from __future__ import annotations
import sys
from threading import Thread
from werkzeug.serving import make_server

HOST = "127.0.0.1"
PORT = 8765

def main():
    if sys.platform != "win32":
        print("此啟動器僅適用 Windows。", file=sys.stderr)
        return 2
    try:
        import webview
        from app import app
    except ImportError as exc:
        print(f"缺少桌面元件：{exc}", file=sys.stderr)
        return 2
    try:
        server = make_server(HOST, PORT, app, threaded=True)
    except OSError as exc:
        print(f"無法啟動 {HOST}:{PORT}：{exc}", file=sys.stderr)
        return 1
    worker = Thread(target=server.serve_forever, name="piano-flask", daemon=True)
    worker.start()
    try:
        if "--smoke-test" in sys.argv:
            # Verify frozen imports, HTTP serving, HTML and editor JS without a GUI session.
            from urllib.request import urlopen
            with urlopen(f"http://{HOST}:{PORT}/", timeout=15) as resp:
                html = resp.read().decode("utf-8")
                if resp.status != 200 or "Piano Score Studio" not in html:
                    raise RuntimeError("Frontend HTML smoke test failed")
            with urlopen(f"http://{HOST}:{PORT}/static/rhythm.js", timeout=15) as resp:
                if resp.status != 200 or not resp.read():
                    raise RuntimeError("Editor JavaScript smoke test failed")
            return 0
        webview.create_window("Piano Score Studio", f"http://{HOST}:{PORT}",
                              width=1440, height=900, min_size=(940, 600),
                              background_color="#f5f5f5", text_select=True)
        webview.start(gui="edgechromium", debug=False)
    finally:
        server.shutdown()
        server.server_close()
        worker.join(timeout=3)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
