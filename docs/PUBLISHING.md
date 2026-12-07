# 公開網站與 App 發行維護

本 Repo 使用兩個 GitHub Actions 工作流程：

- `Release macOS App`：使用 Apple Silicon runner 建置、測試並發布公開的 macOS ZIP（GitHub Release `v1.0.0`）。
- `Deploy documentation website`：將 `index.html`、`assets/site.*` 與 Logo 部署至 GitHub Pages。

## 首次啟用 GitHub Pages（僅管理員一次性操作）

GitHub 的預設 `GITHUB_TOKEN` 不具備替新 Repo 建立 Pages 網站所需的管理權限。公開 Repo 即使已提交 workflow，第一次部署仍須由管理員啟用：

1. 開啟 <https://github.com/hwh0410/sheet_music_converter/settings/pages>。
2. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
3. 點擊 **Save**（若有出現）。
4. 到 <https://github.com/hwh0410/sheet_music_converter/actions/workflows/pages.yml>，選擇 **Run workflow**，使用 `main` 分支。
5. 工作流程成功後，網頁為 <https://hwh0410.github.io/sheet_music_converter/>。

網站的下載按鈕會向公開 GitHub Releases API 讀取最新版發行檔；若 API 不可用，會改連到 Releases 清單，不會連到私人 Repo。

## 後續更新網站

修改 `index.html` 或 `assets/site.css`、`assets/site.js` 並推送 `main`，Pages workflow 會自動重新部署。

## 後續更新 macOS App

`mac-release.yml` 目前發行 `v1.0.0` 的公開安裝包。若更新正式版號，請先修改工作流程的 `tag_name` 和名稱，並記錄版本變更，避免無意間覆寫既有穩定發行檔。正式版本建議以新 tag（如 `v1.1.0`）發行，保留舊版以供還原。

每次發行都應確認 ZIP 能在 Mac 上開啟、辨識功能可用、MusicXML 輸出及資料相容性正常。

## 注意

- 公開 Repo 不存放個人樂譜、App 內部 `workspace`、API 憑證或私人資料。
- 此軟體尚未經 Apple Developer ID 簽署／公證，使用者可能需要依 macOS 安全機制完成首次允許。
- GitHub Pages 是介紹與下載網站；HOMR 辨識程式仍在使用者 Mac 本機執行，不是線上辨識服務。
