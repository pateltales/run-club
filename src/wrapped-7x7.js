import { computeRunner7x7Insights, sortChallengeBoard } from './recap-7x7-insights.js';
import { WRAPPED_PHOTOS, buildCrewSuperlatives, renderWrappedSlideCanvas } from './wrapped-7x7-export.js';
import { openCompletion7x7Modal } from './share-7x7-recap-modal.js';
import { convertMiles, distLabel, esc, showToast } from './utils.js';

const TOTAL_SLIDES = 8;
const SLIDE_DURATION_MS = 7500;

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not export slide'));
    }, 'image/png');
  });
}

function triggerWrappedConfetti(shell) {
  if (!shell) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'recap-confetti-layer';
  layer.setAttribute('aria-hidden', 'true');
  const colors = ['#F0C66B', '#8BF08B', '#FFFFFF', '#FC5200', '#E4BA5E'];
  for (let i = 0; i < 32; i++) {
    const el = document.createElement('span');
    el.className = 'recap-confetti-piece';
    el.style.left = `${Math.max(2, Math.min(98, Math.round((i / 32) * 96 + (Math.random() * 4 - 2))))}%`;
    el.style.background = colors[i % colors.length];
    el.style.animationDelay = `${(Math.random() * 0.45).toFixed(2)}s`;
    el.style.animationDuration = `${(1.4 + Math.random() * 0.8).toFixed(2)}s`;
    el.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 90)}px`);
    layer.appendChild(el);
  }
  shell.appendChild(layer);
  setTimeout(() => layer.remove(), 2600);
}

function animateCounter(el, targetVal, decimals = 1, durationMs = 700) {
  if (!el) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = targetVal.toFixed(decimals);
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (targetVal * eased).toFixed(decimals);
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function openWrapped7x7Modal(opts) {
  const {
    members = [],
    myEntry = null,
    initialMemberHandle = null,
    dates = [],
    dailyTargetMiles = 7,
    units: initialUnits = 'imperial',
    clubName = 'SLUUP Run Club',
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

  // Preload all 8 real crew photos into browser cache for zero-flicker slide transitions
  WRAPPED_PHOTOS.forEach((p) => {
    const im = new Image();
    im.src = p.src;
  });

  const normalizedInit =
    initialMemberHandle && initialMemberHandle !== 'all'
      ? String(initialMemberHandle).replace(/^@/, '').toLowerCase()
      : null;
  let selectedMember =
    (normalizedInit && pool.find((m) => String(m.handle || '').toLowerCase() === normalizedInit)) ||
    (myEntry && pool.find((m) => m.uid === myEntry.uid)) ||
    pool[0];

  let slideIdx = 0;
  let paused = false;
  let timer = null;
  let units = initialUnits;
  let touchStartX = 0;
  let touchStartY = 0;

  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  modalRoot.innerHTML = `
    <div class="wrapped-backdrop" id="wrapped-backdrop" role="dialog" aria-modal="true" aria-label="SLUUP 7×7 Wrapped">
      <button type="button" class="wrapped-side-arrow wrapped-side-prev" id="wrapped-side-prev" aria-label="Previous slide">‹</button>
      <div class="wrapped-shell" id="wrapped-shell">
        <div class="wrapped-bg-layer" id="wrapped-bg-layer"></div>

        <div class="wrapped-top">
          <div class="wrapped-progress" id="wrapped-progress">
            ${Array.from({ length: TOTAL_SLIDES }, (_, i) => `<div class="wrapped-prog-seg" data-seg="${i}"><div class="wrapped-prog-fill"></div></div>`).join('')}
          </div>
          <div class="wrapped-header-row">
            <select class="wrapped-runner-pick" id="wrapped-runner-pick" aria-label="Choose runner">
              ${pool
                .map((m) => {
                  const fin = Boolean(m.finished49) || (Number(m.daysCompleted) || 0) >= 7;
                  return `<option value="${esc(m.handle)}" ${m.handle === selectedMember.handle ? 'selected' : ''}>${fin ? '★ ' : '● '}${esc(m.name || m.handle)} · ${Number(m.totalMiles || 0).toFixed(1)} mi (${m.daysCompleted || 0}/7)</option>`;
                })
                .join('')}
            </select>
            <div class="wrapped-top-btns">
              <button type="button" class="wrapped-icon-btn" id="wrapped-pause-btn" title="Pause / Play" aria-label="Pause auto-advance">❚❚</button>
              <button type="button" class="wrapped-icon-btn" id="wrapped-close-btn" title="Close" aria-label="Close Wrapped">✕</button>
            </div>
          </div>
        </div>

        <div class="wrapped-stage" id="wrapped-stage"></div>

        <div class="wrapped-bottom">
          <div class="wrapped-bottom-left">
            <button type="button" class="wrapped-pill-btn is-gold" id="wrapped-save-slide">Save Slide</button>
            <button type="button" class="wrapped-pill-btn" id="wrapped-copy-link">Copy Link</button>
            <button type="button" class="wrapped-pill-btn" id="wrapped-open-sticker">Sticker</button>
          </div>
          <span class="wrapped-strava-mini">POWERED BY <b>STRAVA</b></span>
        </div>
      </div>
      <button type="button" class="wrapped-side-arrow wrapped-side-next" id="wrapped-side-next" aria-label="Next slide">›</button>
    </div>
  `;

  const shellEl = modalRoot.querySelector('#wrapped-shell');
  const bgLayerEl = modalRoot.querySelector('#wrapped-bg-layer');
  const stageEl = modalRoot.querySelector('#wrapped-stage');
  const progressEl = modalRoot.querySelector('#wrapped-progress');
  const runnerPickEl = modalRoot.querySelector('#wrapped-runner-pick');
  const pauseBtn = modalRoot.querySelector('#wrapped-pause-btn');
  const prevArrow = modalRoot.querySelector('#wrapped-side-prev');
  const nextArrow = modalRoot.querySelector('#wrapped-side-next');

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleNext() {
    clearTimer();
    if (paused || slideIdx >= TOTAL_SLIDES - 1) return;
    timer = setTimeout(() => {
      if (!paused && slideIdx < TOTAL_SLIDES - 1) {
        goToSlide(slideIdx + 1);
      }
    }, SLIDE_DURATION_MS);
  }

  function setPaused(val) {
    paused = val;
    shellEl.classList.toggle('is-paused', paused);
    pauseBtn.textContent = paused ? '▶' : '❚❚';
    pauseBtn.setAttribute('aria-label', paused ? 'Resume auto-advance' : 'Pause auto-advance');
    if (paused) clearTimer();
    else scheduleNext();
  }

  function cleanup(clearQuery = true) {
    clearTimer();
    document.body.style.overflow = prevOverflow;
    document.removeEventListener('keydown', onKeyDown);
    modalRoot.innerHTML = '';
    if (clearQuery) {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('wrapped')) {
          url.searchParams.delete('wrapped');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch {
        // ignore
      }
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') cleanup();
    else if (e.key === 'ArrowRight') goToSlide(Math.min(TOTAL_SLIDES - 1, slideIdx + 1));
    else if (e.key === 'ArrowLeft') goToSlide(Math.max(0, slideIdx - 1));
    else if (e.key === ' ') {
      e.preventDefault();
      setPaused(!paused);
    }
  }
  document.addEventListener('keydown', onKeyDown);

  function wrappedUrl() {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://run-club.pateltales.com';
    return `${origin}/7x7?wrapped=${encodeURIComponent(selectedMember.handle)}`;
  }

  function renderCurrentSlide() {
    const ins = computeRunner7x7Insights(selectedMember, members, dates, units);
    const uShort = distLabel(units).toUpperCase();
    const photo = WRAPPED_PHOTOS[slideIdx] || WRAPPED_PHOTOS[0];
    const deepScrim = slideIdx === 5 || slideIdx === 6;

    shellEl.classList.toggle('is-contributor', !ins.isFinisher);
    prevArrow.disabled = slideIdx === 0;
    nextArrow.disabled = slideIdx === TOTAL_SLIDES - 1;

    // Reset segmented progress bar cleanly (force reflow for active bar animation)
    progressEl.innerHTML = Array.from({ length: TOTAL_SLIDES }, (_, i) => {
      const cls = i < slideIdx ? 'is-done' : i === slideIdx ? 'is-active' : '';
      return `<div class="wrapped-prog-seg ${cls}" data-seg="${i}"><div class="wrapped-prog-fill"></div></div>`;
    }).join('');

    // Photo background with Ken Burns drift
    const posCls = photo.focusY <= 0.30 ? 'pos-top' : photo.focusY >= 0.45 ? 'pos-low' : 'pos-center';
    bgLayerEl.innerHTML = `
      <img class="wrapped-bg-img ${posCls}" src="${esc(photo.src)}" alt="${esc(photo.label)}">
      <div class="wrapped-scrim${deepScrim ? ' scrim-deep' : ''}"></div>
      <div class="wrapped-glow"></div>
      <div class="wrapped-grain"></div>
    `;

    stageEl.className = 'wrapped-stage';
    const totalDisp = convertMiles(ins.totalMiles, units);
    const crewDisp = convertMiles(ins.crew.totalMiles, units);

    if (slideIdx === 0) {
      // SLIDE 1: THE HOOK
      const edition = ins.isFinisher
        ? `★ Official 7×7 Finisher${ins.finisherNumber ? ` · #${String(ins.finisherNumber).padStart(2, '0')}` : ''}`
        : '✦ SLUUP 7×7 Crew Contributor';
      stageEl.innerHTML = `
        <div class="w-eyebrow is-edition w-anim w-d1">${esc(edition)}</div>
        <h2 class="w-hero-title w-anim w-d2">YOU<br><em>SHOWED UP.</em></h2>
        <p class="w-sub w-anim w-d3"><strong>${esc(selectedMember.name || selectedMember.handle)}</strong> · Dec 21–27, 2026</p>
        <div class="w-glass gold-edge w-anim w-d4" style="margin-top:14px">
          <div class="w-kpi-lbl">${esc(clubName)} · 7 Holiday Days Together</div>
          <div style="font-family:var(--display);font-weight:900;font-size:2.05rem;line-height:1;color:#fff;margin-top:4px">
            ${crewDisp.toFixed(1)} ${uShort} · ${ins.crew.activeCount} RUNNERS · ${ins.crew.finishersCount} FINISHERS
          </div>
          <div style="font:700 .76rem var(--text);color:${ins.isFinisher ? '#F0C66B' : '#8BF08B'};margin-top:6px;letter-spacing:.04em;text-transform:uppercase">
            ${esc(ins.crew.crewJourney)}${ins.crew.crewClimbNote ? ` · ${esc(ins.crew.crewClimbNote)}` : ''}
          </div>
        </div>
      `;
    } else if (slideIdx === 1) {
      // SLIDE 2: YOUR 7×7 BY THE NUMBERS
      stageEl.innerHTML = `
        <div class="w-eyebrow w-anim w-d1">${esc(selectedMember.name || selectedMember.handle)} · By The Numbers</div>
        <div class="w-big-num w-anim w-d2" style="margin-top:10px">
          <b id="w-roll-dist">0.0</b><span>${uShort}</span>
        </div>
        <p class="w-sub w-anim w-d3">Logged across <strong>${ins.activeDaysCount} active ${ins.activeDaysCount === 1 ? 'day' : 'days'}</strong> of the 7×7 Challenge.</p>
        <div class="w-kpi-grid w-anim w-d4">
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">Equivalent</div>
            <div class="w-kpi-val ${ins.isFinisher ? 'gold' : 'green'}" style="font-size:1.3rem">${esc(ins.distanceComparison)}</div>
            <div class="w-kpi-sub">In 7 days</div>
          </div>
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">Crew Share</div>
            <div class="w-kpi-val">${ins.crewSharePct.toFixed(1)}%</div>
            <div class="w-kpi-sub">Of ${crewDisp.toFixed(0)} ${uShort}</div>
          </div>
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">Crew Rank</div>
            <div class="w-kpi-val">#${ins.crewRank || 1}</div>
            <div class="w-kpi-sub">Of ${ins.crew.activeCount} active</div>
          </div>
        </div>
      `;
      animateCounter(stageEl.querySelector('#w-roll-dist'), totalDisp, 1, 720);
    } else if (slideIdx === 2) {
      // SLIDE 3: YOUR 7-DAY SKYLINE
      const maxVal = Math.max(dailyTargetMiles * 1.1, ...ins.daily.map((d) => d.miles || 0));
      const bigDisp = convertMiles(ins.biggestDayMiles, units).toFixed(1);
      stageEl.innerHTML = `
        <div class="w-eyebrow w-anim w-d1">Your 7-Day Skyline</div>
        <h2 class="w-hero-title w-anim w-d2" style="font-size:clamp(2.5rem,9vw,3.35rem)">SEVEN DAYS.<br><em>ZERO QUIT.</em></h2>
        <div class="w-glass w-anim w-d3" style="margin-top:8px">
          <div class="w-bars-wrap">
            ${ins.daily
              .map((d, idx) => {
                const hPct = d.miles > 0 ? Math.max(12, Math.round((d.miles / maxVal) * 100)) : 5;
                const fillCls = d.completed
                  ? ins.isFinisher
                    ? ''
                    : 'is-emerald'
                  : d.miles > 0
                    ? 'is-partial'
                    : 'is-zero';
                const distVal = d.miles > 0 ? convertMiles(d.miles, units).toFixed(1) : '—';
                return `<div class="w-bar-col">
                  <span class="w-bar-val${d.isChristmas && d.miles > 0 ? ' is-xmas' : ''}">${d.miles > 0 ? distVal : ''}</span>
                  <div class="w-bar-track">
                    <div class="w-bar-fill ${fillCls}" style="height:${hPct}%;animation-delay:${(0.12 + idx * 0.06).toFixed(2)}s"></div>
                  </div>
                  <span class="w-bar-day${d.isChristmas ? ' is-xmas' : ''}">${esc(d.dow)}<br>${d.isChristmas ? '25 ★' : d.day}</span>
                </div>`;
              })
              .join('')}
          </div>
        </div>
        <div class="w-glass gold-edge w-anim w-d4" style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px">
          <div>
            <div class="w-kpi-lbl">Biggest Single Day</div>
            <div style="font:700 .86rem var(--text);color:#fff">${esc(ins.biggestDayLabel || 'Dec 21–27')}</div>
          </div>
          <div style="font-family:var(--display);font-weight:900;font-size:2.1rem;line-height:1;color:${ins.isFinisher ? '#F0C66B' : '#8BF08B'}">${bigDisp} ${uShort}</div>
        </div>
      `;
    } else if (slideIdx === 3) {
      // SLIDE 4: SPECIAL AWARD REVEAL
      stageEl.innerHTML = `
        <div class="w-glass gold-edge w-award-crest w-anim w-d1">
          <div class="w-eyebrow is-edition" style="align-self:center">7×7 Special Award Unlocked</div>
          <div class="w-award-medal w-anim w-d2">${esc(ins.award.badgeIcon)}</div>
          <div class="w-award-title w-anim w-d3">${esc(ins.award.title)}</div>
          <p class="w-sub w-anim w-d4" style="max-width:320px">${esc(ins.award.subtitle)}</p>
          ${
            ins.didChristmasRun
              ? `<div class="w-eyebrow w-anim w-d5" style="align-self:center;margin-top:4px">★ Christmas Day Run: ${convertMiles(ins.christmasDayMiles, units).toFixed(1)} ${uShort}</div>`
              : ''
          }
        </div>
      `;
      triggerWrappedConfetti(shellEl);
    } else if (slideIdx === 4) {
      // SLIDE 5: NO HUMAN IS LIMITED — GRIT & CONSISTENCY
      const avgDisp = convertMiles(ins.avgMilesPerActiveDay, units).toFixed(1);
      stageEl.innerHTML = `
        <div class="w-eyebrow w-anim w-d1">No Excuses · Inside or Out</div>
        <h2 class="w-hero-title w-anim w-d2" style="font-size:clamp(2.6rem,9.5vw,3.5rem)">NO HUMAN<br><em>IS LIMITED.</em></h2>
        <div class="w-kpi-grid cols-2 w-anim w-d3">
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">7-Mile Days Hit</div>
            <div class="w-kpi-val ${ins.isFinisher ? 'gold' : 'green'}">${ins.daysCompleted} / 7</div>
            <div class="w-kpi-sub">${ins.activeDaysCount} active days</div>
          </div>
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">Best Streak</div>
            <div class="w-kpi-val">${ins.bestStreak} ${ins.bestStreak === 1 ? 'DAY' : 'DAYS'}</div>
            <div class="w-kpi-sub">${ins.bestStreak >= 7 ? 'Perfect 7/7 week' : 'Consecutive 7+ mi'}</div>
          </div>
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">${ins.timeOnFeet ? 'Time on Feet' : 'Avg Per Active Day'}</div>
            <div class="w-kpi-val">${ins.timeOnFeet ? esc(ins.timeOnFeet.toUpperCase()) : `${avgDisp} ${uShort}`}</div>
            <div class="w-kpi-sub">${ins.timeOnFeet ? 'Total moving time' : 'Daily average'}</div>
          </div>
          <div class="w-kpi-card">
            <div class="w-kpi-lbl">${esc(ins.thirdMetric.label)}</div>
            <div class="w-kpi-val ${ins.isFinisher ? 'gold' : 'green'}">${esc(ins.thirdMetric.value)}</div>
            <div class="w-kpi-sub">${esc(ins.thirdMetric.sub || '7×7 grit')}</div>
          </div>
        </div>
      `;
    } else if (slideIdx === 5) {
      // SLIDE 6: ALL 15 RUNNERS WITH INDIVIDUAL STATS!
      stageEl.classList.add('align-spread');
      const runners = ins.crew.sortedActive;
      stageEl.innerHTML = `
        <div>
          <div class="w-eyebrow w-anim w-d1">All ${runners.length} Participants · ${crewDisp.toFixed(1)} ${uShort}</div>
          <h2 class="w-hero-title w-anim w-d2" style="font-size:clamp(2.35rem,8.5vw,3.1rem);margin-bottom:.25rem">THE CREW<br><em>THAT DID IT.</em></h2>
          <p class="w-sub w-anim w-d2" style="font-size:.78rem">Tap any runner below to jump straight into their personal Wrapped.</p>
        </div>
        <div class="w-crew-list w-anim w-d3" id="w-crew-list">
          ${runners
            .map((r, idx) => {
              const rIns = computeRunner7x7Insights(r, members, dates, units);
              const isCur = r.handle === selectedMember.handle;
              return `<button type="button" class="w-crew-row${isCur ? ' is-selected' : ''}${rIns.isFinisher ? '' : ' is-contrib'}" data-pick-runner="${esc(r.handle)}">
                <span class="w-crew-rank">${idx + 1}</span>
                <div class="w-crew-info">
                  <div class="w-crew-name">${esc(r.name || r.handle)}</div>
                  <div class="w-crew-award">${esc(rIns.award.badgeIcon)} ${esc(rIns.award.title)}</div>
                </div>
                <div class="w-crew-stat">
                  <span class="w-crew-mi">${convertMiles(rIns.totalMiles, units).toFixed(1)}</span>
                  <span class="w-crew-days${rIns.isFinisher ? ' is-gold' : ''}">${rIns.daysCompleted}/7</span>
                </div>
              </button>`;
            })
            .join('')}
        </div>
      `;
      stageEl.querySelectorAll('[data-pick-runner]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const picked = pool.find((m) => m.handle === btn.dataset.pickRunner);
          if (picked) {
            selectedMember = picked;
            runnerPickEl.value = picked.handle;
            showToast(`Viewing ${esc(picked.name || picked.handle)}'s 7×7 Wrapped!`, 'good');
            goToSlide(0);
          }
        });
      });
    } else if (slideIdx === 6) {
      // SLIDE 7: CREW SUPERLATIVES & HALL OF FAME
      const supers = buildCrewSuperlatives(members, dates, units);
      stageEl.innerHTML = `
        <div class="w-eyebrow w-anim w-d1">SLUUP Hall of Fame</div>
        <h2 class="w-hero-title w-anim w-d2" style="font-size:clamp(2.5rem,9vw,3.3rem);margin-bottom:.2rem">WEEK <em>LEGENDS.</em></h2>
        <div class="w-super-grid w-anim w-d3">
          ${supers
            .map(
              (s) => `<div class="w-super-card">
                <div style="min-width:0">
                  <div class="w-super-k">${esc(s.k)}</div>
                  <div class="w-super-who">${esc(s.who)}</div>
                </div>
                <div class="w-super-val">${esc(s.val)}<small>${esc(s.sub)}</small></div>
              </div>`
            )
            .join('')}
        </div>
      `;
    } else {
      // SLIDE 8: THE FINALE
      stageEl.innerHTML = `
        <div class="w-glass gold-edge w-anim w-d1" style="text-align:center;padding:18px 16px">
          <div class="w-eyebrow is-edition" style="align-self:center;margin:0 auto 10px">
            ${ins.isFinisher ? `★ Official 7×7 Finisher${ins.finisherNumber ? ` · #${String(ins.finisherNumber).padStart(2, '0')}` : ''}` : '✦ SLUUP 7×7 Wrapped · 2026'}
          </div>
          <div style="font-family:var(--display);font-weight:900;font-size:2.9rem;line-height:.9;color:#fff;text-transform:uppercase">
            ${esc(selectedMember.name || selectedMember.handle)}
          </div>
          <div style="font:800 .78rem var(--text);letter-spacing:.08em;color:${ins.isFinisher ? '#F0C66B' : '#8BF08B'};text-transform:uppercase;margin-top:6px">
            ${esc(ins.award.badgeIcon)} ${esc(ins.award.title)}
          </div>
          <div style="font-family:var(--display);font-weight:900;font-size:4.4rem;line-height:.9;color:#fff;margin-top:8px">
            ${totalDisp.toFixed(1)} <span style="font-size:.42em;color:${ins.isFinisher ? '#F0C66B' : '#8BF08B'}">${uShort}</span>
          </div>
          <div style="font:700 .78rem var(--text);color:rgba(235,242,238,.86);margin-top:6px">
            ${ins.daysCompleted}/7 Days Hit · ${esc(ins.distanceComparison)} · ${ins.crewSharePct.toFixed(1)}% of Crew
          </div>
          <div class="w-finale-actions w-anim w-d2">
            <button type="button" class="btn btn-gold btn-span2" id="w-fin-save">Save Finale for IG Story (9:16)</button>
            <button type="button" class="btn btn-quiet" id="w-fin-sticker">Transparent Sticker</button>
            <button type="button" class="btn btn-quiet" id="w-fin-replay">↺ Replay</button>
          </div>
        </div>
      `;
      triggerWrappedConfetti(shellEl);

      stageEl.querySelector('#w-fin-save')?.addEventListener('click', (e) => {
        e.stopPropagation();
        exportCurrentSlide();
      });
      stageEl.querySelector('#w-fin-sticker')?.addEventListener('click', (e) => {
        e.stopPropagation();
        openStickerStudio();
      });
      stageEl.querySelector('#w-fin-replay')?.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide(0);
      });
    }
  }

  function goToSlide(idx) {
    slideIdx = Math.max(0, Math.min(TOTAL_SLIDES - 1, idx));
    renderCurrentSlide();
    scheduleNext();
  }

  function openStickerStudio() {
    const handle = selectedMember.handle;
    cleanup(true);
    openCompletion7x7Modal({
      members,
      myEntry,
      initialMemberHandle: handle,
      dates,
      dailyTargetMiles,
      units,
      clubName,
      celebrate: true,
    });
  }

  async function exportCurrentSlide() {
    const saveBtn = modalRoot.querySelector('#wrapped-save-slide');
    const prevText = saveBtn?.textContent || 'Save Slide';
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Rendering…';
    }
    try {
      const offscreen = document.createElement('canvas');
      await renderWrappedSlideCanvas(offscreen, {
        slideIndex: slideIdx,
        member: selectedMember,
        members,
        dates,
        units,
        clubName,
      });
      const blob = await canvasToBlob(offscreen);
      const filename = `sluup-7x7-wrapped-${selectedMember.handle}-slide-${slideIdx + 1}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${selectedMember.name || selectedMember.handle} · ${clubName} 7×7 Wrapped`,
          });
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Saved Slide ${slideIdx + 1} (1080×1920 IG Story PNG)!`, 'good');
    } catch (err) {
      console.error('Wrapped slide export failed:', err);
      showToast('Could not export slide PNG.', 'bad');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = prevText;
      }
    }
  }

  // Event wiring
  modalRoot.querySelector('#wrapped-close-btn').onclick = (e) => {
    e.stopPropagation();
    cleanup();
  };
  modalRoot.querySelector('#wrapped-backdrop').onclick = (e) => {
    if (e.target.id === 'wrapped-backdrop') cleanup();
  };
  pauseBtn.onclick = (e) => {
    e.stopPropagation();
    setPaused(!paused);
  };
  prevArrow.onclick = (e) => {
    e.stopPropagation();
    goToSlide(slideIdx - 1);
  };
  nextArrow.onclick = (e) => {
    e.stopPropagation();
    goToSlide(slideIdx + 1);
  };

  runnerPickEl.onchange = (e) => {
    e.stopPropagation();
    const found = pool.find((m) => m.handle === e.target.value);
    if (found) {
      selectedMember = found;
      renderCurrentSlide();
      scheduleNext();
    }
  };
  runnerPickEl.onclick = (e) => e.stopPropagation();

  modalRoot.querySelector('#wrapped-save-slide').onclick = (e) => {
    e.stopPropagation();
    setPaused(true);
    exportCurrentSlide();
  };
  modalRoot.querySelector('#wrapped-copy-link').onclick = async (e) => {
    e.stopPropagation();
    const link = wrappedUrl();
    try {
      await navigator.clipboard.writeText(link);
      showToast(`Copied 7×7 Wrapped link for ${esc(selectedMember.name || selectedMember.handle)}!`, 'good');
    } catch {
      showToast(link);
    }
  };
  modalRoot.querySelector('#wrapped-open-sticker').onclick = (e) => {
    e.stopPropagation();
    openStickerStudio();
  };

  // Tap left 30% / right 70% on stage to navigate like Instagram Stories
  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('button, a, select, input, #w-crew-list')) return;
    const rect = shellEl.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.30) goToSlide(slideIdx - 1);
    else goToSlide(slideIdx + 1);
  });

  // Touch swipe left / right
  shellEl.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  shellEl.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches?.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) goToSlide(slideIdx + 1);
        else goToSlide(slideIdx - 1);
      }
    },
    { passive: true }
  );

  renderCurrentSlide();
  scheduleNext();
}
