import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  apiFetch,
  auth,
  db,
  handleFirestoreError,
  signInWithGoogle,
} from './firebase.js';
import {
  BAND_COLORS,
  compressImageToWebP,
  esc,
  parseGpxOrTcx,
  showToast,
  slugifyHandle,
  stravaConnectButtonHTML,
} from './utils.js';

const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,29}$/;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openJoinModal({ config, user, challengeMode = false, onCreated }) {
  const root = document.getElementById('modal-root');
  const suggestedName = user?.displayName || '';
  const suggestedHandle = slugifyHandle(suggestedName.split(' ')[0] || '');
  const defaultTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';

  root.innerHTML = `
    <div class="modal-backdrop" id="join-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="join-title">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem">
          <h2 id="join-title" style="font-size:2rem">${challengeMode ? 'Join the 7×7 Challenge' : `Join ${esc(config.clubName)}`}</h2>
          <button type="button" class="btn btn-sm btn-quiet" id="join-close">Close</button>
        </div>
        <p style="color:var(--ink-2);font-size:.92rem;margin-bottom:1.2rem">
          ${
            challengeMode
              ? 'Dec 21–27 · 7 miles/day (49 mi total). Pick your name and handle, sign in with Google, and connect Strava next.'
              : "Pick your handle and details. You'll sign in with Google on submit, then connect Strava or import runs in one click."
          }
        </p>
        <form id="join-form">
          <div class="field">
            <label for="j-handle">Your handle (URL)</label>
            <input id="j-handle" type="text" required maxlength="30" placeholder="alex" value="${esc(suggestedHandle)}">
            <div class="hint">Your page will live at <strong id="j-preview">/@${esc(suggestedHandle || 'your-handle')}</strong></div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="j-name">Display name</label>
              <input id="j-name" type="text" required maxlength="80" placeholder="Alex Rivera" value="${esc(suggestedName)}">
            </div>
            <div class="field">
              <label for="j-city">City (optional)</label>
              <input id="j-city" type="text" maxlength="80" placeholder="Seattle">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="j-units">Preferred units</label>
              <select id="j-units">
                <option value="imperial">Miles &amp; feet</option>
                <option value="metric">Kilometers &amp; meters</option>
              </select>
            </div>
            <div class="field">
              <label for="j-since">Running since (year)</label>
              <input id="j-since" type="number" min="1950" max="2030" placeholder="2020">
            </div>
          </div>
          ${
            config.inviteRequired && !challengeMode
              ? `<div class="field">
                  <label for="j-invite">Crew invite code</label>
                  <input id="j-invite" type="password" required placeholder="Ask your crew admin">
                </div>`
              : ''
          }
          <label class="check-row">
            <input type="checkbox" id="j-public" checked>
            <span>Show my page in the Crew hub &amp; shareable link<small>Turn off to keep your page visible only to you.</small></span>
          </label>
          <div id="join-err" style="color:var(--bib);font-size:.86rem;margin-bottom:.8rem" hidden></div>
          <div style="display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem">
            <button type="button" class="btn btn-quiet" id="join-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="join-submit">${
              challengeMode
                ? user
                  ? 'Join 7×7 Challenge'
                  : 'Sign in with Google & Join 7×7'
                : user
                  ? 'Create My Page'
                  : 'Sign in with Google & Create'
            }</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const handleInput = root.querySelector('#j-handle');
  const preview = root.querySelector('#j-preview');
  handleInput.addEventListener('input', () => {
    const s = slugifyHandle(handleInput.value);
    if (s !== handleInput.value) handleInput.value = s;
    preview.textContent = `/@${s || 'your-handle'}`;
  });

  const close = () => closeModal();
  root.querySelector('#join-close').onclick = close;
  root.querySelector('#join-cancel').onclick = close;
  root.querySelector('#join-backdrop').onclick = (e) => {
    if (e.target.id === 'join-backdrop') close();
  };

  root.querySelector('#join-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = root.querySelector('#join-err');
    const submitBtn = root.querySelector('#join-submit');
    errEl.hidden = true;

    const handle = slugifyHandle(handleInput.value);
    const name = root.querySelector('#j-name').value.trim();
    const basedIn = root.querySelector('#j-city').value.trim();
    const units = root.querySelector('#j-units').value;
    const sinceRaw = root.querySelector('#j-since').value.trim();
    const runningSince = sinceRaw ? parseInt(sinceRaw, 10) : null;
    const isPublic = root.querySelector('#j-public').checked;
    const inviteCode = root.querySelector('#j-invite')?.value?.trim() || '';

    if (!HANDLE_RE.test(handle)) {
      errEl.textContent = 'Handle must be 2–30 characters using lowercase letters, numbers, hyphens, or underscores.';
      errEl.hidden = false;
      return;
    }
    if (!name) {
      errEl.textContent = 'Please enter your display name.';
      errEl.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = challengeMode ? 'Joining 7×7…' : 'Creating page…';
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        currentUser = await signInWithGoogle();
        if (!currentUser) return;
      }

      // 1. Verify optional invite code (bypassed when joining via /7x7 link) and bind approved handle
      await apiFetch('/api/onboarding/verify-invite', {
        method: 'POST',
        body: JSON.stringify({
          code: inviteCode,
          handle,
          challengeId: challengeMode ? 'dec-2026-7x7' : '',
        }),
      });

      // 2. Check handle availability
      const profRef = doc(db, 'profiles', handle);
      let existing;
      try {
        existing = await getDoc(profRef);
      } catch {
        existing = { exists: () => true };
      }

      let profileToUse;
      if (existing.exists() && existing.data?.()?.ownerId === currentUser.uid) {
        profileToUse = existing.data();
      } else if (existing.exists()) {
        throw new Error(`Handle @${handle} is already taken. Try another one.`);
      } else {
        const nowIso = new Date().toISOString();
        profileToUse = {
          handle,
          ownerId: currentUser.uid,
          name,
          basedIn,
          runningSince: Number.isInteger(runningSince) ? runningSince : null,
          stravaProfileUrl: '',
          timezone: defaultTz,
          units: units === 'metric' ? 'metric' : 'imperial',
          sports: [],
          showHeartRate: true,
          maxHr: 190,
          onlyPublicActivities: false,
          isPublic,
          stravaConnected: false,
          stravaAthleteId: null,
          stravaAvatarUrl: '',
          heroPhotoUrl: '',
          weeklyMiles: 0,
          weeklyRuns: 0,
          ytdMiles: 0,
          totalActivities: 0,
          latestActivityName: '',
          latestActivityDate: '',
          latestActivityMiles: 0,
          lastSyncedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        try {
          await setDoc(profRef, profileToUse);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `profiles/${handle}`);
        }
      }

      if (challengeMode) {
        await apiFetch('/api/challenges/7x7/join', {
          method: 'POST',
          body: JSON.stringify({ handle: profileToUse.handle }),
        });
      }

      closeModal();
      showToast(
        challengeMode
          ? `You're in the 7×7 Challenge, ${esc(profileToUse.name)}! Connect Strava or log your miles.`
          : `Welcome to ${esc(config.clubName)}, ${esc(profileToUse.name)}! Now connect Strava or load runs.`,
        'good'
      );
      await onCreated(profileToUse);
    } catch (err) {
      errEl.textContent = err.message || 'Could not create profile.';
      errEl.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = challengeMode ? 'Join 7×7 Challenge' : 'Create My Page';
    }
  });
}

export function openChallengeLogModal({ units, adminMode = false, members = [], onLogged }) {
  const root = document.getElementById('modal-root');
  const isMetric = units === 'metric';
  const today = new Date().toISOString().slice(0, 10);
  const defaultDate =
    today >= '2026-12-21' && today <= '2026-12-27' ? today : '2026-12-21';

  const sortedMembers = adminMode
    ? [...members].sort((a, b) => {
        if (Boolean(a.stravaConnected) !== Boolean(b.stravaConnected)) {
          return a.stravaConnected ? 1 : -1;
        }
        return String(a.name || a.handle).localeCompare(String(b.name || b.handle));
      })
    : [];

  root.innerHTML = `
    <div class="modal-backdrop" id="clog-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="clog-title">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem">
          <h2 id="clog-title" style="font-size:2rem">${adminMode ? 'Log Run / Walk for a Runner' : 'Log a 7×7 Run or Walk'}</h2>
          <button type="button" class="btn btn-sm btn-quiet" id="clog-close">Close</button>
        </div>
        <p style="color:var(--ink-2);font-size:.9rem;margin-bottom:1.1rem">
          ${
            adminMode
              ? 'Log a Dec 21–27 check-in on behalf of any enrolled runner. Paste their Strava activity URL to add a clickable View on Strava link, or drop a GPX/TCX file to auto-fill stats.'
              : 'Connected Strava activities sync automatically. Use this anytime to log a walk or run between Dec 21 and Dec 27 (or drop a GPX/TCX file to auto-fill).'
          }
        </p>
        <form id="clog-form">
          ${
            adminMode
              ? `<div class="field">
                  <label for="cl-target-handle">Runner</label>
                  <select id="cl-target-handle" required>
                    ${sortedMembers
                      .map(
                        (m) =>
                          `<option value="${esc(m.handle)}">${esc(m.name || m.handle)} (@${esc(m.handle)})${m.stravaConnected ? '' : ' · Manual'}</option>`
                      )
                      .join('')}
                  </select>
                </div>`
              : ''
          }
          <div class="field" style="background:var(--paper-2);border:1px dashed var(--rule-2);border-radius:8px;padding:.75rem .9rem;margin-bottom:.9rem">
            <label for="cl-file" style="margin-bottom:.3rem">Auto-fill from GPX / TCX file (optional)</label>
            <input id="cl-file" type="file" accept=".gpx,.tcx,.xml" style="font-size:.82rem">
            <div id="cl-file-status" style="font-size:.78rem;color:var(--ink-2);margin-top:.3rem">Parses distance, duration, elevation, and date right in your browser.</div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="cl-date">Challenge Day</label>
              <select id="cl-date" required>
                <option value="2026-12-21" ${defaultDate === '2026-12-21' ? 'selected' : ''}>Mon, Dec 21 (Day 1)</option>
                <option value="2026-12-22" ${defaultDate === '2026-12-22' ? 'selected' : ''}>Tue, Dec 22 (Day 2)</option>
                <option value="2026-12-23" ${defaultDate === '2026-12-23' ? 'selected' : ''}>Wed, Dec 23 (Day 3)</option>
                <option value="2026-12-24" ${defaultDate === '2026-12-24' ? 'selected' : ''}>Thu, Dec 24 (Day 4)</option>
                <option value="2026-12-25" ${defaultDate === '2026-12-25' ? 'selected' : ''}>Fri, Dec 25 (Day 5)</option>
                <option value="2026-12-26" ${defaultDate === '2026-12-26' ? 'selected' : ''}>Sat, Dec 26 (Day 6)</option>
                <option value="2026-12-27" ${defaultDate === '2026-12-27' ? 'selected' : ''}>Sun, Dec 27 (Day 7)</option>
              </select>
            </div>
            <div class="field">
              <label for="cl-sport">Activity Type</label>
              <select id="cl-sport">
                <option value="run">Run</option>
                <option value="walk">Walk / Hike</option>
              </select>
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="cl-dist">Distance (${isMetric ? 'km' : 'miles'})</label>
              <input id="cl-dist" type="number" step="0.01" min="0.1" max="80" required value="${isMetric ? '11.3' : '7.0'}">
            </div>
            <div class="field">
              <label for="cl-min">Duration (minutes)</label>
              <input id="cl-min" type="number" min="1" max="1440" placeholder="65">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="cl-name">Title (optional)</label>
              <input id="cl-name" type="text" maxlength="120" placeholder="Morning 7x7 Loop">
            </div>
            <div class="field">
              <label for="cl-elev">Elevation (${isMetric ? 'm' : 'ft'}, optional)</label>
              <input id="cl-elev" type="number" min="0" max="30000" placeholder="250">
            </div>
          </div>
          <div class="field">
            <label for="cl-strava-url">Strava Activity Link (optional)</label>
            <input id="cl-strava-url" type="url" maxlength="200" placeholder="https://www.strava.com/activities/1234567890">
          </div>
          <div id="clog-err" style="color:var(--bib);font-size:.86rem;margin-bottom:.8rem" hidden></div>
          <div style="display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem">
            <button type="button" class="btn btn-quiet" id="clog-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="clog-submit">${adminMode ? 'Save Runner Check-In' : 'Save Check-In'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => closeModal();
  root.querySelector('#clog-close').onclick = close;
  root.querySelector('#clog-cancel').onclick = close;
  root.querySelector('#clog-backdrop').onclick = (e) => {
    if (e.target.id === 'clog-backdrop') close();
  };

  root.querySelector('#cl-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const statusEl = root.querySelector('#cl-file-status');
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseGpxOrTcx(text);
      const distOut = isMetric ? +(parsed.miles * 1.609344).toFixed(2) : parsed.miles;
      root.querySelector('#cl-dist').value = String(distOut);
      root.querySelector('#cl-sport').value = parsed.sport === 'walk' ? 'walk' : 'run';
      if (parsed.minutes) root.querySelector('#cl-min').value = String(parsed.minutes);
      if (parsed.elevationFt > 0) {
        const elevOut = isMetric ? Math.round(parsed.elevationFt / 3.28084) : parsed.elevationFt;
        root.querySelector('#cl-elev').value = String(elevOut);
      }
      if (parsed.name) root.querySelector('#cl-name').value = parsed.name;

      const dateSel = root.querySelector('#cl-date');
      const hasDateOption = parsed.date && [...dateSel.options].some((o) => o.value === parsed.date);
      if (hasDateOption) {
        dateSel.value = parsed.date;
        statusEl.textContent = `Auto-filled from ${file.name} (${distOut} ${isMetric ? 'km' : 'mi'} on ${parsed.date}).`;
      } else {
        statusEl.textContent = `Auto-filled stats from ${file.name} (${distOut} ${isMetric ? 'km' : 'mi'})—please double-check the Challenge Day.`;
      }
      statusEl.style.color = 'var(--moss)';
    } catch (err) {
      statusEl.textContent = err.message || 'Could not parse GPX/TCX file.';
      statusEl.style.color = 'var(--bib)';
    }
  });

  root.querySelector('#clog-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = root.querySelector('#clog-submit');
    const errEl = root.querySelector('#clog-err');
    errEl.hidden = true;

    const rawDist = parseFloat(root.querySelector('#cl-dist').value);
    const miles = isMetric ? rawDist / 1.609344 : rawDist;
    const rawElev = parseFloat(root.querySelector('#cl-elev').value) || 0;
    const elevationFt = isMetric ? Math.round(rawElev * 3.28084) : Math.round(rawElev);
    const targetHandle = adminMode ? root.querySelector('#cl-target-handle')?.value || '' : '';
    const stravaUrl = root.querySelector('#cl-strava-url')?.value.trim() || '';

    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      await apiFetch('/api/challenges/7x7/log', {
        method: 'POST',
        body: JSON.stringify({
          ...(targetHandle ? { targetHandle } : {}),
          date: root.querySelector('#cl-date').value,
          sport: root.querySelector('#cl-sport').value,
          miles: +miles.toFixed(2),
          minutes: parseInt(root.querySelector('#cl-min').value, 10) || undefined,
          elevationFt,
          name: root.querySelector('#cl-name').value.trim(),
          stravaUrl,
        }),
      });
      closeModal();
      showToast(
        targetHandle ? `Check-in logged for @${esc(targetHandle)}!` : 'Check-in logged on the 7×7 board!',
        'good'
      );
      await onLogged();
    } catch (err) {
      errEl.textContent = err.message || 'Could not log activity.';
      errEl.hidden = false;
      btn.disabled = false;
      btn.textContent = adminMode ? 'Save Runner Check-In' : 'Save Check-In';
    }
  });
}

export function openEditorDrawer({ tab = 'profile', profile, races, photos, config, onRefresh }) {
  const root = document.getElementById('modal-root');
  let activeTab = tab;
  let editingRaceId = null;

  function render() {
    const shareUrl = `${window.location.origin}/@${profile.handle}`;
    root.innerHTML = `
      <div class="drawer-backdrop" id="drawer-backdrop">
        <div class="drawer" role="dialog" aria-modal="true" aria-label="Edit Runner Page">
          <div class="drawer-head">
            <h2>Edit /@${esc(profile.handle)}</h2>
            <button type="button" class="btn btn-sm btn-quiet" id="drawer-close">Done</button>
          </div>
          <div class="drawer-tabs" role="tablist">
            <button type="button" role="tab" data-tab="strava" aria-selected="${activeTab === 'strava'}">Strava &amp; Data</button>
            <button type="button" role="tab" data-tab="profile" aria-selected="${activeTab === 'profile'}">Profile</button>
            <button type="button" role="tab" data-tab="races" aria-selected="${activeTab === 'races'}">Races (${races.length})</button>
            <button type="button" role="tab" data-tab="photos" aria-selected="${activeTab === 'photos'}">Photos (${photos.length})</button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </div>
      </div>
    `;

    root.querySelector('#drawer-close').onclick = closeModal;
    root.querySelector('#drawer-backdrop').onclick = (e) => {
      if (e.target.id === 'drawer-backdrop') closeModal();
    };
    root.querySelectorAll('.drawer-tabs button').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.tab;
        editingRaceId = null;
        render();
      };
    });

    const body = root.querySelector('#drawer-body');
    if (activeTab === 'strava') renderStravaTab(body, shareUrl);
    else if (activeTab === 'profile') renderProfileTab(body, shareUrl);
    else if (activeTab === 'races') renderRacesTab(body);
    else if (activeTab === 'photos') renderPhotosTab(body);
  }

  function renderStravaTab(body, shareUrl) {
    body.innerHTML = `
      <div class="editor-card">
        <h4>Your Shareable Page</h4>
        <div class="url-box">
          <span>${esc(shareUrl)}</span>
          <button type="button" class="btn btn-sm btn-quiet" id="ed-copy-url">Copy</button>
        </div>
      </div>

      <div class="editor-card">
        <h4>Connect with Strava (Automatic Sync)</h4>
        ${
          profile.stravaConnected
            ? `<p>Strava is connected${profile.lastSyncedAt ? ` · last synced ${new Date(profile.lastSyncedAt).toLocaleString()}` : ''}. New runs sync automatically via webhook, or pull right now:</p>
               <div style="display:flex;gap:.55rem;flex-wrap:wrap">
                 <button type="button" class="btn btn-strava" id="ed-sync-inc">Sync New Activities</button>
                 <button type="button" class="btn btn-quiet" id="ed-sync-full">Full Resync &amp; More PRs</button>
                 <button type="button" class="btn btn-danger btn-sm" id="ed-disconnect">Disconnect</button>
               </div>`
            : `<p>${
                config.stravaConfigured
                  ? 'Link your Strava account in one click. Only public/follower activities are read; GPS maps and private runs are never imported.'
                  : 'Strava OAuth credentials (<code>STRAVA_CLIENT_ID</code> &amp; <code>STRAVA_CLIENT_SECRET</code>) are not configured on this deployment yet. You can still import a Strava CSV or load sample runs below right now.'
              }</p>
               ${stravaConnectButtonHTML({ id: 'ed-connect-strava', disabled: !config.stravaConfigured })}`
        }
      </div>

      <div class="editor-card">
        <h4>Import Strava Export CSV (No API Key Needed)</h4>
        <p>Upload <code>activities.csv</code> from your Strava bulk data export (or any compatible CSV) to populate your entire history immediately.</p>
        <input type="file" id="ed-csv-file" accept=".csv,text/csv" style="margin-bottom:.75rem;color:var(--ink-2)">
        <div><button type="button" class="btn" id="ed-csv-upload">Upload CSV</button></div>
      </div>

      <div class="editor-card">
        <h4>Test with Sample Runs</h4>
        <p>Want to preview charts, personal bests, and the Crew leaderboard right away? Populate realistic multi-sport sample data (can be overwritten by Strava anytime).</p>
        <button type="button" class="btn btn-quiet" id="ed-load-demo">Load Sample Runs</button>
      </div>
    `;

    body.querySelector('#ed-copy-url').onclick = async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Profile link copied!', 'good');
      } catch {
        showToast(esc(shareUrl));
      }
    };

    body.querySelector('#ed-connect-strava')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Redirecting to Strava…';
      try {
        const { url } = await apiFetch(`/api/strava/auth-url?handle=${encodeURIComponent(profile.handle)}`);
        window.location.href = url;
      } catch (err) {
        showToast(esc(err.message), 'bad');
        btn.disabled = false;
        btn.textContent = 'Connect with Strava';
      }
    });

    const doSync = async (full, btn) => {
      btn.disabled = true;
      const orig = btn.textContent;
      btn.textContent = 'Syncing Strava…';
      try {
        const res = await apiFetch('/api/strava/sync', {
          method: 'POST',
          body: JSON.stringify({ handle: profile.handle, full }),
        });
        showToast(`Synced ${res.totalActivities} activities (${res.prsCount} PRs).`, 'good');
        await onRefresh();
        render();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    };

    body.querySelector('#ed-sync-inc')?.addEventListener('click', (e) => doSync(false, e.currentTarget));
    body.querySelector('#ed-sync-full')?.addEventListener('click', (e) => doSync(true, e.currentTarget));

    body.querySelector('#ed-disconnect')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        await apiFetch('/api/strava/disconnect', {
          method: 'POST',
          body: JSON.stringify({ handle: profile.handle }),
        });
        profile.stravaConnected = false;
        showToast('Strava disconnected.');
        await onRefresh();
        render();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      }
    });

    body.querySelector('#ed-csv-upload').onclick = async (e) => {
      const file = body.querySelector('#ed-csv-file').files?.[0];
      if (!file) {
        showToast('Choose a CSV file first.', 'bad');
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Importing…';
      try {
        const csv = await file.text();
        const res = await apiFetch('/api/activities/import', {
          method: 'POST',
          body: JSON.stringify({ handle: profile.handle, csv }),
        });
        showToast(`Imported ${res.imported} activities!`, 'good');
        await onRefresh();
        closeModal();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Upload CSV';
      }
    };

    body.querySelector('#ed-load-demo').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Generating runs…';
      try {
        const res = await apiFetch('/api/activities/demo', {
          method: 'POST',
          body: JSON.stringify({ handle: profile.handle }),
        });
        showToast(`Loaded ${res.seeded} sample activities and PRs!`, 'good');
        await onRefresh();
        closeModal();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Load Sample Runs';
      }
    };
  }

  function renderProfileTab(body) {
    body.innerHTML = `
      <form id="ed-profile-form">
        <div class="field-row">
          <div class="field">
            <label for="p-name">Display name</label>
            <input id="p-name" type="text" required maxlength="80" value="${esc(profile.name || '')}">
          </div>
          <div class="field">
            <label for="p-city">Based in</label>
            <input id="p-city" type="text" maxlength="80" value="${esc(profile.basedIn || '')}">
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="p-since">Running since (year)</label>
            <input id="p-since" type="number" min="1950" max="2030" value="${profile.runningSince ?? ''}">
          </div>
          <div class="field">
            <label for="p-units">Default units</label>
            <select id="p-units">
              <option value="imperial" ${profile.units !== 'metric' ? 'selected' : ''}>Miles &amp; feet</option>
              <option value="metric" ${profile.units === 'metric' ? 'selected' : ''}>Kilometers &amp; meters</option>
            </select>
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="p-tz">Time zone</label>
            <input id="p-tz" type="text" maxlength="64" value="${esc(profile.timezone || 'America/Los_Angeles')}">
          </div>
          <div class="field">
            <label for="p-maxhr">Max heart rate (bpm)</label>
            <input id="p-maxhr" type="number" min="120" max="230" value="${Number(profile.maxHr) || 190}">
            <div class="hint">Calibrates your 5 HR zones chart.</div>
          </div>
        </div>
        <div class="field">
          <label for="p-strava-url">Strava profile URL (optional)</label>
          <input id="p-strava-url" type="url" maxlength="200" placeholder="https://www.strava.com/athletes/12345" value="${esc(profile.stravaProfileUrl || '')}">
        </div>
        <label class="check-row">
          <input type="checkbox" id="p-hr" ${profile.showHeartRate !== false ? 'checked' : ''}>
          <span>Show heart rate data<small>Hide to keep heart rate off your page.</small></span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="p-only-pub" ${profile.onlyPublicActivities ? 'checked' : ''}>
          <span>Only sync Strava "Everyone" activities<small>Skips "Followers only" activities on future syncs.</small></span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="p-public" ${profile.isPublic !== false ? 'checked' : ''}>
          <span>Public page &amp; Crew hub listing<small>Uncheck to make your page private (only visible to you).</small></span>
        </label>
        <button type="submit" class="btn btn-primary" id="p-save">Save Profile</button>
      </form>
    `;

    body.querySelector('#ed-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#p-save');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        const sinceRaw = body.querySelector('#p-since').value.trim();
        const isPublic = body.querySelector('#p-public').checked;
        const patch = {
          name: body.querySelector('#p-name').value.trim() || profile.handle,
          basedIn: body.querySelector('#p-city').value.trim(),
          runningSince: sinceRaw ? parseInt(sinceRaw, 10) : null,
          units: body.querySelector('#p-units').value === 'metric' ? 'metric' : 'imperial',
          timezone: body.querySelector('#p-tz').value.trim() || 'America/Los_Angeles',
          maxHr: Math.min(230, Math.max(120, parseInt(body.querySelector('#p-maxhr').value, 10) || 190)),
          stravaProfileUrl: body.querySelector('#p-strava-url').value.trim(),
          showHeartRate: body.querySelector('#p-hr').checked,
          onlyPublicActivities: body.querySelector('#p-only-pub').checked,
          isPublic,
          updatedAt: new Date().toISOString(),
        };

        try {
          await updateDoc(doc(db, 'profiles', profile.handle), patch);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `profiles/${profile.handle}`);
        }

        // Keep race, photo, and compiled activityLog visibility in sync
        if (isPublic !== profile.isPublic) {
          await apiFetch('/api/profile/sync-visibility', {
            method: 'POST',
            body: JSON.stringify({ handle: profile.handle, isPublic }),
          });
          await Promise.all([
            ...races.map((r) =>
              updateDoc(doc(db, 'races', r.id), { isPublic, updatedAt: patch.updatedAt }).catch(() => {})
            ),
            ...photos.map((p) => updateDoc(doc(db, 'photos', p.id), { isPublic }).catch(() => {})),
          ]);
        }

        Object.assign(profile, patch);
        showToast('Profile saved.', 'good');
        await onRefresh();
        render();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Profile';
      }
    });
  }

  function renderRacesTab(body) {
    const editing = races.find((r) => r.id === editingRaceId) || null;
    body.innerHTML = `
      <div class="item-list">
        ${
          races.length === 0
            ? '<p style="color:var(--ink-2);font-size:.88rem">No races yet. Add your next target race below to pin a countdown bib.</p>'
            : races
                .map(
                  (r) => `<div class="item-row">
                    <div class="item-row-info">
                      <strong>${esc(r.name)}</strong>
                      <span>${esc(r.date)}${r.event ? ` · ${esc(r.event)}` : ''}${r.location ? ` · ${esc(r.location)}` : ''}</span>
                    </div>
                    <div class="item-row-actions">
                      <button type="button" class="btn btn-sm btn-quiet" data-edit-race="${esc(r.id)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-race="${esc(r.id)}">Delete</button>
                    </div>
                  </div>`
                )
                .join('')
        }
      </div>

      <div class="editor-card">
        <h4>${editing ? `Edit "${esc(editing.name)}"` : 'Add a Race Bib'}</h4>
        <form id="ed-race-form">
          <div class="field-row">
            <div class="field">
              <label for="r-name">Race name</label>
              <input id="r-name" type="text" required maxlength="100" placeholder="Seattle Marathon" value="${esc(editing?.name || '')}">
            </div>
            <div class="field">
              <label for="r-date">Date</label>
              <input id="r-date" type="date" required value="${esc(editing?.date || '')}">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="r-event">Event / distance label</label>
              <input id="r-event" type="text" maxlength="60" placeholder="Full marathon" value="${esc(editing?.event || '')}">
            </div>
            <div class="field">
              <label for="r-type">Type</label>
              <input id="r-type" type="text" maxlength="40" placeholder="Road run" value="${esc(editing?.type || 'Road run')}">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="r-time">Start time (optional)</label>
              <input id="r-time" type="time" value="${esc(editing?.startTime || '')}">
            </div>
            <div class="field">
              <label for="r-loc">Location</label>
              <input id="r-loc" type="text" maxlength="80" placeholder="Seattle, WA" value="${esc(editing?.location || '')}">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="r-dist">Course distance</label>
              <input id="r-dist" type="text" maxlength="30" placeholder="26.2 mi" value="${esc(editing?.distance || '')}">
            </div>
            <div class="field">
              <label for="r-elev">Elevation gain</label>
              <input id="r-elev" type="text" maxlength="30" placeholder="~800 ft" value="${esc(editing?.elevation || '')}">
            </div>
          </div>
          <div class="field">
            <label for="r-note">Course note (shown on back of bib)</label>
            <input id="r-note" type="text" maxlength="220" placeholder="Rolling city course with bridge climbs" value="${esc(editing?.courseNote || '')}">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="r-web">Website (optional)</label>
              <input id="r-web" type="url" maxlength="240" placeholder="https://..." value="${esc(editing?.website || '')}">
            </div>
            <div class="field">
              <label for="r-color">Bib color</label>
              <select id="r-color">
                ${BAND_COLORS.map(
                  (c, idx) =>
                    `<option value="${c}" ${(editing?.color || BAND_COLORS[races.length % BAND_COLORS.length]) === c ? 'selected' : ''}>Color ${idx + 1} (${c})</option>`
                ).join('')}
              </select>
            </div>
          </div>
          <div style="display:flex;gap:.55rem">
            <button type="submit" class="btn btn-primary" id="r-save">${editing ? 'Save Changes' : 'Add Race'}</button>
            ${editing ? '<button type="button" class="btn btn-quiet" id="r-cancel-edit">Cancel</button>' : ''}
          </div>
        </form>
      </div>
    `;

    body.querySelectorAll('[data-edit-race]').forEach((b) => {
      b.onclick = () => {
        editingRaceId = b.dataset.editRace;
        render();
      };
    });
    body.querySelectorAll('[data-del-race]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.delRace;
        try {
          await deleteDoc(doc(db, 'races', id));
          const idx = races.findIndex((x) => x.id === id);
          if (idx >= 0) races.splice(idx, 1);
          showToast('Race removed.');
          await onRefresh();
          render();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `races/${id}`);
        }
      };
    });
    body.querySelector('#r-cancel-edit')?.addEventListener('click', () => {
      editingRaceId = null;
      render();
    });

    body.querySelector('#ed-race-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#r-save');
      btn.disabled = true;
      const nowIso = new Date().toISOString();
      const name = body.querySelector('#r-name').value.trim();
      const payload = {
        ownerId: auth.currentUser.uid,
        handle: profile.handle,
        runnerName: profile.name || profile.handle,
        isPublic: profile.isPublic !== false,
        name,
        shortName: name.slice(0, 20),
        event: body.querySelector('#r-event').value.trim(),
        type: body.querySelector('#r-type').value.trim() || 'Road run',
        date: body.querySelector('#r-date').value,
        startTime: body.querySelector('#r-time').value,
        location: body.querySelector('#r-loc').value.trim(),
        distance: body.querySelector('#r-dist').value.trim(),
        elevation: body.querySelector('#r-elev').value.trim(),
        elevationLabel: 'Elevation gain',
        courseNote: body.querySelector('#r-note').value.trim(),
        website: body.querySelector('#r-web').value.trim(),
        color: body.querySelector('#r-color').value,
        updatedAt: nowIso,
      };
      try {
        if (editing) {
          await updateDoc(doc(db, 'races', editing.id), payload);
          Object.assign(editing, payload);
          editingRaceId = null;
          showToast('Race updated.', 'good');
        } else {
          const ref = await addDoc(collection(db, 'races'), { ...payload, createdAt: nowIso });
          races.push({ id: ref.id, ...payload, createdAt: nowIso });
          showToast('Race bib added!', 'good');
        }
        await onRefresh();
        render();
      } catch (err) {
        showToast(esc(err.message), 'bad');
        handleFirestoreError(err, OperationType.WRITE, 'races');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderPhotosTab(body) {
    const canAdd = photos.length < 15;
    body.innerHTML = `
      <div class="editor-card">
        <h4>Upload Photo (${photos.length}/15)</h4>
        <p>Photos are automatically compressed in your browser to fast WebP before uploading.</p>
        ${
          canAdd
            ? `<div class="field">
                <label for="ph-file">Choose image</label>
                <input id="ph-file" type="file" accept="image/*">
              </div>
              <div class="field-row">
                <div class="field">
                  <label for="ph-caption">Caption (optional)</label>
                  <input id="ph-caption" type="text" maxlength="160" placeholder="Seattle Marathon finish, 2026">
                </div>
                <div class="field">
                  <label for="ph-sport">Sport tab (optional)</label>
                  <select id="ph-sport">
                    <option value="">Every sport tab</option>
                    <option value="run">Runs only</option>
                    <option value="ride">Rides only</option>
                    <option value="swim">Swims only</option>
                    <option value="walk">Walks &amp; hikes</option>
                  </select>
                </div>
              </div>
              <label class="check-row">
                <input type="checkbox" id="ph-hero" ${photos.length === 0 ? 'checked' : ''}>
                <span>Set as main hero photo at the top of my page</span>
              </label>
              <button type="button" class="btn btn-primary" id="ph-upload">Compress &amp; Upload</button>`
            : '<p>Maximum 15 photos per runner reached. Delete a photo below to add a new one.</p>'
        }
      </div>

      <div class="photo-thumb-grid">
        ${photos
          .map(
            (p) => `<div class="photo-thumb-card">
              <img src="${esc(p.dataUrl)}" alt="${esc(p.caption || '')}">
              <div class="photo-thumb-meta">
                <div>${esc(p.caption || 'No caption')}${p.isHero ? ' · <strong>Hero</strong>' : ''}</div>
                <div class="photo-thumb-actions">
                  ${!p.isHero ? `<button type="button" class="btn btn-sm btn-quiet" data-hero-photo="${esc(p.id)}">Set Hero</button>` : ''}
                  <button type="button" class="btn btn-sm btn-danger" data-del-photo="${esc(p.id)}">Remove</button>
                </div>
              </div>
            </div>`
          )
          .join('')}
      </div>
    `;

    body.querySelector('#ph-upload')?.addEventListener('click', async (e) => {
      const file = body.querySelector('#ph-file').files?.[0];
      if (!file) {
        showToast('Pick an image file first.', 'bad');
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Compressing & saving…';
      try {
        const dataUrl = await compressImageToWebP(file);
        const caption = body.querySelector('#ph-caption').value.trim();
        const sport = body.querySelector('#ph-sport').value;
        const isHero = body.querySelector('#ph-hero').checked;
        const nowIso = new Date().toISOString();

        const docData = {
          ownerId: auth.currentUser.uid,
          handle: profile.handle,
          isPublic: profile.isPublic !== false,
          dataUrl,
          caption,
          sport,
          isHero,
          createdAt: nowIso,
        };
        const ref = await addDoc(collection(db, 'photos'), docData);
        if (isHero) {
          await Promise.all(
            photos.filter((x) => x.isHero).map((x) => updateDoc(doc(db, 'photos', x.id), { isHero: false }))
          );
          photos.forEach((x) => (x.isHero = false));
          await updateDoc(doc(db, 'profiles', profile.handle), { heroPhotoUrl: dataUrl, updatedAt: nowIso });
          profile.heroPhotoUrl = dataUrl;
        }
        photos.unshift({ id: ref.id, ...docData });
        showToast('Photo uploaded!', 'good');
        await onRefresh();
        render();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Compress & Upload';
      }
    });

    body.querySelectorAll('[data-hero-photo]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.heroPhoto;
        const target = photos.find((p) => p.id === id);
        if (!target) return;
        try {
          await Promise.all(
            photos.filter((x) => x.isHero).map((x) => updateDoc(doc(db, 'photos', x.id), { isHero: false }))
          );
          await updateDoc(doc(db, 'photos', id), { isHero: true });
          await updateDoc(doc(db, 'profiles', profile.handle), {
            heroPhotoUrl: target.dataUrl,
            updatedAt: new Date().toISOString(),
          });
          photos.forEach((x) => (x.isHero = x.id === id));
          profile.heroPhotoUrl = target.dataUrl;
          showToast('Hero photo updated!', 'good');
          await onRefresh();
          render();
        } catch (err) {
          showToast(esc(err.message), 'bad');
        }
      };
    });

    body.querySelectorAll('[data-del-photo]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.delPhoto;
        const target = photos.find((p) => p.id === id);
        try {
          await deleteDoc(doc(db, 'photos', id));
          const idx = photos.findIndex((x) => x.id === id);
          if (idx >= 0) photos.splice(idx, 1);
          if (target?.isHero) {
            const nextHero = photos[0]?.dataUrl || '';
            await updateDoc(doc(db, 'profiles', profile.handle), {
              heroPhotoUrl: nextHero,
              updatedAt: new Date().toISOString(),
            });
            profile.heroPhotoUrl = nextHero;
          }
          showToast('Photo removed.');
          await onRefresh();
          render();
        } catch (err) {
          showToast(esc(err.message), 'bad');
        }
      };
    });
  }

  render();
}
