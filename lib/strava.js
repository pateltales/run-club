import crypto from 'crypto';
import { syncChallengeMemberIfEnrolled } from './challenge.js';
import { generateDemoRoutePolyline } from '../src/polyline.js';

export const SPORT_OF = (t) => {
  const s = String(t || '');
  if (/Run$|^Run|Wheelchair/i.test(s)) return 'run';
  if (/Ride|Velomobile|Handcycle|Cycling|Bike/i.test(s)) return 'ride';
  if (/Swim/i.test(s)) return 'swim';
  if (/Walk|Hike/i.test(s)) return 'walk';
  if (/Ski|Snowboard|Snowshoe|IceSkate/i.test(s)) return 'snow';
  if (/Kayak|Canoe|Row|Paddl|Surf|Sail|Windsurf|Kitesurf/i.test(s)) return 'water';
  return 'workout';
};

const pad = (n) => String(n).padStart(2, '0');
export const hms = (s) => {
  s = Math.max(0, Math.round(Number(s) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

export function getStravaEnv() {
  return {
    clientId: (process.env.STRAVA_CLIENT_ID || '').trim(),
    clientSecret: (process.env.STRAVA_CLIENT_SECRET || '').trim(),
    verifyToken: (process.env.STRAVA_WEBHOOK_VERIFY_TOKEN || 'run-club-webhook-verify').trim(),
    stateSecret: (
      process.env.OAUTH_STATE_SECRET ||
      process.env.STRAVA_CLIENT_SECRET ||
      'run-club-dev-state-secret'
    ).trim(),
  };
}

export function isStravaConfigured() {
  const { clientId, clientSecret } = getStravaEnv();
  return Boolean(clientId && clientSecret);
}

export function signOAuthState(payload) {
  const { stateSecret } = getStravaEnv();
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', stateSecret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyOAuthState(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const { stateSecret } = getStravaEnv();
  const expected = crypto.createHmac('sha256', stateSecret).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function mapStravaActivity(a, opts = {}) {
  const sport_type = a.sport_type || a.type || 'Workout';
  const sport = SPORT_OF(sport_type);
  const distance_m = Math.round(Number(a.distance) || 0);
  const miles = distance_m / 1609.344;
  const out = {
    id: String(a.id),
    name: String(a.name || sport_type).slice(0, 140),
    date: String(a.start_date_local || a.start_date || '').slice(0, 10),
    sport,
    sport_type,
    distance_m,
    distance_miles: +miles.toFixed(2),
    moving_time: Math.round(Number(a.moving_time) || 0),
    elapsed_time: Math.round(Number(a.elapsed_time || a.moving_time) || 0),
    elevation_gain_ft: Math.round((Number(a.total_elevation_gain) || 0) * 3.28084),
    is_race: a.workout_type === 1 || a.workout_type === 11,
    kudos: Math.round(Number(a.kudos_count) || 0),
    strava_url: a.id ? `https://www.strava.com/activities/${a.id}` : '',
  };
  const hourMatch = String(a.start_date_local || '').match(/T(\d{2}):/);
  if (hourMatch) {
    const h = Number(hourMatch[1]);
    if (Number.isFinite(h) && h >= 0 && h <= 23) out.start_hour = h;
  }
  const poly = a.map?.summary_polyline;
  if (typeof poly === 'string' && poly.length > 0 && poly.length <= 2500) {
    out.summary_polyline = poly;
  }
  if (opts.showHeartRate !== false && Number(a.average_heartrate) > 0) {
    out.average_heartrate = Math.round(Number(a.average_heartrate));
    if (Number(a.max_heartrate) > 0) {
      out.max_heartrate = Math.round(Number(a.max_heartrate));
    }
  }
  return out;
}

async function stravaFetch(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json error
  }
  if (!res.ok) {
    const msg = json?.message || text.slice(0, 200) || `HTTP ${res.status}`;
    const err = new Error(`Strava API ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function exchangeStravaCode(code) {
  const { clientId, clientSecret } = getStravaEnv();
  return stravaFetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
    }),
  });
}

export async function refreshStravaToken(refreshToken) {
  const { clientId, clientSecret } = getStravaEnv();
  return stravaFetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
}

export async function ensureFreshToken(db, uid, tokenDoc) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (tokenDoc.accessToken && tokenDoc.expiresAt > nowSec + 300) {
    return tokenDoc;
  }
  const refreshed = await refreshStravaToken(tokenDoc.refreshToken);
  const updated = {
    ...tokenDoc,
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token || tokenDoc.refreshToken,
    expiresAt: Number(refreshed.expires_at) || nowSec + 21600,
    updatedAt: new Date().toISOString(),
  };
  await db.collection('stravaTokens').doc(uid).set(updated, { merge: true });
  return updated;
}

export function extractStravaAvatar(athlete) {
  const candidates = [athlete?.profile, athlete?.profile_medium];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const url = raw.trim();
    // Strava returns relative placeholder paths like "avatar/athlete/large.png" when an athlete has no photo
    if (/^https:\/\//i.test(url) && !/\/avatar\/athlete\//i.test(url) && url.length <= 500) {
      return url;
    }
  }
  return '';
}

export async function fetchStravaAthlete(db, uid, tokenDoc) {
  const fresh = await ensureFreshToken(db, uid, tokenDoc);
  return stravaFetch('https://www.strava.com/api/v3/athlete', {
    headers: { Authorization: `Bearer ${fresh.accessToken}` },
  });
}

/**
 * Revoke the athlete's Strava OAuth authorization on Strava's servers so the app
 * is removed from their Connected Apps and their connected-athlete slot is freed.
 * Uses Strava's recommended POST /oauth/revoke (HTTP Basic auth) with a fallback
 * to POST /oauth/deauthorize.
 */
export async function revokeStravaAuthorization(db, uid, tokenDoc) {
  if (!tokenDoc || !isStravaConfigured()) {
    return { revoked: false, reason: 'no_token' };
  }
  const { clientId, clientSecret } = getStravaEnv();

  // 1. Recommended endpoint (effective June 1, 2026): POST /oauth/revoke
  const primaryToken = tokenDoc.refreshToken || tokenDoc.accessToken;
  if (primaryToken) {
    try {
      const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
      const body = new URLSearchParams({
        token: primaryToken,
        token_type_hint: tokenDoc.refreshToken ? 'refresh_token' : 'access_token',
      });
      const res = await fetch('https://www.strava.com/oauth/revoke', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      if (res.ok) {
        return { revoked: true, endpoint: 'revoke' };
      }
      const txt = await res.text().catch(() => '');
      console.warn(`Strava /oauth/revoke returned ${res.status}: ${txt.slice(0, 160)}`);
    } catch (err) {
      console.warn('Strava /oauth/revoke failed:', err.message);
    }
  }

  // 2. Fallback: POST /oauth/deauthorize with a fresh access token
  try {
    const fresh = await ensureFreshToken(db, uid, tokenDoc);
    if (!fresh?.accessToken) return { revoked: false, reason: 'no_access_token' };
    const body = new URLSearchParams({ access_token: fresh.accessToken });
    const res = await fetch('https://www.strava.com/oauth/deauthorize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fresh.accessToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (res.ok) {
      return { revoked: true, endpoint: 'deauthorize' };
    }
    const txt = await res.text().catch(() => '');
    console.warn(`Strava /oauth/deauthorize returned ${res.status}: ${txt.slice(0, 160)}`);
    return { revoked: false, status: res.status };
  } catch (err) {
    console.warn('Strava /oauth/deauthorize failed:', err.message);
    return { revoked: false, error: err.message };
  }
}

const BEST_NAMES = {
  '5k': '5k',
  '10k': '10k',
  'half-marathon': 'half_marathon',
  marathon: 'marathon',
};

function selectSmartPrCandidates(runs, checkedSet, limit) {
  const unchecked = runs.filter(
    (r) => (r.distance_m || 0) >= 5000 && !checkedSet.has(String(r.id))
  );
  if (!unchecked.length || limit <= 0) return [];

  const picked = new Map();
  const add = (r) => {
    if (picked.size < limit && !picked.has(String(r.id))) {
      picked.set(String(r.id), r);
    }
  };

  // 1. Prioritize runs explicitly tagged as races
  unchecked
    .filter((r) => r.is_race)
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach(add);

  // 2. Prioritize top fastest runs in each PR distance band
  const bands = [
    [5000, 9999],
    [10000, 21096],
    [21097, 42194],
    [42195, 1e9],
  ];
  for (const [lo, hi] of bands) {
    unchecked
      .filter((r) => r.distance_m >= lo && r.distance_m <= hi && r.moving_time > 0)
      .sort((a, b) => a.moving_time / a.distance_m - b.moving_time / b.distance_m)
      .slice(0, 3)
      .forEach(add);
  }

  // 3. Fill remaining budget with newest unchecked 5k+ runs
  unchecked
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach(add);

  return [...picked.values()];
}

export function computeProfileSummary(activities, timezone = 'America/Los_Angeles') {
  const now = new Date();
  let todayStr;
  try {
    todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    todayStr = now.toISOString().slice(0, 10);
  }
  const todayMs = Date.parse(`${todayStr}T12:00:00Z`);
  const weekAgoStr = new Date(todayMs - 6 * 864e5).toISOString().slice(0, 10);
  const yearPrefix = todayStr.slice(0, 4);

  let weeklyMiles = 0;
  let weeklyRuns = 0;
  let ytdMiles = 0;

  for (const a of activities) {
    const miles = Number(a.distance_miles) || 0;
    if (a.date >= weekAgoStr && a.date <= todayStr) {
      if (a.sport === 'run') {
        weeklyMiles += miles;
        weeklyRuns += 1;
      }
    }
    if (a.date && a.date.startsWith(yearPrefix) && a.sport === 'run') {
      ytdMiles += miles;
    }
  }

  const sorted = [...activities].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const latest = sorted[0] || null;

  return {
    weeklyMiles: +weeklyMiles.toFixed(1),
    weeklyRuns,
    ytdMiles: +ytdMiles.toFixed(1),
    totalActivities: activities.length,
    latestActivityName: latest ? String(latest.name).slice(0, 140) : '',
    latestActivityDate: latest ? String(latest.date).slice(0, 20) : '',
    latestActivityMiles: latest ? +(Number(latest.distance_miles) || 0).toFixed(1) : 0,
  };
}

export async function syncAthleteFromStrava(
  db,
  uid,
  profile,
  tokenDoc,
  { full = false, maxPrChecks = 10 } = {}
) {
  const fresh = await ensureFreshToken(db, uid, tokenDoc);
  const headers = { Authorization: `Bearer ${fresh.accessToken}` };

  const athlete = await stravaFetch('https://www.strava.com/api/v3/athlete', { headers });
  const logRef = db.collection('activityLogs').doc(profile.handle);
  const logSnap = await logRef.get();
  const prevLog = logSnap.exists ? logSnap.data() : null;
  const existingMap = new Map(
    (prevLog?.activities || []).map((a) => [String(a.id), a])
  );

  // Incremental fetch unless full sync or no existing log
  const useAfter = !full && prevLog && fresh.lastActivityEpoch > 0;
  const afterParam = useAfter ? `&after=${Math.max(0, fresh.lastActivityEpoch - 3 * 86400)}` : '';

  const incoming = [];
  for (let page = 1; page <= 15; page++) {
    const batch = await stravaFetch(
      `https://www.strava.com/api/v3/athlete/activities?per_page=200&page=${page}${afterParam}`,
      { headers }
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    incoming.push(...batch);
    if (batch.length < 200) break;
  }

  let newestEpoch = fresh.lastActivityEpoch || 0;
  for (const a of incoming) {
    const ep = Math.floor(Date.parse(a.start_date || '') / 1000) || 0;
    if (ep > newestEpoch) newestEpoch = ep;

    const isPrivate =
      a.private ||
      a.visibility === 'only_me' ||
      (profile.onlyPublicActivities && a.visibility === 'followers_only');

    if (isPrivate) {
      existingMap.delete(String(a.id));
      continue;
    }
    existingMap.set(
      String(a.id),
      mapStravaActivity(a, { showHeartRate: profile.showHeartRate })
    );
  }

  // Sort newest first & keep at most 2,500 activities (and GPS polylines on newest 800) to stay well under Firestore's 1MB doc limit
  const activities = [...existingMap.values()]
    .filter((a) => a.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 2500)
    .map((a, idx) => {
      if (idx >= 800 && a.summary_polyline) {
        const { summary_polyline, ...rest } = a;
        return rest;
      }
      return a;
    });

  // Smart PR backfill
  const checkedIds = new Set((fresh.checkedBestEffortIds || []).map(String));
  const prsRaw = { ...(prevLog?.prs || {}) };
  const prCandidates = selectSmartPrCandidates(
    activities.filter((a) => a.sport === 'run'),
    checkedIds,
    maxPrChecks
  );

  for (const run of prCandidates) {
    try {
      const detail = await stravaFetch(
        `https://www.strava.com/api/v3/activities/${run.id}`,
        { headers }
      );
      for (const be of detail.best_efforts || []) {
        const key = BEST_NAMES[String(be.name || '').toLowerCase()];
        if (!key) continue;
        const sec = Math.round(Number(be.elapsed_time) || 0);
        if (!sec) continue;
        const cur = prsRaw[key];
        if (!cur || !cur.seconds || sec < cur.seconds) {
          prsRaw[key] = {
            seconds: sec,
            time: hms(sec),
            date: run.date,
            name: run.name,
            strava_url: run.strava_url,
          };
        }
      }
      checkedIds.add(String(run.id));
    } catch {
      break;
    }
  }

  const nowIso = new Date().toISOString();
  const stravaAvatarUrl = extractStravaAvatar(athlete);
  const logData = {
    handle: profile.handle,
    ownerId: uid,
    isPublic: profile.isPublic !== false,
    athlete: {
      name: `${athlete.firstname || ''} ${athlete.lastname || ''}`.trim(),
      city: athlete.city || '',
      state: athlete.state || '',
      country: athlete.country || '',
      avatarUrl: stravaAvatarUrl,
    },
    activities,
    prs: prsRaw,
    syncedAt: nowIso,
    updatedAt: nowIso,
  };

  await logRef.set(logData);

  const summary = computeProfileSummary(activities, profile.timezone);
  const profilePatch = {
    ...summary,
    stravaConnected: true,
    stravaAthleteId: Number(athlete.id) || fresh.athleteId || null,
    stravaAvatarUrl,
    lastSyncedAt: nowIso,
    updatedAt: nowIso,
  };
  if (!profile.basedIn && athlete.city) {
    profilePatch.basedIn = athlete.city;
  }
  if (!profile.stravaProfileUrl && athlete.id) {
    profilePatch.stravaProfileUrl = `https://www.strava.com/athletes/${athlete.id}`;
  }
  await db.collection('profiles').doc(profile.handle).set(profilePatch, { merge: true });

  await db.collection('stravaTokens').doc(uid).set(
    {
      lastActivityEpoch: newestEpoch,
      checkedBestEffortIds: [...checkedIds].slice(-1500),
      updatedAt: nowIso,
    },
    { merge: true }
  );

  await syncChallengeMemberIfEnrolled(
    db,
    uid,
    { ...profile, ...profilePatch },
    activities
  );

  return {
    syncedCount: incoming.length,
    totalActivities: activities.length,
    prsCount: Object.keys(prsRaw).length,
    syncedAt: nowIso,
  };
}

export async function syncSingleStravaActivity(db, uid, profile, tokenDoc, activityId, aspectType) {
  const logRef = db.collection('activityLogs').doc(profile.handle);
  const logSnap = await logRef.get();
  const prevLog = logSnap.exists
    ? logSnap.data()
    : { handle: profile.handle, ownerId: uid, isPublic: profile.isPublic !== false, athlete: {}, activities: [], prs: {} };

  const existingMap = new Map((prevLog.activities || []).map((a) => [String(a.id), a]));
  const prsRaw = { ...(prevLog.prs || {}) };

  if (aspectType === 'delete') {
    existingMap.delete(String(activityId));
  } else {
    const fresh = await ensureFreshToken(db, uid, tokenDoc);
    const headers = { Authorization: `Bearer ${fresh.accessToken}` };
    const detail = await stravaFetch(
      `https://www.strava.com/api/v3/activities/${activityId}`,
      { headers }
    );
    const isPrivate =
      detail.private ||
      detail.visibility === 'only_me' ||
      (profile.onlyPublicActivities && detail.visibility === 'followers_only');

    if (isPrivate) {
      existingMap.delete(String(activityId));
    } else {
      const mapped = mapStravaActivity(detail, { showHeartRate: profile.showHeartRate });
      existingMap.set(String(activityId), mapped);
      if (mapped.sport === 'run') {
        for (const be of detail.best_efforts || []) {
          const key = BEST_NAMES[String(be.name || '').toLowerCase()];
          if (!key) continue;
          const sec = Math.round(Number(be.elapsed_time) || 0);
          if (!sec) continue;
          const cur = prsRaw[key];
          if (!cur || !cur.seconds || sec < cur.seconds) {
            prsRaw[key] = {
              seconds: sec,
              time: hms(sec),
              date: mapped.date,
              name: mapped.name,
              strava_url: mapped.strava_url,
            };
          }
        }
      }
    }
  }

  const activities = [...existingMap.values()]
    .filter((a) => a.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 2500);
  const nowIso = new Date().toISOString();

  await logRef.set({
    ...prevLog,
    activities,
    prs: prsRaw,
    syncedAt: nowIso,
    updatedAt: nowIso,
  });

  const summary = computeProfileSummary(activities, profile.timezone);
  await db.collection('profiles').doc(profile.handle).set(
    { ...summary, lastSyncedAt: nowIso, updatedAt: nowIso },
    { merge: true }
  );

  await syncChallengeMemberIfEnrolled(
    db,
    uid,
    { ...profile, ...summary, stravaConnected: true },
    activities
  );
}

// ─── CSV Parser (Strava bulk export activities.csv) ──────────
function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseDateIso(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return '';
}

export function parseStravaCsv(csvText, opts = {}) {
  const lines = String(csvText || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (...names) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i !== -1) return i;
    }
    return -1;
  };

  const iId = idx('activity id', 'id');
  const iDate = idx('activity date', 'date', 'start date');
  const iName = idx('activity name', 'name', 'title');
  const iType = idx('activity type', 'sport type', 'type');
  const iMoving = idx('moving time', 'moving_time');
  const iElapsed = idx('elapsed time', 'elapsed_time');
  const iDist = idx('distance');
  const iElev = idx('elevation gain', 'total elevation gain');
  const iHr = idx('average heart rate', 'avg hr');
  const iMaxHr = idx('max heart rate', 'max hr');

  const activities = [];
  for (let r = 1; r < lines.length && activities.length < 2500; r++) {
    const cols = splitCsvLine(lines[r]);
    const date = parseDateIso(iDate >= 0 ? cols[iDate] : '');
    if (!date) continue;
    const sport_type = (iType >= 0 ? cols[iType] : 'Run').trim() || 'Run';
    const sport = SPORT_OF(sport_type);
    const rawDist = parseFloat(String(iDist >= 0 ? cols[iDist] : '0').replace(/,/g, '')) || 0;
    // Strava export CSV Distance is in km (often small like 8.42) or meters (if > 200 for runs/rides)
    const distance_m = rawDist > 200 ? Math.round(rawDist) : Math.round(rawDist * 1000);
    const distance_miles = +(distance_m / 1609.344).toFixed(2);
    const moving_time = Math.round(parseFloat(iMoving >= 0 ? cols[iMoving] : '0') || 0);
    const elapsed_time = Math.round(parseFloat(iElapsed >= 0 ? cols[iElapsed] : '0') || moving_time);
    const elevM = parseFloat(iElev >= 0 ? cols[iElev] : '0') || 0;
    const id = (iId >= 0 ? cols[iId] : '').trim() || `csv-${r}-${date}`;
    const name = ((iName >= 0 ? cols[iName] : '') || sport_type).trim().slice(0, 140);

    const item = {
      id,
      name,
      date,
      sport,
      sport_type,
      distance_m,
      distance_miles,
      moving_time,
      elapsed_time,
      elevation_gain_ft: Math.round(elevM * 3.28084),
      is_race: /\brace\b|\bmarathon\b|\b5k\b|\b10k\b|\bhalf\b/i.test(name),
      kudos: 0,
      strava_url: /^\d+$/.test(id) ? `https://www.strava.com/activities/${id}` : '',
    };

    const avgHr = Math.round(parseFloat(iHr >= 0 ? cols[iHr] : '0') || 0);
    if (opts.showHeartRate !== false && avgHr > 40) {
      item.average_heartrate = avgHr;
      const maxHr = Math.round(parseFloat(iMaxHr >= 0 ? cols[iMaxHr] : '0') || 0);
      if (maxHr > 40) item.max_heartrate = maxHr;
    }
    activities.push(item);
  }
  return activities.sort((a, b) => b.date.localeCompare(a.date));
}

// ─── Demo Activity Generator (for instant preview/testing) ───
export function generateDemoActivities(seedStr = 'runner') {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const runNames = [
    'Morning Green Lake Loop',
    'Easy Shakeout',
    'Tempo Progression',
    'Waterfront Threshold',
    'Discovery Park Trail Run',
    'Sunday Long Run',
    'Track 800m Repeats',
    'Evening Recovery Miles',
    'Bridge Hills & Strides',
    'Cedar River Out & Back',
  ];
  const rideNames = [
    'Mercer Island Loop',
    'Lake Washington Cruise',
    'Coffee Ride with Crew',
    'Snoqualmie Valley Spin',
  ];
  const workoutNames = ['Core & Mobility', 'Strength Session', 'Post-Run Yoga'];

  const activities = [];
  const today = new Date();
  let idCounter = 900000;

  for (let daysAgo = 0; daysAgo < 540; daysAgo++) {
    const d = new Date(today.getTime() - daysAgo * 864e5);
    const iso = d.toISOString().slice(0, 10);
    const dow = d.getDay();
    const r = rand();

    // ~4 runs per week
    if ((dow === 0 && r < 0.82) || (dow === 2 && r < 0.72) || (dow === 4 && r < 0.75) || (dow === 6 && r < 0.55)) {
      const isLong = dow === 0;
      const isRace = daysAgo === 42 || daysAgo === 190;
      const miles = isRace
        ? daysAgo === 42
          ? 13.15
          : 6.23
        : isLong
          ? +(9 + rand() * 8).toFixed(2)
          : +(3.2 + rand() * 5.2).toFixed(2);
      const paceSec = isRace
        ? Math.round(435 + rand() * 35)
        : Math.round(470 + rand() * 85 - (540 - daysAgo) * 0.04);
      const moving_time = Math.round(miles * paceSec);
      const elev = Math.round(miles * (isLong ? 45 + rand() * 75 : 20 + rand() * 50));
      const hr = Math.round(isRace ? 172 + rand() * 8 : isLong ? 148 + rand() * 14 : 138 + rand() * 20);
      const demoId = idCounter++;
      activities.push({
        id: String(demoId),
        name: isRace
          ? daysAgo === 42
            ? 'Autumn Half Marathon'
            : 'Summer 10K Classic'
          : runNames[Math.floor(rand() * runNames.length)],
        date: iso,
        start_hour: isLong ? 7 : r < 0.45 ? 6 : r > 0.85 ? 20 : 17,
        sport: 'run',
        sport_type: r < 0.18 ? 'TrailRun' : 'Run',
        distance_m: Math.round(miles * 1609.344),
        distance_miles: miles,
        moving_time,
        elapsed_time: Math.round(moving_time * 1.03),
        elevation_gain_ft: elev,
        is_race: isRace,
        kudos: Math.floor(8 + rand() * 32),
        average_heartrate: hr,
        max_heartrate: hr + 16,
        summary_polyline: generateDemoRoutePolyline(demoId),
        strava_url: 'https://www.strava.com',
      });
    } else if (dow === 5 && r < 0.35) {
      const miles = +(18 + rand() * 26).toFixed(1);
      const speed = 15 + rand() * 4;
      const moving_time = Math.round((miles / speed) * 3600);
      const demoId = idCounter++;
      activities.push({
        id: String(demoId),
        name: rideNames[Math.floor(rand() * rideNames.length)],
        date: iso,
        start_hour: 8,
        sport: 'ride',
        sport_type: 'Ride',
        distance_m: Math.round(miles * 1609.344),
        distance_miles: miles,
        moving_time,
        elapsed_time: Math.round(moving_time * 1.08),
        elevation_gain_ft: Math.round(miles * 35),
        is_race: false,
        kudos: Math.floor(5 + rand() * 18),
        average_heartrate: Math.round(134 + rand() * 18),
        summary_polyline: generateDemoRoutePolyline(demoId),
        strava_url: 'https://www.strava.com',
      });
    } else if (dow === 3 && r < 0.35) {
      const moving_time = Math.round(1800 + rand() * 2400);
      activities.push({
        id: String(idCounter++),
        name: workoutNames[Math.floor(rand() * workoutNames.length)],
        date: iso,
        sport: 'workout',
        sport_type: 'WeightTraining',
        distance_m: 0,
        distance_miles: 0,
        moving_time,
        elapsed_time: moving_time,
        elevation_gain_ft: 0,
        is_race: false,
        kudos: Math.floor(2 + rand() * 10),
        average_heartrate: Math.round(115 + rand() * 20),
        strava_url: 'https://www.strava.com',
      });
    }
  }

  activities.sort((a, b) => b.date.localeCompare(a.date));
  const halfRace = activities.find((a) => a.is_race && a.distance_miles > 12) || activities[0];
  const tenKRace = activities.find((a) => a.is_race && a.distance_miles < 10) || activities[5];

  const prs = {
    '5k': {
      seconds: 1295,
      time: hms(1295),
      date: tenKRace?.date || today.toISOString().slice(0, 10),
      name: tenKRace?.name || 'Summer 10K Classic',
      strava_url: 'https://www.strava.com',
    },
    '10k': {
      seconds: 2710,
      time: hms(2710),
      date: tenKRace?.date || today.toISOString().slice(0, 10),
      name: tenKRace?.name || 'Summer 10K Classic',
      strava_url: 'https://www.strava.com',
    },
    half_marathon: {
      seconds: 5920,
      time: hms(5920),
      date: halfRace?.date || today.toISOString().slice(0, 10),
      name: halfRace?.name || 'Autumn Half Marathon',
      strava_url: 'https://www.strava.com',
    },
  };

  return { activities, prs };
}
