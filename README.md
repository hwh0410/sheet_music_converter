# Piano Score Studio｜樂譜辨識與 MIDI-first 編輯器

[![macOS App](https://img.shields.io/badge/macOS-Apple%20Silicon-143042)](https://github.com/hwh0410/sheet_music_converter/releases/latest)
[![Website](https://img.shields.io/badge/Website-GitHub%20Pages-218879)](https://hwh0410.github.io/sheet_music_converter/)
[![MusicXML](https://img.shields.io/badge/Output-MusicXML-4f85c7)](#features)

> 將掃描的 PDF 或樂譜圖片辨識為 MusicXML，透過 Piano Roll 編輯音符、校正節奏，再匯出成可在 MuseScore 開啟的樂譜。

**[官方介紹與下載網站](https://hwh0410.github.io/sheet_music_converter/) · [下載 macOS App](https://github.com/hwh0410/sheet_music_converter/releases/latest) · [操作說明](docs/USER_GUIDE.md) · [問題回報](https://github.com/hwh0410/sheet_music_converter/issues)**

## Features

- 掃描 PDF / 圖片匯入與 HOMR Optical Music Recognition
- 譜面比對、問題小節瀏覽與節奏診斷
- MIDI-first Piano Roll：音符拖曳、框選、批次拍數／時值修改
- 空白處雙擊新增四分音符，`D` 刪除選取音符，`T` 合併相鄰同音
- MIDI 草稿、單小節 MusicXML 驗證與安全寫回
- 專案輸出資料夾與修正版 MusicXML

## Download & requirements

目前正式發行包為 **Apple Silicon Mac（arm64）**；Windows x64 正在測試單一 `.exe` 發行：內含 Python、應用程式資源與 uvx，**不需要解壓縮，也不必另外安裝 Python/uv**；首次執行 HOMR 辨識仍需透過網路下載推論環境與模型。測試版請見 [Releases](https://github.com/hwh0410/sheet_music_converter/releases)。Windows 開發與建置說明見 [Windows 指南](docs/WINDOWS.md)。從 [GitHub Releases](https://github.com/hwh0410/sheet_music_converter/releases/latest) 下載 `Piano-Score-Studio-macOS-arm64.zip`，解壓縮後將 `.app` 拖入「應用程式」。

HOMR 推論使用本機 `uvx`，須另外安裝 `uv`；首次辨識可能下載模型。此 App 暫未經 Apple Developer ID 簽署或公證，請自行確認下載來源。詳見 [使用手冊](docs/USER_GUIDE.md)。

## Develop locally (macOS / Windows)

```sh
git clone https://github.com/hwh0410/sheet_music_converter.git
cd sheet_music_converter
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-desktop.txt
PIANO_SCORE_EDITOR_ENABLED=1 .venv/bin/python desktop.py
```

Apple Silicon 打包：

```sh
zsh packaging/build_mac.sh
```

執行完整回歸測試：

```sh
python -m unittest discover -s tests -v
node --check static/rhythm.js
```

## Architecture

- `app.py`, `desktop.py`, `desktop_mac.py`：Flask、本機桌面視窗
- `templates/`, `static/`：應用程式 UI、Piano Roll 與滑鼠編輯操作
- `midi_first*.py`、`midi_timeline.py`：MIDI 草稿與音符編輯
- `musicxml*.py`、`notation_rhythm.py`：節奏、記譜、MusicXML 重建與回歸驗證
- `packaging/`：macOS App 打包與安裝
- `index.html`, `assets/site.*`：獨立靜態下載網站

## Notes

此工具以 **人工確認後輸出** 為設計方向，並不保證每份掃描樂譜都能完美自動辨識。尤其複雜的 Tie、Slur、聲部與特殊時值，仍需要人工校正。

其他相依專案（HOMR、Flask、PyMuPDF、pywebview、OpenCV 等）各自適用其原授權。公開程式碼不代表第三方資源可不受限制地再散布；請依相應授權條款使用。


### Windows desktop (testing)

Windows 10/11 x64 可用 `uv venv --python 3.12` 建立環境、安裝 `requirements-desktop.txt`，並執行 `desktop_windows.py`。Windows 打包腳本為 `packaging/build_windows.ps1`。需 Microsoft Edge WebView2 Runtime，辨識仍需另裝 uv／uvx。請參考 [Windows 安裝及驗收指南](docs/WINDOWS.md)。
