import {
  clockText,
  convertMiles,
  distLabel,
  distUnitWord,
  elevUnitShort,
  esc,
  initialsImage,
  isoLocal,
  num,
  safeUrl,
  stravaConnectButtonHTML,
  viewOnStravaHTML,
} from './utils.js';
import { openShare7x7Modal } from './share-7x7-modal.js';
import {
  buildSampleReactions,
  renderCrewCheersFeedHTML,
  renderReactionStripHTML,
  wireReactionInteractions,
} from './reactions-ui.js';

export const CHALLENGE_DATES = [
  { iso: '2026-12-21', dow: 'Mon', day: '21' },
  { iso: '2026-12-22', dow: 'Tue', day: '22' },
  { iso: '2026-12-23', dow: 'Wed', day: '23' },
  { iso: '2026-12-24', dow: 'Thu', day: '24' },
  { iso: '2026-12-25', dow: 'Fri', day: '25' },
  { iso: '2026-12-26', dow: 'Sat', day: '26' },
  { iso: '2026-12-27', dow: 'Sun', day: '27' },
];

export const DAILY_TARGET_MILES = 7;
export const TOTAL_TARGET_MILES = 49;

export function buildSample7x7Members() {
  const mk = (handle, name, basedIn, stravaConnected, dailyMiles, elev) => {
    const days = {};
    let totalMiles = 0;
    let daysCompleted = 0;
    let cur = 0;
    let bestStreak = 0;
    let biggestDayMiles = 0;
    let biggestDayDate = '';

    CHALLENGE_DATES.forEach(({ iso }, i) => {
      const m = dailyMiles[i] || 0;
      const done = Math.round(m * 10) / 10 >= 7;
      days[iso] = {
        miles: m,
        runMiles: m,
        walkMiles: 0,
        count: m > 0 ? 1 : 0,
        completed: done,
        activities: m > 0 ? [{ name: m >= 7 ? 'Morning 7x7 Miles' : 'Lunch Shakeout', miles: m, sport: 'run', url: '' }] : [],
      };
      totalMiles += m;
      if (done) {
        daysCompleted += 1;
        cur += 1;
        if (cur > bestStreak) bestStreak = cur;
      } else {
        cur = 0;
      }
      if (m > biggestDayMiles) {
        biggestDayMiles = m;
        biggestDayDate = iso;
      }
    });

    return {
      uid: `sample-${handle}`,
      handle,
      name,
      basedIn,
      stravaConnected,
      isPublic: true,
      days,
      totalMiles: +totalMiles.toFixed(2),
      daysCompleted,
      bestStreak,
      totalElevationFt: elev,
      biggestDayMiles,
      biggestDayDate,
      finished49: daysCompleted === 7 && totalMiles >= 48.95,
    };
  };

  return [
    mk('shubham', 'Shubham Patel', 'Seattle', true, [7.2, 7.5, 8.1, 7.0, 0, 0, 0], 1840),
    mk('maya', 'Maya Lin', 'Bellevue', true, [7.1, 7.0, 7.4, 7.2, 0, 0, 0], 1220),
    mk('devon', 'Devon Brooks', 'Seattle', true, [8.4, 7.1, 5.2, 7.3, 0, 0, 0], 2410),
    mk('priya', 'Priya Nair', 'Redmond', true, [7.0, 7.0, 7.1, 4.3, 0, 0, 0], 890),
    mk('carlos', 'Carlos Mendez', 'Tacoma', false, [7.3, 4.5, 7.0, 0, 0, 0, 0], 610),
    mk('hannah', 'Hannah Cho', 'Seattle', true, [7.0, 7.2, 0, 7.1, 0, 0, 0], 1105),
  ];
}

export function renderChallengeView(root, ctx) {
  const {
    members: rawMembers,
    reactionDoc = { scope: 'challenge7x7', targets: {}, cheers: [] },
    units,
    user,
    myProfile,
    isAdmin,
    config,
    isSamplePreview,
    onToggleSample,
    onAdminRefreshAvatars,
    onAdminLogForRunner,
    onJoinChallenge,
    onConnectStrava,
    onSyncNow,
    onOpenLogModal,
    onLeaveChallenge,
    onCopyLink,
    onRequireSignIn,
    onNavigate,
  } = ctx;

  const isMetric = units === 'metric';
  const uShort = distLabel(units);
  const uWord = distUnitWord(units);
  const dailyTargetDisp = isMetric ? '11.3 km (7 mi)' : '7 mi';
  const totalTargetDisp = isMetric ? '78.9 km (49 mi)' : '49 mi';

  const members = isSamplePreview ? buildSample7x7Members() : rawMembers;
  const myEntry = user ? rawMembers.find((m) => m.uid === user.uid) : null;
  const activeReactions = isSamplePreview
    ? buildSampleReactions('challenge7x7')
    : reactionDoc || { scope: 'challenge7x7', targets: {}, cheers: [] };

  // Determine current challenge phase based on local calendar date
  const todayIso = isSamplePreview ? '2026-12-24' : isoLocal(new Date());
  const firstIso = CHALLENGE_DATES[0].iso;
  const lastIso = CHALLENGE_DATES[CHALLENGE_DATES.length - 1].iso;
  const activeDayIndex = CHALLENGE_DATES.findIndex((d) => d.iso === todayIso);
  const isBefore = todayIso < firstIso;
  const isAfter = todayIso > lastIso;
  const isLive = !isBefore && !isAfter;

  const startInstant = new Date('2026-12-21T00:00:00');
  const now = new Date();
  const msToStart = startInstant - now;
  const daysToStart = Math.max(0, Math.floor(msToStart / 864e5));

  // Group aggregates
  const participantCount = members.length;
  const groupMilesRaw = members.reduce((s, m) => s + (Number(m.totalMiles) || 0), 0);
  const groupGoalRaw = Math.max(TOTAL_TARGET_MILES, participantCount * TOTAL_TARGET_MILES);
  const groupPct = participantCount > 0 ? Math.min(100, Math.round((groupMilesRaw / groupGoalRaw) * 100)) : 0;

  const totalCheckins = members.reduce((s, m) => s + (Number(m.daysCompleted) || 0), 0);
  const totalPossibleCheckins = participantCount * 7;

  const daysElapsed = isBefore ? 0 : isAfter ? 7 : activeDayIndex + 1;
  const onTrackCount = members.filter((m) => {
    if (isBefore) return true;
    const needed = isAfter ? 7 : Math.max(1, daysElapsed - 1);
    return (m.daysCompleted || 0) >= needed;
  }).length;
  const finished49Count = members.filter((m) => m.finished49 || (m.daysCompleted || 0) === 7).length;

  const todayDoneCount = isLive
    ? members.filter((m) => m.days?.[todayIso]?.completed).length
    : 0;

  // Per-day aggregates
  const daySummaries = CHALLENGE_DATES.map((d) => {
    let completed = 0;
    let partial = 0;
    let miles = 0;
    for (const m of members) {
      const cell = m.days?.[d.iso];
      if (!cell) continue;
      miles += Number(cell.miles) || 0;
      if (cell.completed) completed += 1;
      else if (cell.miles > 0) partial += 1;
    }
    return { ...d, completed, partial, miles };
  });

  // Superlatives
  const distLeader = [...members].sort((a, b) => (b.totalMiles || 0) - (a.totalMiles || 0))[0];
  const bigDayLeader = [...members].sort((a, b) => (b.biggestDayMiles || 0) - (a.biggestDayMiles || 0))[0];
  const elevLeader = [...members].sort((a, b) => (b.totalElevationFt || 0) - (a.totalElevationFt || 0))[0];
  const streakLeader = [...members].sort((a, b) => (b.bestStreak || 0) - (a.bestStreak || 0))[0];

  let activeFilter = 'all';
  let activeSort = 'days';

  const statusPill = isBefore
    ? `<span class="chal-status upcoming">Starts Dec 21 · ${daysToStart}d <span data-clock="${startInstant.toISOString()}">${clockText(Math.max(0, msToStart))}</span></span>`
    : isLive
      ? `<span class="chal-status live">● Live · Day ${activeDayIndex + 1} of 7 (${CHALLENGE_DATES[activeDayIndex].dow} Dec ${CHALLENGE_DATES[activeDayIndex].day})</span>`
      : `<span class="chal-status done">✓ Challenge Complete · Dec 21–27, 2026</span>`;

  root.innerHTML = `
    <div class="chal-hero">
      <div class="wrap">
        <div class="chal-hero-top">
          <div>
            <div style="display:flex;align-items:center;gap:.65rem;flex-wrap:wrap;margin-bottom:.85rem">
              ${statusPill}
              ${isSamplePreview ? '<span class="badge demo">Sample Preview Data</span>' : ''}
            </div>
            <h1>The 7×7 Challenge</h1>
            <p class="lede">
              <span><strong>Dec 21 – Dec 27, 2026.</strong> Run or walk <strong>${dailyTargetDisp}</strong> every day for 7 straight days to finish at <strong>${totalTargetDisp}</strong>.</span>
              <span>One click with Strava to join—no separate login needed. Every run &amp; walk updates live.</span>
            </p>
            <div class="crew-cta-row">
              ${
                !myEntry
                  ? !user && config.stravaConfigured
                    ? `${stravaConnectButtonHTML({ href: '/api/strava/login?returnTo=%2F7x7', id: 'chal-strava-join-btn' })}
                       <button type="button" class="btn btn-quiet" id="chal-join-btn">No Strava? Join manually</button>`
                    : `<button type="button" class="btn btn-primary" id="chal-join-btn">${myProfile ? 'Join 7×7 Challenge (1 Click)' : 'Join the 7×7 Challenge'}</button>`
                  : `
                    ${
                      !myEntry.stravaConnected
                        ? stravaConnectButtonHTML({ id: 'chal-strava-btn', disabled: !config.stravaConfigured })
                        : `<button type="button" class="btn btn-strava" id="chal-sync-btn">Sync Strava Now</button>`
                    }
                    <button type="button" class="btn btn-primary" id="chal-log-btn">+ Log Run / Walk</button>
                  `
              }
              <button type="button" class="btn" id="chal-share-card-btn">Share IG Card</button>
              <button type="button" class="btn btn-quiet" id="chal-copy-btn">Copy Invite Link</button>
              <button type="button" class="btn btn-quiet" id="chal-sample-btn">${isSamplePreview ? 'Back to Live Board' : 'Preview Sample Board'}</button>
              ${
                isAdmin && !isSamplePreview
                  ? `<button type="button" class="btn btn-quiet" id="chal-admin-log-btn">Log for Runner</button>
                     <button type="button" class="btn btn-quiet" id="chal-admin-avatars-btn">Refresh Strava Photos</button>`
                  : ''
              }
            </div>
            ${
              myEntry && !myEntry.stravaConnected && !config.stravaConfigured
                ? `<p style="font-size:.82rem;color:var(--ink-2);margin-top:.75rem">Tip: Strava OAuth keys aren't set on the server yet—use <strong>+ Log Run / Walk</strong> or upload a Strava CSV from your profile anytime.</p>`
                : ''
            }
          </div>

          <div class="chal-goal-card">
            <div class="chal-goal-head">
              <span class="chal-goal-lbl">Group Distance Progress</span>
              <strong>${groupPct}%</strong>
            </div>
            <div class="chal-goal-big">
              ${num(convertMiles(groupMilesRaw, units), 1)} <span>/ ${num(Math.round(convertMiles(groupGoalRaw, units)))} ${uShort}</span>
            </div>
            <div class="chal-progress-track">
              <div class="chal-progress-fill" style="width:${groupPct}%"></div>
            </div>
            <dl class="chal-mini-kpis">
              <div><dt>in challenge</dt><dd>${num(participantCount)}</dd></div>
              <div><dt>${isLive ? 'done today' : '7-mi days hit'}</dt><dd>${isLive ? `${todayDoneCount}/${participantCount}` : `${totalCheckins}/${totalPossibleCheckins}`}</dd></div>
              <div><dt>${isAfter ? '49-mi finishers' : 'on track'}</dt><dd>${num(isAfter ? finished49Count : onTrackCount)}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </div>

    <section>
      <div class="wrap">
        <div class="sec-head">
          <h2>Day by day</h2>
          <p class="sec-note">Daily crew completion from Monday Dec 21 through Sunday Dec 27. Every run and walk counts toward the 7-mile daily goal.</p>
        </div>
        <div class="chal-days-strip">
          ${daySummaries
            .map((d) => {
              const isToday = d.iso === todayIso;
              const isPast = d.iso < todayIso;
              const pct = participantCount > 0 ? Math.round((d.completed / participantCount) * 100) : 0;
              return `<div class="chal-day-card${isToday ? ' today' : ''}${isPast ? ' past' : ''}">
                <div class="chal-day-top">
                  <span class="chal-day-dow">${d.dow}</span>
                  <span class="chal-day-num">Dec ${d.day}</span>
                </div>
                <div class="chal-day-count">${d.completed}<span>/${participantCount}</span></div>
                <div class="chal-day-sub">finished 7 mi</div>
                <div class="chal-day-bar"><div style="width:${pct}%"></div></div>
                <div class="chal-day-mi">${convertMiles(d.miles, units).toFixed(1)} ${uShort} group</div>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </section>

    <section id="chal-board">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <h2>7×7 Leaderboard &amp; Daily Check-Ins</h2>
            <p class="sec-note" style="margin-top:.35rem">Hover or tap any day cell to see exact runs/walks. Click a runner's name to view their full profile.</p>
          </div>
          <div class="chal-controls">
            <div class="pill-toggle" id="chal-filter" role="group" aria-label="Filter participants">
              <button type="button" data-f="all" aria-pressed="true">All (${participantCount})</button>
              <button type="button" data-f="ontrack" aria-pressed="false">On Track</button>
              ${isLive ? `<button type="button" data-f="today" aria-pressed="false">Done Today (${todayDoneCount})</button>` : ''}
            </div>
            <select id="chal-sort" class="yr-select" aria-label="Sort leaderboard">
              <option value="days">Sort: Days Completed</option>
              <option value="miles">Sort: Total ${uWord[0].toUpperCase() + uWord.slice(1)}</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>
        </div>

        ${
          participantCount === 0
            ? `<div class="empty-card">
                <h3>Be the first on the 7×7 board</h3>
                <p>Click <strong>Connect with Strava</strong> to hop in with one click, then send this <code>/7x7</code> link to your running group.</p>
                <div class="crew-cta-row" style="justify-content:center">
                  ${
                    !user && config.stravaConfigured
                      ? stravaConnectButtonHTML({ href: '/api/strava/login?returnTo=%2F7x7' })
                      : `<button type="button" class="btn btn-primary" id="chal-empty-join">Join the 7×7 Challenge</button>`
                  }
                  <button type="button" class="btn btn-quiet" id="chal-empty-sample">Preview Sample Board</button>
                </div>
              </div>`
            : `<div class="chal-matrix-wrap">
                <table class="chal-matrix">
                  <thead>
                    <tr>
                      <th class="col-rank">#</th>
                      <th class="col-runner">Runner</th>
                      ${CHALLENGE_DATES.map(
                        (d) =>
                          `<th class="col-day${d.iso === todayIso ? ' today' : ''}"><span>${d.dow}</span><b>${d.day}</b></th>`
                      ).join('')}
                      <th class="col-total">Total (${uShort})</th>
                    </tr>
                  </thead>
                  <tbody id="chal-tbody"></tbody>
                </table>
              </div>`
        }

        ${
          myEntry && !isSamplePreview
            ? `<div style="margin-top:1.4rem;display:flex;justify-content:flex-end">
                <button type="button" class="btn btn-sm btn-quiet" id="chal-leave-btn">Leave Challenge</button>
              </div>`
            : ''
        }
      </div>
    </section>

    <section id="chal-cheers">
      <div class="wrap">
        ${renderCrewCheersFeedHTML({
          reactionDoc: activeReactions,
          uid: user?.uid,
          isAdmin,
          scope: 'challenge7x7',
          onSignInHint: !user && !isSamplePreview,
          isSamplePreview,
        })}
      </div>
    </section>

    ${
      participantCount > 0 && groupMilesRaw > 0
        ? `<section>
            <div class="wrap">
              <div class="sec-head">
                <h2>Week highlights</h2>
                <p class="sec-note">Live superlatives across everyone in the 7×7 Challenge.</p>
              </div>
              <div class="facts">
                <div class="fact">
                  <div class="fact-num">${convertMiles(distLeader?.totalMiles || 0, units).toFixed(1)} ${uShort}</div>
                  <p><strong>Distance leader:</strong> ${esc(distLeader?.name || '—')}</p>
                </div>
                <div class="fact">
                  <div class="fact-num">${convertMiles(bigDayLeader?.biggestDayMiles || 0, units).toFixed(1)} ${uShort}</div>
                  <p><strong>Biggest single day:</strong> ${esc(bigDayLeader?.name || '—')}${bigDayLeader?.biggestDayDate ? ` (Dec ${bigDayLeader.biggestDayDate.slice(-2)})` : ''}</p>
                </div>
                <div class="fact">
                  <div class="fact-num">${num(isMetric ? Math.round((elevLeader?.totalElevationFt || 0) * 0.3048) : elevLeader?.totalElevationFt || 0)} ${elevUnitShort(units)}</div>
                  <p><strong>Most elevation climbed:</strong> ${esc(elevLeader?.name || '—')}</p>
                </div>
                <div class="fact">
                  <div class="fact-num">${streakLeader?.bestStreak || 0} / 7</div>
                  <p><strong>Longest 7-mi streak:</strong> ${esc(streakLeader?.name || '—')}</p>
                </div>
              </div>
            </div>
          </section>`
        : ''
    }
  `;

  const tipEl = document.getElementById('tip');
  const showTip = (e, html) => {
    tipEl.innerHTML = html;
    tipEl.classList.add('show');
    tipEl.style.left = `${Math.min(e.clientX + 14, window.innerWidth - tipEl.offsetWidth - 10)}px`;
    tipEl.style.top = `${Math.max(4, e.clientY - tipEl.offsetHeight - 12)}px`;
  };
  const hideTip = () => tipEl.classList.remove('show');

  let reactionController = null;

  function renderMatrixBody() {
    const tbody = root.querySelector('#chal-tbody');
    if (!tbody) return;

    const currentReactions = reactionController ? reactionController.getReactionDoc() : activeReactions;

    let list = [...members];
    if (activeFilter === 'ontrack') {
      const needed = isBefore ? 0 : isAfter ? 7 : Math.max(1, daysElapsed - 1);
      list = list.filter((m) => (m.daysCompleted || 0) >= needed);
    } else if (activeFilter === 'today') {
      list = list.filter((m) => m.days?.[todayIso]?.completed);
    }

    list.sort((a, b) => {
      if (activeSort === 'miles') return (b.totalMiles || 0) - (a.totalMiles || 0);
      if (activeSort === 'name') return String(a.name || a.handle).localeCompare(String(b.name || b.handle));
      return (b.daysCompleted || 0) - (a.daysCompleted || 0) || (b.totalMiles || 0) - (a.totalMiles || 0);
    });

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;color:var(--ink-2);padding:1.6rem">No runners match this filter yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((m, idx) => {
        const isMe = Boolean(user && m.uid === user.uid);
        const totalDisp = convertMiles(m.totalMiles || 0, units);
        const targetDisp = convertMiles(TOTAL_TARGET_MILES, units);
        const pct = Math.min(100, Math.round(((m.totalMiles || 0) / TOTAL_TARGET_MILES) * 100));
        const profileHref = isSamplePreview ? '/preview' : `/@${esc(m.handle)}`;

        const cells = CHALLENGE_DATES.map((d) => {
          const cell = m.days?.[d.iso] || { miles: 0, completed: false, activities: [] };
          const isFuture = d.iso > todayIso;
          const isToday = d.iso === todayIso;
          const distVal = convertMiles(cell.miles || 0, units);
          const remMiles = Math.max(0, DAILY_TARGET_MILES - (cell.miles || 0));
          const fillPct = Math.min(100, Math.round(((cell.miles || 0) / DAILY_TARGET_MILES) * 100));

          let cls = 'day-pill ';
          let label = '—';
          if (cell.completed) {
            cls += 'done';
            label = `✓ ${distVal.toFixed(1)}`;
          } else if (cell.miles > 0) {
            cls += 'partial';
            label = `${distVal.toFixed(1)}`;
          } else if (isFuture) {
            cls += 'future';
            label = '·';
          } else {
            cls += 'miss';
            label = '—';
          }

          const tipLines = (cell.activities || []).map(
            (a) => `${esc(a.name)} (${convertMiles(a.miles, units).toFixed(1)} ${uShort})${a.url ? ' · View on Strava' : ''}`
          );
          const firstStravaUrl = (cell.activities || []).find((a) => a.url && /^https:\/\/(www\.)?strava\.com\/activities\/\d+/i.test(a.url))?.url || '';
          const tipSummary = cell.completed
            ? `Goal met! ${distVal.toFixed(1)} ${uShort}`
            : cell.miles > 0
              ? `${distVal.toFixed(1)} ${uShort} logged · ${convertMiles(remMiles, units).toFixed(1)} ${uShort} left`
              : isFuture
                ? 'Upcoming day'
                : 'No run/walk logged yet';
          const tipHtml = `<span class="t-date">${d.dow} Dec ${d.day} · ${esc(m.name || m.handle)}</span><br><strong>${tipSummary}</strong>${tipLines.length ? '<br>' + tipLines.join('<br>') : ''}`;

          const pillInner = `<span>${label}</span>${!cell.completed && cell.miles > 0 ? `<i class="partial-bar" style="width:${fillPct}%"></i>` : ''}`;
          return `<td class="col-day${isToday ? ' today' : ''}">
            ${
              firstStravaUrl
                ? `<a class="${cls}" href="${esc(firstStravaUrl)}" target="_blank" rel="noopener" style="text-decoration:none" title="View on Strava" data-tip="${esc(tipHtml)}">${pillInner}</a>`
                : `<div class="${cls}" data-tip="${esc(tipHtml)}">${pillInner}</div>`
            }
          </td>`;
        }).join('');

        const avatarSrc = safeUrl(m.avatarUrl) || initialsImage(m.name || m.handle);
        const reactStrip = renderReactionStripHTML({
          targetKey: `runner:${m.handle}`,
          targetName: m.name || m.handle,
          reactionDoc: currentReactions,
          uid: user?.uid,
          compact: true,
          isSamplePreview,
        });
        return `<tr class="${isMe ? 'me-row' : ''}">
          <td class="col-rank">${idx + 1}</td>
          <td class="col-runner">
            <div class="matrix-runner-cell">
              <a href="${profileHref}" class="matrix-runner-link" data-link>
                <img class="avatar-xs" src="${esc(avatarSrc)}" alt="${esc(m.name || m.handle)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-name="${esc(m.name || m.handle)}">
                <div class="matrix-runner-info">
                  <strong>${esc(m.name || m.handle)}</strong>
                  <span>@${esc(m.handle)}${isMe ? ' · You' : ''}${m.stravaConnected ? ' · <em class="strava-dot">Strava</em>' : ''}</span>
                </div>
              </a>
              <button type="button" class="row-share-btn" data-share-handle="${esc(m.handle)}" title="Share ${esc(m.name || m.handle)}'s 7×7 card" aria-label="Share ${esc(m.name || m.handle)}'s 7×7 Instagram card">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
              </button>
            </div>
            <div style="margin-top:.38rem">${reactStrip}</div>
          </td>
          ${cells}
          <td class="col-total">
            <div class="total-cell">
              <div class="total-top">
                <strong>${totalDisp.toFixed(1)}</strong>
                <span>/ ${Math.round(targetDisp)}</span>
                <em class="days-badge${m.daysCompleted === 7 ? ' gold' : ''}">${m.daysCompleted || 0}/7</em>
              </div>
              <div class="total-bar"><div style="width:${pct}%"></div></div>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    tbody.querySelectorAll('img[data-fallback-name]').forEach((img) => {
      img.addEventListener('error', () => {
        if (img.dataset.fallbackApplied) return;
        img.dataset.fallbackApplied = '1';
        img.src = initialsImage(img.dataset.fallbackName || '?');
      });
    });

    tbody.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', (e) => showTip(e, el.dataset.tip));
      el.addEventListener('mousemove', (e) => showTip(e, el.dataset.tip));
      el.addEventListener('mouseleave', hideTip);
    });

    tbody.querySelectorAll('a[data-link]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        onNavigate(a.getAttribute('href'));
      });
    });

    tbody.querySelectorAll('[data-share-handle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openShare({ initialCard: 'personal', initialMemberHandle: btn.dataset.shareHandle });
      });
    });
  }

  function openShare({ initialCard, initialMemberHandle } = {}) {
    openShare7x7Modal({
      members,
      myEntry: isSamplePreview ? null : myEntry,
      initialCard: initialCard || (!isSamplePreview && myEntry ? 'personal' : 'crew'),
      initialMemberHandle: initialMemberHandle || (!isSamplePreview && myEntry ? myEntry.handle : null),
      dates: CHALLENGE_DATES,
      todayIso,
      dailyTargetMiles: DAILY_TARGET_MILES,
      totalTargetMiles: TOTAL_TARGET_MILES,
      units,
      clubName: config.clubName || 'Run Club',
    });
  }

  renderMatrixBody();

  reactionController = wireReactionInteractions(root, {
    scope: 'challenge7x7',
    reactionDoc: activeReactions,
    user,
    isAdmin,
    isSamplePreview,
    targetsList: members.map((m) => ({
      targetKey: `runner:${m.handle}`,
      targetName: m.name || m.handle,
    })),
    onSignInHint: !user && !isSamplePreview,
    onRequireSignIn,
    onNavigate,
  });

  root.querySelectorAll('#chal-filter button').forEach((b) => {
    b.onclick = () => {
      activeFilter = b.dataset.f;
      root.querySelectorAll('#chal-filter button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.f === activeFilter));
      renderMatrixBody();
    };
  });
  root.querySelector('#chal-sort')?.addEventListener('change', (e) => {
    activeSort = e.target.value;
    renderMatrixBody();
  });

  root.querySelector('#chal-join-btn')?.addEventListener('click', onJoinChallenge);
  root.querySelector('#chal-empty-join')?.addEventListener('click', onJoinChallenge);
  root.querySelector('#chal-strava-btn')?.addEventListener('click', onConnectStrava);
  root.querySelector('#chal-sync-btn')?.addEventListener('click', onSyncNow);
  root.querySelector('#chal-log-btn')?.addEventListener('click', onOpenLogModal);
  root.querySelector('#chal-share-card-btn')?.addEventListener('click', () => openShare());
  root.querySelector('#chal-copy-btn')?.addEventListener('click', onCopyLink);
  root.querySelector('#chal-sample-btn')?.addEventListener('click', onToggleSample);
  root.querySelector('#chal-empty-sample')?.addEventListener('click', onToggleSample);
  root.querySelector('#chal-admin-log-btn')?.addEventListener('click', onAdminLogForRunner);
  root.querySelector('#chal-admin-avatars-btn')?.addEventListener('click', onAdminRefreshAvatars);
  root.querySelector('#chal-leave-btn')?.addEventListener('click', onLeaveChallenge);
}
