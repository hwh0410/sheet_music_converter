#!/usr/bin/env python3
"""Windows desktop launcher. Flask is bound to loopback."""
from __future__ import annotations
import sys
import traceback
import webbrowser
from pathlib import Path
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
    if "--uvx-smoke-test" in sys.argv:
        from app import get_uvx
        import subprocess
        import os
        import tempfile
        # A --windowed PyInstaller build has no console. Capture diagnostics
        # explicitly rather than letting an uncaught exception open a modal.
        log = Path(tempfile.gettempdir()) / "piano-score-uvx-smoke.log"
        try:
            uvx = get_uvx()
            log.write_text(f"uvx={uvx!r} exists={bool(uvx and Path(uvx).is_file())}\\n"
                           f"meipass={getattr(sys, '_MEIPASS', None)!r}\\n",
                           encoding="utf-8")
            if not uvx:
                raise RuntimeError("Bundled uvx not found")
            check = subprocess.run([uvx, "--version"], capture_output=True, text=True,
                                   timeout=20, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            with log.open("a", encoding="utf-8") as out:
                out.write(f"returncode={check.returncode} stdout={check.stdout!r} stderr={check.stderr!r}\\n")
            if check.returncode != 0:
                return 1
            return 0
        except Exception:
            with log.open("a", encoding="utf-8") as out:
                out.write(traceback.format_exc())
            return 2
    if "--clr-smoke-test" in sys.argv:
        # Import CLR from the frozen application, not the build virtualenv.
        # This detects missing Python.Runtime.dll packaging problems in CI.
        import clr
        return 0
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
        try:
            webview.start(gui="edgechromium", debug=False)
        except Exception:
            # pywebview on Windows depends on pythonnet/.NET. Downloaded ZIPs may
            # propagate Windows Mark-of-the-Web to Python.Runtime.dll, preventing
            # the assembly from loading. Keep the user working in the browser.
            reason = traceback.format_exc()
            log = Path.home() / "piano-score-studio-windows-startup.log"
            try:
                log.write_text(reason, encoding="utf-8")
            except OSError:
                pass
            import tkinter as tk
            from tkinter import ttk
            url = f"http://{HOST}:{PORT}"
            root = tk.Tk()
            # Keep the emergency browser-mode controller branded too.
            # PyInstaller bundles the same official artwork inside _MEIPASS.
            try:
                asset_root = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
                icon_file = asset_root / "assets" / "logo_transparent.png"
                if icon_file.is_file():
                    root._piano_icon = tk.PhotoImage(file=str(icon_file))
                    root.iconphoto(True, root._piano_icon)
            except (tk.TclError, OSError):
                pass  # The controller remains usable even without a tray icon.
            root.title("Piano Score Studio — 瀏覽器模式")
            root.geometry("560x230")
            root.minsize(460, 220)
            frame = ttk.Frame(root, padding=24)
            frame.pack(fill="both", expand=True)
            ttk.Label(frame, text="桌面視窗元件無法啟動", font=("Segoe UI", 14, "bold")).pack(anchor="w", pady=(0, 12))
            ttk.Label(frame, text="已改用預設瀏覽器開啟完整程式。請保留此視窗，結束時按「關閉程式」。", wraplength=490).pack(anchor="w", pady=(0, 12))
            if "Python.Runtime.Loader.Initialize" in reason:
                ttk.Label(frame, text="可能是 Windows 封鎖了解壓縮後的 .NET 元件；請參閱 GitHub 的 Windows 使用說明。", wraplength=490).pack(anchor="w", pady=(0, 12))
            buttons = ttk.Frame(frame)
            buttons.pack(anchor="w", pady=(2, 0))
            ttk.Button(buttons, text="重新開啟瀏覽器", command=lambda: webbrowser.open(url)).pack(side="left", padx=(0, 12))
            ttk.Button(buttons, text="關閉程式", command=root.destroy).pack(side="left")
            webbrowser.open(url)
            root.mainloop()
    finally:
        server.shutdown()
        server.server_close()
        worker.join(timeout=3)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
