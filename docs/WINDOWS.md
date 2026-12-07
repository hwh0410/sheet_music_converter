# Windows 桌面版建置與驗證

Windows 版沿用 macOS 的 Piano Roll、HOMR、MusicXML 核心，使用 Microsoft Edge WebView2 顯示本機桌面介面。

## 單一 EXE（beta）

從 [GitHub Releases](https://github.com/hwh0410/sheet_music_converter/releases) 下載 `Piano-Score-Studio-Windows-x64.exe`，可直接放在桌面或任意資料夾雙擊執行。

單檔包含 Python、編輯器資源及 uvx；每次啟動時會自動解壓縮執行元件至 Windows 暫存資料夾，工作資料則持久保留在 `%LOCALAPPDATA%`。不需要自己處理 `_internal` 資料夾。

**注意**：首次執行 HOMR 辨識會由內建 uvx 自動下載 Python 推論環境、HOMR 與模型，可能佔用較多磁碟空間且需要網路；這不是完全離線封裝。Windows 仍需 WebView2 Runtime（多數 Windows 11 已具備）。未簽章版本可能顯示 SmartScreen 安全提示，請先核對官方 GitHub 發布來源。

## 原始碼開發環境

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

輸出為 `dist/Piano Score Studio.exe`，使用 PyInstaller **onefile** 打包，包含內建的 `uvx.exe`。

## HOMR 與工作資料

使用公開單檔 EXE 時，**不需要手動安裝 uv／uvx**，但首次辨識仍會自動下載 HOMR 及模型，請連接網路。從原始碼執行 `desktop_windows.py` 時才需要另外安裝 uv／uvx。

Windows 打包版工作區為 `%LOCALAPPDATA%\Piano Score Studio\workspace`。專案資料夾及匯出檔仍依照建立專案時選擇的位置保存。

## 下載 ZIP 後無法啟動（Python.Runtime.dll）

如果看到 `Failed to resolve Python.Runtime.Loader.Initialize`，可能是 Windows 的下載安全標記（Mark-of-the-Web / `Zone.Identifier`）在解壓縮時被傳遞給 .NET DLL。PyInstaller 上游已記錄相同現象。

**優先處理 ZIP，而不是單獨刪除 DLL：**

1. 先關閉 Piano Score Studio。
2. 舊版 ZIP：找到 GitHub 下載的原始 ZIP，右鍵 → 內容 → 勾選「解除封鎖」（若有）。**新版單檔 EXE 不需要解壓縮**；可對從官方下載的 EXE 於內容頁確認安全標記。
3. 舊版 ZIP：刪除舊的解壓縮資料夾，重新解壓縮。新版 EXE 直接雙擊即可。
4. 重新執行 `Piano Score Studio.exe`。

亦可透過 PowerShell 處理**你已確認來自本專案的 ZIP**（請替換實際路徑）：

```powershell
Unblock-File -LiteralPath "D:\Downloads\Piano-Score-Studio-Windows-x64.exe"
```

如果仍使用舊版 ZIP，請下載新版 EXE 再測試。不建議關閉 Windows Defender、停用 SmartScreen 或批次解除其他未知檔案的封鎖。

新版程式在 pywebview 的 .NET 初始化失敗時會開啟預設瀏覽器，以本機 `127.0.0.1:8765` 進入相同編輯介面；會保留一個小型控制視窗，按「關閉程式」即可停止本機服務。桌面視窗與瀏覽器模式共用相同專案資料。診斷資訊寫入使用者目錄下 `piano-score-studio-windows-startup.log`。

若此方式無效，請在 Issue 提供 Windows 版本、ZIP 下載來源、是否解除封鎖，以及錯誤畫面（隱去個人路徑資訊）。

## 發布驗收

1. Windows 10/11 x64 執行 EXE，WebView2 正常顯示，且不彈出命令列視窗。
2. 建立專案、開啟圖片資料夾、匯入 PDF，Windows 原生選檔視窗可用。
3. HOMR 實際辨識、裁切、小節診斷可用。
4. Piano Roll 框選、拖曳、雙擊新增、D 刪除、T Tie 可用。
5. MusicXML 預覽、驗證、儲存與 MuseScore 匯入正確。
6. 關閉後重新開啟，工作資料與專案輸出不遺失。
7. 記錄 Windows Defender／SmartScreen 安全提示。本版本未簽署 Authenticode。

GitHub Actions 的 Windows workflow 會產生測試用 ZIP artifact。只有實機驗收完成後，才應在 main 手動執行該工作流程並勾選 publish，將 ZIP 加入 v1.0.0 GitHub Release。**建置成功不等於實機驗收通過。**
