# 年度晚宴抽獎系統

以 Node.js 開發的年度晚宴抽獎系統，使用 JSON 儲存名單、獎品與抽獎結果，不需要資料庫，也沒有第三方套件依賴。

## 系統需求

- Node.js **18 LTS 或更新版本**（建議使用 20 LTS 以上）
- npm（安裝 Node.js 時會一併安裝）
- 現代瀏覽器（Chrome、Edge、Firefox、Safari）

Node.js 可從 <https://nodejs.org/> 下載 LTS 版本。

確認版本：

```bash
node -v
npm -v
```

## 安裝與啟動

### 1. 切換到專案目錄

Windows PowerShell：

```powershell
cd C:\Project\nodejs\lucky-draw-app
```

macOS / Linux：

```bash
cd /path/to/lucky-draw-app
```

### 2. 安裝依賴

```bash
npm install
```

本專案沒有第三方套件，這一步主要是建立 npm 環境與 `package-lock.json`。

### 3. 啟動伺服器

```bash
npm start
```

也可以直接執行：

```bash
node server.js
```

啟動後終端機會顯示實際網址，預設為：

```text
http://localhost:3000
```

請用瀏覽器開啟該網址。活動投影時建議按 `F11` 全螢幕。

### 4. 停止伺服器

在終端機按 `Ctrl + C`。

## 環境設定

`.env` 可設定連接埠與監聽位址，預設值如下：

```dotenv
PORT=3000
HOST=127.0.0.1
```

可將 `.env.example` 複製為 `.env` 後修改。

- `PORT`：伺服器埠號，預設 `3000`。
- `HOST`：監聽位址，預設 `127.0.0.1`，僅限本機存取。
- 若埠號已被佔用，系統會自動嘗試下一個埠號。
- 作業系統已設定的環境變數優先於 `.env`。

### 讓區網其他電腦或手機存取

將 `.env` 改為：

```dotenv
HOST=0.0.0.0
```

重新啟動後，其他裝置可透過 `http://<伺服器區網 IP>:3000` 開啟，例如：

```text
http://192.168.1.100:3000
```

若無法連線，請確認 Windows 防火牆已允許 Node.js 通過。

## 資料檔（固定檔名）

系統的資料來源是下列 JSON 檔，檔名固定、請勿任意更改：

| 檔案 | 用途 | 說明 |
| --- | --- | --- |
| `guests.json` | 嘉賓名單 | JSON 陣列，每列一個物件；系統會自動辨識 `姓名` 欄位。 |
| `prizes.json` | 獎品清單 | JSON 陣列，每列一個獎品；支援 `獎項`、`獎品名稱`、`數量`、`備註` 等欄位。 |
| `results.json` | 抽獎進度／結果 | JSON 物件，包含 `results` 陣列；每次確認得獎者都會即時寫入。 |
| `info.json` | 頁面標題設定 | 瀏覽器分頁標題與頁首文字。 |

匯入支援 Excel（`.xlsx`）與 CSV（`.csv`）：

- **匯入 Excel／CSV → JSON**：把嘉賓或獎品資料轉存成 `guests.json` / `prizes.json`。
- **JSON → 匯出 Excel**：把 `results.json` 轉成抽獎結果 Excel 下載。

嘉賓名單與獎品清單不提供匯出；「資料」視窗僅顯示名單項目、數量與最近匯入的檔案名稱。

## 專案結構

```text
lucky-draw-app/
├─ server.js            # HTTP 伺服器與 API
├─ xlsx-lite.js         # Excel 讀寫工具
├─ package.json
├─ .env.example         # 環境設定範例
├─ .env                 # 本機設定（不進版控）
├─ guests.json          # 嘉賓名單
├─ prizes.json          # 獎品清單
├─ results.json         # 抽獎進度與結果
├─ info.json            # 頁面標題設定
├─ .import-meta.json    # 最近匯入的 Excel／CSV 檔名
├─ public/              # 前端頁面、樣式與程式
└─ sample/              # 預設範例資料（名單與標題）
   ├─ guests.json
   ├─ prizes.json
   ├─ info.json
   ├─ 嘉賓名單.xlsx
   └─ 獎品清單.xlsx
```

## 活動標題設定（info.json）

頁首與瀏覽器分頁標題的文案集中在 `info.json`：

```json
{
  "appTitle": "年度晚宴抽獎系統",
  "brandTitle": "年度晚宴抽獎",
  "brandTag": "ANNUAL DINNER"
}
```

- `appTitle`：瀏覽器分頁標題。
- `brandTitle`：頁首主標題。
- `brandTag`：頁首副標文字。
- 修改後在網頁按 **`F5`** 重新整理即可生效。
- 若 `info.json` 不存在或內容為空，系統會直接從 `sample/info.json` 複製一份補回。
- 若 `info.json` 格式錯誤，系統會暫時改用 `sample/info.json` 的設定，不會中斷服務。

## 預設資料與空檔保護

所有預設名單與標題都放在 `sample/`，程式碼內不硬寫預設名單或標題：

- `guests.json` / `prizes.json` 不存在、內容為空或為 `[]` 時，系統會自動依序使用
  `sample/guests.json`、`sample/prizes.json`（或對應的預設 Excel）補回，避免空 JSON 讓程式無法啟動。
- `results.json` 屬於執行時的抽獎進度，不存在或內容為空時會自動建立空進度（不放在 `sample/`）。
- `info.json` 不存在或內容為空時，系統會直接從 `sample/info.json` 複製預設標題設定。
- 想重新示範一次：按畫面上的「重置」清空結果，或將 `sample/` 內的 JSON 複製回根目錄覆蓋。

## JSON 格式說明

### `guests.json`

```json
[
  { "編號": "G001", "姓名": "陳志豪", "部門": "技術研發部", "桌號": "第 1 桌" }
]
```

- 必須是 JSON 陣列。
- 支援任意欄位；系統會自動辨識 `姓名`、`名字`、`name`、`guest` 等欄位作為主要顯示名稱。
- 其餘欄位會一併顯示於得獎畫面與匯出報表。

### `prizes.json`

```json
[
  { "順序": "1", "獎項": "四獎", "獎品名稱": "星巴克電子禮券", "數量": "2", "備註": "" }
]
```

- 必須是 JSON 陣列。
- 支援欄位：`順序`（選填）、`獎項`（選填，如四獎／頭獎）、`獎品名稱`（必填）、
  `數量`（選填，預設 1）、`備註`（選填）。
- `數量` 為 2 時，該獎品會拆成兩個抽獎名額，依序抽出。
- 活動現場臨時加碼：直接編輯 `prizes.json`（或由「資料」視窗匯入 Excel／CSV）後，在網頁按 **`F5`**
  重新整理，系統會保留已抽出的紀錄並從第一個未抽的獎品繼續。

### `results.json`

```json
{
  "version": 1,
  "updatedAt": "2026-12-16T10:00:00.000Z",
  "completed": false,
  "results": []
}
```

- `results` 內每一筆代表一個已確認的獎品名額，包含獎項、獎品名稱、得獎者與確認時間。
- 一般不建議手動編輯；如需重來，請使用畫面上的「重置」按鈕。

## Excel／CSV 格式說明

1. **嘉賓名單**（Excel 第一張工作表或 CSV）：
   - 支援任意欄位（例如：`編號`、`姓名`、`部門`、`桌號`），系統會自動辨識 `姓名` 欄位為主顯示。
2. **獎品清單**（Excel 第一張工作表或 CSV）：
   - 支援欄位：`順序`（選填）、`獎項`（選填）、`獎品名稱`（必填）、`數量`（選填）、`備註`（選填）。

CSV 注意事項：

- 第一列必須是標題列，之後每一列一筆資料。
- 支援逗號、分號與 Tab 分隔，系統會自動判斷。
- 支援雙引號包住含分隔符號或換行的欄位。
- 支援 UTF-8（含 BOM）與 Big5 編碼。

匯入方式：點擊右上角「**資料**」→ 選擇「嘉賓名單」或「獎品清單」的「**匯入 Excel／CSV**」。
匯入後視窗會顯示目前的數量與該次匯入的檔案名稱。

> 注意：若 `results.json` 已有抽獎紀錄，匯入新的名單或獎品前系統會再次確認。
> 為避免獎項順序與既有結果不一致，建議先匯出結果備份，必要時再按「重置」重新開始。

## 操作流程

1. 啟動伺服器並用瀏覽器開啟網址（建議按 `F11` 全螢幕投影）。
2. 點擊「**抽獎**」（或按空白鍵 `Space`）抽出得獎者。
3. 抽出後可選擇「**重抽**」或「**抽下一份**」（亦可按空白鍵 `Space` 確認「抽下一份」；
   須按「抽下一份」才會確立得獎者並寫入 `results.json`，且該得獎者不會再抽中其他獎品）。
4. 最後一份獎品抽出後，畫面顯示「**重抽**」與「**完成**」（亦可按空白鍵 `Space` 確認「完成」，
   須按「完成」才確立最後的得獎者）。
5. 全部完成後顯示「**抽獎已完成**」，可點擊「**匯出抽獎結果 Excel**」下載完整報表。

## GitHub Pages Demo 版

此專案提供一個純靜態 Demo 版本，部署於 GitHub Pages，方便直接展示抽獎流程：

- URL：<https://kltso1212.github.io/lucky-draw-app/>
- Demo 只使用 `sample/guests.json`、`sample/prizes.json`、`sample/info.json` 的預設嘉賓與獎品。
- **不支援** Excel／CSV 匯入與匯出；資料管理視窗只顯示預設資料數量，不提供匯入按鈕。
- 抽獎結果保存在目前瀏覽器的 `localStorage`，不影響正式資料；可按「重置」或左下角「清除 Demo 資料」重新示範。
- 推送至 `main` 分支後，`.github/workflows/deploy-pages.yml` 會自動執行 `node scripts/build-demo.js` 並部署 `_site/` 到 GitHub Pages（需在 GitHub Repo 的 Settings → Pages → Source 選擇 **GitHub Actions**）。

本機預覽 Demo：

```bash
node scripts/build-demo.js
# 以任何靜態伺服器serve _site/，例如：
npx serve _site
```

## License

本專案採用 [MIT License](LICENSE)。

