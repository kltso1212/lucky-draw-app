(() => {
  'use strict';

  const els = {
    brandTitle: document.getElementById('brand-title'),
    brandTag: document.getElementById('brand-tag'),

    pillProgress: document.getElementById('pill-progress'),
    pillGuests: document.getElementById('pill-guests'),
    viewError: document.getElementById('view-error'),
    errorMessage: document.getElementById('error-message'),
    btnRetry: document.getElementById('btn-retry'),

    viewStage: document.getElementById('view-stage'),
    prizeOrder: document.getElementById('prize-order'),
    prizeTier: document.getElementById('prize-tier'),
    prizeUnit: document.getElementById('prize-unit'),
    prizeName: document.getElementById('prize-name'),
    prizeNote: document.getElementById('prize-note'),

    drawBox: document.getElementById('draw-box'),
    stateLabel: document.getElementById('state-label'),
    winnerName: document.getElementById('winner-name'),
    winnerMeta: document.getElementById('winner-meta'),

    controlsReady: document.getElementById('controls-ready'),
    controlsPending: document.getElementById('controls-pending'),
    btnDraw: document.getElementById('btn-draw'),
    btnRedraw: document.getElementById('btn-redraw'),
    btnConfirm: document.getElementById('btn-confirm'),
    confirmHint: document.getElementById('confirm-hint'),

    viewCompleted: document.getElementById('view-completed'),
    completedSubtitle: document.getElementById('completed-subtitle'),
    btnExport: document.getElementById('btn-export'),
    resultsCount: document.getElementById('results-count'),
    completedTbody: document.getElementById('completed-tbody'),

    btnDrawer: document.getElementById('btn-drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    drawer: document.getElementById('drawer'),
    btnDrawerClose: document.getElementById('btn-drawer-close'),
    drawerList: document.getElementById('drawer-list'),
    btnDrawerExport: document.getElementById('btn-drawer-export'),

    btnSound: document.getElementById('btn-sound'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    labelSound: document.getElementById('label-sound'),

    btnReset: document.getElementById('btn-reset'),
    modalBackdrop: document.getElementById('modal-backdrop'),
    resetModal: document.getElementById('reset-modal'),
    btnResetCancel: document.getElementById('btn-reset-cancel'),
    btnResetConfirm: document.getElementById('btn-reset-confirm'),

    btnAbout: document.getElementById('btn-about'),
    btnAboutFooter: document.getElementById('btn-about-footer'),
    aboutBackdrop: document.getElementById('about-backdrop'),
    aboutModal: document.getElementById('about-modal'),
    btnAboutClose: document.getElementById('btn-about-close'),
    btnAboutOk: document.getElementById('btn-about-ok'),

    btnData: document.getElementById('btn-data'),
    dataBackdrop: document.getElementById('data-backdrop'),
    dataModal: document.getElementById('data-modal'),
    btnDataClose: document.getElementById('btn-data-close'),
    dataGuestsCount: document.getElementById('data-guests-count'),
    dataPrizesCount: document.getElementById('data-prizes-count'),
    dataGuestsFile: document.getElementById('data-guests-file'),
    dataPrizesFile: document.getElementById('data-prizes-file'),
    btnImportGuests: document.getElementById('btn-import-guests'),
    btnImportPrizes: document.getElementById('btn-import-prizes'),
    fileGuests: document.getElementById('file-guests'),
    filePrizes: document.getElementById('file-prizes'),

    toast: document.getElementById('toast'),
    confettiCanvas: document.getElementById('confetti-canvas'),
  };

  let appState = null;
  let pendingCandidate = null;
  let skippedKeysForSlot = [];
  let isAnimating = false;
  let isBusy = false;
  let soundEnabled = true;
  let audioCtx = null;
  let toastTimer = null;
  let aboutReturnFocus = null;

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 3200);
  }

  // --- Minimal Web Audio Sound Effects (100% offline) ---
  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTickSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.035);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playRevealSound() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }

  // --- Lightweight Canvas Confetti ---
  const confetti = {
    particles: [],
    rafId: null,
    launch() {
      const canvas = els.confettiCanvas;
      const ctx = canvas.getContext('2d');
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      const colors = ['#eed59e', '#e5c17b', '#ffffff', '#f5d07a', '#93c5fd'];
      const originX = canvas.width / 2;
      const originY = canvas.height * 0.42;

      for (let i = 0; i < 64; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const speed = 5 + Math.random() * 9;
        this.particles.push({
          x: originX + (Math.random() - 0.5) * 120,
          y: originY + (Math.random() - 0.5) * 30,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: 4 + Math.random() * 5,
          color: colors[i % colors.length],
          alpha: 1,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.2,
        });
      }

      if (!this.rafId) {
        const tick = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          this.particles = this.particles.filter((p) => p.alpha > 0.02 && p.y < canvas.height + 20);
          for (const p of this.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.24;
            p.vx *= 0.99;
            p.rot += p.vRot;
            p.alpha *= 0.985;

            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
            ctx.restore();
          }
          if (this.particles.length > 0) {
            this.rafId = requestAnimationFrame(tick);
          } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            this.rafId = null;
          }
        };
        this.rafId = requestAnimationFrame(tick);
      }
    },
  };

  // --- API Helpers ---
  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `請求失敗 (${res.status})`);
    }
    return data;
  }

  function renderMetaChips(container, metaList) {
    container.innerHTML = '';
    if (!Array.isArray(metaList) || metaList.length === 0) return;
    metaList.forEach((m) => {
      const chip = document.createElement('span');
      chip.className = 'meta-chip';
      chip.textContent = `${m.label}：${m.value}`;
      container.appendChild(chip);
    });
  }

  function formatMetaInline(metaList) {
    if (!Array.isArray(metaList) || metaList.length === 0) return '—';
    return metaList.map((m) => `${m.label}：${m.value}`).join(' · ');
  }

  function getImportedFileName(state, kind) {
    const info = state && state.imports ? state.imports[kind] : null;
    return info && info.fileName ? info.fileName : '尚未匯入（使用現有資料）';
  }

  function updateDataSummary(state) {
    if (!state) return;
    els.dataGuestsCount.textContent = `${state.totalGuests || 0} 位`;
    els.dataPrizesCount.textContent = `${state.totalPrizes || 0} 份`;
    els.dataGuestsFile.textContent = getImportedFileName(state, 'guests');
    els.dataPrizesFile.textContent = getImportedFileName(state, 'prizes');
  }

  function renderDrawer(state) {
    els.drawerList.innerHTML = '';
    if (!state || !Array.isArray(state.prizes)) return;

    state.prizes.forEach((p, idx) => {
      const item = document.createElement('div');
      const isCurrent = !state.isCompleted && idx === state.currentPrizeIndex;
      item.className = `queue-item ${p.status === 'drawn' ? 'is-drawn' : ''} ${
        isCurrent ? 'is-current' : ''
      }`;

      const top = document.createElement('div');
      top.className = 'queue-top';

      const title = document.createElement('div');
      title.className = 'queue-title';
      const tierPrefix = p.tier ? `[${p.tier}] ` : '';
      const unitSuffix = p.unitLabel ? ` (${p.unitLabel})` : '';
      title.textContent = `${idx + 1}. ${tierPrefix}${p.prizeName}${unitSuffix}`;

      const badge = document.createElement('span');
      badge.className = 'queue-badge ';
      if (p.status === 'drawn') {
        badge.className += 'badge-drawn';
        badge.textContent = '已抽出';
      } else if (isCurrent) {
        badge.className += 'badge-current';
        badge.textContent = '當前獎品';
      } else {
        badge.className += 'badge-pending';
        badge.textContent = '待抽取';
      }

      top.appendChild(title);
      top.appendChild(badge);
      item.appendChild(top);

      if (p.status === 'drawn' && p.winner) {
        const winLine = document.createElement('div');
        winLine.className = 'queue-winner';
        const extra = p.winner.meta && p.winner.meta.length ? `（${formatMetaInline(p.winner.meta)}）` : '';
        winLine.textContent = `得獎者：${p.winner.name}${extra}`;
        item.appendChild(winLine);
      }

      els.drawerList.appendChild(item);
    });
  }

  function applyInfo(info) {
    if (!info) return;
    if (info.appTitle) document.title = info.appTitle;
    if (info.brandTitle) els.brandTitle.textContent = info.brandTitle;
    if (info.brandTag) els.brandTag.textContent = info.brandTag;
  }

  function renderState(state) {
    appState = state;
    applyInfo(state.info);
    els.viewError.classList.add('hidden');

    els.pillProgress.textContent = `進度 ${state.drawnCount} / ${state.totalPrizes}`;
    els.pillGuests.textContent = `剩餘名單 ${state.remainingGuestsCount} 位`;

    renderDrawer(state);
    updateDataSummary(state);

    if (state.isCompleted) {
      els.viewStage.classList.add('hidden');
      els.viewCompleted.classList.remove('hidden');

      els.completedSubtitle.textContent = `共抽出 ${state.results.length} 份獎品，進度已自動儲存`;
      els.resultsCount.textContent = `共 ${state.results.length} 份獎品`;

      els.completedTbody.innerHTML = '';
      state.results.forEach((r, idx) => {
        const tr = document.createElement('tr');

        const tdIdx = document.createElement('td');
        tdIdx.className = 'td-muted';
        tdIdx.textContent = String(idx + 1);

        const tdTier = document.createElement('td');
        tdTier.textContent = r.tier || '—';

        const tdPrize = document.createElement('td');
        tdPrize.textContent = r.unitLabel ? `${r.prizeName} (${r.unitLabel})` : r.prizeName;

        const tdWinner = document.createElement('td');
        tdWinner.className = 'td-winner';
        tdWinner.textContent = r.winner ? r.winner.name : '—';

        const tdMeta = document.createElement('td');
        tdMeta.className = 'td-muted';
        tdMeta.textContent = r.winner ? formatMetaInline(r.winner.meta) : '—';

        tr.append(tdIdx, tdTier, tdPrize, tdWinner, tdMeta);
        els.completedTbody.appendChild(tr);
      });
      return;
    }

    // Active Stage
    els.viewCompleted.classList.add('hidden');
    els.viewStage.classList.remove('hidden');

    const prize = state.currentPrize;
    els.prizeOrder.textContent = `第 ${state.currentPrizeIndex + 1} / ${state.totalPrizes} 份`;

    if (prize.tier) {
      els.prizeTier.textContent = prize.tier;
      els.prizeTier.classList.remove('hidden');
    } else {
      els.prizeTier.classList.add('hidden');
    }

    if (prize.unitLabel) {
      els.prizeUnit.textContent = `名額 ${prize.unitLabel}`;
      els.prizeUnit.classList.remove('hidden');
    } else {
      els.prizeUnit.classList.add('hidden');
    }

    els.prizeName.textContent = prize.prizeName;

    if (prize.note) {
      els.prizeNote.textContent = prize.note;
      els.prizeNote.classList.remove('hidden');
    } else {
      els.prizeNote.classList.add('hidden');
    }

    // Reset Draw Box to Ready State
    pendingCandidate = null;
    skippedKeysForSlot = [];
    els.drawBox.classList.remove('is-rolling', 'is-revealed');
    els.stateLabel.textContent = '準備就緒';
    els.winnerName.textContent =
      state.remainingGuestsCount > 0 ? '點擊下方按鈕開始抽獎' : '已無剩餘未中獎嘉賓';
    els.winnerMeta.innerHTML = '';

    els.controlsReady.classList.remove('hidden');
    els.controlsPending.classList.add('hidden');
    els.btnDraw.disabled = state.remainingGuestsCount === 0;
  }

  function showError(message) {
    els.viewStage.classList.add('hidden');
    els.viewCompleted.classList.add('hidden');
    els.viewError.classList.remove('hidden');
    els.errorMessage.textContent = message;
  }

  async function loadInitialState() {
    try {
      const info = await apiRequest('/api/info');
      applyInfo(info);
    } catch (_) {
      // 標題載入失敗不影響抽獎流程
    }
    try {
      const state = await apiRequest('/api/state');
      renderState(state);
    } catch (err) {
      showError(err.message);
    }
  }

  function runRollAnimation(pool, finalCandidate) {
    return new Promise((resolve) => {
      const names = pool.length > 0 ? pool : [finalCandidate];
      const totalDuration = 1250;
      const startTime = performance.now();
      let lastTickTime = 0;

      els.drawBox.classList.remove('is-revealed');
      els.drawBox.classList.add('is-rolling');
      els.stateLabel.textContent = '抽選中...';
      els.winnerMeta.innerHTML = '';

      function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / totalDuration);
        // Interval slows down from 40ms to 150ms as it nears the end
        const interval = 40 + progress * progress * 120;

        if (now - lastTickTime >= interval) {
          lastTickTime = now;
          const pick = names[Math.floor(Math.random() * names.length)];
          els.winnerName.textContent = pick.name;
          playTickSound();
        }

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          els.drawBox.classList.remove('is-rolling');
          els.drawBox.classList.add('is-revealed');
          els.stateLabel.textContent = '恭喜中獎（待確認）';
          els.winnerName.textContent = finalCandidate.name;
          renderMetaChips(els.winnerMeta, finalCandidate.meta);
          playRevealSound();
          confetti.launch();
          resolve();
        }
      }

      requestAnimationFrame(step);
    });
  }

  async function handleDraw(isRedraw = false) {
    if (isAnimating || isBusy || !appState || appState.isCompleted) return;
    isBusy = true;
    isAnimating = true;

    els.btnDraw.disabled = true;
    els.btnRedraw.disabled = true;
    els.btnConfirm.disabled = true;

    try {
      if (isRedraw && pendingCandidate) {
        skippedKeysForSlot.push(pendingCandidate.guestKey);
      }

      const data = await apiRequest('/api/draw', {
        method: 'POST',
        body: JSON.stringify({
          excludeKeys: skippedKeysForSlot,
          lastCandidateKey: pendingCandidate ? pendingCandidate.guestKey : '',
        }),
      });

      const pool = appState.eligibleGuestPool || [];
      await runRollAnimation(pool, data.candidate);

      pendingCandidate = data.candidate;
      els.controlsReady.classList.add('hidden');
      els.controlsPending.classList.remove('hidden');

      if (data.isLastPrize) {
        els.btnConfirm.textContent = '完成';
        els.confirmHint.textContent = '這是最後一份獎品，須按「完成」才確立最後的得獎者';
      } else {
        els.btnConfirm.textContent = '抽下一份';
        els.confirmHint.textContent = '須按「抽下一份」才確立當前的得獎者';
      }
    } catch (err) {
      showToast(err.message);
      if (!pendingCandidate) {
        els.controlsReady.classList.remove('hidden');
        els.controlsPending.classList.add('hidden');
      }
    } finally {
      isAnimating = false;
      isBusy = false;
      els.btnDraw.disabled = false;
      els.btnRedraw.disabled = false;
      els.btnConfirm.disabled = false;
    }
  }

  async function handleConfirm() {
    if (isAnimating || isBusy || !pendingCandidate || !appState || !appState.currentPrize) return;
    isBusy = true;
    els.btnRedraw.disabled = true;
    els.btnConfirm.disabled = true;

    try {
      const nextState = await apiRequest('/api/confirm', {
        method: 'POST',
        body: JSON.stringify({
          slotIndex: appState.currentPrize.slotIndex,
          guestKey: pendingCandidate.guestKey,
        }),
      });
      renderState(nextState);
    } catch (err) {
      showToast(err.message);
    } finally {
      isBusy = false;
      els.btnRedraw.disabled = false;
      els.btnConfirm.disabled = false;
    }
  }

  function exportResults() {
    window.location.href = '/api/export/results';
  }

  // --- Drawer & Modal ---
  function openDrawer() {
    els.drawerBackdrop.classList.remove('hidden');
    els.drawer.classList.remove('hidden');
  }

  function closeDrawer() {
    els.drawerBackdrop.classList.add('hidden');
    els.drawer.classList.add('hidden');
  }

  function openResetModal() {
    els.modalBackdrop.classList.remove('hidden');
    els.resetModal.classList.remove('hidden');
  }

  function closeResetModal() {
    els.modalBackdrop.classList.add('hidden');
    els.resetModal.classList.add('hidden');
  }

  function openDataModal() {
    updateDataSummary(appState);
    els.dataBackdrop.classList.remove('hidden');
    els.dataModal.classList.remove('hidden');
  }

  function closeDataModal() {
    els.dataBackdrop.classList.add('hidden');
    els.dataModal.classList.add('hidden');
  }

  function openAboutModal() {
    aboutReturnFocus = document.activeElement;
    els.aboutBackdrop.classList.remove('hidden');
    els.aboutModal.classList.remove('hidden');
    els.btnAboutOk.focus();
  }

  function closeAboutModal() {
    els.aboutBackdrop.classList.add('hidden');
    els.aboutModal.classList.add('hidden');
    if (aboutReturnFocus && typeof aboutReturnFocus.focus === 'function') {
      aboutReturnFocus.focus();
    }
    aboutReturnFocus = null;
  }

  function setDataButtonsDisabled(disabled) {
    [els.btnImportGuests, els.btnImportPrizes].forEach((btn) => {
      if (btn) btn.disabled = disabled;
    });
  }

  async function importDataFile(kind, file) {
    if (!file || isBusy) return;

    const label = kind === 'guests' ? '嘉賓名單' : '獎品清單';
    const fileInput = kind === 'guests' ? els.fileGuests : els.filePrizes;
    const existingResults = appState && Array.isArray(appState.results) ? appState.results.length : 0;
    if (existingResults > 0) {
      const ok = window.confirm(
        `目前已存在 ${existingResults} 筆抽獎紀錄，匯入新的${label}可能使既有紀錄與新資料不一致。\n確定要繼續匯入嗎？`
      );
      if (!ok) {
        fileInput.value = '';
        return;
      }
    }

    isBusy = true;
    setDataButtonsDisabled(true);
    try {
      const buffer = await file.arrayBuffer();
      const res = await fetch(`/api/import/${kind}`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name || ''),
        },
        body: buffer,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `匯入失敗 (${res.status})`);
      }
      renderState(data.state);

      const detail =
        kind === 'guests'
          ? `共 ${data.importedCount} 列`
          : `共 ${data.importedRows} 列 / ${data.importedSlots} 份`;
      showToast(`已匯入${label}：${detail}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      isBusy = false;
      setDataButtonsDisabled(false);
      if (els.fileGuests) els.fileGuests.value = '';
      if (els.filePrizes) els.filePrizes.value = '';
    }
  }

  async function handleReset() {
    if (isBusy) return;
    isBusy = true;
    try {
      const nextState = await apiRequest('/api/reset', { method: 'POST', body: '{}' });
      closeResetModal();
      renderState(nextState);
      showToast('已重置抽獎進度');
    } catch (err) {
      showToast(err.message);
    } finally {
      isBusy = false;
    }
  }

  // --- Event Bindings ---
  els.btnRetry.addEventListener('click', loadInitialState);
  els.btnDraw.addEventListener('click', () => handleDraw(false));
  els.btnRedraw.addEventListener('click', () => handleDraw(true));
  els.btnConfirm.addEventListener('click', handleConfirm);

  els.btnExport.addEventListener('click', exportResults);
  els.btnDrawerExport.addEventListener('click', exportResults);

  els.btnDrawer.addEventListener('click', openDrawer);
  els.btnDrawerClose.addEventListener('click', closeDrawer);
  els.drawerBackdrop.addEventListener('click', closeDrawer);

  els.btnReset.addEventListener('click', openResetModal);
  els.btnResetCancel.addEventListener('click', closeResetModal);
  els.modalBackdrop.addEventListener('click', closeResetModal);
  els.btnResetConfirm.addEventListener('click', handleReset);

  els.btnAbout.addEventListener('click', openAboutModal);
  els.btnAboutFooter.addEventListener('click', openAboutModal);
  els.btnAboutClose.addEventListener('click', closeAboutModal);
  els.btnAboutOk.addEventListener('click', closeAboutModal);
  els.aboutBackdrop.addEventListener('click', closeAboutModal);

  els.btnData.addEventListener('click', openDataModal);
  els.btnDataClose.addEventListener('click', closeDataModal);
  els.dataBackdrop.addEventListener('click', closeDataModal);
  els.btnImportGuests.addEventListener('click', () => els.fileGuests.click());
  els.btnImportPrizes.addEventListener('click', () => els.filePrizes.click());
  els.fileGuests.addEventListener('change', () => importDataFile('guests', els.fileGuests.files[0]));
  els.filePrizes.addEventListener('change', () => importDataFile('prizes', els.filePrizes.files[0]));

  els.btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    els.iconSoundOn.classList.toggle('hidden', !soundEnabled);
    els.iconSoundOff.classList.toggle('hidden', soundEnabled);
    els.labelSound.textContent = soundEnabled ? '音效' : '靜音';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.aboutModal.classList.contains('hidden')) {
        closeAboutModal();
        return;
      }
      closeDrawer();
      closeResetModal();
      closeDataModal();
      return;
    }
    if (!els.aboutModal.classList.contains('hidden')) return;
    const modalOpen = !els.resetModal.classList.contains('hidden');
    const dataModalOpen = !els.dataModal.classList.contains('hidden');
    const drawerOpen = !els.drawer.classList.contains('hidden');
    if (modalOpen || dataModalOpen || drawerOpen) return;
    if (e.repeat) return;

    // Spacebar starts a draw when Ready, or confirms / continues when Pending
    if (e.code === 'Space' && !els.viewStage.classList.contains('hidden')) {
      if (
        !els.controlsReady.classList.contains('hidden') &&
        !els.btnDraw.disabled
      ) {
        e.preventDefault();
        handleDraw(false);
        return;
      }
      if (
        !els.controlsPending.classList.contains('hidden') &&
        !els.btnConfirm.disabled
      ) {
        e.preventDefault();
        handleConfirm();
      }
    }
  });

  loadInitialState();
})();
