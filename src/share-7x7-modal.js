import {
  SHARE_FORMATS,
  SHARE_THEMES,
  STICKER_STYLES,
  buildCaptionText,
  renderCrew7x7Card,
  renderPersonal7x7Card,
} from './share-7x7.js';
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

export function openShare7x7Modal(opts) {
  const {
    members = [],
    myEntry = null,
    initialCard = myEntry ? 'personal' : 'crew',
    initialMemberHandle = null,
    dates,
    todayIso,
    dailyTargetMiles = 7,
    totalTargetMiles = 49,
    units: initialUnits = 'imperial',
    clubName = 'SLUUP Run Club',
  } = opts;

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const sortedMembers = [...members].sort(
    (a, b) => (b.daysCompleted || 0) - (a.daysCompleted || 0) || (b.totalMiles || 0) - (a.totalMiles || 0)
  );

  let selectedMember =
    (initialMemberHandle && sortedMembers.find((m) => m.handle === initialMemberHandle)) ||
    (myEntry && sortedMembers.find((m) => m.uid === myEntry.uid)) ||
    myEntry ||
    sortedMembers[0] ||
    null;

  const st = {
    cardType: initialCard === 'personal' && selectedMember ? 'personal' : 'crew',
    format: 'sticker',
    stickerStyle: 'light_ink',
    cardTheme: 'dark',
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
    <div class="modal-backdrop share-backdrop" id="share-7x7-backdrop">
      <div class="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-7x7-title">
        <div class="share-modal-head">
          <div>
            <h2 id="share-7x7-title">Share 7×7 Card</h2>
            <p class="share-modal-sub">Transparent Instagram stickers &amp; Story cards — generated privately on your device.</p>
          </div>
          <button type="button" class="btn btn-sm btn-quiet share-close-btn" id="share-close">Close</button>
        </div>

        <div class="share-scroll-body">
          <div class="share-layout">
            <div class="share-preview-col">
              <div class="share-preview-stage is-sticker" id="share-stage">
                <img id="share-preview-img" class="share-preview-img" alt="Preview of shareable 7×7 card" hidden>
                <canvas id="share-canvas" aria-label="Preview of shareable 7×7 card"></canvas>
              </div>
              <div class="share-preview-meta" id="share-dims">1080 × 1080 px · Transparent (IG Sticker)</div>
            </div>

            <div class="share-controls-col">
              <div class="share-group">
                <span class="share-label">Card Type</span>
                <div class="share-seg" id="share-card-seg" role="group" aria-label="Card type">
                  <button type="button" data-card="personal" ${!selectedMember ? 'disabled' : ''} aria-pressed="${st.cardType === 'personal'}">My Check-In</button>
                  <button type="button" data-card="crew" aria-pressed="${st.cardType === 'crew'}">Crew Snapshot</button>
                </div>
              </div>

              <div class="share-group" id="share-runner-group" ${st.cardType === 'personal' && sortedMembers.length > 1 ? '' : 'hidden'}>
                <label class="share-label" for="share-runner-select">Runner</label>
                <select id="share-runner-select" class="share-select">
                  ${sortedMembers
                    .map(
                      (m) =>
                        `<option value="${esc(m.handle)}" ${selectedMember && m.handle === selectedMember.handle ? 'selected' : ''}>${esc(m.name || m.handle)} (@${esc(m.handle)})</option>`
                    )
                    .join('')}
                </select>
              </div>

              <div class="share-group">
                <span class="share-label">Instagram Format</span>
                <div class="share-seg" id="share-format-seg" role="group" aria-label="Instagram format">
                  ${Object.values(SHARE_FORMATS)
                    .map(
                      (f) =>
                        `<button type="button" data-format="${f.id}" aria-pressed="${st.format === f.id}"><strong>${f.label}</strong><span>${f.sub}</span></button>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="share-group">
                <span class="share-label" id="share-style-label">Ink / Style</span>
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
                <label class="share-check" id="share-handle-wrap" ${st.cardType === 'personal' ? '' : 'hidden'}>
                  <input type="checkbox" id="share-handle-check" checked>
                  <span>Show @handle</span>
                </label>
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
                   ${clipboardImgOk ? `<button type="button" class="btn btn-quiet" id="share-copy-img-btn">Copy Image</button>` : ''}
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
  const runnerGroup = modalRoot.querySelector('#share-runner-group');
  const runnerSelect = modalRoot.querySelector('#share-runner-select');
  const photoGroup = modalRoot.querySelector('#share-photo-group');
  const photoInput = modalRoot.querySelector('#share-photo-input');
  const photoNameEl = modalRoot.querySelector('#share-photo-name');
  const handleWrap = modalRoot.querySelector('#share-handle-wrap');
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
  modalRoot.querySelector('#share-7x7-backdrop').onclick = (e) => {
    if (e.target.id === 'share-7x7-backdrop') cleanup();
  };

  function currentTheme() {
    return st.format === 'sticker' ? st.stickerStyle : st.cardTheme;
  }

  function renderStyleButtons() {
    const isSticker = st.format === 'sticker';
    const items = isSticker ? Object.values(STICKER_STYLES) : Object.values(SHARE_THEMES);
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

  function buildFilename() {
    const base =
      st.cardType === 'personal' && selectedMember
        ? `7x7-${selectedMember.handle}`
        : '7x7-crew';
    const suffix = st.format === 'sticker' ? 'transparent' : st.format;
    return `${base}-${suffix}.png`;
  }

  async function redraw() {
    const seq = ++renderSeq;
    const fmt = SHARE_FORMATS[st.format] || SHARE_FORMATS.sticker;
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
        : 'Transparent PNG — overlay on any photo in Instagram Stories (Copy → IG Story → Aa → Paste, or add as a Photo Sticker).';
    } else {
      tipEl.textContent = isTouch
        ? 'Tap Share to post or Save to Photos — you can also press & hold the card image above to save directly.'
        : fmt.id === 'feed'
          ? 'Tip: 4:5 portrait fills the maximum vertical space in the Instagram feed.'
          : 'Tip: Story cards keep top & bottom safe zones clear of Instagram’s username and reply bar.';
    }

    runnerGroup.hidden = !(st.cardType === 'personal' && sortedMembers.length > 1);
    handleWrap.hidden = st.cardType !== 'personal';
    photoGroup.hidden = isSticker || theme !== 'photo';

    const common = {
      dates,
      todayIso,
      dailyTargetMiles,
      totalTargetMiles,
      units: st.units,
      clubName,
      format: st.format,
      theme,
      photoImg: st.photoImg,
    };

    latestBlob = null;
    if (st.cardType === 'personal' && selectedMember) {
      await renderPersonal7x7Card(canvas, {
        ...common,
        member: selectedMember,
        showHandle: st.showHandle,
      });
    } else {
      await renderCrew7x7Card(canvas, {
        ...common,
        members,
      });
    }

    if (seq !== renderSeq) return;

    // Pre-encode transparent PNG blob so mobile navigator.share() fires synchronously inside tap gesture
    // AND users can press-and-hold the preview <img> to Save/Copy in any iOS/Android in-app browser.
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
  modalRoot.querySelectorAll('#share-card-seg button').forEach((b) => {
    b.onclick = () => {
      if (b.disabled) return;
      st.cardType = b.dataset.card;
      modalRoot.querySelectorAll('#share-card-seg button').forEach((x) => {
        x.setAttribute('aria-pressed', x.dataset.card === st.cardType);
      });
      redraw();
    };
  });

  runnerSelect?.addEventListener('change', () => {
    const found = sortedMembers.find((m) => m.handle === runnerSelect.value);
    if (found) {
      selectedMember = found;
      redraw();
    }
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
      showToast(esc(err.message || 'Could not download card.'), 'bad');
    }
  };

  const nativeBtn = modalRoot.querySelector('#share-native-btn');
  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      try {
        const blob = latestBlob || (await canvasToBlob(canvas));
        const file = new File([blob], buildFilename(), { type: 'image/png' });
        try {
          await navigator.share({ files: [file], title: `${clubName} 7×7 Challenge` });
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
            ? 'Transparent sticker copied! Paste into IG Story (Aa → Paste).'
            : 'Card image copied to clipboard!',
          'good'
        );
      } catch {
        showToast('Clipboard copy unavailable here — tap Download or press & hold the image.', 'bad');
      }
    };
  }

  modalRoot.querySelector('#share-copy-caption-btn').onclick = async () => {
    const caption = buildCaptionText({
      cardType: st.cardType,
      member: selectedMember,
      members,
      units: st.units,
      clubName,
      todayIso,
      dates,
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
