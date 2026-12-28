import {
  RECAP_FORMATS,
  RECAP_STICKER_STYLES,
  RECAP_THEMES,
  buildRecapCaptionText,
  renderCompletion7x7Card,
} from './share-7x7-recap.js';
import { computeRunner7x7Insights, sortChallengeBoard } from './recap-7x7-insights.js';
import { esc, showToast } from './utils.js';

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export image'));
    }, 'image/png');
  });
}

function canNativeShareFiles() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    const probe = new File([new Uint8Array([137, 80, 78, 71])], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function isTouchDevice() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
}

function triggerConfetti(container) {
  if (!container) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const layer = document.createElement('div');
  layer.className = 'recap-confetti-layer';
  layer.setAttribute('aria-hidden', 'true');
  const colors = ['#F0C66B', '#7AD07A', '#F4F7F4', '#FC5200', '#E4BA5E'];
  const pieces = 28;
  for (let i = 0; i < pieces; i++) {
    const el = document.createElement('span');
    el.className = 'recap-confetti-piece';
    const left = Math.round((i / pieces) * 96 + (Math.random() * 4 - 2));
    const delay = (Math.random() * 0.45).toFixed(2);
    const dur = (1.35 + Math.random() * 0.85).toFixed(2);
    const drift = Math.round((Math.random() - 0.5) * 90);
    el.style.left = `${Math.max(2, Math.min(98, left))}%`;
    el.style.background = colors[i % colors.length];
    el.style.animationDelay = `${delay}s`;
    el.style.animationDuration = `${dur}s`;
    el.style.setProperty('--drift', `${drift}px`);
    layer.appendChild(el);
  }
  container.appendChild(layer);
  setTimeout(() => layer.remove(), 2600);
}

export function openCompletion7x7Modal(opts) {
  const {
    members = [],
    myEntry = null,
    initialMemberHandle = null,
    dates = [],
    dailyTargetMiles = 7,
    units: initialUnits = 'imperial',
    clubName = 'SLUUP Run Club',
    celebrate = false,
  } = opts;

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const sortedAll = sortChallengeBoard(members);
  const activeRunners = sortedAll.filter((m) => (Number(m.totalMiles) || 0) > 0);
  const pool = activeRunners.length ? activeRunners : sortedAll;
  if (!pool.length) {
    showToast('No 7×7 participants yet!', 'bad');
    return;
  }

  const normalizedInit = initialMemberHandle ? String(initialMemberHandle).replace(/^@/, '').toLowerCase() : null;
  let selectedMember =
    (normalizedInit && pool.find((m) => String(m.handle || '').toLowerCase() === normalizedInit)) ||
    (myEntry && pool.find((m) => m.uid === myEntry.uid)) ||
    pool[0];

  const st = {
    format: 'sticker',
    stickerStyle: 'light_ink',
    cardTheme: 'gold',
    units: initialUnits,
    showHandle: true,
    photoImg: null,
    photoUrl: '',
    photoName: '',
  };

  const nativeShareOk = canNativeShareFiles();
  const isTouch = isTouchDevice();
  const clipboardImgOk =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof window !== 'undefined' &&
    typeof window.ClipboardItem === 'function';

  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  modalRoot.innerHTML = `
    <div class="modal-backdrop share-backdrop" id="recap-7x7-backdrop">
      <div class="modal share-modal recap-modal" role="dialog" aria-modal="true" aria-labelledby="recap-7x7-title">
        <div class="share-modal-head recap-modal-head">
          <div>
            <h2 id="recap-7x7-title">7×7 Finisher Card</h2>
            <p class="share-modal-sub">Personalized 7×7 celebration keepsake — ready for Instagram Stories, Posts &amp; transparent stickers.</p>
          </div>
          <button type="button" class="btn btn-sm btn-quiet share-close-btn" id="recap-close">Close</button>
        </div>

        <div class="share-scroll-body">
          <div class="recap-award-strip" id="recap-award-strip"></div>

          <div class="share-layout">
            <div class="share-preview-col">
              <div class="share-preview-stage is-sticker" id="recap-stage">
                <img id="recap-preview-img" class="share-preview-img" alt="Preview of 7×7 completion card" hidden>
                <canvas id="recap-canvas" aria-label="Preview of 7×7 completion card"></canvas>
              </div>
              <div class="share-preview-meta" id="recap-dims">1080 × 1080 px · Transparent (IG Sticker)</div>
            </div>

            <div class="share-controls-col">
              <div class="share-group">
                <label class="share-label" for="recap-runner-select">Runner (${pool.length})</label>
                <select id="recap-runner-select" class="share-select">
                  ${pool
                    .map((m) => {
                      const isFin = Boolean(m.finished49) || (Number(m.daysCompleted) || 0) >= 7;
                      const badge = isFin ? '★ ' : '';
                      return `<option value="${esc(m.handle)}" ${selectedMember && m.handle === selectedMember.handle ? 'selected' : ''}>${badge}${esc(m.name || m.handle)} (@${esc(m.handle)}) · ${Number(m.totalMiles || 0).toFixed(1)} mi (${m.daysCompleted || 0}/7)</option>`;
                    })
                    .join('')}
                </select>
              </div>

              <div class="share-group">
                <span class="share-label">Instagram Format</span>
                <div class="share-seg" id="recap-format-seg" role="group" aria-label="Instagram format">
                  ${Object.values(RECAP_FORMATS)
                    .map(
                      (f) =>
                        `<button type="button" data-format="${f.id}" aria-pressed="${st.format === f.id}"><strong>${f.label}</strong><span>${f.sub}</span></button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="share-group">
                <span class="share-label" id="recap-style-label">Sticker Ink</span>
                <div class="share-seg" id="recap-theme-seg" role="group" aria-label="Card style"></div>
              </div>

              <div class="share-group" id="recap-photo-group" hidden>
                <div class="share-photo-box">
                  <input type="file" id="recap-photo-input" accept="image/*" hidden>
                  <button type="button" class="btn btn-sm btn-quiet" id="recap-photo-btn">Choose Photo</button>
                  <span class="share-photo-hint" id="recap-photo-name">Stays on your phone — never uploaded.</span>
                </div>
              </div>

              <div class="share-inline-row">
                <div class="pill-toggle" id="recap-unit-seg" role="group" aria-label="Units">
                  <button type="button" data-unit="imperial" aria-pressed="${st.units === 'imperial'}">mi</button>
                  <button type="button" data-unit="metric" aria-pressed="${st.units === 'metric'}">km</button>
                </div>
                <label class="share-check">
                  <input type="checkbox" id="recap-handle-check" checked>
                  <span>Show @handle</span>
                </label>
              </div>

              <p class="share-tip" id="recap-tip-text"></p>
            </div>
          </div>
        </div>

        <div class="share-actions">
          ${
            nativeShareOk
              ? `<button type="button" class="btn btn-gold share-action-main" id="recap-native-btn">Share / Save to Photos</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="recap-copy-img-btn">Copy Sticker</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="recap-download-btn">Download</button>
                   <button type="button" class="btn btn-quiet" id="recap-copy-link-btn">Copy Link</button>
                   <button type="button" class="btn btn-quiet" id="recap-copy-caption-btn">Caption</button>
                 </div>`
              : `<button type="button" class="btn btn-gold share-action-main" id="recap-download-btn">Download Transparent PNG</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="recap-copy-img-btn">Copy Sticker</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="recap-copy-link-btn">Copy Link</button>
                   <button type="button" class="btn btn-quiet" id="recap-copy-caption-btn">Copy Caption</button>
                 </div>`
          }
        </div>
      </div>
    </div>
  `;

  const modalEl = modalRoot.querySelector('.recap-modal');
  const awardStripEl = modalRoot.querySelector('#recap-award-strip');
  const canvas = modalRoot.querySelector('#recap-canvas');
  const previewImg = modalRoot.querySelector('#recap-preview-img');
  const stageEl = modalRoot.querySelector('#recap-stage');
  const dimsEl = modalRoot.querySelector('#recap-dims');
  const tipEl = modalRoot.querySelector('#recap-tip-text');
  const styleLabelEl = modalRoot.querySelector('#recap-style-label');
  const themeSegEl = modalRoot.querySelector('#recap-theme-seg');
  const runnerSelect = modalRoot.querySelector('#recap-runner-select');
  const photoGroup = modalRoot.querySelector('#recap-photo-group');
  const photoInput = modalRoot.querySelector('#recap-photo-input');
  const photoNameEl = modalRoot.querySelector('#recap-photo-name');
  const handleCheck = modalRoot.querySelector('#recap-handle-check');
  const downloadBtn = modalRoot.querySelector('#recap-download-btn');
  const copyImgBtn = modalRoot.querySelector('#recap-copy-img-btn');

  let renderSeq = 0;
  let latestBlob = null;
  let previewBlobUrl = '';

  function cleanup() {
    document.body.style.overflow = prevOverflow;
    if (st.photoUrl) {
      URL.revokeObjectURL(st.photoUrl);
      st.photoUrl = '';
    }
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      previewBlobUrl = '';
    }
    document.removeEventListener('keydown', onKeyDown);
    modalRoot.innerHTML = '';
    // Clear ?recap query param cleanly if present
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('recap')) {
        url.searchParams.delete('recap');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') cleanup();
  }
  document.addEventListener('keydown', onKeyDown);

  modalRoot.querySelector('#recap-close').onclick = cleanup;
  modalRoot.querySelector('#recap-7x7-backdrop').onclick = (e) => {
    if (e.target.id === 'recap-7x7-backdrop') cleanup();
  };

  function currentTheme() {
    return st.format === 'sticker' ? st.stickerStyle : st.cardTheme;
  }

  function updateAwardStrip() {
    const ins = computeRunner7x7Insights(selectedMember, members, dates, st.units);
    const pills = [
      `<span class="recap-pill ${ins.isFinisher ? 'is-gold' : 'is-emerald'}">${esc(ins.award.badgeIcon)} ${esc(ins.award.title)}</span>`,
      `<span class="recap-pill">${esc(ins.distanceComparison)}</span>`,
      `<span class="recap-pill">${ins.crewSharePct.toFixed(1)}% of crew</span>`,
    ];
    if (ins.climbComparison) {
      pills.push(`<span class="recap-pill">${esc(ins.climbComparison)}</span>`);
    } else if (ins.didChristmasRun) {
      pills.push(`<span class="recap-pill is-gold">★ Christmas Day Run</span>`);
    }
    awardStripEl.innerHTML = pills.join('');
  }

  function renderStyleButtons() {
    const isSticker = st.format === 'sticker';
    const items = isSticker ? Object.values(RECAP_STICKER_STYLES) : Object.values(RECAP_THEMES);
    const active = currentTheme();
    styleLabelEl.textContent = isSticker ? 'Sticker Style' : 'Card Theme';
    themeSegEl.innerHTML = items
      .map((t) => `<button type="button" data-theme="${t.id}" aria-pressed="${t.id === active}">${t.label}</button>`)
      .join('');
    themeSegEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        if (st.format === 'sticker') st.stickerStyle = b.dataset.theme;
        else st.cardTheme = b.dataset.theme;
        themeSegEl.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.theme === b.dataset.theme));
        syncControlsUI();
        renderCard();
      };
    });
  }

  function syncControlsUI() {
    const isSticker = st.format === 'sticker';
    const activeTheme = currentTheme();
    photoGroup.hidden = isSticker || activeTheme !== 'photo';

    stageEl.classList.toggle('is-sticker', isSticker);
    stageEl.classList.toggle('is-light-checker', isSticker && activeTheme === 'dark_ink');

    const fmt = RECAP_FORMATS[st.format] || RECAP_FORMATS.sticker;
    dimsEl.textContent = `${fmt.width} × ${fmt.height} px · ${fmt.label} (${fmt.sub})`;

    if (isSticker) {
      if (downloadBtn && !nativeShareOk) downloadBtn.textContent = 'Download Transparent PNG';
      if (copyImgBtn) copyImgBtn.textContent = nativeShareOk ? 'Copy Sticker' : 'Copy Transparent PNG';
      tipEl.textContent = isTouch
        ? 'Transparent PNG — tap Share / Save to Photos (or press & hold preview), then add as a Photo Sticker over any photo in Instagram Stories.'
        : 'Transparent PNG — overlay your 7×7 Finisher sticker on top of any run photo in Instagram Stories.';
    } else {
      if (downloadBtn && !nativeShareOk) downloadBtn.textContent = 'Download PNG';
      if (copyImgBtn) copyImgBtn.textContent = 'Copy Image';
      tipEl.textContent =
        st.format === 'story'
          ? '9:16 Finisher Story card — sized inside Instagram Story safe zones so nothing clips under top/bottom UI.'
          : '4:5 Finisher Post card — ideal for Instagram Feed posts & carousels.';
    }
    updateAwardStrip();
  }

  function buildFilename() {
    const fmtTag = st.format === 'sticker' ? 'sticker' : st.format === 'story' ? 'story' : 'post';
    return `sluup-7x7-finisher-${selectedMember?.handle || 'runner'}-${fmtTag}.png`;
  }

  function personalRecapUrl() {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://run-club.pateltales.com';
    return `${origin}/7x7?recap=${encodeURIComponent(selectedMember?.handle || '')}`;
  }

  async function renderCard() {
    const seq = ++renderSeq;
    latestBlob = null;
    try {
      await renderCompletion7x7Card(canvas, {
        member: selectedMember,
        members,
        dates,
        dailyTargetMiles,
        units: st.units,
        clubName,
        showHandle: st.showHandle,
        format: st.format,
        theme: currentTheme(),
        photoImg: st.photoImg,
      });
      if (seq !== renderSeq) return;
      const blob = await canvasToBlob(canvas);
      if (seq !== renderSeq) return;
      latestBlob = blob;
      if (isTouch && previewImg) {
        if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
        previewBlobUrl = URL.createObjectURL(blob);
        previewImg.src = previewBlobUrl;
        previewImg.hidden = false;
        canvas.hidden = true;
      } else if (previewImg) {
        previewImg.hidden = true;
        canvas.hidden = false;
      }
    } catch (err) {
      console.error('Recap card render failed:', err);
      showToast('Could not render finisher card preview.', 'bad');
    }
  }

  modalRoot.querySelectorAll('#recap-format-seg button').forEach((b) => {
    b.onclick = () => {
      st.format = b.dataset.format;
      modalRoot.querySelectorAll('#recap-format-seg button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.format === st.format));
      renderStyleButtons();
      syncControlsUI();
      renderCard();
    };
  });

  modalRoot.querySelectorAll('#recap-unit-seg button').forEach((b) => {
    b.onclick = () => {
      st.units = b.dataset.unit;
      modalRoot.querySelectorAll('#recap-unit-seg button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.unit === st.units));
      updateAwardStrip();
      renderCard();
    };
  });

  runnerSelect?.addEventListener('change', (e) => {
    const found = pool.find((m) => m.handle === e.target.value);
    if (found) {
      selectedMember = found;
      updateAwardStrip();
      renderCard();
    }
  });

  handleCheck?.addEventListener('change', (e) => {
    st.showHandle = Boolean(e.target.checked);
    renderCard();
  });

  modalRoot.querySelector('#recap-photo-btn').onclick = () => photoInput.click();
  photoInput.onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (st.photoUrl) URL.revokeObjectURL(st.photoUrl);
    st.photoUrl = URL.createObjectURL(file);
    st.photoName = file.name;
    photoNameEl.textContent = file.name;
    const img = new Image();
    img.onload = () => {
      st.photoImg = img;
      renderCard();
    };
    img.onerror = () => showToast('Could not load that image file.', 'bad');
    img.src = st.photoUrl;
  };

  async function getExportBlob() {
    if (latestBlob) return latestBlob;
    latestBlob = await canvasToBlob(canvas);
    return latestBlob;
  }

  modalRoot.querySelector('#recap-download-btn')?.addEventListener('click', async () => {
    try {
      const blob = await getExportBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildFilename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(st.format === 'sticker' ? 'Transparent Finisher Sticker saved!' : 'Finisher Card PNG saved!', 'good');
    } catch {
      showToast('Could not download card image.', 'bad');
    }
  });

  const nativeBtn = modalRoot.querySelector('#recap-native-btn');
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      try {
        const blob = await getExportBlob();
        const file = new File([blob], buildFilename(), { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `${selectedMember?.name || 'Runner'} · ${clubName} 7×7 Finisher Card`,
          });
          return;
        }
        throw new Error('Share unsupported');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        downloadBtn?.click();
      }
    };
  }

  if (copyImgBtn) {
    copyImgBtn.onclick = async () => {
      try {
        const blob = await getExportBlob();
        await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        showToast(
          st.format === 'sticker'
            ? 'Transparent sticker copied! Paste straight into Instagram Stories.'
            : 'Finisher card copied! Paste into Instagram or Messages.',
          'good'
        );
      } catch {
        showToast('Image copy is not supported in this browser — tap Download instead.', 'bad');
      }
    };
  }

  modalRoot.querySelector('#recap-copy-link-btn').onclick = async () => {
    const link = personalRecapUrl();
    try {
      await navigator.clipboard.writeText(link);
      showToast(`Copied personal recap link for ${esc(selectedMember?.name || selectedMember?.handle)}!`, 'good');
    } catch {
      showToast(link);
    }
  };

  modalRoot.querySelector('#recap-copy-caption-btn').onclick = async () => {
    const caption = buildRecapCaptionText({
      member: selectedMember,
      members,
      dates,
      units: st.units,
      clubName,
    });
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Celebration caption copied!', 'good');
    } catch {
      showToast('Could not access clipboard.', 'bad');
    }
  };

  renderStyleButtons();
  syncControlsUI();
  renderCard();

  const isInitFinisher = Boolean(selectedMember?.finished49) || (Number(selectedMember?.daysCompleted) || 0) >= 7;
  if (celebrate || isInitFinisher) {
    triggerConfetti(modalEl);
  }
}
