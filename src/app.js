import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { openChallengeLogModal, openEditorDrawer, openJoinModal } from './editor.js';
import {
  OperationType,
  apiFetch,
  db,
  handleFirestoreError,
  signInWithGoogle,
  signInWithToken,
  signOutUser,
  watchAuth,
} from './firebase.js';
import { renderChallengeView } from './render-challenge.js';
import { renderCrewView } from './render-crew.js';
import { destroyProfileCharts, renderProfileView } from './render-profile.js';
import { fetchReactionsDoc } from './reactions-ui.js';
import {
  buildSamplePreviewData,
  clockText,
  esc,
  showToast,
} from './utils.js';

const state = {
  config: { clubName: 'Run Club', inviteRequired: false, stravaConfigured: false },
  user: null,
  isAdmin: false,
  myProfile: null,
  units: 'imperial',
  route: { kind: 'crew', handle: null },
  challengeSamplePreview: false,
};

const rootEl = document.getElementById('app-root');
const subbarEl = document.getElementById('profile-subbar');

function parseRoute(pathname = window.location.pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/7x7' || clean === '/challenge/7x7') return { kind: 'challenge', handle: null };
  if (clean === '/preview') return { kind: 'preview', handle: 'sample-runner' };
  const m = clean.match(/^\/@([a-z0-9][a-z0-9_-]{1,29})$/i);
  if (m) return { kind: 'profile', handle: m[1].toLowerCase() };
  return { kind: 'crew', handle: null };
}

function navigate(url, replace = false) {
  const u = new URL(url, window.location.origin);
  if (replace) window.history.replaceState(null, '', u.pathname + u.search + u.hash);
  else window.history.pushState(null, '', u.pathname + u.search + u.hash);
  state.route = parseRoute(u.pathname);
  updateNavUI();
  renderCurrentRoute();
  if (u.hash) {
    setTimeout(() => document.querySelector(u.hash)?.scrollIntoView({ behavior: 'smooth' }), 60);
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function updateNavUI() {
  document.getElementById('club-name-text').textContent = state.config.clubName;
  document.getElementById('footer-left').textContent =
    `${state.config.clubName} — shared running stats, race countdowns, and training logs.`;

  document.getElementById('nav-crew')?.classList.toggle('active', state.route.kind === 'crew');
  document.getElementById('nav-7x7')?.classList.toggle('active', state.route.kind === 'challenge');

  const authBtn = document.getElementById('nav-auth-btn');
  const joinBtn = document.getElementById('nav-join-btn');
  const myPageBtn = document.getElementById('nav-my-page');

  if (state.user) {
    authBtn.textContent = 'Sign out';
    authBtn.className = 'btn btn-sm btn-quiet';
    authBtn.onclick = async () => {
      await signOutUser();
      showToast('Signed out.');
    };
  } else {
    authBtn.textContent = state.config.stravaConfigured ? 'Google' : 'Sign in with Google';
    authBtn.className = 'btn btn-sm btn-quiet';
    authBtn.onclick = async () => {
      try {
        await signInWithGoogle();
      } catch (err) {
        showToast(esc(err.message || 'Sign-in cancelled.'), 'bad');
      }
    };
  }

  if (state.myProfile) {
    myPageBtn.hidden = false;
    myPageBtn.textContent = `/@${state.myProfile.handle}`;
    myPageBtn.onclick = () => navigate(`/@${state.myProfile.handle}`);
    joinBtn.hidden = true;
  } else if (!state.user && state.config.stravaConfigured) {
    myPageBtn.hidden = true;
    joinBtn.hidden = false;
    joinBtn.className = 'btn-connect-strava compact';
    joinBtn.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/></svg>' +
      '<span>Connect with <span class="strava-word">STRAVA</span></span>';
    joinBtn.onclick = () => {
      window.location.href = '/api/strava/login?returnTo=%2F7x7';
    };
  } else {
    myPageBtn.hidden = true;
    joinBtn.hidden = false;
    joinBtn.className = 'btn btn-sm btn-primary';
    joinBtn.textContent = state.user ? 'Create My Page' : 'Join Crew';
    joinBtn.onclick = openJoin;
  }

  document.querySelectorAll('#unit-toggle button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.unit === state.units);
  });
}

function openJoin() {
  openJoinModal({
    config: state.config,
    user: state.user,
    onCreated: async (newProfile) => {
      state.myProfile = newProfile;
      state.units = newProfile.units || state.units;
      updateNavUI();
      navigate(`/@${newProfile.handle}`);
      setTimeout(() => {
        openEditorDrawer({
          tab: 'strava',
          profile: newProfile,
          races: [],
          photos: [],
          config: state.config,
          onRefresh: () => renderCurrentRoute(),
        });
      }, 250);
    },
  });
}

async function fetchMyProfile(uid) {
  if (!uid) return null;
  try {
    const q = query(collection(db, 'profiles'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'profiles');
  }
}

async function promptSignInForHype() {
  try {
    await signInWithGoogle();
  } catch (err) {
    showToast(esc(err?.message || 'Sign in to drop reactions and cheers.'), 'bad');
  }
}

async function renderCrew() {
  destroyProfileCharts();
  subbarEl.hidden = true;
  document.body.style.setProperty('--accent', '#72B572');
  document.title = state.config.clubName;
  rootEl.innerHTML = '<div id="loading-view">Loading crew…</div>';

  try {
    const [profSnap, raceSnap, chalSnap, reactionDoc] = await Promise.all([
      getDocs(query(collection(db, 'profiles'), where('isPublic', '==', true))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'profiles')
      ),
      getDocs(query(collection(db, 'races'), where('isPublic', '==', true))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'races')
      ),
      getDocs(query(collection(db, 'challenge7x7'), where('isPublic', '==', true))).catch(() => ({ size: 0 })),
      fetchReactionsDoc('crew'),
    ]);

    const profiles = profSnap.docs.map((d) => d.data());
    const races = raceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    renderCrewView(rootEl, {
      profiles,
      races,
      challengeCount: chalSnap.size || 0,
      stravaConfigured: state.config.stravaConfigured,
      units: state.units,
      user: state.user,
      myProfile: state.myProfile,
      isAdmin: state.isAdmin,
      clubName: state.config.clubName,
      reactionDoc,
      onOpenJoin: openJoin,
      onNavigate: navigate,
      onPreviewSample: () => navigate('/preview'),
      onRequireSignIn: promptSignInForHype,
    });
  } catch (err) {
    rootEl.innerHTML = `<div class="wrap"><div class="empty-card"><h3>Could not load crew</h3><p>${esc(err.message)}</p></div></div>`;
  }
}

async function renderProfile(handle) {
  subbarEl.hidden = false;
  rootEl.innerHTML = `<div id="loading-view">Loading @${esc(handle)}…</div>`;

  const badgeEl = document.getElementById('profile-badge');
  const syncBtn = document.getElementById('btn-sync-now');
  const editBtn = document.getElementById('btn-edit-profile');
  const shareBtn = document.getElementById('btn-share-profile');

  try {
    let profileSnap;
    try {
      profileSnap = await getDoc(doc(db, 'profiles', handle));
    } catch (err) {
      if (String(err?.code).includes('permission-denied')) {
        rootEl.innerHTML = `<div class="wrap"><div class="empty-card"><h3>Private Page</h3><p>This runner page is private. If it's yours, sign in with Google to view and edit it.</p><button type="button" class="btn btn-primary" id="priv-signin">Sign in with Google</button></div></div>`;
        rootEl.querySelector('#priv-signin').onclick = () => signInWithGoogle();
        return;
      }
      handleFirestoreError(err, OperationType.GET, `profiles/${handle}`);
    }

    if (!profileSnap.exists()) {
      subbarEl.hidden = true;
      rootEl.innerHTML = `<div class="wrap"><div class="empty-card"><h3>Runner not found</h3><p>No one has claimed <strong>/@${esc(handle)}</strong> yet.</p><div class="crew-cta-row" style="justify-content:center"><a href="/" class="btn btn-quiet" id="nf-home">Back to Crew</a><button type="button" class="btn btn-primary" id="nf-claim">Claim /@${esc(handle)}</button></div></div></div>`;
      rootEl.querySelector('#nf-home').onclick = (e) => {
        e.preventDefault();
        navigate('/');
      };
      rootEl.querySelector('#nf-claim').onclick = openJoin;
      return;
    }

    const profile = profileSnap.data();
    const isOwner = Boolean(state.user && state.user.uid === profile.ownerId);

    const raceQuery = isOwner
      ? query(collection(db, 'races'), where('ownerId', '==', profile.ownerId))
      : query(collection(db, 'races'), where('handle', '==', handle), where('isPublic', '==', true));
    const photoQuery = isOwner
      ? query(collection(db, 'photos'), where('ownerId', '==', profile.ownerId))
      : query(collection(db, 'photos'), where('handle', '==', handle), where('isPublic', '==', true));

    const [logSnap, raceSnap, photoSnap, chalSnap] = await Promise.all([
      getDoc(doc(db, 'activityLogs', handle)).catch(() => null),
      getDocs(raceQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'races')),
      getDocs(photoQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'photos')),
      profile.ownerId ? getDoc(doc(db, 'challenge7x7', profile.ownerId)).catch(() => null) : Promise.resolve(null),
    ]);

    const log = logSnap && logSnap.exists() ? logSnap.data() : null;
    const challengeMember = chalSnap && chalSnap.exists() ? chalSnap.data() : null;
    const races = raceSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const photos = photoSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    // Configure subbar owner controls
    badgeEl.hidden = false;
    if (profile.isPublic === false) {
      badgeEl.className = 'badge private';
      badgeEl.textContent = 'Private';
    } else if (profile.stravaConnected) {
      badgeEl.className = 'badge live';
      badgeEl.textContent = 'Strava Live';
    } else {
      badgeEl.hidden = true;
    }

    shareBtn.onclick = async () => {
      const url = `${window.location.origin}/@${profile.handle}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Copied ${esc(url)}`, 'good');
      } catch {
        showToast(esc(url));
      }
    };

    const openEditor = (tab = 'profile') =>
      openEditorDrawer({
        tab,
        profile,
        races,
        photos,
        config: state.config,
        onRefresh: () => renderCurrentRoute(),
      });

    editBtn.hidden = !isOwner;
    editBtn.onclick = () => openEditor('profile');

    const adminDelBtn = document.getElementById('btn-admin-delete');
    if (adminDelBtn) {
      adminDelBtn.hidden = !(state.isAdmin && !isOwner);
      adminDelBtn.onclick = async () => {
        if (!window.confirm(`Remove /@${profile.handle} (${profile.name}), revoke their Strava access (freeing a Strava slot), and delete all their challenge/profile records?`)) {
          return;
        }
        adminDelBtn.disabled = true;
        adminDelBtn.textContent = 'Removing…';
        try {
          const res = await apiFetch(`/api/admin/profiles/${encodeURIComponent(profile.handle)}`, {
            method: 'DELETE',
          });
          showToast(
            res?.stravaRevoked
              ? `Removed /@${esc(profile.handle)} and revoked their Strava access (slot freed!).`
              : `Removed /@${esc(profile.handle)}.`,
            'good'
          );
          navigate('/');
        } catch (err) {
          showToast(esc(err.message), 'bad');
          adminDelBtn.disabled = false;
          adminDelBtn.textContent = 'Remove Runner';
        }
      };
    }

    syncBtn.hidden = !(isOwner && profile.stravaConnected);
    syncBtn.onclick = async () => {
      syncBtn.disabled = true;
      syncBtn.textContent = 'Syncing…';
      try {
        const res = await apiFetch('/api/strava/sync', {
          method: 'POST',
          body: JSON.stringify({ handle: profile.handle }),
        });
        showToast(`Synced ${res.totalActivities} activities.`, 'good');
        await renderCurrentRoute();
      } catch (err) {
        showToast(esc(err.message), 'bad');
      } finally {
        syncBtn.disabled = false;
        syncBtn.textContent = 'Sync Strava';
      }
    };

    renderProfileView(rootEl, {
      profile,
      log,
      races,
      photos,
      challengeMember,
      clubName: state.config.clubName,
      units: state.units,
      isOwner,
      isDemoPreview: false,
      onOpenEditor: openEditor,
      onOpenJoin: openJoin,
    });
  } catch (err) {
    rootEl.innerHTML = `<div class="wrap"><div class="empty-card"><h3>Error loading page</h3><p>${esc(err.message)}</p></div></div>`;
  }
}

function renderSamplePreview() {
  subbarEl.hidden = false;
  const badgeEl = document.getElementById('profile-badge');
  badgeEl.hidden = false;
  badgeEl.className = 'badge demo';
  badgeEl.textContent = 'Sample Preview';
  document.getElementById('btn-sync-now').hidden = true;
  document.getElementById('btn-edit-profile').hidden = true;
  const adminDelBtn = document.getElementById('btn-admin-delete');
  if (adminDelBtn) adminDelBtn.hidden = true;
  document.getElementById('btn-share-profile').onclick = () => showToast('Create your own page to get a shareable link!');

  const sample = buildSamplePreviewData();
  renderProfileView(rootEl, {
    ...sample,
    challengeMember: { daysCompleted: 5, bestStreak: 5, totalMiles: 36.4, finished49: false },
    clubName: state.config.clubName,
    units: state.units,
    isOwner: false,
    isDemoPreview: true,
    onOpenEditor: () => {},
    onOpenJoin: openJoin,
  });
}

async function renderChallenge() {
  destroyProfileCharts();
  subbarEl.hidden = true;
  document.body.style.setProperty('--accent', '#72B572');
  document.title = `7×7 Challenge · ${state.config.clubName}`;
  rootEl.innerHTML = '<div id="loading-view">Loading 7×7 Challenge…</div>';

  try {
    const [snap, reactionDoc] = await Promise.all([
      getDocs(query(collection(db, 'challenge7x7'), where('isPublic', '==', true))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'challenge7x7')
      ),
      fetchReactionsDoc('challenge7x7'),
    ]);
    const members = snap.docs.map((d) => d.data());

    const startStravaFrom7x7 = async (handle) => {
      try {
        const { url } = await apiFetch(
          `/api/strava/auth-url?handle=${encodeURIComponent(handle)}&returnTo=${encodeURIComponent('/7x7')}`
        );
        window.location.href = url;
      } catch (err) {
        showToast(esc(err.message), 'bad');
      }
    };

    renderChallengeView(rootEl, {
      members,
      reactionDoc,
      units: state.units,
      user: state.user,
      myProfile: state.myProfile,
      isAdmin: state.isAdmin,
      config: state.config,
      isSamplePreview: state.challengeSamplePreview,
      onToggleSample: () => {
        state.challengeSamplePreview = !state.challengeSamplePreview;
        renderChallenge();
      },
      onAdminRefreshAvatars: async () => {
        try {
          showToast('Refreshing Strava profile photos for the crew…');
          const res = await apiFetch('/api/admin/refresh-avatars', { method: 'POST' });
          showToast(`Updated Strava photos for ${res.updated}/${res.total} connected runners!`, 'good');
          await renderChallenge();
        } catch (err) {
          showToast(esc(err.message), 'bad');
        }
      },
      onAdminLogForRunner: () => {
        openChallengeLogModal({
          units: state.units,
          adminMode: true,
          members,
          onLogged: async () => {
            state.challengeSamplePreview = false;
            await renderChallenge();
          },
        });
      },
      onJoinChallenge: async () => {
        if (state.user && state.myProfile) {
          try {
            await apiFetch('/api/challenges/7x7/join', {
              method: 'POST',
              body: JSON.stringify({ handle: state.myProfile.handle }),
            });
            state.challengeSamplePreview = false;
            showToast(`You're in the 7×7 Challenge!`, 'good');
            await renderChallenge();
          } catch (err) {
            showToast(esc(err.message), 'bad');
          }
          return;
        }

        openJoinModal({
          config: state.config,
          user: state.user,
          challengeMode: true,
          onCreated: async (newProfile) => {
            state.myProfile = newProfile;
            state.units = newProfile.units || state.units;
            state.challengeSamplePreview = false;
            updateNavUI();
            if (state.config.stravaConfigured) {
              await startStravaFrom7x7(newProfile.handle);
            } else {
              await renderChallenge();
            }
          },
        });
      },
      onConnectStrava: async () => {
        if (!state.myProfile) return;
        await startStravaFrom7x7(state.myProfile.handle);
      },
      onSyncNow: async () => {
        try {
          showToast('Syncing your latest runs & walks…');
          await apiFetch('/api/challenges/7x7/sync', { method: 'POST' });
          showToast('7×7 progress updated!', 'good');
          await renderChallenge();
        } catch (err) {
          showToast(esc(err.message), 'bad');
        }
      },
      onOpenLogModal: () => {
        openChallengeLogModal({
          units: state.units,
          onLogged: async () => {
            state.challengeSamplePreview = false;
            await renderChallenge();
          },
        });
      },
      onLeaveChallenge: async () => {
        try {
          await apiFetch('/api/challenges/7x7/leave', { method: 'DELETE' });
          showToast('You left the 7×7 Challenge.');
          await renderChallenge();
        } catch (err) {
          showToast(esc(err.message), 'bad');
        }
      },
      onCopyLink: async () => {
        const link = `${window.location.origin}/7x7`;
        try {
          await navigator.clipboard.writeText(link);
          showToast(`Copied challenge link: ${esc(link)}`, 'good');
        } catch {
          showToast(esc(link));
        }
      },
      onRequireSignIn: promptSignInForHype,
      onNavigate: navigate,
    });
  } catch (err) {
    rootEl.innerHTML = `<div class="wrap"><div class="empty-card"><h3>Could not load 7×7 Challenge</h3><p>${esc(err.message)}</p></div></div>`;
  }
}

async function renderCurrentRoute() {
  if (state.route.kind === 'challenge') await renderChallenge();
  else if (state.route.kind === 'profile') await renderProfile(state.route.handle);
  else if (state.route.kind === 'preview') renderSamplePreview();
  else await renderCrew();
}

// Live race countdown ticker
setInterval(() => {
  const now = Date.now();
  document.querySelectorAll('[data-clock]').forEach((el) => {
    const ms = new Date(el.dataset.clock) - now;
    if (ms > 0) el.textContent = clockText(ms);
  });
}, 1000);

// Wire global nav & unit toggle
document.querySelectorAll('.nav a, .back-link').forEach((a) => {
  a.addEventListener('click', (e) => {
    const href = a.getAttribute('href');
    if (href && href.startsWith('/')) {
      e.preventDefault();
      navigate(href);
    }
  });
});

document.querySelectorAll('#unit-toggle button').forEach((b) => {
  b.onclick = () => {
    state.units = b.dataset.unit;
    updateNavUI();
    renderCurrentRoute();
  };
});

window.addEventListener('popstate', () => {
  state.route = parseRoute();
  renderCurrentRoute();
});

// Check URL query flags from Strava OAuth redirect
async function handleQueryHandoffAndToasts() {
  const q = new URLSearchParams(window.location.search);
  const handoff = q.get('handoff');
  const stravaOk = q.get('strava') === 'connected';
  const stravaErr = q.get('strava_error');

  if (handoff || stravaOk || stravaErr) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  if (handoff) {
    try {
      const { customToken } = await apiFetch('/api/auth/exchange-handoff', {
        method: 'POST',
        body: JSON.stringify({ nonce: handoff }),
      });
      await signInWithToken(customToken);
    } catch (err) {
      showToast(esc(err.message || 'Could not complete Strava sign-in.'), 'bad');
      return;
    }
  }

  if (stravaOk) {
    showToast('Signed in with Strava and activities synced!', 'good');
  } else if (stravaErr) {
    const map = {
      denied: 'Strava authorization was cancelled.',
      missing_scope: 'Please keep activity access checked on Strava.',
      invalid_state: 'Strava login session expired. Please try connecting again.',
      invite_required: 'New Crew Hub signups need the invite code—or join directly via /7x7!',
      exchange_failed: 'Could not complete Strava connection. Please try again.',
    };
    showToast(map[stravaErr] || 'Strava connection failed.', 'bad');
  }
}

async function boot() {
  try {
    state.config = await apiFetch('/api/config');
  } catch {
    // defaults
  }
  state.route = parseRoute();
  updateNavUI();
  await handleQueryHandoffAndToasts();

  let firstAuthResolved = false;
  watchAuth(async (user) => {
    state.user = user;
    if (user) {
      try {
        const [prof, me] = await Promise.all([
          fetchMyProfile(user.uid).catch(() => null),
          apiFetch('/api/me').catch(() => ({ isAdmin: false })),
        ]);
        state.myProfile = prof;
        state.isAdmin = Boolean(me?.isAdmin);
        if (state.myProfile?.units) state.units = state.myProfile.units;
      } catch {
        state.myProfile = null;
        state.isAdmin = false;
      }
    } else {
      state.myProfile = null;
      state.isAdmin = false;
    }
    updateNavUI();
    if (!firstAuthResolved) {
      firstAuthResolved = true;
      await renderCurrentRoute();
    } else {
      await renderCurrentRoute();
    }
  });
}

boot();
