# Piano Score Studio 使用手冊

這是一套在 macOS 本機執行的樂譜辨識與 MusicXML 校正工具。它的典型流程是：**建立專案 → 匯入 PDF／圖片 → 執行 HOMR 辨識 → 檢查小節 → 透過 Piano Roll 編輯 → 驗證並匯出 MusicXML**。

> 重要：HOMR 光學樂譜辨識不保證所有音符與節奏完全正確。請根據原始譜面核對結果，特別是複雜和弦、聲部、三連音、Tie／Slur 與跨小節記譜。

## 1. 安裝與系統需求

- **正式發行包**：macOS Apple Silicon（M 系列）`Piano-Score-Studio-macOS-arm64.zip`。
- 解壓縮後將 `Piano Score Studio.app` 放入「應用程式」。
- 此版本未經 Apple Developer ID 簽署與公證，首次執行時 macOS 可能顯示安全性提示；請先確認下載來源是本專案的 GitHub Releases。
- 辨識時需要 `uvx`。在 macOS 安裝 `uv` 可使用 Homebrew：`brew install uv`。HOMR 初次執行可能需下載 Python 執行環境及模型，請保持網路連線。
- 注意：辨識執行於本機，無需上傳樂譜至第三方網站。

下載地址：<https://github.com/hwh0410/sheet_music_converter/releases/latest>

## 2. 建立或開啟專案

在主畫面建立空白專案，或用現有樂譜建立專案。輸入名稱並選擇資料夾。匯入 PDF 或常見圖片後，可依照畫面進行裁切、排序及辨識設定。已有專案可以重新開啟；建議不要手動移除專案內的隱藏設定與輸出資料。

原始素材、輸出成果及內部快取並非同一個資料夾：

- 使用者自行選擇的專案位置：保存原始資料與 `piano_score_output` 等公開輸出。
- `~/Library/Application Support/Piano Score Studio/workspace`：打包版使用的內部工作資料。請勿當作可隨意清除的暫存資料。

## 3. 執行樂譜辨識

完成匯入後，透過介面啟動 HOMR。首次可能需要下載辨識模型；辨識結束後可進入小節診斷與 Piano Roll 編輯。

辨識結果包含需要人工確認的提示。這些提示不一定全是錯誤：例如合理的特殊聲部或延音記譜可能造成偵測警示。

## 4. 使用 Piano Roll

從小節清單選取目標小節，進入音符編輯階段。系統會顯示原始譜面對照與 MIDI 時間軸；藍色代表上譜表，綠色代表下譜表。

| 操作 | 方式 |
| --- | --- |
| 框選多個音符 | 在 Piano Roll 空白處按住滑鼠拖曳 |
| 修改音符 | 在音符上拖曳，可變更音高、起始拍或時值 |
| 新增四分音符 | 在空白處快速點擊兩下 |
| 刪除音符 | 先選取音符，再按 `D` |
| Tie 合併 | 選取前一個音符並按 `T`；兩音必須音高相同、時間緊接 |
| 精確修改 | 在側邊編輯器輸入拍數（支援如 `1/3`、`2/3` 等分數） |
| 批次調整 | 框選音符後輸入相對時間變化並套用 |

輸入欄位聚焦時，`D`、`T` 不會當作快捷鍵觸發。

### 編輯狀態

音符修改會先寫入 **MIDI 草稿**，不代表正式 MusicXML 已經更新。校正小節之後請執行預覽與正式儲存。

### Tie／Slur 與原始記譜

如果原始小節存在無法直接安全保留的 Tie／Slur，系統可能要求你確認「已依原圖確認音符：用目前 MIDI 草稿重新記譜，取代此小節原有的 Tie／Slur」。此操作可能改變原有記譜資訊；只應在充分核對原圖後使用。若仍有超拍、歌詞或 MusicXML 結構問題，儲存可能繼續被阻擋，以免破壞樂譜。

## 5. 匯出與 MuseScore

在編輯階段產生 MusicXML 預覽，確定檢查通過後按下「確定儲存小節」。接著可於匯出階段檢查整份樂譜，下載輸出的 `.musicxml`。

在 MuseScore 內使用「檔案 → 開啟」匯入 MusicXML，並檢查音符、譜表、連線、演奏記號及排版。部分複雜排版仍可能需要人工整理。

## 6. 常見問題

**Piano Roll 的變更為什麼沒有出現在 MuseScore？**

確認你已完成該小節的 MusicXML 正式儲存；只修改 MIDI 草稿不會立即寫入最終輸出。

**為什麼無法正式儲存？**

查看小節下方與儲存區的具體訊息。常見原因包括音符超出拍號長度、跨小節 Tie 不一致、特殊記譜無法安全重建。不要只為移除警示而改掉正確的拍號。

**為什麼辨識卡住？**

確認 macOS 已安裝 `uvx`、第一次執行時網路可用，以及 HOMR 下載模型的流程未被防火牆阻擋。

**如何回報問題？**

請在 <https://github.com/hwh0410/sheet_music_converter/issues> 建立 Issue，附上版本、macOS 與晶片型號、操作步驟、錯誤訊息及適當遮蔽私人內容的截圖。

---

## 開發者

原始程式在這個公開 Repository 中。使用 Python 3.12，安裝 `requirements-desktop.txt` 所列相依套件，設定並啟動 `desktop.py`，或用 `zsh packaging/build_mac.sh` 在 Apple Silicon Mac 上自行打包。HOMR 辨識執行環境依然需 `uvx`。

本專案引用開放原始碼相依套件（包括 HOMR、Flask、PyMuPDF、pywebview、OpenCV 等）；各套件的授權與著作權屬其個別專案。
