#!/usr/bin/env python3
"""Open Piano Score Studio in its own macOS desktop window.

The existing Flask app and all editor routes are shared with browser mode.
This launcher never exposes the local service beyond 127.0.0.1.
"""
from __future__ import annotations

import sys
import threading
from contextlib import closing
from socket import socket

if sys.platform != "darwin":
    raise SystemExit("桌面視窗啟動器目前僅支援 macOS。")

try:
    import webview
except ImportError as exc:
    raise SystemExit(
        "缺少桌面視窗套件。請先執行：python -m pip install -r requirements-desktop.txt"
    ) from exc

from werkzeug.serving import make_server
from app import app

HOST = "127.0.0.1"
PORT = 8765


def main() -> None:
    # Avoid attaching to an unrelated service that may occupy the expected port.
    with closing(socket()) as probe:
        if probe.connect_ex((HOST, PORT)) == 0:
            raise SystemExit(
                f"連接埠 {PORT} 已被使用；請先結束目前執行中的 python app.py，再開啟桌面版。"
            )

    server = make_server(HOST, PORT, app, threaded=True)
    worker = threading.Thread(target=server.serve_forever, name="piano-flask", daemon=True)
    worker.start()
    try:
        webview.create_window(
            "Piano Score Studio",
            f"http://{HOST}:{PORT}",
            width=1440,
            height=900,
            min_size=(940, 600),
            background_color="#f5f5f5",
            text_select=True,
        )
        webview.start(gui="cocoa", debug=False)
    finally:
        server.shutdown()
        worker.join(timeout=3)


if __name__ == "__main__":
    main()
