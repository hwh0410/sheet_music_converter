# Windows 桌面版建置與驗證

Windows 版沿用 macOS 的 Piano Roll、HOMR、MusicXML 核心，使用 Microsoft Edge WebView2 顯示本機桌面介面。

## 本機執行

需 Windows 10/11 x64、Python 3.12、uv、WebView2 Runtime（多數 Windows 11 已安裝）。

```powershell
winget install --id astral-sh.uv -e
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements-desktop.txt
$env:PIANO_SCORE_EDITOR_ENABLED = "1"
.venv/Scripts/python.exe desktop_windows.py
```

## 打包

```powershell
./packaging/build_windows.ps1
```

輸出為 `dist/Piano Score Studio/Piano Score Studio.exe`。此為 PyInstaller **onedir** 版本；務必保留整個資料夾，不能只複製 EXE。

## HOMR 與工作資料

需另外安裝 uv／uvx，初次辨識會下載 HOMR 及模型，請連接網路。安裝 uv 後若找不到 uvx，請重開終端機或重新登入。

Windows 打包版工作區為 `%LOCALAPPDATA%\Piano Score Studio\workspace`。專案資料夾及匯出檔仍依照建立專案時選擇的位置保存。

## 發布驗收

1. Windows 10/11 x64 執行 EXE，WebView2 正常顯示，且不彈出命令列視窗。
2. 建立專案、開啟圖片資料夾、匯入 PDF，Windows 原生選檔視窗可用。
3. HOMR 實際辨識、裁切、小節診斷可用。
4. Piano Roll 框選、拖曳、雙擊新增、D 刪除、T Tie 可用。
5. MusicXML 預覽、驗證、儲存與 MuseScore 匯入正確。
6. 關閉後重新開啟，工作資料與專案輸出不遺失。
7. 記錄 Windows Defender／SmartScreen 安全提示。本版本未簽署 Authenticode。

GitHub Actions 的 Windows workflow 會產生測試用 ZIP artifact。只有實機驗收完成後，才應在 main 手動執行該工作流程並勾選 publish，將 ZIP 加入 v1.0.0 GitHub Release。**建置成功不等於實機驗收通過。**
