import Chart from 'chart.js/auto';
import {
  BAND_COLORS,
  MONTHS,
  PRETTY_SPORT,
  SPORTS_META,
  SPORT_OF,
  clockText,
  elevOf,
  elevUnitShort,
  elevUnitWord,
  esc,
  fmtDate,
  getDoy,
  hexA,
  hms,
  initialsImage,
  isoLocal,
  mmss,
  num,
  raceDay,
  safeUrl,
  viewOnStravaHTML,
  yr,
  zonedISO,
} from './utils.js';
import { computeRunnerArchetype, computeRunnerBadges } from './badges.js';
import { renderArchetypePillHTML, renderBadgesSectionHTML, wireBadgesSection } from './render-badges.js';
import { openActivityShareModal, openYearRoutesModal } from './share-route-modal.js';

let activeCharts = {};

export function destroyProfileCharts() {
  Object.values(activeCharts).forEach((ch) => {
    try {
      ch.destroy();
    } catch {
      // ignore
    }
  });
  activeCharts = {};
}

function longestStreak(dates) {
  const days = [...new Set(dates)].sort().map((d) => Date.parse(`${d}T12:00:00Z`) / 864e5);
  let best = days.length ? 1 : 0;
  let cur = 1;
  let bestEnd = days[0];
  for (let i = 1; i < days.length; i++) {
    cur = Math.round(days[i] - days[i - 1]) === 1 ? cur + 1 : 1;
    if (cur > best) {
      best = cur;
      bestEnd = days[i];
    }
  }
  return {
    days: best,
    end: bestEnd != null ? new Date(bestEnd * 864e5).toISOString().slice(0, 10) : null,
  };
}

export function renderProfileView(root, ctx) {
  destroyProfileCharts();
  const {
    profile,
    log,
    races: rawRaces,
    photos: rawPhotos,
    challengeMember = null,
    clubName = 'SLUUP Run Club',
    units,
    isOwner,
    isDemoPreview,
    onOpenEditor,
  } = ctx;
  const isMetric = units === 'metric';
  const tz = profile.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const activities = (log?.activities || [])
    .map((a) => ({
      ...a,
      sport: a.sport || SPORT_OF(a.sport_type),
      sport_type_label: PRETTY_SPORT(a.sport_type || a.sport || 'Workout'),
      distance_m: a.distance_m ?? Math.round((a.distance_miles || 0) * 1609.344),
      distance_miles: a.distance_miles ?? +(Number(a.distance_m || 0) / 1609.344).toFixed(2),
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const prs = log?.prs || {};
  const athlete = log?.athlete || {};
  const badgeResult = computeRunnerBadges(activities, { profile, prs, challengeMember, units });
  const archetype = computeRunnerArchetype(activities, badgeResult, profile);

  const RACES = (rawRaces || [])
    .filter((r) => r && r.name && /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''))
    .map((r, i) => {
      const type = r.type || 'Road run';
      const mappedSport = SPORT_OF(type.replace(/\s+/g, ''));
      return {
        ...r,
        event: r.event || type,
        short: r.shortName || r.name,
        start: zonedISO(r.date, r.startTime, tz),
        startKnown: Boolean(r.startTime),
        tz,
        place: r.location || '',
        band: r.color || BAND_COLORS[i % BAND_COLORS.length],
        url: safeUrl(r.website),
        sport: mappedSport === 'workout' ? 'run' : mappedSport,
        course:
          r.distance || r.elevation || r.courseNote
            ? {
                type,
                distance: r.distance || '',
                elevLabel: r.elevationLabel || 'Elevation gain',
                elev: r.elevation || '',
                note: r.courseNote || '',
              }
            : null,
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start));

  const PHOTOS = (rawPhotos || []).filter((p) => p && p.dataUrl);
  const heroPhotoDoc = PHOTOS.find((p) => p.isHero);

  // Sport helpers with imperial / metric awareness
  const getBuckets = (sp) => (isMetric ? sp.bucketsMetric : sp.bucketsImperial);
  const getFastMin = (sp) => (isMetric ? sp.fastMinMetric : sp.fastMinImperial);
  const getUnitShort = (sp) =>
    sp.distKind === 'swim' ? (isMetric ? 'm' : 'yd') : sp.distKind === 'long' ? (isMetric ? 'km' : 'mi') : '';
  const getUnitWord = (sp) =>
    sp.distKind === 'swim'
      ? isMetric
        ? 'meters'
        : 'yards'
      : sp.distKind === 'long'
        ? isMetric
          ? 'kilometers'
          : 'miles'
        : 'hours';

  const distOf = (a, sp = SPORTS_META[a.sport] || SPORTS_META.workout) => {
    if (sp.distKind === 'swim') return isMetric ? a.distance_m || 0 : (a.distance_m || 0) * 1.09361;
    if (sp.distKind === 'long') return isMetric ? (a.distance_m || 0) / 1000 : a.distance_miles || 0;
    return 0;
  };
  const amountOf = (a) => {
    const sp = SPORTS_META[a.sport] || SPORTS_META.workout;
    return sp.distKind !== 'none' ? distOf(a, sp) : (a.moving_time || 0) / 3600;
  };
  const amountShort = (v, sp) => {
    if (sp.distKind === 'swim') return `${num(Math.round(v))} ${getUnitShort(sp)}`;
    if (sp.distKind === 'long') return `${v.toFixed(1)} ${getUnitShort(sp)}`;
    return `${v.toFixed(1)} h`;
  };
  const metricOf = (a) => {
    const sp = SPORTS_META[a.sport] || SPORTS_META.workout;
    const d = distOf(a, sp);
    const t = a.moving_time || 0;
    if (!t) return null;
    if (sp.metric === 'pace') return d > 0.08 ? t / d : null;
    if (sp.metric === 'swimpace') return d > 20 ? t / (d / 100) : null;
    if (sp.metric === 'speed') return d > 0.08 ? d / (t / 3600) : null;
    return t;
  };
  const lowerIsBetter = (sp) => sp.metric === 'pace' || sp.metric === 'swimpace';
  const fmtMetric = (v, sp) => {
    if (v == null) return '–';
    if (sp.metric === 'pace') return `${mmss(v)}/${getUnitShort(sp)}`;
    if (sp.metric === 'swimpace') return `${mmss(v)}/100${getUnitShort(sp)}`;
    if (sp.metric === 'speed') return `${v.toFixed(1)} ${isMetric ? 'km/h' : 'mph'}`;
    return hms(v);
  };
  const metricName = (sp) => ({ pace: 'Pace', swimpace: 'Pace', speed: 'Speed', time: 'Time' }[sp.metric]);
  const bucketOf = (a, sp) => {
    const v = sp.distKind !== 'none' ? distOf(a, sp) : a.moving_time || 0;
    return getBuckets(sp).findIndex(([lo, hi]) => v >= lo && v < hi);
  };

  // Determine available sport tabs
  const counts = Object.fromEntries(
    Object.keys(SPORTS_META).map((k) => [k, activities.filter((a) => a.sport === k).length])
  );
  const wanted = Array.isArray(profile.sports) && profile.sports.length ? profile.sports.filter((k) => SPORTS_META[k]) : null;
  let sportKeys = (wanted || Object.keys(SPORTS_META).sort((a, b) => counts[b] - counts[a])).filter(
    (k) => counts[k] > 0
  );
  if (!sportKeys.length) sportKeys = ['run'];

  let mode = sportKeys[0];
  let period = 'monthly';
  let reviewYear = null;
  let filtered = [];
  let curPage = 1;
  let sortKey = 'date';
  let sortDir = -1;
  const PAGE = 25;

  const SP = () => SPORTS_META[mode];
  const items = (k = mode) => activities.filter((a) => a.sport === k);
  const accent = () => SP().color;
  const accentA = (a) => hexA(accent(), a);
  const C = { ink: '#E7ECE8', ink2: '#A4B3AC', rule: 'rgba(231,236,232,.08)', ochre: '#D9A441', bib: '#E0443E' };

  // Render profile skeleton
  root.innerHTML = `
    <div class="hero">
      <div class="wrap">
        <div>
          <h1 id="hero-name">&nbsp;</h1>
          ${renderArchetypePillHTML(archetype)}
          <p class="lede" id="lede">&nbsp;</p>
          <dl class="tally">
            <div><dt id="t-count-lbl">runs</dt><dd id="t-count">—</dd></div>
            <div><dt id="t-miles-lbl">miles</dt><dd id="t-miles">—</dd></div>
            <div><dt id="t-extra-lbl">races</dt><dd id="t-extra">—</dd></div>
            <div><dt>years</dt><dd id="t-years">—</dd></div>
          </dl>
          <p class="latest" id="latest">&nbsp;</p>
          ${
            !activities.length && isOwner
              ? `<div style="margin-top:1.5rem;display:flex;gap:.65rem;flex-wrap:wrap">
                  <button type="button" class="btn btn-strava" id="hero-connect-btn">Connect Strava / Import Runs</button>
                </div>`
              : ''
          }
          ${
            isDemoPreview
              ? `<div style="margin-top:1.4rem;display:flex;gap:.65rem;flex-wrap:wrap">
                  <button type="button" class="btn btn-primary" id="demo-claim-btn">Create Your Own Page Like This</button>
                </div>`
              : ''
          }
        </div>
        <figure class="hero-figure">
          <img class="hero-photo" id="hero-photo" alt="">
          <div id="hero-bib"></div>
        </figure>
      </div>
    </div>

    <section id="season" hidden>
      <div class="wrap">
        <div class="sec-head">
          <h2 id="season-title">Coming up</h2>
          <p class="sec-note">Every race on the calendar, counting down to the start. Hover or tap a bib for course notes.</p>
        </div>
        <div class="season-line" id="season-line" aria-hidden="true"></div>
        <div class="bibs" id="bibs"></div>
      </div>
    </section>

    <section id="year" hidden>
      <div class="wrap">
        <div class="sec-head">
          <h2 id="yr-title">In review</h2>
          <div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-quiet" id="yr-routes-art-btn">Year of Routes Art</button>
            <select class="yr-select" id="yr-select" aria-label="Choose a year"></select>
          </div>
        </div>
        <p class="yr-lead" id="yr-lead">&nbsp;</p>
        <dl class="yr-stats">
          <div><dt id="yr-amount-lbl">miles</dt><dd id="yr-miles">—</dd></div>
          <div><dt id="yr-count-lbl">runs</dt><dd id="yr-count">—</dd></div>
          <div><dt>hours moving</dt><dd id="yr-hours">—</dd></div>
          <div id="yr-elev-box"><dt id="yr-elev-lbl">feet climbed</dt><dd id="yr-elev">—</dd></div>
          <div><dt id="yr-days-lbl">days out running</dt><dd id="yr-days">—</dd></div>
        </dl>
        <div class="yr-body">
          <div>
            <h3 id="yr-month-title">Distance by month</h3>
            <ol class="yr-months" id="yr-months"></ol>
          </div>
          <div>
            <h3>Highlights</h3>
            <ul class="yr-high" id="yr-high"></ul>
          </div>
        </div>
      </div>
    </section>

    <section id="numbers" ${activities.length ? '' : 'hidden'}>
      <div class="wrap">
        <div class="sec-head"><h2>Everything, added up</h2><p class="sec-note">Every activity in every sport, all together.</p></div>
        <div class="facts">
          <div class="fact"><div class="fact-num" id="f1">—</div><p id="f1-text">miles under your own power, every sport together</p></div>
          <div class="fact"><div class="fact-num" id="f2">—</div><p>climbs of Everest, measured in total elevation gain</p></div>
          <div class="fact"><div class="fact-num" id="f3">—</div><p>days spent actually moving, start to stop</p></div>
          <div class="fact"><div class="fact-num" id="f4">—</div><p id="f4-text">activities logged</p></div>
        </div>
      </div>
    </section>

    ${renderBadgesSectionHTML({ badges: badgeResult, archetype, profile, units })}

    <section id="records" ${activities.length ? '' : 'hidden'}>
      <div class="wrap">
        <div class="sec-head">
          <h2 id="records-title">Personal bests</h2>
          <p class="sec-note" id="records-note">Fastest stretch of each distance inside any run.</p>
        </div>
        <table class="results">
          <thead><tr><th scope="col" class="r-dist">Distance</th><th scope="col" class="r-time" id="records-col">Time</th><th scope="col" class="r-date">Date</th><th scope="col" class="r-name">Activity</th></tr></thead>
          <tbody id="records-body"></tbody>
        </table>
      </div>
    </section>

    <section id="photos" hidden>
      <div class="wrap">
        <div class="sec-head"><h2>On the course</h2></div>
        <div class="photos" id="photo-grid"></div>
      </div>
    </section>

    <section id="training" ${activities.length ? '' : 'hidden'}>
      <div class="wrap">
        <div class="sec-head">
          <h2>Training</h2>
          <div class="tabs" role="group" aria-label="Time range for volume chart">
            <button type="button" data-p="daily" aria-pressed="false">60 days</button>
            <button type="button" data-p="monthly" aria-pressed="true">12 months</button>
            <button type="button" data-p="yearly" aria-pressed="false">10 years</button>
          </div>
        </div>
        <div class="panels">
          <div class="panel">
            <div class="panel-top">
              <div><h3 id="vol-title">Volume</h3><p class="sub" id="vol-sub">Distance as bars, elevation gain as the line.</p></div>
              <div class="key"><span><i style="background:var(--accent)"></i><span id="vol-key">Miles</span></span><span id="vol-key-elev"><i style="background:var(--ochre);height:3px"></i>Elevation</span></div>
            </div>
            <div class="chart-box" style="height:300px"><canvas id="chart-progress"></canvas></div>
          </div>
          <div class="panel">
            <h3>Year against year</h3>
            <p class="sub" id="cum-sub">Running total through each year. This year is the bold line.</p>
            <div class="chart-box" style="height:320px"><canvas id="chart-cumulative"></canvas></div>
          </div>
          <div class="panel w7">
            <h3 id="pace-title">Pace over time</h3>
            <p class="sub" id="pace-sub">Every run, with a 25-run rolling average.</p>
            <div class="chart-box" style="height:280px"><canvas id="chart-pace"></canvas></div>
          </div>
          <div class="panel w5" id="hr-panel">
            <h3>Heart rate zones</h3>
            <p class="sub" id="hr-sub">Activities by average heart rate.</p>
            <div class="chart-box" style="height:280px"><canvas id="chart-hr"></canvas></div>
          </div>
          <div class="panel">
            <h3 id="dist-title">How far, how often</h3>
            <p class="sub" id="dist-sub">Number of activities at each distance.</p>
            <div class="chart-box" style="height:230px"><canvas id="chart-dist"></canvas></div>
          </div>
        </div>
      </div>
    </section>

    <section id="calendar" ${activities.length ? '' : 'hidden'}>
      <div class="wrap">
        <div class="sec-head">
          <h2>The last 52 weeks</h2>
          <p class="sec-note">Each square is a day. Brighter means farther. Hover a day to see what happened.</p>
        </div>
        <div class="cal">
          <div class="cal-inner">
            <div class="cal-months" id="cal-months"></div>
            <div class="cal-body">
              <div class="cal-days" id="cal-days"></div>
              <div class="cal-weeks" id="cal-weeks"></div>
            </div>
          </div>
        </div>
        <div class="cal-key">
          <span><span class="lbl" id="cal-key-main">Runs</span><i class="cell" data-t="main" data-l="1"></i><i class="cell" data-t="main" data-l="3"></i><i class="cell" data-t="main" data-l="5"></i></span>
          <span><i class="cell" data-t="other"></i>&nbsp;Other sports only</span>
          <span><i class="cell race"></i>&nbsp;Race day</span>
        </div>
      </div>
    </section>

    <section id="log" ${activities.length ? '' : 'hidden'}>
      <div class="wrap">
        <div class="sec-head"><h2 id="log-title">Every run</h2></div>
        <div class="filters">
          <input type="search" id="f-search" placeholder="Search by name" aria-label="Search activities by name">
          <select id="f-year" aria-label="Filter by year"></select>
          <select id="f-dist" aria-label="Filter by distance"></select>
        </div>
        <div class="log-wrap">
          <table class="log">
            <thead id="t-head"></thead>
            <tbody id="t-body"></tbody>
          </table>
        </div>
        <div class="pager" id="pager"></div>
      </div>
    </section>
  `;

  root.querySelector('#hero-connect-btn')?.addEventListener('click', () => onOpenEditor('strava'));
  root.querySelector('#demo-claim-btn')?.addEventListener('click', () => ctx.onOpenJoin?.());

  const tipEl = document.getElementById('tip');
  const showTip = (e, html) => {
    tipEl.innerHTML = html;
    tipEl.classList.add('show');
    moveTip(e);
  };
  const moveTip = (e) => {
    tipEl.style.left = `${Math.min(e.clientX + 14, window.innerWidth - tipEl.offsetWidth - 10)}px`;
    tipEl.style.top = `${Math.max(4, e.clientY - tipEl.offsetHeight - 12)}px`;
  };
  const hideTip = () => tipEl.classList.remove('show');

  // Wire sub-bar sport tabs
  const tabsEl = document.getElementById('sport-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = sportKeys
      .map((k) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode}">${SPORTS_META[k].label}</button>`)
      .join('');
    tabsEl.hidden = sportKeys.length < 2;
    tabsEl.querySelectorAll('button').forEach((b) => {
      b.onclick = () => setMode(b.dataset.mode);
    });
  }
  document.body.style.setProperty('--accent', accent());

  function countUp(el, to, dec = 0) {
    if (!el) return;
    if (reduceMotion) {
      el.textContent = num(to, dec);
      return;
    }
    const t0 = performance.now();
    const dur = 750;
    const tick = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      el.textContent = num(to * (1 - Math.pow(1 - p, 3)), dec);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderHero() {
    const sp = SP();
    const list = items();
    const name = profile.name || athlete.name || profile.handle;
    const city = profile.basedIn || athlete.city || '';
    const since =
      (mode === 'run' && profile.runningSince) ||
      (list.length ? Math.min(...list.map((r) => +yr(r.date))) : new Date().getFullYear());
    const total = list.reduce((t, a) => t + amountOf(a), 0);

    document.title = `${name} · ${sp.label}`;
    root.querySelector('#hero-name').textContent = name;
    root.querySelector('#lede').innerHTML =
      (city ? `<span>Based in ${esc(city)}.</span>` : '') +
      `<span>${sp.since} since ${since}.</span>` +
      (list.length
        ? `<span><strong>${num(list.length)} ${sp.nouns}${sp.nouns.includes(' and ') ? ',' : ' and'} ${num(Math.round(total))} ${getUnitWord(sp)}</strong> tracked so far.</span>`
        : `<span>No ${sp.nouns} synced yet.</span>`);

    root.querySelector('#t-count-lbl').textContent = sp.nouns;
    root.querySelector('#t-miles-lbl').textContent = getUnitWord(sp);
    const raceCount = list.filter((a) => a.is_race).length;
    const showRaces = mode === 'run' && raceCount > 0;
    root.querySelector('#t-extra-lbl').textContent = showRaces
      ? 'races'
      : `longest ${sp.noun}, ${getUnitShort(sp) || 'h'}`;
    countUp(root.querySelector('#t-count'), list.length);
    countUp(root.querySelector('#t-miles'), Math.round(total));
    countUp(
      root.querySelector('#t-extra'),
      showRaces ? raceCount : Math.round(Math.max(0, ...list.map(amountOf)))
    );
    countUp(root.querySelector('#t-years'), new Set(list.map((a) => yr(a.date))).size);

    const last = list[0];
    const latestEl = root.querySelector('#latest');
    if (last) {
      const days = Math.round(
        (new Date(`${isoLocal(new Date())}T00:00:00`) - new Date(`${last.date}T00:00:00`)) / 864e5
      );
      const ago = days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
      const stravaLink = viewOnStravaHTML(last.strava_url);
      latestEl.innerHTML = `Latest ${sp.noun}: <strong>${esc(last.name)}</strong>, ${amountShort(amountOf(last), sp)}, ${ago}${stravaLink} <button type="button" class="btn btn-sm btn-quiet" id="latest-route-share-btn" style="margin-left:.45rem;vertical-align:middle">Share Sticker</button>`;
      latestEl.querySelector('#latest-route-share-btn').onclick = () =>
        openActivityShareModal({ activity: last, profile, units, clubName });
      latestEl.hidden = false;
    } else {
      latestEl.hidden = true;
    }

    const photo = root.querySelector('#hero-photo');
    const sportPhoto = PHOTOS.find((p) => p.sport === mode);
    photo.referrerPolicy = 'no-referrer';
    photo.onerror = () => {
      photo.onerror = null;
      photo.src = initialsImage(name);
    };
    photo.src =
      profile.heroPhotoUrl ||
      heroPhotoDoc?.dataUrl ||
      sportPhoto?.dataUrl ||
      PHOTOS[0]?.dataUrl ||
      safeUrl(profile.stravaAvatarUrl) ||
      initialsImage(name);
    photo.alt = `${name}, ${sp.label.toLowerCase()}`;
  }

  function raceResult(r) {
    const day = raceDay(r);
    const cands = items(r.sport).filter((x) => x.date === day);
    if (!cands.length) return null;
    return cands.sort((a, b) => b.is_race - a.is_race || distOf(b) - distOf(a))[0];
  }

  function bibHTML(r, opts = {}) {
    const start = new Date(r.start);
    const now = new Date();
    const ms = start - now;
    const dateTxt = new Date(`${raceDay(r)}T12:00:00`).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: start.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
    const timeTxt = r.startKnown
      ? `, ${start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: r.tz })}`
      : '';
    let numTxt;
    let unit;
    let clock = '';
    if (ms > 0) {
      const days = Math.floor(ms / 864e5);
      numTxt = days;
      unit = days === 1 ? 'day to go' : 'days to go';
      if (opts.live) clock = `<span data-clock="${r.start}">${clockText(ms)}</span>`;
    } else if (now - start < 864e5) {
      numTxt = 'GO';
      unit = "It's race day";
    } else {
      const res = raceResult(r);
      numTxt = '✓';
      unit = 'Finished';
      if (res) {
        clock = `${esc(hms(res.elapsed_time || res.moving_time))}${viewOnStravaHTML(res.strava_url)}`;
      }
    }
    const c = r.course;
    const back = c
      ? `<div class="bib-course" aria-hidden="true">
          <div class="bc-type">${esc(c.type)}</div>
          ${c.distance ? `<div class="bc-stat"><span class="bc-lbl">Distance</span><span class="bc-val">${esc(c.distance)}</span></div>` : ''}
          ${c.elev ? `<div class="bc-stat"><span class="bc-lbl">${esc(c.elevLabel)}</span><span class="bc-val">${esc(c.elev)}</span></div>` : ''}
          ${c.note ? `<p class="bc-note">${esc(c.note)}</p>` : ''}
        </div>`
      : '';
    return `<article class="bib${c ? ' has-course' : ''}" style="--band:${esc(r.band)}" ${c ? 'tabindex="0"' : ''}>
      <div class="bib-band">${esc(r.name)}</div>
      <div class="bib-num">${numTxt}</div>
      <div class="bib-unit">${unit}</div>
      <div class="bib-clock">${clock}</div>
      <div class="bib-meta"><b>${esc(r.event)}, ${dateTxt}${timeTxt}</b>${esc(r.place)}${r.url ? ` <a href="${esc(r.url)}" target="_blank" rel="noopener">Race site</a>` : ''}${c ? '<span class="bib-hint">Tap for course details</span>' : ''}</div>
      ${back}
    </article>`;
  }

  function renderSeason() {
    const now = new Date();
    const sec = root.querySelector('#season');
    const recent = RACES.filter((r) => new Date(r.start) > new Date(now - 45 * 864e5));
    if (!recent.length) {
      sec.hidden = true;
      root.querySelector('#hero-bib').innerHTML = '';
      return;
    }
    sec.hidden = false;
    const years = [...new Set(recent.map((r) => r.start.slice(0, 4)))];
    root.querySelector('#season-title').textContent = years.length === 1 ? `The ${years[0]} season` : 'Coming up';
    root.querySelector('#bibs').innerHTML = recent.map((r) => bibHTML(r, { live: true })).join('');
    const next = RACES.find((r) => new Date(r.start) > now);
    root.querySelector('#hero-bib').innerHTML = next ? bibHTML(next, { live: false }) : '';

    const first = new Date(Math.min(now, new Date(recent[0].start)));
    const last = new Date(recent[recent.length - 1].start);
    const t0 = new Date(first.getFullYear(), first.getMonth(), 1);
    const t1 = new Date(last.getFullYear(), last.getMonth() + 1, 1);
    const pos = (d) => Math.min(100, Math.max(0, ((d - t0) / Math.max(1, t1 - t0)) * 100));
    const months = (t1.getFullYear() - t0.getFullYear()) * 12 + t1.getMonth() - t0.getMonth();
    const step = months > 15 ? 2 : 1;
    let html = '<div class="season-track"></div>';
    for (let i = 1; i < months; i += step) {
      const m = new Date(t0.getFullYear(), t0.getMonth() + i, 1);
      html += `<div class="season-month" style="left:${pos(m)}%">${MONTHS[m.getMonth()]}${m.getMonth() === 0 ? ' ' + String(m.getFullYear()).slice(2) : ''}</div>`;
    }
    let lastLow = -100;
    html += recent
      .map((r) => {
        const x = pos(new Date(r.start));
        const raise = x - lastLow < 9;
        if (!raise) lastLow = x;
        return `<div class="season-flag" style="left:${x}%;--band:${esc(r.band)};--pole:${raise ? 34 : 12}px"><span>${esc(r.short)}</span><i></i><b></b></div>`;
      })
      .join('');
    if (now >= t0 && now <= t1) html += `<div class="season-today" style="left:${pos(now)}%"><em>Today</em></div>`;
    root.querySelector('#season-line').innerHTML = html;
  }

  function setupYear() {
    const sel = root.querySelector('#yr-select');
    const years = [...new Set(activities.map((r) => yr(r.date)))].sort().reverse();
    const thisYear = String(new Date().getFullYear());
    reviewYear = years.includes(thisYear) ? thisYear : years[0] || null;
    root.querySelector('#year').hidden = !years.length;
    if (!years.length) return;
    sel.innerHTML = years.map((y) => `<option${y === reviewYear ? ' selected' : ''}>${y}</option>`).join('');
    sel.onchange = () => {
      reviewYear = sel.value;
      renderYear();
    };
    renderYear();
  }

  function renderYear() {
    if (!reviewYear) return;
    const sp = SP();
    const Y = reviewYear;
    const now = new Date();
    const current = Y === String(now.getFullYear());
    const list = items().filter((r) => r.date.startsWith(Y));
    const sum = (arr, f) => arr.reduce((t, r) => t + (f(r) || 0), 0);
    const amount = sum(list, amountOf);
    const unitWord = getUnitWord(sp);

    root.querySelector('#yr-title').textContent = current ? `${Y} so far` : `${Y} in review`;
    root.querySelector('#yr-amount-lbl').textContent = unitWord;
    root.querySelector('#yr-count-lbl').textContent = sp.nouns;
    root.querySelector('#yr-days-lbl').textContent = sp.days;
    root.querySelector('#yr-elev-lbl').textContent = `${elevUnitWord(units)} climbed`;
    root.querySelector('#yr-month-title').textContent = `${unitWord[0].toUpperCase() + unitWord.slice(1)} by month`;
    root.querySelector('#yr-elev-box').hidden = !sp.elev;

    const prevY = String(+Y - 1);
    const cut = isoLocal(now).slice(4);
    const prev = items().filter((r) => r.date.startsWith(prevY) && (!current || r.date.slice(4) <= cut));
    const prevAmount = sum(prev, amountOf);
    let cmp = '';
    if (prevAmount > 0 && list.length) {
      const pct = Math.round((amount / prevAmount - 1) * 100);
      const when = current ? `at this point in ${prevY}` : `in ${prevY}`;
      cmp =
        pct === 0
          ? ` About the same as ${when}.`
          : pct > 0
            ? ` That's <span class="up">${pct}% more</span> than ${when}.`
            : ` That's ${-pct}% less than ${when}.`;
    }
    root.querySelector('#yr-lead').innerHTML = list.length
      ? `<strong>${num(Math.round(amount))} ${unitWord} in ${num(list.length)} ${sp.nouns}</strong>${current ? ' so far this year' : ''}.${cmp}`
      : `No ${sp.nouns} logged in ${Y}.`;

    countUp(root.querySelector('#yr-miles'), Math.round(amount));
    countUp(root.querySelector('#yr-count'), list.length);
    countUp(root.querySelector('#yr-hours'), Math.round(sum(list, (r) => r.moving_time) / 3600));
    countUp(root.querySelector('#yr-elev'), Math.round(sum(list, (r) => elevOf(r, units))));
    countUp(root.querySelector('#yr-days'), new Set(list.map((r) => r.date)).size);

    const byMonth = MONTHS.map((_, i) => sum(list.filter((r) => +r.date.slice(5, 7) === i + 1), amountOf));
    const max = Math.max(...byMonth, 1);
    const bestI = byMonth.indexOf(Math.max(...byMonth));
    const lastMonth = current ? now.getMonth() : 11;
    root.querySelector('#yr-months').innerHTML = byMonth
      .map((m, i) => {
        const future = i > lastMonth;
        const best = !future && i === bestI && m > 0;
        const label = future
          ? ''
          : m >= 100 || sp.distKind === 'swim'
            ? num(Math.round(m))
            : m.toFixed(m < 10 && m > 0 && sp.distKind === 'none' ? 1 : 0);
        return `<li class="yr-month${best ? ' best' : ''}${future ? ' future' : ''}">
          <span class="v" aria-hidden="true">${label}</span>
          <span class="bar" style="height:${future ? 0 : Math.max(1, (m / max) * 170)}px" aria-hidden="true"></span>
          <span class="m" aria-hidden="true">${MONTHS[i]}</span></li>`;
      })
      .join('');

    const li = (k, v) => `<li><span class="k">${k}</span><span class="val">${v}</span></li>`;
    const link = (r) => `${esc(r.name)}${viewOnStravaHTML(r.strava_url)}`;
    const rows = [];
    if (list.length) {
      if (byMonth[bestI] > 0) {
        rows.push(
          li(
            'Biggest month',
            `${new Date(+Y, bestI, 1).toLocaleDateString('en-US', { month: 'long' })}<span class="sub">${num(byMonth[bestI], sp.distKind === 'swim' ? 0 : 1)} ${unitWord}</span>`
          )
        );
      }
      const longest = list.reduce((a, b) => (amountOf(b) > amountOf(a) ? b : a));
      rows.push(
        li(
          `Longest ${sp.noun}`,
          `${link(longest)}<span class="sub">${amountShort(amountOf(longest), sp)} on ${fmtDate(longest.date, { month: 'short', day: 'numeric' })}</span>`
        )
      );
      if (sp.metric !== 'time') {
        const fastMin = getFastMin(sp);
        const ok = list.filter((r) => metricOf(r) != null && distOf(r, sp) >= fastMin);
        if (ok.length) {
          const f = ok.reduce((a, b) =>
            (lowerIsBetter(sp) ? metricOf(b) < metricOf(a) : metricOf(b) > metricOf(a)) ? b : a
          );
          rows.push(
            li(
              `Fastest ${sp.noun}${fastMin ? `, ${num(fastMin)} ${getUnitShort(sp)}+` : ''}`,
              `${link(f)}<span class="sub">${fmtMetric(metricOf(f), sp)} over ${amountShort(distOf(f, sp), sp)}</span>`
            )
          );
        }
      }
      const st = longestStreak(list.map((r) => r.date));
      if (st.days > 1) {
        rows.push(
          li(
            'Longest streak',
            `${st.days} days in a row<span class="sub">ending ${fmtDate(st.end, { month: 'short', day: 'numeric' })}</span>`
          )
        );
      }
      if (mode === 'run') {
        const labels = { '5k': '5K', '10k': '10K', half_marathon: 'Half', marathon: 'Marathon' };
        const yrPrs = Object.entries(prs).filter(([, p]) => p.date && p.date.startsWith(Y));
        if (yrPrs.length) {
          rows.push(
            li(
              'Personal bests set',
              `<span class="yr-prs">${yrPrs
                .map(([k, p]) => `<span>${labels[k] || esc(k)}<b>${esc(p.time)}</b>${viewOnStravaHTML(p.strava_url)}</span>`)
                .join('')}</span>`
            )
          );
        }
      }
      const yrRaces = list.filter((r) => r.is_race);
      if (yrRaces.length) {
        rows.push(
          li(
            yrRaces.length === 1 ? 'Race' : `${yrRaces.length} races`,
            yrRaces
              .map(
                (r) =>
                  `${link(r)}<span class="sub">${amountShort(amountOf(r), sp)}, ${fmtDate(r.date, { month: 'short', day: 'numeric' })}</span>`
              )
              .join('')
          )
        );
      }
    }
    root.querySelector('#yr-high').innerHTML =
      rows.join('') || li('Nothing yet', `First ${sp.noun} of ${Y} will show up here.`);
  }

  function renderFacts() {
    if (!activities.length) return;
    const totalDist = activities.reduce(
      (s, a) => s + (isMetric ? (a.distance_m || 0) / 1000 : a.distance_miles || 0),
      0
    );
    const elevFt = activities.reduce((s, a) => s + (a.elevation_gain_ft || 0), 0);
    const secs = activities.reduce((s, a) => s + (a.moving_time || 0), 0);
    root.querySelector('#f1').textContent = num(Math.round(totalDist));
    root.querySelector('#f1-text').textContent = `${isMetric ? 'kilometers' : 'miles'} under your own power, every sport together`;
    root.querySelector('#f2').textContent = num(elevFt / 29032, elevFt / 29032 < 10 ? 1 : 0);
    root.querySelector('#f3').textContent = (secs / 86400).toFixed(1);
    root.querySelector('#f4').textContent = num(activities.length);
    const n = new Set(activities.map((a) => a.sport_type)).size;
    root.querySelector('#f4-text').textContent = `activities logged across ${n} ${n === 1 ? 'sport' : 'sports'}`;
  }

  function renderRecords() {
    const sp = SP();
    const body = root.querySelector('#records-body');
    const link = (r) => `${esc(r.name)}${viewOnStravaHTML(r.strava_url)}`;
    if (mode === 'run' && Object.keys(prs).length) {
      root.querySelector('#records-title').textContent = 'Personal bests';
      root.querySelector('#records-note').textContent = 'Fastest stretch of each distance inside any run.';
      root.querySelector('#records-col').textContent = 'Time';
      const labels = { '5k': '5K', '10k': '10K', half_marathon: 'Half marathon', marathon: 'Marathon' };
      body.innerHTML = ['5k', '10k', 'half_marathon', 'marathon']
        .filter((k) => prs[k])
        .map((k) => {
          const pr = prs[k];
          const name = `${esc(pr.name)}${viewOnStravaHTML(pr.strava_url)}`;
          return `<tr><td class="r-dist">${labels[k]}</td><td class="r-time">${esc(pr.time)}</td><td class="r-date">${fmtDate(pr.date)}</td><td class="r-name">${name}</td></tr>`;
        })
        .join('');
      return;
    }
    const list = items();
    if (sp.metric === 'time') {
      root.querySelector('#records-title').textContent = `Longest ${sp.nouns}`;
      root.querySelector('#records-note').textContent = 'By time spent moving.';
      root.querySelector('#records-col').textContent = 'Time';
      body.innerHTML = [...list]
        .sort((a, b) => b.moving_time - a.moving_time)
        .slice(0, 5)
        .map(
          (a, i) =>
            `<tr><td class="r-dist">${['First', 'Second', 'Third', 'Fourth', 'Fifth'][i]}</td><td class="r-time">${hms(a.moving_time)}</td><td class="r-date">${fmtDate(a.date)}</td><td class="r-name">${link(a)}, ${esc(a.sport_type_label)}</td></tr>`
        )
        .join('');
      return;
    }
    root.querySelector('#records-title').textContent = `Fastest ${sp.nouns}`;
    root.querySelector('#records-note').textContent = `Best average ${metricName(sp).toLowerCase()} in each distance range.`;
    root.querySelector('#records-col').textContent = metricName(sp);
    body.innerHTML = getBuckets(sp)
      .map(([, , label], bi) => {
        const arr = list.filter((a) => bucketOf(a, sp) === bi && metricOf(a) != null);
        if (!arr.length) return '';
        const b = arr.reduce((x, y) =>
          (lowerIsBetter(sp) ? metricOf(y) < metricOf(x) : metricOf(y) > metricOf(x)) ? y : x
        );
        return `<tr><td class="r-dist">${label}</td><td class="r-time">${fmtMetric(metricOf(b), sp)}</td><td class="r-date">${fmtDate(b.date)}</td><td class="r-name">${link(b)}, ${amountShort(distOf(b, sp), sp)}</td></tr>`;
      })
      .join('');
  }

  let lbIdx = 0;
  const photoList = () => PHOTOS.filter((p) => !p.sport || p.sport === mode);
  function renderPhotos() {
    const list = photoList();
    root.querySelector('#photos').hidden = !list.length;
    root.querySelector('#photo-grid').innerHTML = list
      .map(
        (p, i) => `
      <button type="button" class="photo" data-i="${i}" aria-label="Open photo: ${esc(p.caption || '')}">
        <figure><img src="${esc(p.dataUrl)}" alt="${esc(p.caption || '')}" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>
      </button>`
      )
      .join('');
    root.querySelectorAll('.photo').forEach((b) => {
      b.onclick = () => openLightbox(+b.dataset.i);
    });
  }
  function showLb() {
    const p = photoList()[lbIdx];
    if (!p) return;
    const img = document.getElementById('lightbox-img');
    img.src = p.dataUrl;
    img.alt = p.caption || '';
    document.getElementById('lightbox-caption').textContent = p.caption || '';
  }
  function openLightbox(i) {
    lbIdx = i;
    showLb();
    document.getElementById('lightbox').classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox() {
    document.getElementById('lightbox').classList.remove('open');
    document.body.style.overflow = '';
  }
  function stepLightbox(d) {
    const n = photoList().length;
    if (!n) return;
    lbIdx = (lbIdx + d + n) % n;
    showLb();
  }
  document.getElementById('lightbox-close').onclick = closeLightbox;
  document.getElementById('lightbox-prev').onclick = () => stepLightbox(-1);
  document.getElementById('lightbox-next').onclick = () => stepLightbox(1);
  document.getElementById('lightbox').onclick = (e) => {
    if (e.target.id === 'lightbox') closeLightbox();
  };

  // Charts
  Chart.defaults.font.family = "'Libre Franklin', Arial, sans-serif";
  Chart.defaults.font.size = 11;
  Chart.defaults.color = C.ink2;
  Chart.defaults.animation = reduceMotion ? false : Chart.defaults.animation;
  Object.assign(Chart.defaults.plugins.tooltip, {
    backgroundColor: '#22332C',
    borderColor: '#34463F',
    borderWidth: 1,
    titleColor: C.ink2,
    bodyColor: C.ink,
    padding: 10,
    cornerRadius: 4,
    displayColors: false,
  });

  const axisX = (extra) => ({ grid: { display: false }, border: { color: C.ink }, ticks: { maxRotation: 0, autoSkipPadding: 12 }, ...extra });
  const axisY = (extra) => ({ grid: { color: C.rule }, border: { display: false }, ...extra });

  function buildPeriod(list, val) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (period === 'daily') {
      const map = {};
      list.forEach((r) => (map[r.date] = (map[r.date] || 0) + val(r)));
      return Array.from({ length: 60 }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (59 - i));
        return {
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          v: map[isoLocal(d)] || 0,
        };
      });
    }
    if (period === 'monthly') {
      return Array.from({ length: 12 }, (_, i) => {
        const d = new Date(today.getFullYear(), today.getMonth() - (11 - i), 1);
        const k = isoLocal(d).slice(0, 7);
        return {
          label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
          v: list.filter((r) => r.date.startsWith(k)).reduce((s, r) => s + val(r), 0),
        };
      });
    }
    const cy = today.getFullYear();
    return Array.from({ length: 10 }, (_, i) => {
      const y = String(cy - 9 + i);
      return { label: y, v: list.filter((r) => r.date.startsWith(y)).reduce((s, r) => s + val(r), 0) };
    });
  }

  function updateProgressChart() {
    if (!activities.length) return;
    const sp = SP();
    const U = getUnitWord(sp);
    const Ucap = U[0].toUpperCase() + U.slice(1);
    const mi = buildPeriod(items(), amountOf);
    const el = buildPeriod(items(), (r) => elevOf(r, units));
    root.querySelector('#vol-title').textContent = {
      daily: `${Ucap} per day, last 60 days`,
      monthly: `${Ucap} per month, last 12 months`,
      yearly: `${Ucap} per year, last 10 years`,
    }[period];
    root.querySelector('#vol-sub').textContent = sp.elev
      ? `${Ucap} as bars, elevation gain as the line.`
      : `${Ucap} per period.`;
    root.querySelector('#vol-key').textContent = Ucap;
    root.querySelector('#vol-key-elev').hidden = !sp.elev;

    const datasets = [
      {
        label: Ucap,
        data: mi.map((d) => +d.v.toFixed(1)),
        backgroundColor: accentA(0.8),
        hoverBackgroundColor: accent(),
        borderRadius: 2,
        yAxisID: 'y',
        order: 2,
      },
    ];
    if (sp.elev) {
      datasets.push({
        label: 'Elevation',
        type: 'line',
        data: el.map((d) => Math.round(d.v)),
        borderColor: C.ochre,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.3,
        yAxisID: 'y2',
        order: 1,
      });
    }
    const data = { labels: mi.map((d) => d.label), datasets };
    const opts = {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) =>
              c.dataset.label === 'Elevation'
                ? `${num(c.parsed.y)} ${elevUnitShort(units)} climbed`
                : `${num(c.parsed.y, sp.distKind === 'swim' ? 0 : 1)} ${U}`,
          },
        },
      },
      scales: {
        x: axisX(),
        y: axisY({ title: { display: true, text: U } }),
        y2: {
          display: sp.elev,
          position: 'right',
          grid: { display: false },
          border: { display: false },
          title: { display: true, text: elevUnitWord(units) },
          ticks: { callback: (v) => (v >= 1000 ? `${v / 1000}k` : v) },
        },
      },
    };
    if (activeCharts.progress) {
      activeCharts.progress.data = data;
      activeCharts.progress.options = opts;
      activeCharts.progress.update();
      return;
    }
    activeCharts.progress = new Chart(root.querySelector('#chart-progress'), { type: 'bar', data, options: opts });
  }

  function updateCumulativeChart() {
    if (!activities.length) return;
    const sp = SP();
    const U = getUnitWord(sp);
    root.querySelector('#cum-sub').textContent = `Running total of ${U} through each year. This year is the bold line.`;
    const byYear = {};
    items().forEach((r) => {
      const y = yr(r.date);
      const d = getDoy(r.date);
      (byYear[y] ||= {})[d] = (byYear[y][d] || 0) + amountOf(r);
    });
    const cy = String(new Date().getFullYear());
    const cd = getDoy(isoLocal(new Date()));
    const datasets = Object.keys(byYear)
      .sort()
      .map((y) => {
        const cur = y === cy;
        const age = +cy - +y;
        const max = cur ? cd : 366;
        let sum = 0;
        const data = [];
        for (let d = 1; d <= max; d++) {
          sum += byYear[y][d] || 0;
          data.push({ x: d, y: +sum.toFixed(1) });
        }
        return {
          label: y,
          data,
          pointRadius: 0,
          tension: 0.15,
          borderWidth: cur ? 3 : age === 1 ? 1.75 : 1,
          borderColor: cur ? accent() : age === 1 ? accentA(0.45) : 'rgba(231,236,232,.13)',
        };
      });
    if (activeCharts.cum) {
      activeCharts.cum.data.datasets = datasets;
      activeCharts.cum.options.scales.y.title.text = U;
      activeCharts.cum.update();
      return;
    }
    const endLabels = {
      id: 'endLabels',
      afterDatasetsDraw(ch) {
        const { ctx: c2d } = ch;
        c2d.save();
        c2d.font = "600 11px 'Libre Franklin', Arial";
        c2d.textBaseline = 'middle';
        ch.data.datasets.forEach((ds, i) => {
          const age = +cy - +ds.label;
          if (age > 3) return;
          const meta = ch.getDatasetMeta(i);
          const pt = meta.data[meta.data.length - 1];
          if (!pt) return;
          c2d.fillStyle = age === 0 ? accent() : C.ink2;
          c2d.fillText(ds.label, pt.x + 6, pt.y);
        });
        c2d.restore();
      },
    };
    const MD = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
    activeCharts.cum = new Chart(root.querySelector('#chart-cumulative'), {
      type: 'line',
      data: { datasets },
      plugins: [endLabels],
      options: {
        maintainAspectRatio: false,
        parsing: false,
        layout: { padding: { right: 40 } },
        interaction: { mode: 'nearest', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (i) =>
                new Date(2025, 0, i[0].parsed.x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
              label: (c) => `${c.dataset.label}: ${num(Math.round(c.parsed.y))} ${getUnitWord(SP())}`,
            },
          },
        },
        scales: {
          x: axisX({
            type: 'linear',
            min: 1,
            max: 366,
            afterBuildTicks: (s) => {
              s.ticks = MD.map((v) => ({ value: v }));
            },
            ticks: { callback: (v) => MONTHS[MD.indexOf(v)] || '' },
          }),
          y: axisY({ title: { display: true, text: U } }),
        },
      },
    });
  }

  function updatePaceChart() {
    if (!activities.length) return;
    const sp = SP();
    const lower = lowerIsBetter(sp);
    root.querySelector('#pace-title').textContent = `${metricName(sp)} over time`;
    root.querySelector('#pace-sub').textContent =
      sp.metric === 'time'
        ? `How long each ${sp.noun} lasted, with a 25-${sp.noun} average.`
        : `Every ${sp.noun}, with a 25-${sp.noun} average.${lower ? ' Faster is higher.' : ''}`;

    const list = items()
      .filter((r) => metricOf(r) != null)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const dots = list.map((r) => ({
      x: new Date(`${r.date}T00:00:00`).getTime(),
      y: metricOf(r),
      name: r.name,
      amt: amountShort(amountOf(r), sp),
    }));
    const W = 25;
    const avg = dots.map((d, i) => {
      const s = dots.slice(Math.max(0, i - W + 1), i + 1);
      return { x: d.x, y: s.reduce((a, b) => a + b.y, 0) / s.length };
    });
    const datasets = [
      {
        label: 'Activity',
        data: dots,
        type: 'scatter',
        pointBackgroundColor: accentA(0.28),
        pointBorderWidth: 0,
        pointRadius: 2.5,
        pointHoverRadius: 5,
      },
      {
        label: 'Average',
        data: avg,
        type: 'line',
        borderColor: accent(),
        borderWidth: 2.5,
        pointRadius: 0,
        tension: 0.3,
      },
    ];
    const yTitle = {
      pace: `min per ${getUnitShort(sp)}`,
      swimpace: `min per 100 ${getUnitShort(sp)}`,
      speed: isMetric ? 'km/h' : 'mph',
      time: 'time',
    }[sp.metric];
    const y = axisY({
      reverse: lower,
      ticks: { callback: (v) => (sp.metric === 'speed' ? `${v}` : sp.metric === 'time' ? hms(v) : mmss(v)) },
      title: { display: true, text: yTitle },
    });
    if (activeCharts.pace) {
      activeCharts.pace.data.datasets = datasets;
      activeCharts.pace.options.scales.y = y;
      activeCharts.pace.update();
      return;
    }
    activeCharts.pace = new Chart(root.querySelector('#chart-pace'), {
      type: 'scatter',
      data: { datasets },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            filter: (i) => i.datasetIndex === 0,
            callbacks: {
              title: (i) => i[0].raw.name,
              label: (i) =>
                `${fmtMetric(i.raw.y, SP())}, ${i.raw.amt}, ${new Date(i.raw.x).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}`,
            },
          },
        },
        scales: {
          x: axisX({ type: 'linear', ticks: { callback: (v) => new Date(v).getFullYear(), maxTicksLimit: 8 } }),
          y,
        },
      },
    });
  }

  function updateHRChart() {
    if (!activities.length) return;
    const sp = SP();
    const list = items().filter((r) => r.average_heartrate > 0);
    const panel = root.querySelector('#hr-panel');
    panel.hidden = !list.length || profile.showHeartRate === false;
    if (panel.hidden) return;

    const maxHr = Math.min(230, Math.max(120, Number(profile.maxHr) || 190));
    const z1 = Math.round(maxHr * 0.68);
    const z2 = Math.round(maxHr * 0.76);
    const z3 = Math.round(maxHr * 0.84);
    const z4 = Math.round(maxHr * 0.92);
    const z = [0, 0, 0, 0, 0];
    list.forEach((r) => {
      const h = r.average_heartrate;
      z[h < z1 ? 0 : h < z2 ? 1 : h < z3 ? 2 : h < z4 ? 3 : 4]++;
    });
    root.querySelector('#hr-sub').textContent = `${sp.nouns[0].toUpperCase() + sp.nouns.slice(1)} by average heart rate (max HR ${maxHr} bpm).`;
    const data = {
      labels: [
        `Z1 Recovery (<${z1})`,
        `Z2 Aerobic (${z1}–${z2})`,
        `Z3 Tempo (${z2}–${z3})`,
        `Z4 Threshold (${z3}–${z4})`,
        `Z5 Max (${z4}+)`,
      ],
      datasets: [{ data: z, backgroundColor: ['#A7C6E3', '#64A3DA', '#72B572', '#D9A441', '#E0443E'], borderRadius: 2 }],
    };
    if (activeCharts.hr) {
      activeCharts.hr.data = data;
      activeCharts.hr.update();
      return;
    }
    activeCharts.hr = new Chart(root.querySelector('#chart-hr'), {
      type: 'bar',
      data,
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => {
                const t = c.dataset.data.reduce((a, b) => a + b, 0) || 1;
                return `${num(c.parsed.x)} ${SP().nouns}, ${Math.round((c.parsed.x / t) * 100)}%`;
              },
            },
          },
        },
        scales: {
          x: axisY({ ticks: { precision: 0 } }),
          y: { grid: { display: false }, border: { color: C.ink }, ticks: { color: C.ink } },
        },
      },
    });
  }

  function updateDistChart() {
    if (!activities.length) return;
    const sp = SP();
    const buckets = getBuckets(sp);
    root.querySelector('#dist-title').textContent = sp.distKind !== 'none' ? 'How far, how often' : 'How long, how often';
    root.querySelector('#dist-sub').textContent = `Number of ${sp.nouns} in each ${sp.distKind !== 'none' ? 'distance' : 'duration'} range.`;
    const countsArr = buckets.map((_, bi) => items().filter((a) => bucketOf(a, sp) === bi).length);
    const data = {
      labels: buckets.map((b) => b[2]),
      datasets: [{ data: countsArr, backgroundColor: accentA(0.8), hoverBackgroundColor: accent(), borderRadius: 2 }],
    };
    if (activeCharts.dist) {
      activeCharts.dist.data = data;
      activeCharts.dist.update();
      return;
    }
    activeCharts.dist = new Chart(root.querySelector('#chart-dist'), {
      type: 'bar',
      data,
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${num(c.parsed.y)} ${SP().nouns}` } },
        },
        scales: { x: axisX({ ticks: { color: C.ink } }), y: axisY({ ticks: { precision: 0 } }) },
      },
    });
  }

  function renderCalendar() {
    if (!activities.length) return;
    const sp = SP();
    const map = {};
    activities.forEach((a) => {
      const d = (map[a.date] ||= { amt: 0, other: false, race: false, lines: [] });
      if (a.sport === mode) {
        d.amt += amountOf(a);
        if (a.is_race) d.race = true;
      } else {
        d.other = true;
      }
      d.lines.push(`${esc(a.name)} <span class="t-date">${amountShort(amountOf(a), SPORTS_META[a.sport] || sp)}</span>`);
    });
    const vals = Object.values(map).map((d) => d.amt).filter(Boolean).sort((a, b) => a - b);
    const top = vals.length ? vals[Math.floor(vals.length * 0.9)] || vals[vals.length - 1] : 1;
    const lv = (m) => (m <= 0 ? 0 : m < top * 0.25 ? 1 : m < top * 0.5 ? 2 : m < top * 0.75 ? 3 : m < top ? 4 : 5);
    root.querySelector('#cal-key-main').textContent = sp.label;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - 364);
    start.setDate(start.getDate() - start.getDay());

    root.querySelector('#cal-days').innerHTML = ['', 'Mon', '', 'Wed', '', 'Fri', ''].map((d) => `<div>${d}</div>`).join('');
    const monthsEl = root.querySelector('#cal-months');
    const weeksEl = root.querySelector('#cal-weeks');
    monthsEl.innerHTML = '';
    weeksEl.innerHTML = '';

    let lastM = -1;
    let lastCol = 0;
    let w = 0;
    for (let cur = new Date(start); cur <= today; cur.setDate(cur.getDate() + 7), w++) {
      const week = [];
      for (let i = 0; i < 7; i++) {
        const c = new Date(cur);
        c.setDate(c.getDate() + i);
        week.push(c <= today ? isoLocal(c) : null);
      }
      const m = new Date(`${week.find(Boolean)}T00:00:00`).getMonth();
      if (m !== lastM) {
        monthsEl.insertAdjacentHTML(
          'beforeend',
          `<div style="width:${(w - lastCol) * 15}px;flex-shrink:0"></div><div class="cal-month" style="width:0;overflow:visible;white-space:nowrap">${MONTHS[m]}</div>`
        );
        lastM = m;
        lastCol = w;
      }
      const col = document.createElement('div');
      col.className = 'cal-week';
      week.forEach((iso) => {
        const c = document.createElement('div');
        c.className = 'cell';
        if (!iso) {
          c.style.visibility = 'hidden';
          col.appendChild(c);
          return;
        }
        const d = map[iso];
        if (d) {
          c.classList.add('on');
          if (d.race) c.classList.add('race');
          if (d.amt > 0) {
            c.dataset.t = 'main';
            c.dataset.l = lv(d.amt);
          } else {
            c.dataset.t = 'other';
          }
          const html = `<span class="t-date">${fmtDate(iso, { weekday: 'short', month: 'short', day: 'numeric' })}</span><br>${d.lines.slice(0, 3).join('<br>')}${d.lines.length > 3 ? `<br>and ${d.lines.length - 3} more` : ''}`;
          c.addEventListener('mouseenter', (e) => showTip(e, html));
          c.addEventListener('mousemove', moveTip);
          c.addEventListener('mouseleave', hideTip);
        }
        col.appendChild(c);
      });
      weeksEl.appendChild(col);
    }
  }

  function setupLog() {
    if (!activities.length) return;
    const sp = SP();
    root.querySelector('#log-title').textContent = `Every ${sp.noun}`;
    const multiType = new Set(items().map((a) => a.sport_type)).size > 1;
    const cols = [
      ['date', 'Date', ''],
      ['name', 'Name', ''],
    ];
    if (multiType) cols.push(['sport_type_label', 'Type', 'c-type']);
    if (sp.distKind !== 'none') {
      const colLbl = sp.distKind === 'swim' ? (isMetric ? 'Meters' : 'Yards') : isMetric ? 'Kilometers' : 'Miles';
      cols.push(['amount', colLbl, 'num']);
    }
    cols.push(['metric', metricName(sp), 'num']);
    if (sp.elev) cols.push(['elev', 'Climb', 'num c-elev']);
    if (profile.showHeartRate !== false) cols.push(['average_heartrate', 'Avg HR', 'num c-hr']);

    root.querySelector('#t-head').innerHTML =
      '<tr>' +
      cols
        .map(([k, l, cls]) => `<th scope="col" class="${cls}" data-k="${k}"><button type="button">${l}</button></th>`)
        .join('') +
      '<th scope="col" class="num" style="width:42px"><span class="visually-hidden">Share</span></th></tr>';
    root.querySelectorAll('#t-head th[data-k]').forEach((th) => {
      th.querySelector('button').onclick = () => {
        sortDir = sortKey === th.dataset.k ? -sortDir : ['name', 'sport_type_label'].includes(th.dataset.k) ? 1 : -1;
        sortKey = th.dataset.k;
        curPage = 1;
        renderTable();
      };
    });
    root.querySelector('#f-dist').innerHTML =
      `<option value="">All ${sp.distKind !== 'none' ? 'distances' : 'lengths'}</option>` +
      getBuckets(sp)
        .map((b, i) => `<option value="${i}">${b[2]}</option>`)
        .join('');
    const years = [...new Set(items().map((r) => yr(r.date)))].sort().reverse();
    root.querySelector('#f-year').innerHTML =
      '<option value="">All years</option>' + years.map((y) => `<option>${y}</option>`).join('');
    root.querySelector('#f-search').value = '';
    sortKey = 'date';
    sortDir = -1;
    applyFilters();
  }

  function applyFilters() {
    const sp = SP();
    const q = (root.querySelector('#f-search')?.value || '').trim().toLowerCase();
    const y = root.querySelector('#f-year')?.value || '';
    const d = root.querySelector('#f-dist')?.value || '';
    filtered = items().filter(
      (r) =>
        (!q || String(r.name).toLowerCase().includes(q)) &&
        (!y || yr(r.date) === y) &&
        (d === '' || bucketOf(r, sp) === +d)
    );
    curPage = 1;
    renderTable();
  }

  function renderTable() {
    const sp = SP();
    const lower = lowerIsBetter(sp);
    const multiType = Boolean(root.querySelector('#t-head th[data-k="sport_type_label"]'));
    const showHr = profile.showHeartRate !== false;
    root.querySelectorAll('#t-head th[data-k]').forEach((th) => {
      if (th.dataset.k === sortKey) th.setAttribute('aria-sort', sortDir === 1 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    });
    const val = (r, k) =>
      k === 'amount' ? amountOf(r) : k === 'metric' ? metricOf(r) : k === 'elev' ? elevOf(r, units) : r[k];
    const sorted = [...filtered].sort((a, b) => {
      const va = val(a, sortKey);
      const vb = val(b, sortKey);
      if (va == null || va === '') return 1;
      if (vb == null || vb === '') return -1;
      if (typeof va === 'string') return va.localeCompare(vb) * sortDir;
      if (sortKey === 'metric' && lower) return (vb - va) * sortDir;
      return (va - vb) * sortDir;
    });
    const slice = sorted.slice((curPage - 1) * PAGE, curPage * PAGE);
    root.querySelector('#t-body').innerHTML =
      slice
        .map((r) => {
          const nameCell = `${esc(r.name)}${viewOnStravaHTML(r.strava_url)}`;
          const ev = elevOf(r, units);
          return `<tr class="${r.is_race ? 'race' : ''}">
            <td class="c-date">${fmtDate(r.date)}</td>
            <td class="c-name">${nameCell}</td>
            ${multiType ? `<td class="c-type">${esc(r.sport_type_label)}</td>` : ''}
            ${sp.distKind !== 'none' ? `<td class="num c-mi">${sp.distKind === 'swim' ? num(Math.round(distOf(r, sp))) : distOf(r, sp).toFixed(1)}</td>` : ''}
            <td class="num">${fmtMetric(metricOf(r), sp)}</td>
            ${sp.elev ? `<td class="num c-elev">${ev ? `${num(ev)} ${elevUnitShort(units)}` : '–'}</td>` : ''}
            ${showHr ? `<td class="num c-hr">${r.average_heartrate ? `${Math.round(r.average_heartrate)} bpm` : '–'}</td>` : ''}
            <td class="num">
              <button type="button" class="row-share-btn" data-share-id="${esc(r.id)}" title="Share ${esc(r.name)} transparent IG sticker" aria-label="Share ${esc(r.name)} transparent IG sticker">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
              </button>
            </td>
          </tr>`;
        })
        .join('') || `<tr><td colspan="8">No ${sp.nouns} match these filters.</td></tr>`;

    root.querySelectorAll('#t-body button[data-share-id]').forEach((btn) => {
      btn.onclick = () => {
        const act = slice.find((a) => String(a.id) === btn.dataset.shareId);
        if (act) openActivityShareModal({ activity: act, profile, units, clubName });
      };
    });

    const pages = Math.ceil(sorted.length / PAGE);
    const el = root.querySelector('#pager');
    const info = `<span>${num(sorted.length)} ${sp.nouns}${pages > 1 ? `, page ${curPage} of ${pages}` : ''}</span>`;
    if (pages <= 1) {
      el.innerHTML = info;
      return;
    }
    const p = curPage;
    const range =
      pages <= 7
        ? Array.from({ length: pages }, (_, i) => i + 1)
        : [
            1,
            ...(p > 3 ? ['…'] : []),
            ...Array.from({ length: 3 }, (_, i) => p - 1 + i).filter((x) => x > 1 && x < pages),
            ...(p < pages - 2 ? ['…'] : []),
            pages,
          ];
    el.innerHTML =
      info +
      '<div class="pager-btns">' +
      `<button type="button" data-p="${p - 1}" ${p === 1 ? 'disabled' : ''} aria-label="Previous page">←</button>` +
      range
        .map((x) =>
          x === '…'
            ? '<span>…</span>'
            : `<button type="button" data-p="${x}" ${x === p ? 'aria-current="page"' : ''}>${x}</button>`
        )
        .join('') +
      `<button type="button" data-p="${p + 1}" ${p === pages ? 'disabled' : ''} aria-label="Next page">→</button></div>`;
    el.querySelectorAll('button[data-p]').forEach((b) => {
      b.onclick = () => {
        curPage = +b.dataset.p;
        renderTable();
        root.querySelector('#log').scrollIntoView({ block: 'start' });
      };
    });
  }

  function setMode(m) {
    if (m === mode || !SPORTS_META[m]) return;
    mode = m;
    document.body.style.setProperty('--accent', accent());
    document.querySelectorAll('#sport-tabs button').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.mode === m);
    });
    renderHero();
    renderRecords();
    renderPhotos();
    renderYear();
    renderCalendar();
    updateProgressChart();
    updateCumulativeChart();
    updatePaceChart();
    updateHRChart();
    updateDistChart();
    setupLog();
  }

  root.querySelectorAll('.tabs button').forEach((b) => {
    b.onclick = () => {
      period = b.dataset.p;
      root.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.p === period));
      updateProgressChart();
    };
  });
  root.querySelector('#yr-routes-art-btn')?.addEventListener('click', () => {
    openYearRoutesModal({
      activities: items(),
      year: reviewYear || 'all',
      sportMeta: { ...SP(), key: mode },
      profile,
      units,
      clubName,
    });
  });
  root.querySelector('#f-search')?.addEventListener('input', applyFilters);
  root.querySelector('#f-year')?.addEventListener('change', applyFilters);
  root.querySelector('#f-dist')?.addEventListener('change', applyFilters);
  wireBadgesSection(root.querySelector('#badges'));

  renderHero();
  renderSeason();
  setupYear();
  renderFacts();
  renderRecords();
  renderPhotos();
  renderCalendar();
  setupLog();
  updateProgressChart();
  updateCumulativeChart();
  updatePaceChart();
  updateHRChart();
  updateDistChart();
}
