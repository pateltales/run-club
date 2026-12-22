import { decodePolyline } from './polyline.js';
import {
  ROUTE_CARD_THEMES,
  ROUTE_FORMATS,
  ROUTE_STICKER_STYLES,
  buildRouteCaption,
  renderActivityRouteCard,
  renderYearOfRoutesCard,
} from './share-route.js';
import { convertMiles, distLabel, esc, num, showToast, yr } from './utils.js';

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
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }
    const probe = new File([new Uint8Array([137, 80, 78, 71])], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function isTouchDevice() {
  return (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window)
  );
}

function slugifyFilePart(str, fallback = 'route') {
  const clean = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || fallback;
}

function hasValidPolyline(activity) {
  const raw = activity?.summary_polyline || activity?.map?.summary_polyline || '';
  return raw.length > 0 && decodePolyline(raw).length >= 2;
}

/**
 * Open the GPS Route Trace share modal for a single activity.
 */
export function openActivityShareModal({
  activity,
  profile = {},
  units: initialUnits = 'imperial',
  clubName = 'SLUUP Run Club',
} = {}) {
  if (!activity) return;
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const hasHr = profile?.showHeartRate !== false && Number(activity.average_heartrate) > 0;
  const hasHandle = Boolean(profile?.handle);

  const st = {
    format: 'sticker',
    stickerStyle: 'light_ink',
    cardTheme: 'dark',
    units: initialUnits || 'imperial',
    showTitle: true,
    showHandle: hasHandle,
    showHeartRate: hasHr,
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
    <div class="modal-backdrop share-backdrop" id="share-route-backdrop">
      <div class="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-route-title">
        <div class="share-modal-head">
          <div>
            <h2 id="share-route-title">Share Route Sticker</h2>
            <p class="share-modal-sub">Transparent GPS route traces &amp; Story cards — rendered privately on your device.</p>
          </div>
          <button type="button" class="btn btn-sm btn-quiet share-close-btn" id="share-close">Close</button>
        </div>

        <div class="share-scroll-body">
          <div class="share-layout">
            <div class="share-preview-col">
              <div class="share-preview-stage is-sticker" id="share-stage">
                <img id="share-preview-img" class="share-preview-img" alt="Preview of shareable GPS route card" hidden>
                <canvas id="share-canvas" aria-label="Preview of shareable GPS route card"></canvas>
              </div>
              <div class="share-preview-meta" id="share-dims">1080 × 1080 px · Transparent (IG Sticker)</div>
            </div>

            <div class="share-controls-col">
              <div class="share-group">
                <span class="share-label">Instagram Format</span>
                <div class="share-seg" id="share-format-seg" role="group" aria-label="Instagram format">
                  ${Object.values(ROUTE_FORMATS)
                    .map(
                      (f) =>
                        `<button type="button" data-format="${f.id}" aria-pressed="${st.format === f.id}"><strong>${f.label}</strong><span>${f.sub}</span></button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="share-group">
                <span class="share-label" id="share-style-label">Sticker Ink</span>
                <div class="share-seg" id="share-theme-seg" role="group" aria-label="Card style"></div>
              </div>

              <div class="share-group" id="share-photo-group" hidden>
                <div class="share-photo-box">
                  <input type="file" id="share-photo-input" accept="image/*" hidden>
                  <button type="button" class="btn btn-sm btn-quiet" id="share-photo-btn">Choose Photo</button>
                  <span class="share-photo-hint" id="share-photo-name">Stays on your phone — never uploaded.</span>
                </div>
              </div>

              <div class="share-inline-row">
                <div class="pill-toggle" id="share-unit-seg" role="group" aria-label="Units">
                  <button type="button" data-unit="imperial" aria-pressed="${st.units === 'imperial'}">mi</button>
                  <button type="button" data-unit="metric" aria-pressed="${st.units === 'metric'}">km</button>
                </div>
                <label class="share-check">
                  <input type="checkbox" id="share-title-check" checked>
                  <span>Show title</span>
                </label>
                ${
                  hasHandle
                    ? `<label class="share-check">
                        <input type="checkbox" id="share-handle-check" checked>
                        <span>Show @handle</span>
                      </label>`
                    : ''
                }
                ${
                  hasHr
                    ? `<label class="share-check">
                        <input type="checkbox" id="share-hr-check" checked>
                        <span>Show HR</span>
                      </label>`
                    : ''
                }
              </div>

              <p class="share-tip" id="share-tip-text"></p>
            </div>
          </div>
        </div>

        <div class="share-actions">
          ${
            nativeShareOk
              ? `<button type="button" class="btn btn-primary share-action-main" id="share-native-btn">Share / Save to Photos</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="share-copy-img-btn">Copy Sticker</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="share-download-btn">Download</button>
                   <button type="button" class="btn btn-quiet" id="share-copy-caption-btn">Caption</button>
                 </div>`
              : `<button type="button" class="btn btn-primary share-action-main" id="share-download-btn">Download Transparent PNG</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="share-copy-img-btn">Copy Transparent PNG</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="share-copy-caption-btn">Copy Caption</button>
                 </div>`
          }
        </div>
      </div>
    </div>
  `;

  const canvas = modalRoot.querySelector('#share-canvas');
  const previewImg = modalRoot.querySelector('#share-preview-img');
  const stageEl = modalRoot.querySelector('#share-stage');
  const dimsEl = modalRoot.querySelector('#share-dims');
  const tipEl = modalRoot.querySelector('#share-tip-text');
  const styleLabelEl = modalRoot.querySelector('#share-style-label');
  const themeSegEl = modalRoot.querySelector('#share-theme-seg');
  const photoGroup = modalRoot.querySelector('#share-photo-group');
  const photoInput = modalRoot.querySelector('#share-photo-input');
  const photoNameEl = modalRoot.querySelector('#share-photo-name');
  const titleCheck = modalRoot.querySelector('#share-title-check');
  const handleCheck = modalRoot.querySelector('#share-handle-check');
  const hrCheck = modalRoot.querySelector('#share-hr-check');
  const downloadBtn = modalRoot.querySelector('#share-download-btn');
  const copyImgBtn = modalRoot.querySelector('#share-copy-img-btn');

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
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') cleanup();
  }
  document.addEventListener('keydown', onKeyDown);

  modalRoot.querySelector('#share-close').onclick = cleanup;
  modalRoot.querySelector('#share-route-backdrop').onclick = (e) => {
    if (e.target.id === 'share-route-backdrop') cleanup();
  };

  function currentTheme() {
    return st.format === 'sticker' ? st.stickerStyle : st.cardTheme;
  }

  function buildFilename() {
    const slug = slugifyFilePart(activity.name, 'activity');
    const datePart = activity.date ? `${activity.date}-` : '';
    const suffix = st.format === 'sticker' ? 'sticker' : st.format;
    return `route-${datePart}${slug}-${suffix}.png`;
  }

  function renderStyleButtons() {
    const isSticker = st.format === 'sticker';
    const items = isSticker ? Object.values(ROUTE_STICKER_STYLES) : Object.values(ROUTE_CARD_THEMES);
    const active = currentTheme();
    styleLabelEl.textContent = isSticker ? 'Sticker Ink' : 'Background Style';
    themeSegEl.innerHTML = items
      .map((t) => `<button type="button" data-theme="${t.id}" aria-pressed="${t.id === active}">${t.label}</button>`)
      .join('');
    themeSegEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        if (st.format === 'sticker') st.stickerStyle = b.dataset.theme;
        else st.cardTheme = b.dataset.theme;
        renderStyleButtons();
        redraw();
        if (st.format !== 'sticker' && st.cardTheme === 'photo' && !st.photoImg) {
          photoInput.click();
        }
      };
    });
  }

  async function redraw() {
    const seq = ++renderSeq;
    const fmt = ROUTE_FORMATS[st.format] || ROUTE_FORMATS.sticker;
    const isSticker = fmt.id === 'sticker';
    const theme = currentTheme();

    stageEl.classList.toggle('is-sticker', isSticker);
    stageEl.classList.toggle('is-light-checker', isSticker && theme === 'dark_ink');
    stageEl.dataset.format = st.format;
    dimsEl.textContent = `${fmt.width} × ${fmt.height} px · ${fmt.label} (${fmt.sub})`;

    if (!nativeShareOk && downloadBtn) {
      downloadBtn.textContent = isSticker ? 'Download Transparent PNG' : 'Download PNG';
    }
    if (copyImgBtn) {
      copyImgBtn.textContent = isSticker ? (nativeShareOk ? 'Copy Sticker' : 'Copy Transparent PNG') : 'Copy Image';
    }

    if (isSticker) {
      tipEl.textContent = isTouch
        ? 'Instagram tip: Tap Copy Sticker (or press & hold the image) → open IG Story over your photo → tap Aa → Paste! Or Save to Photos & add via Photo Sticker.'
        : 'Transparent PNG — overlay your glowing GPS route on any Instagram Story photo (Copy → IG Story → Aa → Paste).';
    } else {
      tipEl.textContent = isTouch
        ? 'Tap Share to post or Save to Photos — you can also press & hold the card image above to save directly.'
        : fmt.id === 'feed'
          ? 'Tip: 4:5 portrait fills the maximum vertical space in the Instagram feed.'
          : 'Tip: Story cards keep top & bottom safe zones clear of Instagram’s username and reply bar.';
    }

    photoGroup.hidden = isSticker || theme !== 'photo';

    latestBlob = null;
    await renderActivityRouteCard(canvas, {
      activity,
      profile,
      units: st.units,
      clubName,
      format: st.format,
      theme,
      photoImg: st.photoImg,
      showTitle: st.showTitle,
      showHandle: st.showHandle,
      showHeartRate: st.showHeartRate,
    });

    if (seq !== renderSeq) return;

    try {
      const blob = await canvasToBlob(canvas);
      if (seq !== renderSeq) return;
      latestBlob = blob;
      const nextUrl = URL.createObjectURL(blob);
      const oldUrl = previewBlobUrl;
      previewBlobUrl = nextUrl;
      previewImg.src = nextUrl;
      previewImg.hidden = false;
      canvas.hidden = true;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    } catch {
      previewImg.hidden = true;
      canvas.hidden = false;
    }
  }

  // Wire controls
  modalRoot.querySelectorAll('#share-format-seg button').forEach((b) => {
    b.onclick = () => {
      st.format = b.dataset.format;
      modalRoot.querySelectorAll('#share-format-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.format === st.format);
      });
      renderStyleButtons();
      redraw();
    };
  });

  modalRoot.querySelector('#share-photo-btn').onclick = () => photoInput.click();
  photoInput.onchange = () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    if (st.photoUrl) URL.revokeObjectURL(st.photoUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      st.photoUrl = url;
      st.photoImg = img;
      st.photoName = file.name;
      photoNameEl.textContent = file.name;
      redraw();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not read that photo file.', 'bad');
    };
    img.src = url;
  };

  modalRoot.querySelectorAll('#share-unit-seg button').forEach((b) => {
    b.onclick = () => {
      st.units = b.dataset.unit;
      modalRoot.querySelectorAll('#share-unit-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.unit === st.units);
      });
      redraw();
    };
  });

  titleCheck?.addEventListener('change', () => {
    st.showTitle = titleCheck.checked;
    redraw();
  });
  handleCheck?.addEventListener('change', () => {
    st.showHandle = handleCheck.checked;
    redraw();
  });
  hrCheck?.addEventListener('change', () => {
    st.showHeartRate = hrCheck.checked;
    redraw();
  });

  // Wire export actions
  downloadBtn.onclick = async () => {
    try {
      const blob = latestBlob || (await canvasToBlob(canvas));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildFilename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      showToast(`Downloaded ${esc(buildFilename())}`, 'good');
    } catch (err) {
      showToast(esc(err.message || 'Could not download image.'), 'bad');
    }
  };

  const nativeBtn = modalRoot.querySelector('#share-native-btn');
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      try {
        const blob = latestBlob || (await canvasToBlob(canvas));
        const file = new File([blob], buildFilename(), { type: 'image/png' });
        try {
          await navigator.share({ files: [file], title: activity.name || `${clubName} Route` });
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
          await navigator.share({ files: [file] });
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast('Press & hold the sticker image to Copy or Save to Photos.', 'bad');
        }
      }
    };
  }

  if (copyImgBtn) {
    copyImgBtn.onclick = async () => {
      try {
        const blob = latestBlob || (await canvasToBlob(canvas));
        await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        showToast(
          st.format === 'sticker'
            ? 'Transparent route sticker copied! Paste into IG Story (Aa → Paste).'
            : 'Route card copied to clipboard!',
          'good'
        );
      } catch {
        showToast('Clipboard copy unavailable here — tap Download or press & hold the image.', 'bad');
      }
    };
  }

  modalRoot.querySelector('#share-copy-caption-btn').onclick = async () => {
    const caption = buildRouteCaption({
      mode: 'activity',
      activity,
      profile,
      units: st.units,
      clubName,
    });
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Caption copied to clipboard!', 'good');
    } catch {
      showToast(esc(caption));
    }
  };

  renderStyleButtons();
  redraw();
}

/**
 * Open the "Year of Routes" GPS artwork & sticker studio modal.
 */
export function openYearRoutesModal({
  activities = [],
  year: initialYear = 'all',
  sportMeta = null,
  profile = {},
  units: initialUnits = 'imperial',
  clubName = 'SLUUP Run Club',
} = {}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const routed = (activities || []).filter(hasValidPolyline);
  const yearCounts = new Map();
  for (const a of routed) {
    const y = yr(a.date);
    if (!y) continue;
    yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
  }
  const availableYears = [...yearCounts.keys()].sort().reverse();

  let selectedYear = 'all';
  if (initialYear && initialYear !== 'all' && availableYears.includes(String(initialYear))) {
    selectedYear = String(initialYear);
  } else if (availableYears.length > 0 && initialYear !== 'all') {
    selectedYear = availableYears[0];
  }

  const hasHandle = Boolean(profile?.handle);

  const st = {
    year: selectedYear,
    layoutMode: 'map', // 'map' (Home City Map) | 'grid' (Route Grid)
    format: 'sticker',
    stickerStyle: 'light_ink',
    cardTheme: 'dark',
    units: initialUnits || 'imperial',
    showHandle: hasHandle,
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
    <div class="modal-backdrop share-backdrop" id="share-year-routes-backdrop">
      <div class="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-year-routes-title">
        <div class="share-modal-head">
          <div>
            <h2 id="share-year-routes-title">Year of Routes Art</h2>
            <p class="share-modal-sub">Every GPS route layered into one transparent sticker or Story poster — generated on your device.</p>
          </div>
          <button type="button" class="btn btn-sm btn-quiet share-close-btn" id="share-close">Close</button>
        </div>

        <div class="share-scroll-body">
          <div class="share-layout">
            <div class="share-preview-col">
              <div class="share-preview-stage is-sticker" id="share-stage">
                <img id="share-preview-img" class="share-preview-img" alt="Preview of Year of Routes GPS artwork" hidden>
                <canvas id="share-canvas" aria-label="Preview of Year of Routes GPS artwork"></canvas>
              </div>
              <div class="share-preview-meta" id="share-dims">1080 × 1080 px · Transparent (IG Sticker)</div>
            </div>

            <div class="share-controls-col">
              <div class="share-group">
                <label class="share-label" for="share-year-select">Timeframe</label>
                <select id="share-year-select" class="share-select">
                  <option value="all" ${st.year === 'all' ? 'selected' : ''}>All years (${num(routed.length)} ${routed.length === 1 ? 'route' : 'routes'})</option>
                  ${availableYears
                    .map((y) => {
                      const c = yearCounts.get(y) || 0;
                      return `<option value="${esc(y)}" ${st.year === y ? 'selected' : ''}>${esc(y)} (${num(c)} ${c === 1 ? 'route' : 'routes'})</option>`;
                    })
                    .join('')}
                </select>
              </div>

              <div class="share-group">
                <span class="share-label">Route Artwork</span>
                <div class="share-seg" id="share-layout-seg" role="group" aria-label="Route artwork layout">
                  <button type="button" data-layout="map" aria-pressed="${st.layoutMode === 'map'}"><strong>Home City Map</strong><span>Layered corridors</span></button>
                  <button type="button" data-layout="grid" aria-pressed="${st.layoutMode === 'grid'}"><strong>Route Grid</strong><span>Mini silhouettes</span></button>
                </div>
              </div>

              <div class="share-group">
                <span class="share-label">Instagram Format</span>
                <div class="share-seg" id="share-format-seg" role="group" aria-label="Instagram format">
                  ${Object.values(ROUTE_FORMATS)
                    .map(
                      (f) =>
                        `<button type="button" data-format="${f.id}" aria-pressed="${st.format === f.id}"><strong>${f.label}</strong><span>${f.sub}</span></button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="share-group">
                <span class="share-label" id="share-style-label">Sticker Ink</span>
                <div class="share-seg" id="share-theme-seg" role="group" aria-label="Card style"></div>
              </div>

              <div class="share-group" id="share-photo-group" hidden>
                <div class="share-photo-box">
                  <input type="file" id="share-photo-input" accept="image/*" hidden>
                  <button type="button" class="btn btn-sm btn-quiet" id="share-photo-btn">Choose Photo</button>
                  <span class="share-photo-hint" id="share-photo-name">Stays on your phone — never uploaded.</span>
                </div>
              </div>

              <div class="share-inline-row">
                <div class="pill-toggle" id="share-unit-seg" role="group" aria-label="Units">
                  <button type="button" data-unit="imperial" aria-pressed="${st.units === 'imperial'}">mi</button>
                  <button type="button" data-unit="metric" aria-pressed="${st.units === 'metric'}">km</button>
                </div>
                ${
                  hasHandle
                    ? `<label class="share-check">
                        <input type="checkbox" id="share-handle-check" checked>
                        <span>Show @handle</span>
                      </label>`
                    : ''
                }
              </div>

              <p class="share-tip" id="share-tip-text"></p>
            </div>
          </div>
        </div>

        <div class="share-actions">
          ${
            nativeShareOk
              ? `<button type="button" class="btn btn-primary share-action-main" id="share-native-btn">Share / Save to Photos</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="share-copy-img-btn">Copy Sticker</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="share-download-btn">Download</button>
                   <button type="button" class="btn btn-quiet" id="share-copy-caption-btn">Caption</button>
                 </div>`
              : `<button type="button" class="btn btn-primary share-action-main" id="share-download-btn">Download Transparent PNG</button>
                 <div class="share-actions-sub">
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="share-copy-img-btn">Copy Transparent PNG</button>` : ''}
                   <button type="button" class="btn btn-quiet" id="share-copy-caption-btn">Copy Caption</button>
                 </div>`
          }
        </div>
      </div>
    </div>
  `;

  const canvas = modalRoot.querySelector('#share-canvas');
  const previewImg = modalRoot.querySelector('#share-preview-img');
  const stageEl = modalRoot.querySelector('#share-stage');
  const dimsEl = modalRoot.querySelector('#share-dims');
  const tipEl = modalRoot.querySelector('#share-tip-text');
  const styleLabelEl = modalRoot.querySelector('#share-style-label');
  const themeSegEl = modalRoot.querySelector('#share-theme-seg');
  const yearSelect = modalRoot.querySelector('#share-year-select');
  const photoGroup = modalRoot.querySelector('#share-photo-group');
  const photoInput = modalRoot.querySelector('#share-photo-input');
  const photoNameEl = modalRoot.querySelector('#share-photo-name');
  const handleCheck = modalRoot.querySelector('#share-handle-check');
  const downloadBtn = modalRoot.querySelector('#share-download-btn');
  const copyImgBtn = modalRoot.querySelector('#share-copy-img-btn');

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
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') cleanup();
  }
  document.addEventListener('keydown', onKeyDown);

  modalRoot.querySelector('#share-close').onclick = cleanup;
  modalRoot.querySelector('#share-year-routes-backdrop').onclick = (e) => {
    if (e.target.id === 'share-year-routes-backdrop') cleanup();
  };

  function currentTheme() {
    return st.format === 'sticker' ? st.stickerStyle : st.cardTheme;
  }

  function buildFilename() {
    const handlePart = slugifyFilePart(profile?.handle || 'routes', 'routes');
    const yearPart = st.year === 'all' ? 'all-time' : st.year;
    const suffix = st.format === 'sticker' ? 'sticker' : st.format;
    return `${handlePart}-${yearPart}-${st.layoutMode}-${suffix}.png`;
  }

  function renderStyleButtons() {
    const isSticker = st.format === 'sticker';
    const items = isSticker ? Object.values(ROUTE_STICKER_STYLES) : Object.values(ROUTE_CARD_THEMES);
    const active = currentTheme();
    styleLabelEl.textContent = isSticker ? 'Sticker Ink' : 'Background Style';
    themeSegEl.innerHTML = items
      .map((t) => `<button type="button" data-theme="${t.id}" aria-pressed="${t.id === active}">${t.label}</button>`)
      .join('');
    themeSegEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        if (st.format === 'sticker') st.stickerStyle = b.dataset.theme;
        else st.cardTheme = b.dataset.theme;
        renderStyleButtons();
        redraw();
        if (st.format !== 'sticker' && st.cardTheme === 'photo' && !st.photoImg) {
          photoInput.click();
        }
      };
    });
  }

  async function redraw() {
    const seq = ++renderSeq;
    const fmt = ROUTE_FORMATS[st.format] || ROUTE_FORMATS.sticker;
    const isSticker = fmt.id === 'sticker';
    const theme = currentTheme();

    stageEl.classList.toggle('is-sticker', isSticker);
    stageEl.classList.toggle('is-light-checker', isSticker && theme === 'dark_ink');
    stageEl.dataset.format = st.format;
    dimsEl.textContent = `${fmt.width} × ${fmt.height} px · ${fmt.label} (${fmt.sub})`;

    if (!nativeShareOk && downloadBtn) {
      downloadBtn.textContent = isSticker ? 'Download Transparent PNG' : 'Download PNG';
    }
    if (copyImgBtn) {
      copyImgBtn.textContent = isSticker ? (nativeShareOk ? 'Copy Sticker' : 'Copy Transparent PNG') : 'Copy Image';
    }

    if (st.layoutMode === 'grid') {
      tipEl.textContent =
        'Route Grid displays individual GPS silhouettes side by side — great when you ran in multiple cities.';
    } else if (isSticker) {
      tipEl.textContent = isTouch
        ? 'Home City Map layers all routes within 25 km so your favorite streets glow brightest. Tap Copy Sticker or press & hold to save.'
        : 'Home City Map clusters routes in your home area (25 km radius) so vacation runs never shrink your city map.';
    } else {
      tipEl.textContent =
        fmt.id === 'feed'
          ? 'Tip: 4:5 portrait fills the maximum vertical space in the Instagram feed.'
          : 'Tip: Story posters keep top & bottom safe zones clear of Instagram UI overlays.';
    }

    photoGroup.hidden = isSticker || theme !== 'photo';

    latestBlob = null;
    await renderYearOfRoutesCard(canvas, {
      activities,
      year: st.year,
      sportMeta,
      profile,
      units: st.units,
      clubName,
      format: st.format,
      theme,
      photoImg: st.photoImg,
      showHandle: st.showHandle,
      layoutMode: st.layoutMode,
    });

    if (seq !== renderSeq) return;

    try {
      const blob = await canvasToBlob(canvas);
      if (seq !== renderSeq) return;
      latestBlob = blob;
      const nextUrl = URL.createObjectURL(blob);
      const oldUrl = previewBlobUrl;
      previewBlobUrl = nextUrl;
      previewImg.src = nextUrl;
      previewImg.hidden = false;
      canvas.hidden = true;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    } catch {
      previewImg.hidden = true;
      canvas.hidden = false;
    }
  }

  // Wire controls
  yearSelect?.addEventListener('change', () => {
    st.year = yearSelect.value;
    redraw();
  });

  modalRoot.querySelectorAll('#share-layout-seg button').forEach((b) => {
    b.onclick = () => {
      st.layoutMode = b.dataset.layout;
      modalRoot.querySelectorAll('#share-layout-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.layout === st.layoutMode);
      });
      redraw();
    };
  });

  modalRoot.querySelectorAll('#share-format-seg button').forEach((b) => {
    b.onclick = () => {
      st.format = b.dataset.format;
      modalRoot.querySelectorAll('#share-format-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.format === st.format);
      });
      renderStyleButtons();
      redraw();
    };
  });

  modalRoot.querySelector('#share-photo-btn').onclick = () => photoInput.click();
  photoInput.onchange = () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    if (st.photoUrl) URL.revokeObjectURL(st.photoUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      st.photoUrl = url;
      st.photoImg = img;
      st.photoName = file.name;
      photoNameEl.textContent = file.name;
      redraw();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not read that photo file.', 'bad');
    };
    img.src = url;
  };

  modalRoot.querySelectorAll('#share-unit-seg button').forEach((b) => {
    b.onclick = () => {
      st.units = b.dataset.unit;
      modalRoot.querySelectorAll('#share-unit-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.unit === st.units);
      });
      redraw();
    };
  });

  handleCheck?.addEventListener('change', () => {
    st.showHandle = handleCheck.checked;
    redraw();
  });

  // Wire export actions
  downloadBtn.onclick = async () => {
    try {
      const blob = latestBlob || (await canvasToBlob(canvas));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildFilename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      showToast(`Downloaded ${esc(buildFilename())}`, 'good');
    } catch (err) {
      showToast(esc(err.message || 'Could not download artwork.'), 'bad');
    }
  };

  const nativeBtn = modalRoot.querySelector('#share-native-btn');
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      try {
        const blob = latestBlob || (await canvasToBlob(canvas));
        const file = new File([blob], buildFilename(), { type: 'image/png' });
        try {
          await navigator.share({
            files: [file],
            title: st.year === 'all' ? `${clubName} All-Time Routes` : `${st.year} Year of Routes`,
          });
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
          await navigator.share({ files: [file] });
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast('Press & hold the image to Copy or Save to Photos.', 'bad');
        }
      }
    };
  }

  if (copyImgBtn) {
    copyImgBtn.onclick = async () => {
      try {
        const blob = latestBlob || (await canvasToBlob(canvas));
        await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        showToast(
          st.format === 'sticker'
            ? 'Transparent route art copied! Paste into IG Story (Aa → Paste).'
            : 'Route artwork copied to clipboard!',
          'good'
        );
      } catch {
        showToast('Clipboard copy unavailable here — tap Download or press & hold the image.', 'bad');
      }
    };
  }

  modalRoot.querySelector('#share-copy-caption-btn').onclick = async () => {
    const filtered = routed.filter((a) => st.year === 'all' || yr(a.date) === st.year);
    const totalMiles = filtered.reduce(
      (sum, a) => sum + (a.distance_miles != null ? Number(a.distance_miles) || 0 : (Number(a.distance_m) || 0) / 1609.344),
      0
    );
    const totalDisp = convertMiles(totalMiles, st.units);
    const totalDistLabel = `${num(Math.round(totalDisp))} ${distLabel(st.units)}`;
    const caption = buildRouteCaption({
      mode: 'year',
      year: st.year,
      count: filtered.length,
      totalDistLabel,
      profile,
      units: st.units,
      clubName,
    });
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Caption copied to clipboard!', 'good');
    } catch {
      showToast(esc(caption));
    }
  };

  renderStyleButtons();
  redraw();
}
