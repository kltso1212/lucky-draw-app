# 年度晚宴抽獎系統

> **Over-engineered by The Padding Bits**

以 Node.js 開發的年度晚宴抽獎系統，使用 JSON 儲存名單、獎品與抽獎結果，不需要資料庫。本機版不依賴第三方套件；Vercel 正式版只額外使用 `@vercel/blob` 作雲端資料儲存。

## 網上體驗

👉 **[立即開啟 Demo：https://kltso1212.github.io/lucky-draw-app/](https://kltso1212.github.io/lucky-draw-app/)**

- **靜態 Demo 版（GitHub Pages + 瀏覽器 localStorage）**：<https://kltso1212.github.io/lucky-draw-app/>
  - 只使用範例資料、結果保存在目前瀏覽器，不支援匯入匯出，適合展示介面與流程，不用安裝即可開啟。
- **正式版（本機 Node.js 伺服器）**：原始碼包含完整正式版，可依下方「安裝與啟動」在自己電腦或內網執行 `npm start`；亦可自行部署到 Vercel 並使用私有 Vercel Blob 持久保存（見「部署到 Vercel」章節）。目前不提供公開託管的正式版網址。

## 遊戲截圖

| 準備抽獎 | 抽出得獎者 |
| --- | --- |
| ![準備抽獎](public/screenshots/01-ready.png) | ![抽出得獎者](public/screenshots/02-revealed.png) |
| **全部獎項完成** | |
| ![全部獎項完成](public/screenshots/03-completed.png) | |

截圖以本機 Chrome 實際操作擷取（1440×900），只展示遊戲介面；「關於」視窗同時支援手機窄螢幕（約 390px）捲動顯示，不另附截圖。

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

本機使用時不需要任何第三方套件；唯一依賴 `@vercel/blob` 只在部署到 Vercel 時由 `api/gateway.js` 載入。`npm install` 會同時建立 npm 環境、`node_modules/` 與 `package-lock.json`。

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
├─ server.js            # HTTP 伺服器與 API，兼 Vercel 模式資料同步
├─ api/
│  └─ gateway.js        # Vercel 單一 Serverless Function 入口
├─ vercel.json          # Vercel 路由改寫與靜態檔案設定
├─ .vercelignore        # 避免把本機資料檔帶上 Vercel
├─ xlsx-lite.js         # Excel 讀寫工具
├─ package.json
├─ LICENSE              # MIT 授權全文（The Padding Bits）
├─ .env.example         # 環境設定範例
├─ .env                 # 本機設定（不進版控）
├─ guests.json          # 嘉賓名單
├─ prizes.json          # 獎品清單
├─ results.json         # 抽獎進度與結果
├─ info.json            # 頁面標題設定
├─ .import-meta.json    # 最近匯入的 Excel／CSV 檔名
├─ public/              # 前端頁面、樣式、程式與靜態檔
│  ├─ index.html        # 頁面、工具列與「關於／使用條款」視窗
│  ├─ app.js            # 前端流程、快捷鍵與關於視窗互動
│  ├─ styles.css
│  ├─ favicon.svg       # 網頁分頁圖示
│  ├─ LICENSE           # 供線上直接查看的 MIT 授權全文
│  └─ screenshots/      # README 用實際遊戲截圖（只含遊戲介面）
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

### 畫面操作與快捷鍵

| 控制項 | 說明 |
| --- | --- |
| 空白鍵 `Space` | 準備狀態開始抽獎；已抽出候選人時確認「抽下一份」或「完成」。 |
| `Esc` | 關閉已開啟的抽獎結果抽屜、重置確認視窗、資料視窗或關於視窗。 |
| 右上工具列「資料」 | 查看名單／獎品數量、匯入 Excel／CSV（正式版）。 |
| 右上工具列「重置」 | 確認後清空抽獎結果。 |
| 右上工具列 `ⓘ` | 開啟「關於」：作者、MIT 授權、使用條款、隱私及智慧財產權聲明。 |
| 右下角「結果」 | 開啟獎項佇列與已抽出結果抽屜。 |
| 底部「Over-engineered by The Padding Bits © 2026 · MIT License · 關於／使用條款」 | 查看 MIT 授權全文或開啟「關於」視窗。 |

「關於」視窗開啟期間會暫停遊戲快捷鍵（`Space` 等），避免誤抽；可用「明白」、右上角 `×`、點擊背景或按 `Esc` 關閉，關閉後焦點會回到原本觸發的按鈕／連結，快捷鍵亦會恢復正常。

## 關於／使用條款視窗

本系統沒有獨立標題畫面，因此提供兩個入口：右上角工具列 `ⓘ` 及頁面底部「Over-engineered by The Padding Bits © 2026 · MIT License · 關於／使用條款」。視窗內容包括：

- **作者與版權**：`The Padding Bits`（[GitHub](https://github.com/the-padding-bits)）© 2026，附原始碼連結。
- **授權**：MIT License 摘要，連結至專案根目錄的 `LICENSE`；可自由使用、修改、分享及商用，只須保留版權聲明與許可聲明。
- **使用條款**：只供活動抽獎及娛樂用途，不涉及賭博或現金交易；獎品與活動規則由主辦方負責；系統按「現狀」提供，不附任何保證，亦不對任何損失負責；主辦方應自行核實及備份抽獎結果。
- **隱私**：系統本身不設帳戶，也不加入廣告、分析或追蹤工具，亦不會將資料傳送給作者。
  - **正式版**：嘉賓名單、獎品、抽獎結果及匯入檔名只儲存在你自行架設的伺服器，或部署平台（如 Vercel）的資料儲存空間（本專案使用私有 Vercel Blob）。部署平台可能按其政策保存一般存取紀錄。
  - **Demo 版**：只使用範例名單／獎品，抽獎結果只儲存在目前瀏覽器的 `localStorage`。
- **智慧財產權**：程式碼、介面設計、圖示及以 Web Audio 即時合成的音效由 The Padding Bits 原創；除另有註明外，本專案採用上述 MIT 授權。

> 由於本專案採用 MIT 授權，App 內條款不加入「禁止複製」、「禁止商用」等限制；如日後更改授權，必須同時更新 `LICENSE`、README 及 App 內「關於」視窗。

## 部署到 Vercel（可選：正式版，雲端持久保存）

> 目前本專案只公開 GitHub Pages Demo；以下為可選的自架正式版步驟，需使用你自己的 Vercel 帳戶及私有 Blob store。

Vercel Serverless Function 的檔案系統只有 `/tmp` 可寫，而且每次請求可能由不同實例處理，不能直接把 JSON 寫回專案目錄。本專案的正式版部署方式：

1. 在 Vercel 建立專案並連結此 GitHub Repo（Root Directory 保持專案根目錄，Framework Preset 選 Other／No Framework）。
2. 在 Vercel 建立一個 **Private Vercel Blob Store**，並連結到專案（Vercel CLI：`vercel storage create <store-name> --type blob --access private`，再執行 `vercel storage connect <store-name> --yes`）。
3. 連結後 Vercel 會自動注入 `BLOB_STORE_ID` 等環境變數；無須手動設定任何金鑰。
4. 重新部署（推送到 `main` 或執行 `vercel deploy --prod`）。

運作方式：

- `vercel.json` 把所有 `/api/*` 請求改寫到單一函式 `api/gateway.js`，再還原原始路徑交給 `server.js` 的 `handleRequest()`。
- 每個 API 請求會先從私有 Blob 前綴 `lucky-draw-app/data/` 下載 `guests.json`、`prizes.json`、`results.json`、`info.json`、`.import-meta.json` 到 `/tmp/lucky-draw-data/`，執行原有邏輯，並在回應結束前把有變更的檔案上傳回 Blob。
- 首次部署若 Blob 尚未有資料，`server.js` 會自動由打包的 `sample/` 補上預設名單、獎品及標題。
- 本機執行 `npm start` 或 `node server.js` 時完全不會使用 Blob，繼續讀寫專案根目錄的 JSON 檔。
- `.vercelignore` 會排除 `.env`、本機 JSON 資料檔與 `node_modules/`，避免把本機資料上傳到 Vercel。

> 正式版網址是公開的，任何取得網址的人都可以操作抽獎、重置或匯入資料。正式活動前請先備份 `results.json`／匯出 Excel，或在 Vercel 開啟 Deployment Protection／密碼保護；亦可在自己的電腦或內網以 `npm start` 架設。

本機模擬 Vercel 函式（如已安裝 Vercel CLI 並連結 Blob Store）：

```bash
vercel dev
```

## GitHub Pages Demo 版

此專案提供一個純靜態 Demo 版本，部署於 GitHub Pages，方便直接展示抽獎流程：

- URL：<https://kltso1212.github.io/lucky-draw-app/>
- Demo 只使用 `sample/guests.json`、`sample/prizes.json`、`sample/info.json` 的預設嘉賓與獎品。
- **不支援** Excel／CSV 匯入與匯出；資料管理視窗只顯示預設資料數量，不提供匯入按鈕。
- 抽獎結果保存在目前瀏覽器的 `localStorage`，不影響正式資料；可按「重置」或左下角「清除 Demo 資料」重新示範。
- Demo 同樣內建「關於／使用條款」視窗（工具列 `ⓘ` 及底部連結），內容與正式版一致。
- 推送至 `main` 分支後，`.github/workflows/deploy-pages.yml` 會自動執行 `node scripts/build-demo.js` 並部署 `_site/` 到 GitHub Pages（需在 GitHub Repo 的 Settings → Pages → Source 選擇 **GitHub Actions**）。
- 本機執行 `node scripts/build-demo.js` 會把 `public/`（含 `LICENSE`、`favicon.svg`、`screenshots/`）與 `demo/demo-shim.js`、`sample/` 資料組裝到 `_site/`。

本機預覽 Demo：

```bash
node scripts/build-demo.js
# 以任何靜態伺服器serve _site/，例如：
npx serve _site
```

## 授權與使用條款

本專案採用 [MIT License](LICENSE)：歡迎自由使用、修改、分享及商用，只須保留版權聲明及許可聲明。授權全文亦隨前端放在 [`public/LICENSE`](public/LICENSE)，線上可經 `/LICENSE` 查看。

- **作者**：[The Padding Bits](https://github.com/the-padding-bits)
- **App 內聲明**：工具列 `ⓘ` 及頁面底部「關於／使用條款」均可開啟「關於《年度晚宴抽獎系統》」視窗，內容包括：
  - 作者 The Padding Bits 及 © 2026 版權聲明
  - MIT 授權摘要及 `LICENSE` 連結
  - 使用條款：只供活動抽獎及娛樂用途、不涉及賭博或現金交易、按「現狀」提供、主辦方須自行核實及備份結果
  - 隱私：正式版資料只存於自架伺服器或部署平台的資料儲存（Vercel Blob），Demo 版只存於瀏覽器 `localStorage`；系統不設帳戶、沒有廣告／分析／追蹤工具，也不把資料傳送給作者；部署平台可能保存一般存取紀錄
  - 智慧財產權：程式碼、介面設計、圖示及 Web Audio 合成音效由 The Padding Bits 原創，除另有註明外採用 MIT 授權

## 驗證清單（QA Checklist）

1. 以 `npm start` 啟動本機正式版，確認首頁、名單、獎品與標題正常載入，沒有 console／HTTP 錯誤。
2. 抽獎 → 重抽 → 抽下一份，確認得獎者寫入 `results.json`、不會重複中獎；完成全部獎項後可匯出 Excel。
3. 匯入 Excel／CSV（嘉賓及獎品）後重新整理，確認資料及最近匯入檔名保留；重置後確認結果清空。
4. Vercel 正式版重複以上流程，並在兩個瀏覽器分頁／裝置確認抽獎結果及匯入資料同步，重新整理後仍保留（Vercel Blob 持久化）。
5. 靜態 Demo 版抽獎後重新整理結果仍在，清除 Demo 資料後可重新開始；不顯示匯入匯出按鈕。
6. 檢查頁尾顯示 `Over-engineered by The Padding Bits © 2026`，並點擊工具列 `ⓘ`、底部「關於／使用條款」及 `MIT License` 連結；確認關於視窗的作者 `The Padding Bits`、credit 行及 © 2026 正確，視窗位於最上層、焦點在「明白」，可用「明白」／`×`／背景／`Esc` 關閉，焦點回到觸發按鈕；開啟期間 `Space` 不會觸發抽獎。
7. 手機窄螢幕（約 390px）：工具列與頁尾不被截斷或重疊、`ⓘ` 在可視範圍、關於視窗不超出畫面並可捲動。
8. 檢查 `/styles.css`、`/app.js`、`/favicon.svg`、`/LICENSE`、`/screenshots/01-ready.png`、`/screenshots/03-completed.png` 均回傳 200，且沒有 404 或其他 4xx／5xx；README 所有圖片連結均存在。

