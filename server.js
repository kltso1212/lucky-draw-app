const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { readXlsxFirstSheetFromBuffer, buildXlsxBuffer } = require('./xlsx-lite');

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ENV_FILE = path.join(ROOT_DIR, '.env');

// 資料檔目錄：本機預設為專案根目錄；Vercel 版指向 /tmp 再由 Blob 同步
const IS_VERCEL = Boolean(process.env.VERCEL || process.env.BLOB_STORE_ID);
const DATA_DIR = process.env.LUCKY_DRAW_DATA_DIR || (IS_VERCEL ? path.join(os.tmpdir(), 'lucky-draw-data') : ROOT_DIR);

// --- JSON 資料檔（固定檔名，為系統唯一資料來源） ---
const GUESTS_FILE = path.join(DATA_DIR, 'guests.json');
const PRIZES_FILE = path.join(DATA_DIR, 'prizes.json');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');

// 活動標題設定（顯示於瀏覽器標題與頁首）
const INFO_FILE = path.join(DATA_DIR, 'info.json');

// --- 預設範例（供 demo 使用，並在 JSON 檔遺失或為空時自動補回） ---
const SAMPLE_DIR = path.join(ROOT_DIR, 'sample');
const DEFAULT_GUESTS_JSON = path.join(SAMPLE_DIR, 'guests.json');
const DEFAULT_PRIZES_JSON = path.join(SAMPLE_DIR, 'prizes.json');
const SAMPLE_INFO_FILE = path.join(SAMPLE_DIR, 'info.json');
const DEFAULT_GUESTS_XLSX = path.join(SAMPLE_DIR, '嘉賓名單.xlsx');
const DEFAULT_PRIZES_XLSX = path.join(SAMPLE_DIR, '獎品清單.xlsx');

// 匯入來源檔名（僅供介面顯示，不影響資料內容）
const IMPORT_META_FILE = path.join(DATA_DIR, '.import-meta.json');

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(ENV_FILE);

const CONFIG_PORT = Number(process.env.PORT) || 3000;
const CONFIG_HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function normalizeCell(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function findColumn(headers, exactPatterns, partialPatterns = []) {
  for (const pattern of exactPatterns) {
    const match = headers.find((h) => pattern.test(h.trim()));
    if (match) return match;
  }
  for (const pattern of partialPatterns) {
    const match = headers.find((h) => pattern.test(h.trim()));
    if (match) return match;
  }
  return null;
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempFile = `${filePath}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempFile, filePath);
}

function createEmptyImportMeta() {
  return { guests: null, prizes: null };
}

function normalizeImportInfo(info) {
  if (!info || typeof info !== 'object') return null;
  const fileName = typeof info.fileName === 'string' ? info.fileName.trim() : '';
  if (!fileName) return null;
  return {
    fileName: path.basename(fileName).slice(0, 255),
    importedAt: typeof info.importedAt === 'string' ? info.importedAt : null,
  };
}

function loadImportMeta() {
  if (!fs.existsSync(IMPORT_META_FILE)) return createEmptyImportMeta();
  try {
    const data = JSON.parse(fs.readFileSync(IMPORT_META_FILE, 'utf8'));
    return {
      guests: normalizeImportInfo(data && data.guests),
      prizes: normalizeImportInfo(data && data.prizes),
    };
  } catch (err) {
    console.warn(`[資料來源] 無法讀取 .import-meta.json：${err.message}`);
    return createEmptyImportMeta();
  }
}

function saveImportInfo(kind, fileName) {
  try {
    const meta = loadImportMeta();
    meta[kind] = fileName
      ? { fileName: path.basename(fileName).slice(0, 255), importedAt: new Date().toISOString() }
      : null;
    writeJsonAtomic(IMPORT_META_FILE, meta);
  } catch (err) {
    console.warn(`[資料來源] 無法寫入 .import-meta.json：${err.message}`);
  }
}

function decodeUploadFileName(req) {
  const raw = req.headers['x-file-name'];
  if (!raw || Array.isArray(raw)) return '';
  try {
    return path.basename(decodeURIComponent(raw)).slice(0, 255);
  } catch (err) {
    return path.basename(raw).slice(0, 255);
  }
}

function clearImportMetaForFile(filePath) {
  if (filePath === GUESTS_FILE) {
    saveImportInfo('guests', '');
  } else if (filePath === PRIZES_FILE) {
    saveImportInfo('prizes', '');
  }
}

function normalizeInfo(data, defaults) {
  const base = defaults && typeof defaults === 'object' && !Array.isArray(defaults) ? defaults : {};
  const info = {};
  for (const key of Object.keys(base)) {
    if (typeof base[key] === 'string' && base[key].trim()) {
      info[key] = base[key].trim();
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const key of Object.keys(info)) {
      if (typeof data[key] === 'string' && data[key].trim()) {
        info[key] = data[key].trim();
      }
    }
  }
  return info;
}

function loadSampleInfo() {
  if (!fs.existsSync(SAMPLE_INFO_FILE)) return null;
  try {
    const raw = fs.readFileSync(SAMPLE_INFO_FILE, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return normalizeInfo(parsed, parsed);
  } catch (err) {
    console.warn(`[設定] 預設檔 ${path.basename(SAMPLE_INFO_FILE)} 無法讀取：${err.message}`);
    return null;
  }
}

function copySampleFile(sampleFile, targetFile, label) {
  if (!sampleFile || !fs.existsSync(sampleFile)) return false;
  try {
    fs.copyFileSync(sampleFile, targetFile);
    console.log(`[資料初始化] 已由 ${path.basename(sampleFile)} 建立 ${path.basename(targetFile)}${label ? `（${label}）` : ''}`);
    return true;
  } catch (err) {
    console.warn(`[資料初始化] 無法複製 ${path.basename(sampleFile)}：${err.message}`);
    return false;
  }
}

function loadInfo() {
  const sampleInfo = loadSampleInfo();

  if (!fs.existsSync(INFO_FILE)) {
    copySampleFile(SAMPLE_INFO_FILE, INFO_FILE, '活動標題');
    return { ...sampleInfo };
  }

  try {
    const raw = fs.readFileSync(INFO_FILE, 'utf8').trim();
    if (!raw) {
      copySampleFile(SAMPLE_INFO_FILE, INFO_FILE, '活動標題');
      return { ...sampleInfo };
    }
    return normalizeInfo(JSON.parse(raw), sampleInfo);
  } catch (err) {
    console.warn(`[設定] info.json 讀取失敗，使用 ${path.basename(SAMPLE_INFO_FILE)} 的預設標題：${err.message}`);
    return { ...sampleInfo };
  }
}

function seedJsonArrayFile(filePath, defaultJsonFile, defaultXlsxFile) {
  const fileName = path.basename(filePath);

  if (defaultJsonFile && fs.existsSync(defaultJsonFile)) {
    try {
      const rows = JSON.parse(fs.readFileSync(defaultJsonFile, 'utf8'));
      if (Array.isArray(rows) && rows.length > 0) {
        writeJsonAtomic(filePath, rows);
        clearImportMetaForFile(filePath);
        console.log(`[資料初始化] 已由預設範例建立 ${fileName}`);
        return rows;
      }
    } catch (err) {
      console.warn(`[資料初始化] 預設檔 ${path.basename(defaultJsonFile)} 無法讀取：${err.message}`);
    }
  }

  if (defaultXlsxFile && fs.existsSync(defaultXlsxFile)) {
    try {
      const rows = readXlsxFirstSheetFromBuffer(fs.readFileSync(defaultXlsxFile));
      if (rows.length > 0) {
        writeJsonAtomic(filePath, rows);
        clearImportMetaForFile(filePath);
        console.log(`[資料初始化] 已由預設 Excel 建立 ${fileName}`);
        return rows;
      }
    } catch (err) {
      console.warn(`[資料初始化] 預設 Excel 無法讀取：${err.message}`);
    }
  }

  return null;
}

function decodeCsvBuffer(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.subarray(3).toString('utf8');
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buf.subarray(2));
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buf.subarray(2));
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch (_) {
    // 常見的 Excel CSV 編碼為 Big5，其次為 GB18030
    for (const encoding of ['big5', 'gb18030']) {
      try {
        return new TextDecoder(encoding).decode(buf);
      } catch (_) {
        // 嘗試下一種編碼
      }
    }
    return buf.toString('utf8');
  }
}

function detectCsvDelimiter(text) {
  const candidates = [',', ';', '\t'];
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    if (!inQuotes && Object.prototype.hasOwnProperty.call(counts, ch)) {
      counts[ch]++;
    }
  }

  let delimiter = ',';
  let max = 0;
  for (const candidate of candidates) {
    if (counts[candidate] > max) {
      max = counts[candidate];
      delimiter = candidate;
    }
  }
  return delimiter;
}

function parseCsvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      pushField();
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      pushRow();
    } else if (ch === '\n') {
      pushRow();
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    pushRow();
  }

  return rows;
}

function uniqueCsvHeaders(cells) {
  const seen = new Map();
  return cells.map((cell, idx) => {
    const base = normalizeCell(cell) || `欄位${idx + 1}`;
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

function readCsvRowsFromBuffer(buf) {
  const text = decodeCsvBuffer(buf);
  if (!text.trim()) {
    throw new Error('CSV 檔內容為空。');
  }

  const delimiter = detectCsvDelimiter(text);
  const grid = parseCsvRows(text, delimiter).filter((row) =>
    row.some((cell) => normalizeCell(cell) !== '')
  );

  if (grid.length === 0) {
    throw new Error('CSV 檔內沒有任何資料。');
  }

  const headers = uniqueCsvHeaders(grid[0]);
  const rows = [];

  for (let i = 1; i < grid.length; i++) {
    const cells = grid[i];
    if (!cells.some((cell) => normalizeCell(cell) !== '')) continue;
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = normalizeCell(cells[idx]);
    });
    rows.push(obj);
  }

  if (rows.length === 0) {
    throw new Error('CSV 檔只有標題列，沒有資料列。');
  }

  return rows;
}

function isCsvUpload(req, fileName) {
  if (path.extname(fileName || '').toLowerCase() === '.csv') return true;
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  return contentType.includes('text/csv') || contentType.includes('application/csv');
}

function readJsonArrayFile(filePath, label, defaultJsonFile, defaultXlsxFile) {
  const fileName = path.basename(filePath);
  let rawText = '';

  if (fs.existsSync(filePath)) {
    rawText = fs.readFileSync(filePath, 'utf8').trim();
  }

  // 檔案不存在或內容為空：以預設範例補回，避免空 JSON 讓程式無法啟動
  if (!rawText) {
    const seeded = seedJsonArrayFile(filePath, defaultJsonFile, defaultXlsxFile);
    if (seeded) return seeded;
    if (!fs.existsSync(filePath)) {
      throw new Error(`找不到「${fileName}」（${label}），且找不到預設範例檔。`);
    }
    throw new Error(`「${fileName}」內容為空，請匯入 Excel 或填入預設資料。`);
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`「${fileName}」JSON 格式錯誤：${err.message}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`「${fileName}」格式須為 JSON 陣列（每列一個物件）。`);
  }

  // 空陣列視同空名單，使用預設範例補回
  if (parsed.length === 0) {
    const seeded = seedJsonArrayFile(filePath, defaultJsonFile, defaultXlsxFile);
    if (seeded) return seeded;
    throw new Error(`「${fileName}」目前沒有資料，請匯入 Excel 或直接編輯 JSON。`);
  }

  return parsed;
}

function parseGuestsFromRows(rows) {
  const nonEmptyRows = rows.filter(
    (row) => row && typeof row === 'object' && Object.values(row).some((v) => normalizeCell(v) !== '')
  );

  if (nonEmptyRows.length === 0) {
    throw new Error('嘉賓名單內沒有任何資料。');
  }

  const headerSet = new Set();
  for (const row of nonEmptyRows) {
    for (const key of Object.keys(row)) {
      headerSet.add(key);
    }
  }
  const headers = Array.from(headerSet);

  const nameCol =
    findColumn(
      headers,
      [/^(姓名|名字|嘉賓姓名|員工姓名|name|guest|guest\s*name)$/i],
      [/姓名|名字|name|guest/i]
    ) || headers[0];

  const idCol = findColumn(
    headers,
    [/^(編號|工號|員工編號|序號|id|no|no\.|code|staff\s*id)$/i],
    [/編號|工號|\bid\b/i]
  );

  const occurrenceMap = new Map();
  const guests = [];
  const cleanRows = [];

  for (const row of nonEmptyRows) {
    const name = normalizeCell(row[nameCol]);
    if (!name) continue;

    const id = idCol ? normalizeCell(row[idCol]) : '';
    const meta = [];
    const raw = {};

    for (const h of headers) {
      const val = normalizeCell(row[h]);
      raw[h] = val;
      if (h !== nameCol && val !== '') {
        meta.push({ label: h, value: val });
      }
    }

    const baseSig = id
      ? `id:${id}|name:${name}`
      : `name:${name}|${meta.map((m) => `${m.label}:${m.value}`).join('|')}`;
    const count = (occurrenceMap.get(baseSig) || 0) + 1;
    occurrenceMap.set(baseSig, count);
    const guestKey = count === 1 ? baseSig : `${baseSig}#${count}`;

    cleanRows.push(raw);
    guests.push({
      guestKey,
      name,
      id,
      meta,
      raw,
    });
  }

  if (guests.length === 0) {
    throw new Error('嘉賓名單找不到有效的姓名資料。');
  }

  return { guests, cleanRows, headers, nameCol, idCol };
}

function parsePrizesFromRows(rows) {
  const nonEmptyRows = rows.filter(
    (row) => row && typeof row === 'object' && Object.values(row).some((v) => normalizeCell(v) !== '')
  );

  if (nonEmptyRows.length === 0) {
    throw new Error('獎品清單內沒有任何資料。');
  }

  const headerSet = new Set();
  for (const row of nonEmptyRows) {
    for (const key of Object.keys(row)) {
      headerSet.add(key);
    }
  }
  const headers = Array.from(headerSet);

  const tierCol = findColumn(
    headers,
    [/^(獎項|獎別|獎項名稱|等級|類別|tier|category|award)$/i],
    [/獎項|獎別|tier|category/i]
  );
  const qtyCol = findColumn(
    headers,
    [/^(數量|名額|份數|qty|quantity|count)$/i],
    [/數量|名額|份數|qty|count/i]
  );
  const orderCol = findColumn(headers, [/^(順序|序號|編號|order|no|no\.)$/i]);
  const noteCol = findColumn(
    headers,
    [/^(備註|說明|贊助|贊助商|note|remark|sponsor)$/i],
    [/備註|贊助|note|remark/i]
  );

  let prizeCol = findColumn(
    headers,
    [/^(獎品名稱|獎品|品項|禮物|內容|prize|prize\s*name|item|reward)$/i],
    [/獎品|品項|prize|item/i]
  );

  if (!prizeCol) {
    prizeCol =
      headers.find((h) => h !== orderCol && h !== qtyCol && h !== noteCol && h !== tierCol) ||
      headers.find((h) => h !== orderCol && h !== qtyCol) ||
      headers[0];
  }

  const slots = [];
  const cleanRows = [];
  let slotIndex = 0;

  nonEmptyRows.forEach((row, rowIndex) => {
    const prizeName = normalizeCell(row[prizeCol]);
    const tier = tierCol ? normalizeCell(row[tierCol]) : '';
    const note = noteCol ? normalizeCell(row[noteCol]) : '';

    if (!prizeName && !tier) return;

    const cleanRow = {};
    for (const h of headers) {
      cleanRow[h] = normalizeCell(row[h]);
    }
    cleanRows.push(cleanRow);

    let qty = 1;
    if (qtyCol) {
      const parsedQty = parseInt(normalizeCell(row[qtyCol]), 10);
      if (!Number.isNaN(parsedQty) && parsedQty > 0) {
        qty = parsedQty;
      }
    }

    for (let unit = 1; unit <= qty; unit++) {
      slots.push({
        slotIndex,
        rowIndex,
        tier,
        prizeName: prizeName || tier,
        unitNumber: unit,
        totalUnits: qty,
        unitLabel: qty > 1 ? `${unit} / ${qty}` : '',
        note,
      });
      slotIndex += 1;
    }
  });

  if (slots.length === 0) {
    throw new Error('獎品清單找不到有效的獎品資料。');
  }

  return { slots, cleanRows, headers };
}

function loadGuests() {
  const rows = readJsonArrayFile(
    GUESTS_FILE,
    '嘉賓名單',
    DEFAULT_GUESTS_JSON,
    DEFAULT_GUESTS_XLSX
  );
  return parseGuestsFromRows(rows);
}

function loadPrizes() {
  const rows = readJsonArrayFile(
    PRIZES_FILE,
    '獎品清單',
    DEFAULT_PRIZES_JSON,
    DEFAULT_PRIZES_XLSX
  );
  return parsePrizesFromRows(rows);
}

function createEmptyResults() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    completed: false,
    results: [],
  };
}

function normalizeResultsData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return {
    version: 1,
    updatedAt: data.updatedAt || new Date().toISOString(),
    completed: Boolean(data.completed),
    results: Array.isArray(data.results) ? data.results : [],
  };
}

function loadResults() {
  // results.json 屬於執行時的抽獎進度，不存在或內容為空時直接建立空進度
  if (!fs.existsSync(RESULTS_FILE)) {
    const empty = createEmptyResults();
    saveResults(empty);
    return empty;
  }

  try {
    const raw = fs.readFileSync(RESULTS_FILE, 'utf8');
    if (!raw.trim()) {
      const empty = createEmptyResults();
      saveResults(empty);
      return empty;
    }
    const data = normalizeResultsData(JSON.parse(raw));
    if (!data) {
      throw new Error('格式須為 JSON 物件，且包含 results 陣列。');
    }
    return data;
  } catch (err) {
    throw new Error(`讀取 results.json 失敗：${err.message}`);
  }
}

function saveResults(resultsState) {
  resultsState.updatedAt = new Date().toISOString();
  writeJsonAtomic(RESULTS_FILE, resultsState);
}

function buildAppState() {
  const { guests, headers: guestHeaders, nameCol } = loadGuests();
  const { slots: prizes } = loadPrizes();
  const progress = loadResults();
  const importMeta = loadImportMeta();
  const info = loadInfo();

  const resultBySlot = new Map();
  for (const r of progress.results) {
    if (typeof r.slotIndex === 'number') {
      resultBySlot.set(r.slotIndex, r);
    }
  }

  const mergedPrizes = prizes.map((p) => {
    const confirmed = resultBySlot.get(p.slotIndex) || null;
    return {
      ...p,
      status: confirmed ? 'drawn' : 'pending',
      winner: confirmed ? confirmed.winner : null,
      confirmedAt: confirmed ? confirmed.confirmedAt : null,
    };
  });

  const winnerKeys = new Set(
    progress.results.map((r) => r.winner && r.winner.guestKey).filter(Boolean)
  );
  const eligibleGuests = guests.filter((g) => !winnerKeys.has(g.guestKey));

  const firstUndrawnIndex = mergedPrizes.findIndex((p) => p.status === 'pending');
  const undrawnCount = mergedPrizes.filter((p) => p.status === 'pending').length;
  const isCompleted = firstUndrawnIndex === -1;

  if (isCompleted && !progress.completed) {
    progress.completed = true;
    saveResults(progress);
  } else if (!isCompleted && progress.completed) {
    progress.completed = false;
    saveResults(progress);
  }

  const currentPrize = firstUndrawnIndex !== -1 ? mergedPrizes[firstUndrawnIndex] : null;

  return {
    totalGuests: guests.length,
    remainingGuestsCount: eligibleGuests.length,
    eligibleGuestPool: eligibleGuests.map((g) => ({
      guestKey: g.guestKey,
      name: g.name,
      meta: g.meta,
    })),
    totalPrizes: mergedPrizes.length,
    drawnCount: mergedPrizes.length - undrawnCount,
    undrawnCount,
    isCompleted,
    isLastPrize: undrawnCount === 1,
    currentPrizeIndex: firstUndrawnIndex,
    currentPrize,
    prizes: mergedPrizes,
    results: progress.results,
    guestHeaders,
    nameCol,
    files: {
      guestsFile: path.basename(GUESTS_FILE),
      prizesFile: path.basename(PRIZES_FILE),
      resultsFile: path.basename(RESULTS_FILE),
    },
    imports: {
      guests: importMeta.guests,
      prizes: importMeta.prizes,
    },
    info,
    port: CONFIG_PORT,
    updatedAt: progress.updatedAt,
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBinaryBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_UPLOAD_BYTES) {
        reject(new Error('上傳檔案過大（上限 20MB）。'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readBinaryBody(req);
  const raw = buf.toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error('無效的 JSON 請求內容');
  }
}

function sendXlsxDownload(res, buffer, baseName) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const filename = `${baseName}_${stamp}.xlsx`;

  res.writeHead(200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'Cache-Control': 'no-store',
  });
  res.end(buffer);
}

async function handleApi(req, res, urlPath) {
  if (req.method === 'GET' && urlPath === '/api/info') {
    return sendJson(res, 200, loadInfo());
  }

  if (req.method === 'GET' && urlPath === '/api/state') {
    const state = buildAppState();
    return sendJson(res, 200, state);
  }

  if (req.method === 'POST' && urlPath === '/api/import/guests') {
    const buf = await readBinaryBody(req);
    if (buf.length === 0) {
      return sendJson(res, 400, { error: '未收到 Excel 或 CSV 檔案內容。' });
    }
    try {
      const uploadFileName = decodeUploadFileName(req);
      const rows = isCsvUpload(req, uploadFileName)
        ? readCsvRowsFromBuffer(buf)
        : readXlsxFirstSheetFromBuffer(buf);
      const { cleanRows } = parseGuestsFromRows(rows);
      writeJsonAtomic(GUESTS_FILE, cleanRows);
      saveImportInfo('guests', uploadFileName);
      const state = buildAppState();
      return sendJson(res, 200, {
        importedCount: cleanRows.length,
        targetFile: path.basename(GUESTS_FILE),
        sourceFileName: uploadFileName || null,
        state,
      });
    } catch (err) {
      return sendJson(res, 400, { error: `嘉賓名單匯入失敗：${err.message}` });
    }
  }

  if (req.method === 'POST' && urlPath === '/api/import/prizes') {
    const buf = await readBinaryBody(req);
    if (buf.length === 0) {
      return sendJson(res, 400, { error: '未收到 Excel 或 CSV 檔案內容。' });
    }
    try {
      const uploadFileName = decodeUploadFileName(req);
      const rows = isCsvUpload(req, uploadFileName)
        ? readCsvRowsFromBuffer(buf)
        : readXlsxFirstSheetFromBuffer(buf);
      const { cleanRows, slots } = parsePrizesFromRows(rows);
      writeJsonAtomic(PRIZES_FILE, cleanRows);
      saveImportInfo('prizes', uploadFileName);
      const state = buildAppState();
      return sendJson(res, 200, {
        importedRows: cleanRows.length,
        importedSlots: slots.length,
        targetFile: path.basename(PRIZES_FILE),
        sourceFileName: uploadFileName || null,
        state,
      });
    } catch (err) {
      return sendJson(res, 400, { error: `獎品清單匯入失敗：${err.message}` });
    }
  }

  if (req.method === 'POST' && urlPath === '/api/draw') {
    const body = await readJsonBody(req);
    const excludeKeys = Array.isArray(body.excludeKeys) ? body.excludeKeys : [];
    const lastCandidateKey = typeof body.lastCandidateKey === 'string' ? body.lastCandidateKey : '';

    const state = buildAppState();
    if (state.isCompleted || !state.currentPrize) {
      return sendJson(res, 400, { error: '所有獎品已抽完，請先更新 prizes.json / 匯入新獎品或匯出結果。' });
    }

    const { guests } = loadGuests();
    const progress = loadResults();
    const confirmedKeys = new Set(
      progress.results.map((r) => r.winner && r.winner.guestKey).filter(Boolean)
    );

    const eligible = guests.filter((g) => !confirmedKeys.has(g.guestKey));
    if (eligible.length === 0) {
      return sendJson(res, 400, { error: '所有嘉賓均已中獎，已無剩餘可抽名單。' });
    }

    let candidates = eligible.filter((g) => !excludeKeys.includes(g.guestKey));
    if (candidates.length === 0 && lastCandidateKey && eligible.length > 1) {
      candidates = eligible.filter((g) => g.guestKey !== lastCandidateKey);
    }
    if (candidates.length === 0) {
      candidates = eligible;
    }

    const randomIndex = crypto.randomInt(0, candidates.length);
    const candidate = candidates[randomIndex];

    return sendJson(res, 200, {
      prize: state.currentPrize,
      candidate,
      isLastPrize: state.isLastPrize,
      eligibleCount: eligible.length,
    });
  }

  if (req.method === 'POST' && urlPath === '/api/confirm') {
    const body = await readJsonBody(req);
    const { slotIndex, guestKey } = body;

    if (typeof slotIndex !== 'number' || !guestKey) {
      return sendJson(res, 400, { error: '缺少必要的中獎確認參數。' });
    }

    const { guests } = loadGuests();
    const { slots: prizes } = loadPrizes();
    const progress = loadResults();

    const targetPrize = prizes.find((p) => p.slotIndex === slotIndex);
    if (!targetPrize) {
      return sendJson(res, 400, { error: '找不到對應的獎品項目，請按 F5 重新整理後再試。' });
    }

    if (progress.results.some((r) => r.slotIndex === slotIndex)) {
      return sendJson(res, 400, { error: '此獎品已經確立得獎者，請按 F5 重新整理同步最新狀態。' });
    }

    if (progress.results.some((r) => r.winner && r.winner.guestKey === guestKey)) {
      return sendJson(res, 400, { error: '此嘉賓已經獲得其他獎品，請重新抽選。' });
    }

    const winner = guests.find((g) => g.guestKey === guestKey);
    if (!winner) {
      return sendJson(res, 400, { error: '在 guests.json 中找不到該位得獎者，請按 F5 重新整理。' });
    }

    progress.results.push({
      slotIndex: targetPrize.slotIndex,
      tier: targetPrize.tier,
      prizeName: targetPrize.prizeName,
      unitLabel: targetPrize.unitLabel,
      note: targetPrize.note,
      winner,
      confirmedAt: new Date().toISOString(),
    });

    progress.results.sort((a, b) => a.slotIndex - b.slotIndex);

    const confirmedSlots = new Set(progress.results.map((r) => r.slotIndex));
    const hasRemaining = prizes.some((p) => !confirmedSlots.has(p.slotIndex));
    progress.completed = !hasRemaining;

    saveResults(progress);

    const nextState = buildAppState();
    return sendJson(res, 200, nextState);
  }

  if (req.method === 'POST' && urlPath === '/api/reset') {
    const empty = createEmptyResults();
    saveResults(empty);
    const nextState = buildAppState();
    return sendJson(res, 200, nextState);
  }

  if (req.method === 'GET' && (urlPath === '/api/export' || urlPath === '/api/export/results')) {
    const state = buildAppState();
    const { guests, headers: guestHeaders, nameCol } = loadGuests();

    const resultRows = state.results.map((r, idx) => {
      const row = {
        抽獎順序: idx + 1,
        獎項: r.tier || '',
        獎品名稱: r.unitLabel ? `${r.prizeName} (${r.unitLabel})` : r.prizeName,
        備註: r.note || '',
        得獎者姓名: r.winner ? r.winner.name : '',
      };

      if (r.winner && r.winner.raw) {
        for (const h of guestHeaders) {
          if (h !== nameCol && !(h in row)) {
            row[h] = r.winner.raw[h] || '';
          }
        }
      }

      row['確認時間'] = r.confirmedAt
        ? new Date(r.confirmedAt).toLocaleString('zh-TW', { hour12: false })
        : '';
      return row;
    });

    const winnerKeys = new Set(
      state.results.map((r) => r.winner && r.winner.guestKey).filter(Boolean)
    );
    const remainingRows = guests
      .filter((g) => !winnerKeys.has(g.guestKey))
      .map((g) => g.raw);

    const buffer = buildXlsxBuffer([
      {
        name: '抽獎結果',
        rows: resultRows.length > 0 ? resultRows : [{ 提示: '尚無中獎紀錄' }],
        colWidths: [10, 14, 28, 18, 16, 16, 16, 22],
      },
      {
        name: '未中獎嘉賓',
        rows: remainingRows.length > 0 ? remainingRows : [{ 提示: '所有嘉賓皆已中獎' }],
      },
    ]);

    return sendXlsxDownload(res, buffer, '抽獎結果');
  }

  return sendJson(res, 404, { error: '找不到指定的 API 路徑' });
}

function serveStatic(req, res, urlPath) {
  let targetPath = urlPath === '/' ? '/index.html' : urlPath;
  targetPath = decodeURIComponent(targetPath);
  const fullPath = path.normalize(path.join(PUBLIC_DIR, targetPath));

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not Found');
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(fullPath).pipe(res);
}

async function handleRequest(req, res) {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const urlPath = urlObj.pathname;

  try {
    if (urlPath.startsWith('/api/')) {
      await handleApi(req, res, urlPath);
    } else {
      serveStatic(req, res, urlPath);
    }
  } catch (err) {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || '伺服器發生未知錯誤' });
    }
  }
}

const server = http.createServer(handleRequest);

function startServer(port) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`埠號 ${port} 已被佔用，自動嘗試 ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('無法啟動伺服器：', err);
      process.exit(1);
    }
  });

  server.listen(port, CONFIG_HOST, () => {
    const url = `http://localhost:${port}`;
    const info = loadInfo();
    console.log('==============================================');
    console.log(`  ${info.appTitle}`);
    console.log(`  請在瀏覽器開啟：${url}`);
    console.log('==============================================');
  });
}

if (require.main === module) {
  startServer(CONFIG_PORT);
}

// --- Vercel 正式版部署支援 ---
// Vercel 會將根目錄的 server.js 當作單一 Function 入口：所有請求都交由
// 這裡匯出的 handler 處理。資料檔存於私有 Vercel Blob，每次 API 請求
// 先下載到 /tmp、執行原有 server 邏輯、再將有變動的檔案上傳回 Blob。
// 本機執行（npm start / node server.js）完全不會用到這段與 @vercel/blob。
const VERCEL_DATA_FILES = ['guests.json', 'prizes.json', 'results.json', 'info.json', '.import-meta.json'];
const VERCEL_BLOB_PREFIX = 'lucky-draw-app/data/';

function isBlobStorageConfigured() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function hashDataFile(filePath) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

function snapshotDataHashes() {
  const hashes = {};
  for (const name of VERCEL_DATA_FILES) {
    hashes[name] = hashDataFile(path.join(DATA_DIR, name));
  }
  return hashes;
}

async function pullDataFromBlob() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const { get } = require('@vercel/blob');
  await Promise.all(
    VERCEL_DATA_FILES.map(async (name) => {
      const localPath = path.join(DATA_DIR, name);
      const result = await get(VERCEL_BLOB_PREFIX + name, { access: 'private', useCache: false });
      if (!result || !result.stream) {
        fs.rmSync(localPath, { force: true });
        return;
      }
      const buffer = Buffer.from(await new Response(result.stream).arrayBuffer());
      const tempPath = `${localPath}.${process.pid}.tmp`;
      fs.writeFileSync(tempPath, buffer);
      fs.renameSync(tempPath, localPath);
    })
  );
}

async function pushDataChangesToBlob(beforeHashes) {
  const afterHashes = snapshotDataHashes();
  const { put } = require('@vercel/blob');
  for (const name of VERCEL_DATA_FILES) {
    if (!afterHashes[name] || afterHashes[name] === beforeHashes[name]) continue;
    const content = fs.readFileSync(path.join(DATA_DIR, name), 'utf8');
    await put(VERCEL_BLOB_PREFIX + name, content, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json; charset=utf-8',
    });
  }
}

async function vercelHandler(req, res) {
  let urlPath = '/';
  try {
    urlPath = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname;
  } catch (_) {}

  if (!urlPath.startsWith('/api/') || !isBlobStorageConfigured()) {
    await handleRequest(req, res);
    return;
  }

  let beforeHashes;
  try {
    await pullDataFromBlob();
    beforeHashes = snapshotDataHashes();
  } catch (err) {
    console.error('[Vercel Blob] 讀取資料失敗：', err);
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ error: `無法讀取雲端資料儲存：${err.message}` }));
    }
    return;
  }

  const originalEnd = res.end.bind(res);
  let endPromise = null;

  res.end = function patchedEnd(chunk, encoding, cb) {
    if (typeof encoding === 'function') {
      cb = encoding;
      encoding = undefined;
    }
    if (!endPromise) {
      endPromise = (async () => {
        try {
          await pushDataChangesToBlob(beforeHashes);
        } catch (err) {
          console.error('[Vercel Blob] 寫入資料失敗：', err);
        }
        await new Promise((resolve) => {
          const done = () => {
            if (typeof cb === 'function') cb();
            resolve();
          };
          if (chunk === undefined) {
            originalEnd(done);
          } else {
            originalEnd(chunk, encoding, done);
          }
        });
      })();
    }
    return res;
  };

  await handleRequest(req, res);
  if (endPromise) await endPromise;
}

vercelHandler.server = server;
vercelHandler.handleRequest = handleRequest;
vercelHandler.buildAppState = buildAppState;
vercelHandler.loadGuests = loadGuests;
vercelHandler.loadPrizes = loadPrizes;
vercelHandler.loadResults = loadResults;
vercelHandler.loadInfo = loadInfo;
vercelHandler.parseGuestsFromRows = parseGuestsFromRows;
vercelHandler.parsePrizesFromRows = parsePrizesFromRows;
vercelHandler.normalizeResultsData = normalizeResultsData;

module.exports = vercelHandler;
