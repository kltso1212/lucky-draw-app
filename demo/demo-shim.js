/*
 * GitHub Pages demo adapter.
 *
 * The production app uses server.js for API and JSON file persistence.
 * GitHub Pages cannot run Node.js, so this file implements the same API
 * in the browser using only the preset sample data (sample/guests.json,
 * sample/prizes.json, sample/info.json). Draw results are stored in localStorage.
 * Import/export features are intentionally disabled in the demo.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'lucky-draw-pages-demo-v2';
  const API_PREFIX = '/api/';
  const nativeFetch = window.fetch.bind(window);

  let store = null;
  let storePromise = null;
  let canPersist = true;

  try {
    localStorage.setItem('__lucky_draw_test__', '1');
    localStorage.removeItem('__lucky_draw_test__');
  } catch (_) {
    canPersist = false;
  }

  function normalizeCell(value) {
    if (value === null || value === undefined) return '';
    return String(value).trim();
  }

  function findColumn(headers, exactPatterns, partialPatterns = []) {
    for (const pattern of exactPatterns) {
      const match = headers.find((header) => pattern.test(header.trim()));
      if (match) return match;
    }
    for (const pattern of partialPatterns) {
      const match = headers.find((header) => pattern.test(header.trim()));
      if (match) return match;
    }
    return null;
  }

  function normalizeStore(data) {
    if (!data || typeof data !== 'object') return null;
    return {
      results: Array.isArray(data.results) ? data.results : [],
    };
  }

  function readSavedStore() {
    if (!canPersist) return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalizeStore(JSON.parse(raw));
    } catch (_) {
      return null;
    }
  }

  function saveStore() {
    if (!store) return;
    store.updatedAt = new Date().toISOString();
    if (!canPersist) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          results: store.results,
        })
      );
    } catch (err) {
      console.warn('[Demo] 無法寫入 localStorage：', err);
    }
  }

  async function loadSampleJson(relativePath) {
    const res = await nativeFetch(new URL(relativePath, document.baseURI), { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`無法載入 Demo 資料：${relativePath} (${res.status})`);
    }
    return res.json();
  }

  function ensureStore() {
    if (!storePromise) {
      storePromise = (async () => {
        if (new URLSearchParams(location.search).has('reset') && canPersist) {
          localStorage.removeItem(STORAGE_KEY);
          history.replaceState(null, '', location.pathname);
        }

        const [sampleGuests, samplePrizes, sampleInfo] = await Promise.all([
          loadSampleJson('data/guests.json'),
          loadSampleJson('data/prizes.json'),
          loadSampleJson('data/info.json'),
        ]);

        const saved = readSavedStore();
        store = {
          version: 2,
          guests: sampleGuests,
          prizes: samplePrizes,
          results: saved ? saved.results : [],
          completed: false,
          imports: { guests: null, prizes: null },
          info: sampleInfo,
          updatedAt: null,
        };
        return store;
      })().catch((err) => {
        storePromise = null;
        throw err;
      });
    }
    return storePromise;
  }

  function parseGuestsFromRows(rows) {
    const nonEmptyRows = rows.filter(
      (row) =>
        row && typeof row === 'object' && Object.values(row).some((value) => normalizeCell(value) !== '')
    );

    if (nonEmptyRows.length === 0) {
      throw new Error('嘉賓名單內沒有任何資料。');
    }

    const headerSet = new Set();
    for (const row of nonEmptyRows) {
      for (const key of Object.keys(row)) headerSet.add(key);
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

    for (const row of nonEmptyRows) {
      const name = normalizeCell(row[nameCol]);
      if (!name) continue;

      const id = idCol ? normalizeCell(row[idCol]) : '';
      const meta = [];

      for (const header of headers) {
        const value = normalizeCell(row[header]);
        if (header !== nameCol && value !== '') {
          meta.push({ label: header, value });
        }
      }

      const baseSig = id
        ? `id:${id}|name:${name}`
        : `name:${name}|${meta.map((m) => `${m.label}:${m.value}`).join('|')}`;
      const count = (occurrenceMap.get(baseSig) || 0) + 1;
      occurrenceMap.set(baseSig, count);
      const guestKey = count === 1 ? baseSig : `${baseSig}#${count}`;

      guests.push({ guestKey, name, id, meta });
    }

    if (guests.length === 0) {
      throw new Error('嘉賓名單找不到有效的姓名資料。');
    }

    return { guests, headers, nameCol };
  }

  function parsePrizesFromRows(rows) {
    const nonEmptyRows = rows.filter(
      (row) =>
        row && typeof row === 'object' && Object.values(row).some((value) => normalizeCell(value) !== '')
    );

    if (nonEmptyRows.length === 0) {
      throw new Error('獎品清單內沒有任何資料。');
    }

    const headerSet = new Set();
    for (const row of nonEmptyRows) {
      for (const key of Object.keys(row)) headerSet.add(key);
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
    let slotIndex = 0;

    nonEmptyRows.forEach((row, rowIndex) => {
      const prizeName = normalizeCell(row[prizeCol]);
      const tier = tierCol ? normalizeCell(row[tierCol]) : '';
      const note = noteCol ? normalizeCell(row[noteCol]) : '';

      if (!prizeName && !tier) return;

      let qty = 1;
      if (qtyCol) {
        const parsedQty = parseInt(normalizeCell(row[qtyCol]), 10);
        if (!Number.isNaN(parsedQty) && parsedQty > 0) qty = parsedQty;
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

    return { slots };
  }

  function buildState() {
    const { guests, headers: guestHeaders, nameCol } = parseGuestsFromRows(store.guests);
    const { slots: prizes } = parsePrizesFromRows(store.prizes);

    const resultBySlot = new Map();
    for (const result of store.results) {
      if (typeof result.slotIndex === 'number') resultBySlot.set(result.slotIndex, result);
    }

    const mergedPrizes = prizes.map((prize) => {
      const confirmed = resultBySlot.get(prize.slotIndex) || null;
      return {
        ...prize,
        status: confirmed ? 'drawn' : 'pending',
        winner: confirmed ? confirmed.winner : null,
        confirmedAt: confirmed ? confirmed.confirmedAt : null,
      };
    });

    const winnerKeys = new Set(
      store.results.map((result) => result.winner && result.winner.guestKey).filter(Boolean)
    );
    const eligibleGuests = guests.filter((guest) => !winnerKeys.has(guest.guestKey));

    const firstUndrawnIndex = mergedPrizes.findIndex((prize) => prize.status === 'pending');
    const undrawnCount = mergedPrizes.filter((prize) => prize.status === 'pending').length;
    const isCompleted = firstUndrawnIndex === -1;

    if (store.completed !== isCompleted) {
      store.completed = isCompleted;
    }

    const currentPrize = firstUndrawnIndex !== -1 ? mergedPrizes[firstUndrawnIndex] : null;

    return {
      totalGuests: guests.length,
      remainingGuestsCount: eligibleGuests.length,
      eligibleGuestPool: eligibleGuests.map((guest) => ({
        guestKey: guest.guestKey,
        name: guest.name,
        meta: guest.meta,
      })),
      totalPrizes: mergedPrizes.length,
      drawnCount: mergedPrizes.length - undrawnCount,
      undrawnCount,
      isCompleted,
      isLastPrize: undrawnCount === 1,
      currentPrizeIndex: firstUndrawnIndex,
      currentPrize,
      prizes: mergedPrizes,
      results: store.results,
      guestHeaders,
      nameCol,
      files: {
        guestsFile: 'guests.json',
        prizesFile: 'prizes.json',
        resultsFile: 'results.json',
      },
      imports: {
        guests: { fileName: '預設嘉賓名單（Demo）', importedAt: null },
        prizes: { fileName: '預設獎品清單（Demo）', importedAt: null },
      },
      info: store.info,
      port: 0,
      updatedAt: store.updatedAt,
    };
  }

  function randomInt(max) {
    if (max <= 0) return 0;
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0] % max;
  }

  function jsonResponse(status, payload) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  function readJsonBody(init) {
    if (!init || init.body === null || init.body === undefined) return {};
    if (typeof init.body === 'string') {
      return init.body.trim() ? JSON.parse(init.body) : {};
    }
    return {};
  }

  function apiDraw(body) {
    const state = buildState();
    if (state.isCompleted || !state.currentPrize) {
      return jsonResponse(400, { error: '所有獎品已抽完，請先重置抽獎進度。' });
    }

    const { guests } = parseGuestsFromRows(store.guests);
    const confirmedKeys = new Set(
      store.results.map((result) => result.winner && result.winner.guestKey).filter(Boolean)
    );
    const eligible = guests.filter((guest) => !confirmedKeys.has(guest.guestKey));

    if (eligible.length === 0) {
      return jsonResponse(400, { error: '所有嘉賓均已中獎，已無剩餘可抽名單。' });
    }

    const excludeKeys = Array.isArray(body.excludeKeys) ? body.excludeKeys : [];
    const lastCandidateKey = typeof body.lastCandidateKey === 'string' ? body.lastCandidateKey : '';

    let candidates = eligible.filter((guest) => !excludeKeys.includes(guest.guestKey));
    if (candidates.length === 0 && lastCandidateKey && eligible.length > 1) {
      candidates = eligible.filter((guest) => guest.guestKey !== lastCandidateKey);
    }
    if (candidates.length === 0) candidates = eligible;

    const candidate = candidates[randomInt(candidates.length)];

    return jsonResponse(200, {
      prize: state.currentPrize,
      candidate,
      isLastPrize: state.isLastPrize,
      eligibleCount: eligible.length,
    });
  }

  function apiConfirm(body) {
    const { slotIndex, guestKey } = body;
    if (typeof slotIndex !== 'number' || !guestKey) {
      return jsonResponse(400, { error: '缺少必要的中獎確認參數。' });
    }

    const { guests } = parseGuestsFromRows(store.guests);
    const { slots: prizes } = parsePrizesFromRows(store.prizes);
    const targetPrize = prizes.find((prize) => prize.slotIndex === slotIndex);

    if (!targetPrize) {
      return jsonResponse(400, { error: '找不到對應的獎品項目，請重新整理後再試。' });
    }
    if (store.results.some((result) => result.slotIndex === slotIndex)) {
      return jsonResponse(400, { error: '此獎品已經確立得獎者，請重新整理同步最新狀態。' });
    }
    if (store.results.some((result) => result.winner && result.winner.guestKey === guestKey)) {
      return jsonResponse(400, { error: '此嘉賓已經獲得其他獎品，請重新抽選。' });
    }

    const winner = guests.find((guest) => guest.guestKey === guestKey);
    if (!winner) {
      return jsonResponse(400, { error: '在嘉賓名單中找不到該位得獎者，請重新整理。' });
    }

    store.results.push({
      slotIndex: targetPrize.slotIndex,
      tier: targetPrize.tier,
      prizeName: targetPrize.prizeName,
      unitLabel: targetPrize.unitLabel,
      note: targetPrize.note,
      winner,
      confirmedAt: new Date().toISOString(),
    });
    store.results.sort((a, b) => a.slotIndex - b.slotIndex);

    const confirmedSlots = new Set(store.results.map((result) => result.slotIndex));
    store.completed = !prizes.some((prize) => !confirmedSlots.has(prize.slotIndex));
    saveStore();

    return jsonResponse(200, buildState());
  }

  window.fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input && input.url;
    if (!rawUrl) return nativeFetch(input, init);

    let pathname;
    try {
      pathname = new URL(rawUrl, location.href).pathname;
    } catch (_) {
      return nativeFetch(input, init);
    }

    const apiIndex = pathname.lastIndexOf(API_PREFIX);
    if (apiIndex === -1) return nativeFetch(input, init);

    const endpoint = pathname.slice(apiIndex + API_PREFIX.length);
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();

    try {
      await ensureStore();

      if (method === 'GET' && endpoint === 'info') return jsonResponse(200, store.info);
      if (method === 'GET' && endpoint === 'state') return jsonResponse(200, buildState());

      if (method === 'POST' && endpoint === 'draw') {
        return apiDraw(readJsonBody(init));
      }
      if (method === 'POST' && endpoint === 'confirm') {
        return apiConfirm(readJsonBody(init));
      }
      if (method === 'POST' && endpoint === 'reset') {
        store.results = [];
        store.completed = false;
        saveStore();
        return jsonResponse(200, buildState());
      }

      if (endpoint.startsWith('import/') || endpoint.startsWith('export/')) {
        return jsonResponse(403, { error: 'Demo 版不支援匯入或匯出功能。' });
      }

      return jsonResponse(404, { error: 'Demo API 找不到指定的路徑。' });
    } catch (err) {
      return jsonResponse(500, { error: err.message });
    }
  };

  function hideElement(el) {
    if (el) el.classList.add('hidden');
  }

  function adaptUiForDemo() {
    const dataButton = document.getElementById('btn-data');
    if (dataButton) dataButton.title = '查看預設資料';

    const dataDescription = document.querySelector('#data-modal > p');
    if (dataDescription) {
      dataDescription.textContent =
        'Demo 版使用預設嘉賓及獎品資料，不支援匯入或匯出檔案；抽獎紀錄只會保存在目前瀏覽器。';
    }

    document.querySelectorAll('#data-modal .data-item').forEach((item) => {
      const desc = item.querySelector('.data-desc');
      if (desc) {
        if (desc.firstChild) desc.firstChild.nodeValue = '資料來源：';
        const sourceFile = desc.querySelector('.data-source-file');
        if (sourceFile) sourceFile.textContent = 'Demo 預設資料（不支援匯入）';
      }
      hideElement(item.querySelector('.action-row'));
    });
    hideElement(document.getElementById('btn-import-guests'));
    hideElement(document.getElementById('btn-import-prizes'));

    const resetDescription = document.querySelector('#reset-modal > p');
    if (resetDescription) {
      resetDescription.textContent =
        '此操作將清空此瀏覽器中的所有中獎紀錄，並從第一份獎品重新開始，且無法復原。';
    }

    hideElement(document.getElementById('btn-export'));
    const exportRow = document.querySelector('#view-completed .action-row');
    hideElement(exportRow);

    const refreshTip = document.querySelector('#view-completed .refresh-tip');
    if (refreshTip) {
      refreshTip.textContent =
        'Demo 版使用預設資料；如需重新示範，可按右上角「重置」清空紀錄重新開始。';
    }

    const drawerSub = document.querySelector('#drawer .drawer-sub');
    if (drawerSub) drawerSub.textContent = 'Demo 版使用預設獎品清單';

    hideElement(document.getElementById('btn-drawer-export'));
    hideElement(document.querySelector('#drawer .drawer-footer'));

    const style = document.createElement('style');
    style.textContent = `
      .site-footer {
        padding-bottom: 60px;
      }
      .demo-badge {
        position: fixed;
        left: 14px;
        bottom: 14px;
        z-index: 60;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 11px;
        border: 1px solid rgba(229, 193, 123, 0.28);
        border-radius: 999px;
        background: rgba(9, 11, 16, 0.82);
        color: #9aa3b2;
        font-size: 12px;
        line-height: 1.2;
        backdrop-filter: blur(8px);
      }
      .demo-badge a {
        color: #eed59e;
        text-decoration: none;
        font-weight: 600;
      }
      .demo-badge a:hover {
        text-decoration: underline;
      }
    `;
    document.head.appendChild(style);

    const badge = document.createElement('div');
    badge.className = 'demo-badge';
    if (canPersist) {
      badge.innerHTML =
        '<span>GitHub Pages Demo｜使用預設資料</span><a href="?reset=1">清除 Demo 資料</a>';
    } else {
      badge.textContent = 'GitHub Pages Demo｜使用預設資料（瀏覽器禁止儲存，重新整理會重置）';
    }
    document.body.appendChild(badge);
  }

  adaptUiForDemo();
  ensureStore().catch((err) => {
    console.error('[Demo] 初始化失敗：', err);
  });
})();
