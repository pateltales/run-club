import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { initializeApp as initAdmin, getApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  computeProfileSummary,
  exchangeStravaCode,
  extractStravaAvatar,
  fetchStravaAthlete,
  generateDemoActivities,
  getStravaEnv,
  isStravaConfigured,
  parseStravaCsv,
  revokeStravaAuthorization,
  signOAuthState,
  syncAthleteFromStrava,
  syncSingleStravaActivity,
  verifyOAuthState,
} from './lib/strava.js';
import {
  CHALLENGE_7X7,
  compute7x7Stats,
  syncChallengeMemberIfEnrolled,
} from './lib/challenge.js';
import { registerReactionRoutes } from './lib/reactions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const adminApp = getApps().length
  ? getApps()[0]
  : initAdmin({ projectId: firebaseConfig.projectId });
const adminAuth = getAdminAuth(adminApp);
const db = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const CLUB_NAME = (process.env.CLUB_NAME || 'SLUUP Run Club').trim();
const CLUB_INVITE_CODE = (process.env.CLUB_INVITE_CODE || '').trim();
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'shubpate@gmail.com').trim().toLowerCase();
const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,29}$/;

async function isClubAdmin(decodedToken) {
  if (!decodedToken) return false;
  if (
    decodedToken.email &&
    decodedToken.email.toLowerCase() === ADMIN_EMAIL &&
    decodedToken.email_verified === true
  ) {
    return true;
  }
  try {
    const rec = await adminAuth.getUser(decodedToken.uid);
    return Boolean(rec.email && rec.email.toLowerCase() === ADMIN_EMAIL && rec.emailVerified === true);
  } catch {
    return false;
  }
}

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '4mb' }));

function getBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host');
  return `${proto}://${host}`;
}

async function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = await adminAuth.verifyIdToken(match[1]);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

async function assertProfileOwner(handle, uid) {
  if (!HANDLE_RE.test(handle || '')) {
    const e = new Error('Invalid handle');
    e.status = 400;
    throw e;
  }
  const snap = await db.collection('profiles').doc(handle).get();
  if (!snap.exists) {
    const e = new Error('Profile not found');
    e.status = 404;
    throw e;
  }
  const profile = snap.data();
  if (profile.ownerId !== uid) {
    const e = new Error('Forbidden');
    e.status = 403;
    throw e;
  }
  return profile;
}

// ─── Health & Public Config ──────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/config', (_req, res) => {
  res.json({
    clubName: CLUB_NAME,
    inviteRequired: Boolean(CLUB_INVITE_CODE),
    stravaConfigured: isStravaConfigured(),
  });
});

// ─── Allowlisted Avatar Proxy for Share Card Canvas Export ───
const AVATAR_PROXY_HOSTS = new Set([
  'dgalywyr863hv.cloudfront.net',
  'd3nn82uaxijpm6.cloudfront.net',
  'lh3.googleusercontent.com',
]);

app.get('/api/avatar-proxy', async (req, res) => {
  try {
    const raw = String(req.query.url || '').trim();
    if (!raw || raw.length > 500) {
      return res.status(400).end();
    }
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      return res.status(400).end();
    }
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      !AVATAR_PROXY_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return res.status(403).end();
    }

    const upstream = await fetch(parsed.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8' },
    });
    if (!upstream.ok) {
      return res.status(404).end();
    }
    const contentType = String(upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/') || contentType === 'image/svg+xml') {
      return res.status(415).end();
    }
    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > 2 * 1024 * 1024) {
      return res.status(413).end();
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length === 0 || buf.length > 2 * 1024 * 1024) {
      return res.status(413).end();
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buf);
  } catch {
    return res.status(502).end();
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  const admin = await isClubAdmin(req.user);
  return res.json({ uid: req.user.uid, isAdmin: admin });
});

// ─── Admin: Cascading Delete of a Runner Profile ─────────────
app.delete('/api/admin/profiles/:handle', requireAuth, async (req, res) => {
  try {
    if (!(await isClubAdmin(req.user))) {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    const handle = String(req.params.handle || '').trim().toLowerCase();
    if (!HANDLE_RE.test(handle)) {
      return res.status(400).json({ error: 'Invalid handle.' });
    }
    const profRef = db.collection('profiles').doc(handle);
    const profSnap = await profRef.get();
    if (!profSnap.exists) {
      return res.status(404).json({ error: `Profile @${handle} not found.` });
    }
    const profile = profSnap.data();
    const uid = profile.ownerId;

    // Revoke OAuth grant on Strava's servers first so the connected-athlete slot is freed
    let stravaRevoked = false;
    try {
      let tokSnap = uid ? await db.collection('stravaTokens').doc(uid).get() : null;
      if (!tokSnap || !tokSnap.exists) {
        const qSnap = await db.collection('stravaTokens').where('handle', '==', handle).limit(1).get();
        if (!qSnap.empty) tokSnap = qSnap.docs[0];
      }
      if (tokSnap && tokSnap.exists) {
        const tokData = tokSnap.data();
        const rev = await revokeStravaAuthorization(db, tokData.uid || uid, tokData);
        stravaRevoked = Boolean(rev?.revoked);
      }
    } catch (revErr) {
      console.warn(`admin delete revoke warning for @${handle}:`, revErr.message);
    }

    // Cascade delete all associated documents cleanly
    const [racesSnap, photosSnap] = await Promise.all([
      db.collection('races').where('handle', '==', handle).get(),
      db.collection('photos').where('handle', '==', handle).get(),
    ]);

    const deletes = [
      profRef.delete(),
      db.collection('activityLogs').doc(handle).delete().catch(() => {}),
      ...racesSnap.docs.map((d) => d.ref.delete()),
      ...photosSnap.docs.map((d) => d.ref.delete()),
    ];
    if (uid) {
      deletes.push(
        db.collection('challenge7x7').doc(uid).delete().catch(() => {}),
        db.collection('approvedMembers').doc(uid).delete().catch(() => {}),
        db.collection('stravaTokens').doc(uid).delete().catch(() => {})
      );
    }
    await Promise.all(deletes);
    return res.json({ deleted: true, handle, stravaRevoked });
  } catch (err) {
    console.error('admin delete profile error:', err);
    return res.status(500).json({ error: 'Could not delete profile.' });
  }
});

// ─── Admin: Backfill Strava Profile Photos for Connected Crew ─
app.post('/api/admin/refresh-avatars', requireAuth, async (req, res) => {
  try {
    if (!(await isClubAdmin(req.user))) {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    const snap = await db.collection('stravaTokens').get();
    const nowIso = new Date().toISOString();
    let updated = 0;
    let failed = 0;

    for (const docSnap of snap.docs) {
      const tokenDoc = docSnap.data();
      if (!tokenDoc?.uid || !tokenDoc?.handle) continue;
      try {
        const athlete = await fetchStravaAthlete(db, tokenDoc.uid, tokenDoc);
        const stravaAvatarUrl = extractStravaAvatar(athlete);
        const profRef = db.collection('profiles').doc(tokenDoc.handle);
        const chalRef = db.collection('challenge7x7').doc(tokenDoc.uid);
        const [profSnap, chalSnap] = await Promise.all([profRef.get(), chalRef.get()]);

        const writes = [];
        if (profSnap.exists) {
          writes.push(profRef.set({ stravaAvatarUrl, updatedAt: nowIso }, { merge: true }));
        }
        if (chalSnap.exists) {
          writes.push(chalRef.set({ avatarUrl: stravaAvatarUrl, updatedAt: nowIso }, { merge: true }));
        }
        await Promise.all(writes);
        updated += 1;
      } catch (err) {
        console.error(`refresh-avatar failed for @${tokenDoc.handle}:`, err.message);
        failed += 1;
      }
    }

    return res.json({ total: snap.size, updated, failed });
  } catch (err) {
    console.error('admin refresh-avatars error:', err);
    return res.status(500).json({ error: 'Could not refresh Strava photos.' });
  }
});

// ─── Invite Verification & Member Approval ───────────────────
app.post('/api/onboarding/verify-invite', requireAuth, async (req, res) => {
  try {
    const viaChallenge = String(req.body?.challengeId || '').trim() === CHALLENGE_7X7.id;
    if (CLUB_INVITE_CODE && !viaChallenge) {
      const provided = String(req.body?.code || '').trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(CLUB_INVITE_CODE);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ error: 'Invalid invite code. Ask your crew admin for the code.' });
      }
    }
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    if (!HANDLE_RE.test(handle)) {
      return res.status(400).json({ error: 'Handle must be 2-30 characters using lowercase letters, numbers, hyphens, or underscores.' });
    }

    // Ensure this user doesn't already own another profile
    const existingOwned = await db.collection('profiles').where('ownerId', '==', req.user.uid).limit(1).get();
    if (!existingOwned.empty && existingOwned.docs[0].id !== handle) {
      return res.status(409).json({
        error: `You already have a runner page at /@${existingOwned.docs[0].id}.`,
      });
    }

    // Ensure requested handle is not owned by someone else
    const targetSnap = await db.collection('profiles').doc(handle).get();
    if (targetSnap.exists && targetSnap.data().ownerId !== req.user.uid) {
      return res.status(409).json({ error: `Handle @${handle} is already taken. Try another one.` });
    }

    const nowIso = new Date().toISOString();
    await db.collection('approvedMembers').doc(req.user.uid).set(
      { uid: req.user.uid, handle, approvedAt: nowIso },
      { merge: true }
    );
    return res.json({ approved: true, handle });
  } catch (err) {
    console.error('verify-invite error:', err);
    return res.status(500).json({ error: 'Could not verify membership right now.' });
  }
});

// ─── Sync profile visibility to server-owned activityLogs ────
app.post('/api/profile/sync-visibility', requireAuth, async (req, res) => {
  try {
    const { handle, isPublic } = req.body || {};
    await assertProfileOwner(handle, req.user.uid);
    const logRef = db.collection('activityLogs').doc(handle);
    const snap = await logRef.get();
    if (snap.exists) {
      await logRef.set(
        { isPublic: Boolean(isPublic), updatedAt: new Date().toISOString() },
        { merge: true }
      );
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to update visibility' });
  }
});

// ─── Strava OAuth Flow (both 1-click Strava Login & Account Link) ─
function slugifyName(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 24);
}

async function pickUniqueHandle(athlete) {
  const first = slugifyName(athlete?.firstname);
  const full = slugifyName(`${athlete?.firstname || ''}-${athlete?.lastname || ''}`);
  const candidates = [];
  if (first.length >= 3) candidates.push(first);
  if (full.length >= 2 && full !== first) candidates.push(full);
  const base = first.length >= 2 ? first : full.length >= 2 ? full : `runner`;
  for (let i = 2; i <= 15; i++) candidates.push(`${base.slice(0, 24)}-${i}`);
  candidates.push(`athlete-${athlete?.id || Date.now()}`);

  for (const cand of candidates) {
    if (!HANDLE_RE.test(cand)) continue;
    const snap = await db.collection('profiles').doc(cand).get();
    if (!snap.exists) return cand;
  }
  return `athlete-${athlete?.id || Date.now()}`;
}

app.get('/api/strava/login', (req, res) => {
  if (!isStravaConfigured()) {
    return res.redirect('/?strava_error=not_configured');
  }
  const rawReturn = String(req.query.returnTo || '/7x7');
  const returnTo = rawReturn === '/7x7' || rawReturn === '/' ? rawReturn : '/7x7';
  const join7x7 = returnTo === '/7x7';
  const invite = String(req.query.invite || '').trim();

  const { clientId } = getStravaEnv();
  const redirectUri = `${getBaseUrl(req)}/api/strava/callback`;
  const state = signOAuthState({
    mode: 'login',
    returnTo,
    join7x7,
    invite,
    exp: Date.now() + 15 * 60 * 1000,
  });
  const url =
    `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(clientId)}` +
    `&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&approval_prompt=auto&scope=read,activity:read&state=${encodeURIComponent(state)}`;
  return res.redirect(url);
});

app.post('/api/auth/exchange-handoff', async (req, res) => {
  try {
    const nonce = String(req.body?.nonce || '').trim();
    if (!nonce || nonce.length > 80) {
      return res.status(400).json({ error: 'Invalid login handoff token.' });
    }
    const ref = db.collection('authHandoffs').doc(nonce);
    const data = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const d = snap.data();
      tx.delete(ref);
      return d;
    });
    if (!data || !data.uid || Date.now() > Number(data.exp || 0)) {
      return res.status(401).json({ error: 'Login session expired. Click Sign in with Strava again.' });
    }
    const customToken = await adminAuth.createCustomToken(data.uid);
    return res.json({ customToken });
  } catch (err) {
    console.error('exchange-handoff error:', err);
    return res.status(500).json({ error: 'Could not complete Strava sign-in.' });
  }
});

app.get('/api/strava/auth-url', requireAuth, async (req, res) => {
  try {
    if (!isStravaConfigured()) {
      return res.status(503).json({
        error: 'Strava OAuth is not configured on this server yet. Add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET, or import a Strava CSV / log manually.',
      });
    }
    const handle = String(req.query.handle || '').trim().toLowerCase();
    await assertProfileOwner(handle, req.user.uid);
    const returnTo = req.query.returnTo === '/7x7' ? '/7x7' : `/@${handle}`;

    const { clientId } = getStravaEnv();
    const redirectUri = `${getBaseUrl(req)}/api/strava/callback`;
    const state = signOAuthState({
      mode: 'link',
      uid: req.user.uid,
      handle,
      returnTo,
      exp: Date.now() + 15 * 60 * 1000,
    });
    const url =
      `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(clientId)}` +
      `&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&approval_prompt=auto&scope=read,activity:read&state=${encodeURIComponent(state)}`;
    return res.json({ url, redirectUri });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not start Strava connection' });
  }
});

app.get('/api/strava/callback', async (req, res) => {
  const state = verifyOAuthState(String(req.query.state || ''));
  if (!state) {
    return res.redirect('/?strava_error=invalid_state');
  }

  const isLoginMode = state.mode === 'login';
  const fallbackDest = state.returnTo === '/7x7' ? '/7x7' : state.handle ? `/@${encodeURIComponent(state.handle)}` : '/';

  if (req.query.error) {
    return res.redirect(`${fallbackDest}?strava_error=denied`);
  }
  const code = String(req.query.code || '');
  const scope = String(req.query.scope || '');
  if (!code || !scope.includes('activity:read')) {
    return res.redirect(`${fallbackDest}?strava_error=missing_scope`);
  }

  try {
    const tok = await exchangeStravaCode(code);
    const athlete = tok.athlete || {};
    const athleteId = Number(athlete.id) || 0;
    const stravaAvatarUrl = extractStravaAvatar(athlete);
    const nowIso = new Date().toISOString();

    let uid;
    let handle;
    let profile;

    if (isLoginMode) {
      if (!athleteId) {
        return res.redirect(`${fallbackDest}?strava_error=exchange_failed`);
      }

      // 1. Check if this Strava athlete already has an account (Google-linked or Strava-only)
      const tokMatch = await db.collection('stravaTokens').where('athleteId', '==', athleteId).limit(1).get();
      if (!tokMatch.empty) {
        const existingTok = tokMatch.docs[0].data();
        uid = existingTok.uid;
        handle = existingTok.handle;
        const pSnap = await db.collection('profiles').doc(handle).get();
        if (pSnap.exists) profile = pSnap.data();
      }

      if (!profile) {
        const profMatch = await db.collection('profiles').where('stravaAthleteId', '==', athleteId).limit(1).get();
        if (!profMatch.empty) {
          profile = profMatch.docs[0].data();
          uid = profile.ownerId;
          handle = profile.handle;
        }
      }

      // 2. Brand new runner via 1-click Strava Login
      if (!profile) {
        if (!state.join7x7 && CLUB_INVITE_CODE) {
          const a = Buffer.from(String(state.invite || ''));
          const b = Buffer.from(CLUB_INVITE_CODE);
          if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return res.redirect('/?strava_error=invite_required');
          }
        }
        uid = `strava_${athleteId}`;
        handle = await pickUniqueHandle(athlete);
        const displayName = `${athlete.firstname || ''} ${athlete.lastname || ''}`.trim() || handle;
        profile = {
          handle,
          ownerId: uid,
          name: displayName.slice(0, 80),
          basedIn: String(athlete.city || '').slice(0, 80),
          runningSince: null,
          stravaProfileUrl: `https://www.strava.com/athletes/${athleteId}`,
          timezone: 'America/Los_Angeles',
          units: 'imperial',
          sports: [],
          showHeartRate: true,
          maxHr: 190,
          onlyPublicActivities: false,
          isPublic: true,
          stravaConnected: true,
          stravaAthleteId: athleteId,
          stravaAvatarUrl,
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
        await db.collection('approvedMembers').doc(uid).set({ uid, handle, approvedAt: nowIso }, { merge: true });
        await db.collection('profiles').doc(handle).set(profile);
      }
    } else {
      uid = state.uid;
      handle = state.handle;
      profile = await assertProfileOwner(handle, uid);
    }

    const tokenDoc = {
      uid,
      handle,
      athleteId,
      accessToken: tok.access_token,
      refreshToken: tok.refresh_token,
      expiresAt: Number(tok.expires_at) || Math.floor(Date.now() / 1000) + 21600,
      lastActivityEpoch: 0,
      checkedBestEffortIds: [],
      updatedAt: nowIso,
    };
    await db.collection('stravaTokens').doc(uid).set(tokenDoc, { merge: true });

    await syncAthleteFromStrava(db, uid, profile, tokenDoc, { full: true, maxPrChecks: 10 });

    // Auto-enroll in 7x7 Challenge if coming from /7x7
    if (state.join7x7) {
      const logSnap = await db.collection('activityLogs').doc(handle).get();
      const activities = logSnap.exists ? logSnap.data().activities || [] : [];
      const freshProfSnap = await db.collection('profiles').doc(handle).get();
      const freshProfile = freshProfSnap.exists ? freshProfSnap.data() : profile;
      const stats = compute7x7Stats(activities);
      const chalRef = db.collection('challenge7x7').doc(uid);
      const existingChal = await chalRef.get();
      await chalRef.set({
        challengeId: CHALLENGE_7X7.id,
        uid,
        handle,
        name: freshProfile.name || handle,
        basedIn: freshProfile.basedIn || '',
        avatarUrl: freshProfile.stravaAvatarUrl || stravaAvatarUrl || '',
        isPublic: true,
        stravaConnected: true,
        ...stats,
        joinedAt: existingChal.exists ? existingChal.data().joinedAt || nowIso : nowIso,
        updatedAt: nowIso,
      });
    }

    const dest = state.join7x7 ? '/7x7' : `/@${encodeURIComponent(handle)}`;
    if (isLoginMode) {
      const nonce = crypto.randomBytes(24).toString('base64url');
      await db.collection('authHandoffs').doc(nonce).set({
        uid,
        exp: Date.now() + 2 * 60 * 1000,
        createdAt: nowIso,
      });
      return res.redirect(`${dest}?handoff=${encodeURIComponent(nonce)}&strava=connected`);
    }

    return res.redirect(`${dest}?strava=connected`);
  } catch (err) {
    console.error('strava callback error:', err);
    return res.redirect(`${fallbackDest}?strava_error=exchange_failed`);
  }
});

app.post('/api/strava/sync', requireAuth, async (req, res) => {
  try {
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    const full = Boolean(req.body?.full);
    const profile = await assertProfileOwner(handle, req.user.uid);
    const tokSnap = await db.collection('stravaTokens').doc(req.user.uid).get();
    if (!tokSnap.exists) {
      return res.status(400).json({ error: 'Strava is not connected for this profile.' });
    }
    const result = await syncAthleteFromStrava(db, req.user.uid, profile, tokSnap.data(), {
      full,
      maxPrChecks: full ? 12 : 6,
    });
    return res.json(result);
  } catch (err) {
    console.error('strava sync error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Strava sync failed' });
  }
});

app.post('/api/strava/disconnect', requireAuth, async (req, res) => {
  try {
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    await assertProfileOwner(handle, req.user.uid);
    const nowIso = new Date().toISOString();

    let stravaRevoked = false;
    const tokRef = db.collection('stravaTokens').doc(req.user.uid);
    const tokSnap = await tokRef.get();
    if (tokSnap.exists) {
      const rev = await revokeStravaAuthorization(db, req.user.uid, tokSnap.data());
      stravaRevoked = Boolean(rev?.revoked);
      await tokRef.delete();
    }

    await db.collection('profiles').doc(handle).set(
      { stravaConnected: false, stravaAvatarUrl: '', updatedAt: nowIso },
      { merge: true }
    );
    const chalRef = db.collection('challenge7x7').doc(req.user.uid);
    const chalSnap = await chalRef.get();
    if (chalSnap.exists) {
      await chalRef.set({ stravaConnected: false, avatarUrl: '', updatedAt: nowIso }, { merge: true });
    }
    return res.json({ disconnected: true, stravaRevoked });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Could not disconnect Strava' });
  }
});

// ─── Strava Webhooks (real-time activity sync) ───────────────
app.get('/api/strava/webhook', (req, res) => {
  const { verifyToken } = getStravaEnv();
  if (
    req.query['hub.mode'] === 'subscribe' &&
    req.query['hub.verify_token'] === verifyToken
  ) {
    return res.json({ 'hub.challenge': req.query['hub.challenge'] });
  }
  return res.status(403).json({ error: 'Invalid verify token' });
});

app.post('/api/strava/webhook', (req, res) => {
  // Strava requires a 200 OK within 2 seconds
  res.status(200).json({ received: true });

  const evt = req.body || {};
  if (!evt.owner_id) return;

  // Handle athlete deauthorization events required by Strava API Agreement
  if (evt.object_type === 'athlete' && String(evt.updates?.authorized) === 'false') {
    (async () => {
      try {
        const snap = await db
          .collection('stravaTokens')
          .where('athleteId', '==', Number(evt.owner_id))
          .limit(1)
          .get();
        if (snap.empty) return;
        const tokenDoc = snap.docs[0].data();
        const nowIso = new Date().toISOString();
        const profRef = db.collection('profiles').doc(tokenDoc.handle);
        const profSnap = await profRef.get();

        await Promise.all([
          db.collection('stravaTokens').doc(tokenDoc.uid).delete().catch(() => {}),
          db.collection('activityLogs').doc(tokenDoc.handle).delete().catch(() => {}),
          profSnap.exists
            ? profRef.set(
                {
                  stravaConnected: false,
                  stravaAvatarUrl: '',
                  weeklyMiles: 0,
                  weeklyRuns: 0,
                  ytdMiles: 0,
                  totalActivities: 0,
                  latestActivityName: '',
                  latestActivityDate: '',
                  latestActivityMiles: 0,
                  lastSyncedAt: null,
                  updatedAt: nowIso,
                },
                { merge: true }
              )
            : Promise.resolve(),
        ]);

        if (profSnap.exists) {
          await syncChallengeMemberIfEnrolled(
            db,
            tokenDoc.uid,
            { ...profSnap.data(), stravaConnected: false, stravaAvatarUrl: '' },
            []
          );
        }
      } catch (err) {
        console.error('webhook deauthorize error:', err);
      }
    })();
    return;
  }

  if (evt.object_type !== 'activity' || !evt.object_id) return;

  (async () => {
    try {
      const snap = await db
        .collection('stravaTokens')
        .where('athleteId', '==', Number(evt.owner_id))
        .limit(1)
        .get();
      if (snap.empty) return;
      const tokenDoc = snap.docs[0].data();
      const profSnap = await db.collection('profiles').doc(tokenDoc.handle).get();
      if (!profSnap.exists) return;
      await syncSingleStravaActivity(
        db,
        tokenDoc.uid,
        profSnap.data(),
        tokenDoc,
        evt.object_id,
        evt.aspect_type
      );
    } catch (err) {
      console.error('webhook sync error:', err);
    }
  })();
});

// ─── CSV Import & Demo Activities (instant zero-friction data) ─
app.post('/api/activities/import', requireAuth, async (req, res) => {
  try {
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    const csv = String(req.body?.csv || '');
    const profile = await assertProfileOwner(handle, req.user.uid);
    if (!csv.trim()) {
      return res.status(400).json({ error: 'CSV content is required.' });
    }
    const activities = parseStravaCsv(csv, { showHeartRate: profile.showHeartRate });
    if (!activities.length) {
      return res.status(400).json({
        error: 'No valid activities found in CSV. Upload Strava activities.csv (with Date, Activity Name, Activity Type, Distance, Moving Time).',
      });
    }
    const nowIso = new Date().toISOString();
    await db.collection('activityLogs').doc(handle).set({
      handle,
      ownerId: req.user.uid,
      isPublic: profile.isPublic !== false,
      athlete: { name: profile.name || handle, city: profile.basedIn || '', state: '', country: '' },
      activities,
      prs: {},
      syncedAt: nowIso,
      updatedAt: nowIso,
    });
    const summary = computeProfileSummary(activities, profile.timezone);
    await db.collection('profiles').doc(handle).set(
      { ...summary, lastSyncedAt: nowIso, updatedAt: nowIso },
      { merge: true }
    );
    await syncChallengeMemberIfEnrolled(db, req.user.uid, { ...profile, ...summary }, activities);
    return res.json({ imported: activities.length, syncedAt: nowIso });
  } catch (err) {
    console.error('csv import error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'CSV import failed' });
  }
});

app.post('/api/activities/demo', requireAuth, async (req, res) => {
  try {
    const handle = String(req.body?.handle || '').trim().toLowerCase();
    const profile = await assertProfileOwner(handle, req.user.uid);
    const { activities, prs } = generateDemoActivities(handle);
    const nowIso = new Date().toISOString();
    await db.collection('activityLogs').doc(handle).set({
      handle,
      ownerId: req.user.uid,
      isPublic: profile.isPublic !== false,
      athlete: { name: profile.name || handle, city: profile.basedIn || '', state: '', country: '' },
      activities,
      prs,
      syncedAt: nowIso,
      updatedAt: nowIso,
    });
    const summary = computeProfileSummary(activities, profile.timezone);
    await db.collection('profiles').doc(handle).set(
      { ...summary, lastSyncedAt: nowIso, updatedAt: nowIso },
      { merge: true }
    );
    await syncChallengeMemberIfEnrolled(db, req.user.uid, { ...profile, ...summary }, activities);
    return res.json({ seeded: activities.length, syncedAt: nowIso });
  } catch (err) {
    console.error('demo seed error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Demo seed failed' });
  }
});

// ─── 7x7 Challenge (Dec 21–27, 2026: 7 miles/day = 49 miles) ─
app.post('/api/challenges/7x7/join', requireAuth, async (req, res) => {
  try {
    let handle = String(req.body?.handle || '').trim().toLowerCase();
    let profile;
    if (handle) {
      profile = await assertProfileOwner(handle, req.user.uid);
    } else {
      const snap = await db.collection('profiles').where('ownerId', '==', req.user.uid).limit(1).get();
      if (snap.empty) {
        return res.status(400).json({ error: 'Create your runner profile first to join the 7x7 Challenge.' });
      }
      profile = snap.docs[0].data();
      handle = profile.handle;
    }

    const logSnap = await db.collection('activityLogs').doc(handle).get();
    const activities = logSnap.exists ? logSnap.data().activities || [] : [];
    const stats = compute7x7Stats(activities);
    const nowIso = new Date().toISOString();

    const ref = db.collection('challenge7x7').doc(req.user.uid);
    const existing = await ref.get();
    const memberDoc = {
      challengeId: CHALLENGE_7X7.id,
      uid: req.user.uid,
      handle,
      name: profile.name || handle,
      basedIn: profile.basedIn || '',
      avatarUrl: profile.stravaAvatarUrl || '',
      isPublic: true,
      stravaConnected: Boolean(profile.stravaConnected),
      ...stats,
      joinedAt: existing.exists ? existing.data().joinedAt || nowIso : nowIso,
      updatedAt: nowIso,
    };
    await ref.set(memberDoc);
    return res.json({ joined: true, member: memberDoc });
  } catch (err) {
    console.error('7x7 join error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Could not join challenge' });
  }
});

app.post('/api/challenges/7x7/sync', requireAuth, async (req, res) => {
  try {
    const snap = await db.collection('profiles').where('ownerId', '==', req.user.uid).limit(1).get();
    if (snap.empty) return res.status(404).json({ error: 'Runner profile not found.' });
    const profile = snap.docs[0].data();
    const tokSnap = await db.collection('stravaTokens').doc(req.user.uid).get();
    if (tokSnap.exists) {
      const result = await syncAthleteFromStrava(db, req.user.uid, profile, tokSnap.data(), {
        full: false,
        maxPrChecks: 4,
      });
      return res.json({ source: 'strava', ...result });
    }
    const logSnap = await db.collection('activityLogs').doc(profile.handle).get();
    const activities = logSnap.exists ? logSnap.data().activities || [] : [];
    const updated = await syncChallengeMemberIfEnrolled(db, req.user.uid, profile, activities);
    return res.json({ source: 'cached', updated: Boolean(updated) });
  } catch (err) {
    console.error('7x7 sync error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Could not sync challenge progress' });
  }
});

app.post('/api/challenges/7x7/log', requireAuth, async (req, res) => {
  try {
    const requestedHandle = String(req.body?.targetHandle || '').trim().toLowerCase();
    let profile;
    let targetUid;

    if (requestedHandle) {
      if (!(await isClubAdmin(req.user))) {
        return res.status(403).json({ error: 'Admin access required to log for another runner.' });
      }
      if (!HANDLE_RE.test(requestedHandle)) {
        return res.status(400).json({ error: 'Invalid runner handle.' });
      }
      const pSnap = await db.collection('profiles').doc(requestedHandle).get();
      if (!pSnap.exists) {
        return res.status(404).json({ error: `Runner @${requestedHandle} not found.` });
      }
      profile = pSnap.data();
      targetUid = profile.ownerId;
    } else {
      const snap = await db.collection('profiles').where('ownerId', '==', req.user.uid).limit(1).get();
      if (snap.empty) return res.status(400).json({ error: 'Create your runner profile first.' });
      profile = snap.docs[0].data();
      targetUid = req.user.uid;
    }
    const handle = profile.handle;

    const date = String(req.body?.date || '').trim();
    if (!CHALLENGE_7X7.dates.includes(date)) {
      return res.status(400).json({ error: 'Date must be between Dec 21 and Dec 27, 2026.' });
    }
    const sport = req.body?.sport === 'walk' ? 'walk' : 'run';
    const miles = Number(req.body?.miles);
    if (!Number.isFinite(miles) || miles <= 0 || miles > 60) {
      return res.status(400).json({ error: 'Distance must be between 0.1 and 60 miles.' });
    }
    const minutes = Math.max(1, Math.min(1440, Math.round(Number(req.body?.minutes) || miles * (sport === 'walk' ? 16 : 9.5))));
    const elevationFt = Math.max(0, Math.min(30000, Math.round(Number(req.body?.elevationFt) || 0)));
    const name = String(req.body?.name || (sport === 'walk' ? '7x7 Walk' : '7x7 Run')).trim().slice(0, 120);

    let stravaUrl = '';
    const rawStravaUrl = String(req.body?.stravaUrl || '').trim();
    if (rawStravaUrl) {
      const m = rawStravaUrl.match(/^https:\/\/(?:www\.)?strava\.com\/activities\/(\d+)/i);
      if (!m) {
        return res.status(400).json({
          error: 'Strava link must be an activity URL like https://www.strava.com/activities/1234567890.',
        });
      }
      stravaUrl = `https://www.strava.com/activities/${m[1]}`;
    }

    const logRef = db.collection('activityLogs').doc(handle);
    const logSnap = await logRef.get();
    const prevLog = logSnap.exists
      ? logSnap.data()
      : {
          handle,
          ownerId: targetUid,
          isPublic: profile.isPublic !== false,
          athlete: { name: profile.name || handle, city: profile.basedIn || '', state: '', country: '' },
          activities: [],
          prs: {},
        };

    const entry = {
      id: `manual-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name,
      date,
      sport,
      sport_type: sport === 'walk' ? 'Walk' : 'Run',
      distance_m: Math.round(miles * 1609.344),
      distance_miles: +miles.toFixed(2),
      moving_time: minutes * 60,
      elapsed_time: minutes * 60,
      elevation_gain_ft: elevationFt,
      is_race: false,
      kudos: 0,
      strava_url: stravaUrl,
    };

    const activities = [entry, ...(prevLog.activities || [])]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 2500);
    const nowIso = new Date().toISOString();

    await logRef.set({
      ...prevLog,
      activities,
      syncedAt: nowIso,
      updatedAt: nowIso,
    });

    const summary = computeProfileSummary(activities, profile.timezone);
    await db.collection('profiles').doc(handle).set(
      { ...summary, lastSyncedAt: nowIso, updatedAt: nowIso },
      { merge: true }
    );

    // Ensure enrolled & update challenge7x7/{targetUid}
    const stats = compute7x7Stats(activities);
    const ref = db.collection('challenge7x7').doc(targetUid);
    const existing = await ref.get();
    const memberDoc = {
      challengeId: CHALLENGE_7X7.id,
      uid: targetUid,
      handle,
      name: profile.name || handle,
      basedIn: profile.basedIn || '',
      avatarUrl: profile.stravaAvatarUrl || '',
      isPublic: true,
      stravaConnected: Boolean(profile.stravaConnected),
      ...stats,
      joinedAt: existing.exists ? existing.data().joinedAt || nowIso : nowIso,
      updatedAt: nowIso,
    };
    await ref.set(memberDoc);

    return res.json({ logged: true, entry, member: memberDoc });
  } catch (err) {
    console.error('7x7 log error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Could not log activity' });
  }
});

app.delete('/api/challenges/7x7/leave', requireAuth, async (req, res) => {
  try {
    await db.collection('challenge7x7').doc(req.user.uid).delete();
    return res.json({ left: true });
  } catch (err) {
    return res.status(500).json({ error: 'Could not leave challenge' });
  }
});

// ─── Crew Hype Reactions & Mini Check-In Cheers ──────────────
registerReactionRoutes(app, { db, requireAuth, isClubAdmin });

// ─── Static Files + SPA Routing ──────────────────────────────
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir, { maxAge: '5m' }));

app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`Run Club running at http://localhost:${PORT}`);
});
