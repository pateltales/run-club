import {
  BAND_COLORS,
  clockText,
  convertMiles,
  distLabel,
  distUnitWord,
  esc,
  initialsImage,
  num,
  raceDay,
  safeUrl,
  stravaConnectButtonHTML,
  zonedISO,
} from './utils.js';
import { renderCrewCardHighlightHTML } from './render-badges.js';
import {
  renderCrewCheersFeedHTML,
  renderReactionStripHTML,
  wireReactionInteractions,
} from './reactions-ui.js';

export function renderCrewView(root, state) {
  const {
    profiles,
    races,
    units,
    user,
    myProfile,
    isAdmin = false,
    clubName,
    reactionDoc = { scope: 'crew', targets: {}, cheers: [] },
    onOpenJoin,
    onNavigate,
    onPreviewSample,
    onRequireSignIn,
  } = state;

  const uShort = distLabel(units);
  const uWord = distUnitWord(units);
  const totalWeekly = profiles.reduce((s, p) => s + convertMiles(p.weeklyMiles || 0, units), 0);
  const totalYtd = profiles.reduce((s, p) => s + convertMiles(p.ytdMiles || 0, units), 0);

  // Group upcoming crew races by normalized name + date
  const now = new Date();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
  const upcomingRaw = races
    .filter((r) => r && r.name && /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''))
    .map((r, i) => ({
      ...r,
      start: zonedISO(r.date, r.startTime, tz),
      startKnown: Boolean(r.startTime),
      tz,
      band: r.color || BAND_COLORS[i % BAND_COLORS.length],
    }))
    .filter((r) => new Date(r.start) > new Date(now - 7 * 864e5))
    .sort((a, b) => a.start.localeCompare(b.start));

  const raceGroupsMap = new Map();
  for (const r of upcomingRaw) {
    const key = `${r.date}::${r.name.trim().toLowerCase()}`;
    if (!raceGroupsMap.has(key)) {
      raceGroupsMap.set(key, {
        ...r,
        runners: [{ handle: r.handle, name: r.runnerName || r.handle }],
      });
    } else {
      const grp = raceGroupsMap.get(key);
      if (!grp.runners.some((x) => x.handle === r.handle)) {
        grp.runners.push({ handle: r.handle, name: r.runnerName || r.handle });
      }
    }
  }
  const crewRaces = [...raceGroupsMap.values()];

  // Weekly leaderboard sorted by rolling 7-day distance
  const board = [...profiles].sort((a, b) => (b.weeklyMiles || 0) - (a.weeklyMiles || 0));
  const maxWeekly = Math.max(1, ...board.map((p) => convertMiles(p.weeklyMiles || 0, units)));

  root.innerHTML = `
    <div class="crew-hero">
      <div class="wrap">
        <div class="crew-hero-grid">
          <div>
            <h1>${esc(clubName)}</h1>
            <p class="lede">
              <span>One home for the whole crew's miles, races, and personal bests.</span>
              <span>Sign in once, connect Strava or drop in your runs, and get your own shareable page in seconds.</span>
            </p>
            <div class="crew-cta-row">
              ${
                myProfile
                  ? `<a href="/@${esc(myProfile.handle)}" class="btn btn-primary" data-link>Open My Page (/@${esc(myProfile.handle)})</a>`
                  : !user && state.stravaConfigured
                    ? `${stravaConnectButtonHTML({ href: '/api/strava/login?returnTo=%2F7x7' })}
                       <button type="button" class="btn btn-quiet" id="hero-join-btn">Join Crew Manually</button>`
                    : `<button type="button" class="btn btn-primary" id="hero-join-btn">${user ? 'Create My Runner Page' : 'Join the Crew'}</button>`
              }
              <button type="button" class="btn btn-quiet" id="hero-preview-btn">Preview Sample Runner Page</button>
            </div>
          </div>
          <dl class="crew-kpis">
            <div class="crew-kpi"><dt>crew members</dt><dd>${num(profiles.length)}</dd></div>
            <div class="crew-kpi"><dt>${uWord} last 7 days</dt><dd>${num(Math.round(totalWeekly))}</dd></div>
            <div class="crew-kpi"><dt>${uWord} this year</dt><dd>${num(Math.round(totalYtd))}</dd></div>
            <div class="crew-kpi"><dt>upcoming races</dt><dd>${num(crewRaces.length)}</dd></div>
          </dl>
        </div>

        <a href="/7x7" class="chal-banner" data-link>
          <div class="chal-banner-left">
            <span class="chal-status upcoming">Dec 21 – 27 · Featured Challenge</span>
            <h3>The 7×7 Challenge — 7 Miles a Day for 7 Days (49 mi)</h3>
            <p>Track daily check-ins, streaks, and total group miles together. Runs &amp; walks count.${state.challengeCount ? ` <strong>${state.challengeCount} ${state.challengeCount === 1 ? 'person' : 'people'}</strong> already in.` : ''}</p>
          </div>
          <span class="btn btn-primary">Open 7×7 Dashboard →</span>
        </a>
      </div>
    </div>

    ${
      profiles.length === 0
        ? `<section>
            <div class="wrap">
              <div class="empty-card">
                <h3>Your crew starts here</h3>
                <p>No runners have joined yet. Create your own page in under a minute, then share this link with your running friends.</p>
                <div class="crew-cta-row" style="justify-content:center">
                  <button type="button" class="btn btn-primary" id="empty-join-btn">Create the First Page</button>
                  <button type="button" class="btn btn-quiet" id="empty-preview-btn">See Sample Runner Page</button>
                </div>
              </div>
            </div>
          </section>`
        : `
          <section id="crew-board">
            <div class="wrap">
              <div class="sec-head">
                <h2>Last 7 days</h2>
                <p class="sec-note">Rolling 7-day running distance across the crew. Click any runner to open their full training log.</p>
              </div>
              <ol class="board">
                ${board
                  .map((p, i) => {
                    const dist = convertMiles(p.weeklyMiles || 0, units);
                    const pct = Math.max(2, Math.round((dist / maxWeekly) * 100));
                    const avatar =
                      p.heroPhotoUrl || safeUrl(p.stravaAvatarUrl) || initialsImage(p.name || p.handle);
                    return `<li>
                      <a class="board-row" href="/@${esc(p.handle)}" data-link>
                        <span class="board-rank">${i + 1}</span>
                        <div class="board-who">
                          <img class="avatar-sm" src="${esc(avatar)}" alt="${esc(p.name || p.handle)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-name="${esc(p.name || p.handle)}">
                          <div style="min-width:0">
                            <div class="board-name">${esc(p.name || p.handle)}</div>
                            <div class="board-sub">@${esc(p.handle)}${p.basedIn ? ` · ${esc(p.basedIn)}` : ''}</div>
                          </div>
                        </div>
                        <div class="board-bar-wrap"><div class="board-bar" style="width:${pct}%"></div></div>
                        <div class="board-val">
                          <strong>${dist.toFixed(1)} ${uShort}</strong>
                          <span>${num(p.weeklyRuns || 0)} ${(p.weeklyRuns || 0) === 1 ? 'run' : 'runs'}</span>
                        </div>
                      </a>
                    </li>`;
                  })
                  .join('')}
              </ol>
            </div>
          </section>

          <section id="crew-cheers">
            <div class="wrap">
              ${renderCrewCheersFeedHTML({
                reactionDoc,
                uid: user?.uid,
                isAdmin,
                scope: 'crew',
                onSignInHint: !user,
              })}
            </div>
          </section>

          <section id="crew-races">
            <div class="wrap">
              <div class="sec-head">
                <h2>Upcoming crew races</h2>
                <p class="sec-note">Every race the crew is training for. Races with matching names and dates group everyone toeing the line together.</p>
              </div>
              ${
                crewRaces.length === 0
                  ? `<p class="sec-note">No upcoming races added yet. Open your page and click <strong>Edit Page → Races</strong> to pin your next race.</p>`
                  : `<div class="bibs">
                      ${crewRaces
                        .map((r) => {
                          const start = new Date(r.start);
                          const ms = start - now;
                          const dateTxt = new Date(`${raceDay(r)}T12:00:00`).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: start.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
                          });
                          let numTxt = '✓';
                          let unit = 'Finished';
                          let clock = '';
                          if (ms > 0) {
                            const days = Math.floor(ms / 864e5);
                            numTxt = days;
                            unit = days === 1 ? 'day to go' : 'days to go';
                            clock = `<span data-clock="${r.start}">${clockText(ms)}</span>`;
                          } else if (now - start < 864e5) {
                            numTxt = 'GO';
                            unit = "It's race day";
                          }
                          const web = safeUrl(r.website);
                          return `<article class="bib" style="--band:${esc(r.band)}">
                            <div class="bib-band">${esc(r.name)}</div>
                            <div class="bib-num">${numTxt}</div>
                            <div class="bib-unit">${unit}</div>
                            <div class="bib-clock">${clock}</div>
                            <div class="bib-meta">
                              <b>${esc(r.event || r.type || 'Race')}, ${dateTxt}</b>
                              ${esc(r.location || '')}${web ? ` · <a href="${esc(web)}" target="_blank" rel="noopener">Race site</a>` : ''}
                              <div class="crew-runners-chips">
                                ${r.runners
                                  .map(
                                    (rn) =>
                                      `<a class="runner-chip" href="/@${esc(rn.handle)}" data-link>${esc(rn.name)}</a>`
                                  )
                                  .join('')}
                              </div>
                            </div>
                          </article>`;
                        })
                        .join('')}
                    </div>`
              }
            </div>
          </section>

          <section id="crew-directory">
            <div class="wrap">
              <div class="sec-head">
                <h2>Meet the crew</h2>
                <p class="sec-note">Each runner gets their own URL, badges, GPS route stickers, charts, and searchable log.</p>
              </div>
              <div class="runner-grid">
                ${profiles
                  .map((p) => {
                    const img =
                      p.heroPhotoUrl || safeUrl(p.stravaAvatarUrl) || initialsImage(p.name || p.handle);
                    const ytd = convertMiles(p.ytdMiles || 0, units);
                    const wk = convertMiles(p.weeklyMiles || 0, units);
                    const latestDist = convertMiles(p.latestActivityMiles || 0, units);
                    return `<article class="runner-card">
                      <a href="/@${esc(p.handle)}" data-link style="text-decoration:none;display:flex;flex-direction:column;flex:1">
                        <div class="runner-card-top">
                          <img class="runner-card-img" src="${esc(img)}" alt="${esc(p.name || p.handle)}" loading="lazy" referrerpolicy="no-referrer" data-fallback-name="${esc(p.name || p.handle)}">
                          <div style="min-width:0">
                            <h3>${esc(p.name || p.handle)}</h3>
                            <div class="runner-handle">/@${esc(p.handle)}</div>
                            ${p.basedIn ? `<div class="runner-city">${esc(p.basedIn)}</div>` : ''}
                            ${renderCrewCardHighlightHTML(p, units)}
                          </div>
                        </div>
                        <dl class="runner-card-stats">
                          <div><dt>7d ${uShort}</dt><dd>${wk.toFixed(1)}</dd></div>
                          <div><dt>YTD ${uShort}</dt><dd>${num(Math.round(ytd))}</dd></div>
                          <div><dt>activities</dt><dd>${num(p.totalActivities || 0)}</dd></div>
                        </dl>
                      </a>
                      <div style="padding:.45rem 1.15rem .55rem;border-top:1px solid var(--rule)">
                        ${renderReactionStripHTML({
                          targetKey: `runner:${p.handle}`,
                          targetName: p.name || p.handle,
                          reactionDoc,
                          uid: user?.uid,
                          compact: true,
                        })}
                      </div>
                      <div class="runner-card-foot">
                        ${
                          p.latestActivityName
                            ? `Latest: <strong>${esc(p.latestActivityName)}</strong> (${latestDist.toFixed(1)} ${uShort})`
                            : 'Ready to sync first activity'
                        }
                      </div>
                    </article>`;
                  })
                  .join('')}
              </div>
            </div>
          </section>
        `
    }
  `;

  root.querySelector('#hero-join-btn')?.addEventListener('click', onOpenJoin);
  root.querySelector('#empty-join-btn')?.addEventListener('click', onOpenJoin);
  root.querySelector('#hero-preview-btn')?.addEventListener('click', onPreviewSample);
  root.querySelector('#empty-preview-btn')?.addEventListener('click', onPreviewSample);
  root.querySelectorAll('img[data-fallback-name]').forEach((img) => {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      img.src = initialsImage(img.dataset.fallbackName || '?');
    });
  });
  root.querySelectorAll('a[data-link]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      onNavigate(a.getAttribute('href'));
    });
  });

  if (profiles.length > 0) {
    wireReactionInteractions(root, {
      scope: 'crew',
      reactionDoc,
      user,
      isAdmin,
      targetsList: profiles.map((p) => ({
        targetKey: `runner:${p.handle}`,
        targetName: p.name || p.handle,
      })),
      onSignInHint: !user,
      onRequireSignIn,
      onNavigate,
    });
  }
}
