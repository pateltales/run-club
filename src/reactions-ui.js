import { doc, getDoc } from 'firebase/firestore';
import { apiFetch, db } from './firebase.js';
import { esc, showToast } from './utils.js';

export const REACTION_EMOJIS = [
  { id: 'fire', icon: '🔥', label: 'Fire' },
  { id: 'salute', icon: '🫡', label: 'Respect' },
  { id: 'zap', icon: '⚡', label: 'Fast' },
  { id: 'goat', icon: '🐐', label: 'GOAT' },
];

export const SAMPLE_UID = '__sample_me__';

const EMOJI_BY_ID = Object.fromEntries(REACTION_EMOJIS.map((e) => [e.id, e]));
const VALID_SCOPES = new Set(['challenge7x7', 'crew']);
const MAX_CHEER_LEN = 120;
const INITIAL_CHEERS_VISIBLE = 8;

const QUICK_CHEER_CHIPS = [
  'Crushing it!',
  'Locked in for 7!',
  'Big miles today!',
  'Unstoppable pace!',
  'Way to get it done!',
];

function emptyCounts() {
  return { fire: 0, salute: 0, zap: 0, goat: 0 };
}

function emptyReactionsDoc(scope = 'challenge7x7') {
  return {
    scope: VALID_SCOPES.has(scope) ? scope : 'challenge7x7',
    targets: {},
    cheers: [],
    updatedAt: null,
  };
}

function hasOwn(obj, key) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function normalizeReactionDoc(scope, raw) {
  if (!raw || typeof raw !== 'object') return emptyReactionsDoc(scope);
  return {
    scope: VALID_SCOPES.has(raw.scope) ? raw.scope : scope,
    targets: raw.targets && typeof raw.targets === 'object' ? raw.targets : {},
    cheers: Array.isArray(raw.cheers) ? raw.cheers : [],
    updatedAt: raw.updatedAt || null,
  };
}

function recomputeCounts(usersMap) {
  const counts = emptyCounts();
  if (!usersMap || typeof usersMap !== 'object') return counts;
  for (const list of Object.values(usersMap)) {
    if (!Array.isArray(list)) continue;
    const seen = new Set();
    for (const id of list) {
      if (hasOwn(EMOJI_BY_ID, id) && !seen.has(id)) {
        seen.add(id);
        counts[id] += 1;
      }
    }
  }
  return counts;
}

function getTargetState(reactionDoc, targetKey, uid) {
  const entry =
    reactionDoc?.targets && hasOwn(reactionDoc.targets, targetKey)
      ? reactionDoc.targets[targetKey]
      : null;

  const counts = emptyCounts();
  if (entry?.counts && typeof entry.counts === 'object') {
    for (const e of REACTION_EMOJIS) {
      counts[e.id] = Math.max(0, Number(entry.counts[e.id]) || 0);
    }
  }

  const mySet = new Set();
  if (uid && entry?.users && hasOwn(entry.users, uid) && Array.isArray(entry.users[uid])) {
    for (const id of entry.users[uid]) {
      if (hasOwn(EMOJI_BY_ID, id)) mySet.add(id);
    }
  }

  return { counts, mySet };
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function normalizeTargetsList(targetsList = []) {
  const out = [];
  const seen = new Set();
  for (const item of targetsList || []) {
    if (!item) continue;
    const key = String(
      item.targetKey || (item.handle ? `runner:${String(item.handle).toLowerCase()}` : '')
    )
      .trim()
      .toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const name = String(item.targetName || item.name || item.handle || key).trim();
    out.push({ targetKey: key, targetName: name });
  }
  return out;
}

/**
 * Fetches the single scope reactions document (`reactions/{scope}` — 1 Firestore read).
 * Gracefully returns an empty structure if the doc doesn't exist yet or on read errors.
 */
export async function fetchReactionsDoc(scope) {
  const safeScope = VALID_SCOPES.has(scope) ? scope : 'challenge7x7';
  try {
    const snap = await getDoc(doc(db, 'reactions', safeScope));
    if (!snap.exists()) return emptyReactionsDoc(safeScope);
    return normalizeReactionDoc(safeScope, snap.data());
  } catch (err) {
    console.warn(`fetchReactionsDoc(${safeScope}) fallback:`, err?.message || err);
    return emptyReactionsDoc(safeScope);
  }
}

/**
 * Builds realistic sample reactions & cheers for Sample Preview mode
 * so visitors can see and interactively tap reactions before signing in.
 */
export function buildSampleReactions(scope = 'challenge7x7') {
  const now = Date.now();
  const ago = (mins) => new Date(now - mins * 60 * 1000).toISOString();

  if (scope === 'crew') {
    const targets = {
      'runner:shubham': {
        counts: { fire: 4, salute: 2, zap: 1, goat: 1 },
        users: {
          u_maya: ['fire', 'salute'],
          u_devon: ['fire', 'zap'],
          u_priya: ['fire', 'goat'],
          u_carlos: ['salute'],
          [SAMPLE_UID]: ['fire'],
        },
      },
      'runner:maya': {
        counts: { fire: 3, salute: 2, zap: 2, goat: 0 },
        users: {
          u_shubham: ['fire', 'zap'],
          u_devon: ['salute', 'zap'],
          u_priya: ['fire'],
          u_hannah: ['fire', 'salute'],
        },
      },
      'runner:devon': {
        counts: { fire: 2, salute: 3, zap: 1, goat: 2 },
        users: {
          u_shubham: ['goat', 'salute'],
          u_maya: ['fire', 'goat'],
          u_priya: ['salute', 'zap'],
          u_carlos: ['fire', 'salute'],
        },
      },
      'runner:priya': {
        counts: { fire: 2, salute: 1, zap: 0, goat: 0 },
        users: {
          u_maya: ['fire'],
          u_hannah: ['fire', 'salute'],
        },
      },
    };

    return {
      scope: 'crew',
      targets,
      cheers: [
        {
          id: 'sample-crew-1',
          targetKey: 'runner:devon',
          targetName: 'Devon Brooks',
          uid: 'u_maya',
          handle: 'maya',
          name: 'Maya Lin',
          emoji: 'goat',
          text: '2,400+ ft of vert this week is unreal — save some hills for Sunday!',
          createdAt: ago(22),
        },
        {
          id: 'sample-crew-2',
          targetKey: 'runner:shubham',
          targetName: 'Shubham Patel',
          uid: 'u_priya',
          handle: 'priya',
          name: 'Priya Nair',
          emoji: 'fire',
          text: 'Leading the 7-day board while keeping every mile steady. Let’s go!',
          createdAt: ago(95),
        },
        {
          id: 'sample-crew-3',
          targetKey: 'crew:all',
          targetName: 'The Crew',
          uid: 'u_shubham',
          handle: 'shubham',
          name: 'Shubham Patel',
          emoji: 'salute',
          text: 'Saturday coffee loop after the morning run — everyone’s invited!',
          createdAt: ago(240),
        },
      ],
      updatedAt: ago(22),
    };
  }

  // Default: challenge7x7 sample reactions matching buildSample7x7Members() handles
  const targets = {
    'runner:shubham': {
      counts: { fire: 4, salute: 2, zap: 2, goat: 1 },
      users: {
        u_maya: ['fire', 'salute'],
        u_devon: ['fire', 'zap'],
        u_priya: ['fire', 'goat'],
        u_hannah: ['salute', 'zap'],
        [SAMPLE_UID]: ['fire'],
      },
    },
    'runner:maya': {
      counts: { fire: 3, salute: 3, zap: 1, goat: 1 },
      users: {
        u_shubham: ['fire', 'salute', 'goat'],
        u_devon: ['fire', 'zap'],
        u_priya: ['salute'],
        u_carlos: ['fire', 'salute'],
      },
    },
    'runner:devon': {
      counts: { fire: 3, salute: 1, zap: 3, goat: 1 },
      users: {
        u_shubham: ['zap', 'goat'],
        u_maya: ['fire', 'zap'],
        u_priya: ['fire', 'salute'],
        u_hannah: ['fire', 'zap'],
      },
    },
    'runner:priya': {
      counts: { fire: 2, salute: 2, zap: 0, goat: 0 },
      users: {
        u_maya: ['fire', 'salute'],
        u_shubham: ['fire', 'salute'],
      },
    },
    'runner:carlos': {
      counts: { fire: 1, salute: 2, zap: 0, goat: 0 },
      users: {
        u_devon: ['salute'],
        u_hannah: ['fire', 'salute'],
      },
    },
    'runner:hannah': {
      counts: { fire: 2, salute: 1, zap: 1, goat: 0 },
      users: {
        u_maya: ['fire', 'zap'],
        u_priya: ['fire', 'salute'],
      },
    },
  };

  return {
    scope: 'challenge7x7',
    targets,
    cheers: [
      {
        id: 'sample-7x7-1',
        targetKey: 'runner:shubham',
        targetName: 'Shubham Patel',
        uid: 'u_maya',
        handle: 'maya',
        name: 'Maya Lin',
        emoji: 'fire',
        text: '4 for 4 straight days and 29.8 mi already — locked in!',
        createdAt: ago(14),
      },
      {
        id: 'sample-7x7-2',
        targetKey: 'runner:maya',
        targetName: 'Maya Lin',
        uid: 'u_shubham',
        handle: 'shubham',
        name: 'Shubham Patel',
        emoji: 'goat',
        text: 'Zero missed days through Day 4, metronome consistency.',
        createdAt: ago(52),
      },
      {
        id: 'sample-7x7-3',
        targetKey: 'runner:devon',
        targetName: 'Devon Brooks',
        uid: 'u_hannah',
        handle: 'hannah',
        name: 'Hannah Cho',
        emoji: 'zap',
        text: '8.4 mi opener + 2,410 ft climbed already — beast mode!',
        createdAt: ago(130),
      },
      {
        id: 'sample-7x7-4',
        targetKey: 'runner:priya',
        targetName: 'Priya Nair',
        uid: 'u_carlos',
        handle: 'carlos',
        name: 'Carlos Mendez',
        emoji: 'salute',
        text: 'Just 2.7 mi left to lock in Day 4 — you got this tonight!',
        createdAt: ago(210),
      },
    ],
    updatedAt: ago(14),
  };
}

function renderReactionStripInnerHTML({ targetKey, targetName = '', reactionDoc, uid, compact = false }) {
  const { counts, mySet } = getTargetState(reactionDoc, targetKey, uid);
  const pillsHtml = REACTION_EMOJIS.map((e) => {
    const count = counts[e.id] || 0;
    const active = mySet.has(e.id);
    const labelTarget = targetName || targetKey;
    return `<button
      type="button"
      class="react-pill${active ? ' active' : ''}${count === 0 ? ' is-zero' : ''}"
      data-react-target="${esc(targetKey)}"
      data-react-name="${esc(targetName)}"
      data-react-emoji="${e.id}"
      aria-pressed="${active ? 'true' : 'false'}"
      aria-label="${esc(e.label)} reaction for ${esc(labelTarget)}${count > 0 ? ` (${count})` : ''}"
      title="${esc(e.label)}"
    ><span class="react-emoji" aria-hidden="true">${e.icon}</span>${count > 0 ? `<span class="react-count">${count}</span>` : ''}</button>`;
  }).join('');

  const cheerTrigger = compact
    ? `<button
        type="button"
        class="react-cheer-trigger"
        data-cheer-target="${esc(targetKey)}"
        data-cheer-name="${esc(targetName)}"
        title="Drop a cheer for ${esc(targetName || 'this runner')}"
        aria-label="Drop a cheer for ${esc(targetName || 'this runner')}"
      ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></button>`
    : `<button
        type="button"
        class="react-cheer-trigger react-cheer-trigger--labeled"
        data-cheer-target="${esc(targetKey)}"
        data-cheer-name="${esc(targetName)}"
        aria-label="Drop a cheer for ${esc(targetName || 'this runner')}"
      ><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>Cheer</span></button>`;

  return pillsHtml + cheerTrigger;
}

/**
 * Renders a compact or full reaction pill strip for a runner or day target.
 */
export function renderReactionStripHTML({
  targetKey,
  targetName = '',
  reactionDoc,
  uid,
  compact = false,
  isSamplePreview = false,
}) {
  const effectiveUid = isSamplePreview ? SAMPLE_UID : uid || null;
  const inner = renderReactionStripInnerHTML({
    targetKey,
    targetName,
    reactionDoc,
    uid: effectiveUid,
    compact,
  });
  return `<div
    class="react-strip${compact ? ' react-strip--compact' : ''}"
    data-react-strip="${esc(targetKey)}"
    data-react-target-name="${esc(targetName)}"
    data-compact="${compact ? '1' : '0'}"
    role="group"
    aria-label="Hype reactions for ${esc(targetName || targetKey)}"
  >${inner}</div>`;
}

function renderCrewCheersFeedInnerHTML({
  reactionDoc,
  uid,
  isAdmin = false,
  scope = 'challenge7x7',
  onSignInHint = false,
  isSamplePreview = false,
  expanded = false,
}) {
  const effectiveUid = isSamplePreview ? SAMPLE_UID : uid || null;
  const cheers = Array.isArray(reactionDoc?.cheers) ? reactionDoc.cheers : [];
  const totalCount = cheers.length;
  const visibleCheers = expanded ? cheers : cheers.slice(0, INITIAL_CHEERS_VISIBLE);
  const hiddenCount = Math.max(0, totalCount - visibleCheers.length);

  let signInHintHtml = '';
  if (!effectiveUid && onSignInHint) {
    const hintText =
      typeof onSignInHint === 'string'
        ? esc(onSignInHint)
        : 'Sign in to tap hype reactions or post a cheer for the crew.';
    signInHintHtml = `<div class="cheers-signin-hint">
      <span>${hintText}</span>
      <button type="button" class="cheers-signin-link" data-cheers-signin="1">Sign in</button>
    </div>`;
  }

  const listHtml =
    totalCount === 0
      ? `<div class="cheers-empty">
          <p>No cheers yet — be the first to hype up a teammate!</p>
          <button type="button" class="btn btn-sm btn-primary" data-open-cheer-modal="1">+ Drop First Cheer</button>
        </div>`
      : `<ul class="cheers-list">
          ${visibleCheers
            .map((c) => {
              const emojiMeta = EMOJI_BY_ID[c.emoji] || REACTION_EMOJIS[0];
              const canDelete = Boolean(effectiveUid && (c.uid === effectiveUid || isAdmin));
              const senderHtml =
                c.handle && !isSamplePreview
                  ? `<a class="cheer-sender" href="/@${esc(c.handle)}" data-link>${esc(c.name || `@${c.handle}`)}</a>`
                  : `<strong class="cheer-sender">${esc(c.name || 'Crew Runner')}</strong>`;
              const targetLabel =
                c.targetKey === 'crew:all' ? 'the whole crew' : c.targetName || c.targetKey || 'Crew';
              const relTime = formatRelativeTime(c.createdAt);

              return `<li class="cheer-item" data-cheer-id="${esc(c.id)}">
                <span class="cheer-emoji" title="${esc(emojiMeta.label)}" aria-hidden="true">${emojiMeta.icon}</span>
                <div class="cheer-body">
                  <div class="cheer-meta">
                    ${senderHtml}
                    <span class="cheer-arrow" aria-hidden="true">→</span>
                    <span class="cheer-target">${esc(targetLabel)}</span>
                    ${relTime ? `<time class="cheer-time" datetime="${esc(c.createdAt || '')}">${esc(relTime)}</time>` : ''}
                  </div>
                  <p class="cheer-text">${esc(c.text || '')}</p>
                </div>
                ${
                  canDelete
                    ? `<button type="button" class="cheer-del" data-delete-cheer="${esc(c.id)}" title="Delete cheer" aria-label="Delete cheer">×</button>`
                    : ''
                }
              </li>`;
            })
            .join('')}
        </ul>
        ${
          totalCount > INITIAL_CHEERS_VISIBLE
            ? `<div class="cheers-more-row">
                <button type="button" class="btn btn-sm btn-quiet" data-cheers-expand="1">
                  ${expanded ? 'Show fewer cheers' : `Show all ${totalCount} cheers (${hiddenCount} more)`}
                </button>
              </div>`
            : ''
        }`;

  return `
    <div class="cheers-feed-head">
      <div class="cheers-feed-title-wrap">
        <h3 class="cheers-feed-title">Crew Hype &amp; Cheers</h3>
        <span class="cheers-count-badge">${totalCount} ${totalCount === 1 ? 'cheer' : 'cheers'}</span>
      </div>
      <button type="button" class="btn btn-sm btn-primary cheers-drop-btn" data-open-cheer-modal="1">+ Drop a Cheer</button>
    </div>
    ${signInHintHtml}
    ${listHtml}
  `;
}

/**
 * Renders the "Crew Hype & Cheers" strip/feed showing recent 1-line cheers + "+ Drop a Cheer" button.
 */
export function renderCrewCheersFeedHTML({
  reactionDoc,
  uid,
  isAdmin = false,
  scope = 'challenge7x7',
  onSignInHint = false,
  isSamplePreview = false,
  expanded = false,
}) {
  const inner = renderCrewCheersFeedInnerHTML({
    reactionDoc,
    uid,
    isAdmin,
    scope,
    onSignInHint,
    isSamplePreview,
    expanded,
  });
  return `<div
    class="cheers-feed"
    data-cheers-feed="${esc(scope)}"
    data-expanded="${expanded ? '1' : '0'}"
  >${inner}</div>`;
}

/**
 * Opens a mobile-friendly "Drop a Cheer" modal to pick a runner, emoji, and 1-line message (<= 120 chars).
 */
export function openCheerModal({
  scope = 'challenge7x7',
  targetsList = [],
  initialTargetKey = '',
  initialTargetName = '',
  initialEmoji = 'fire',
  user = null,
  isSamplePreview = false,
  onSubmit,
  onRequireSignIn,
} = {}) {
  if (!isSamplePreview && !user) {
    showToast('Sign in to drop a cheer for the crew!');
    if (typeof onRequireSignIn === 'function') onRequireSignIn({ reason: 'cheer' });
    return;
  }

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const targets = normalizeTargetsList(targetsList);
  const hasCrewAll = targets.some((t) => t.targetKey === 'crew:all');
  if (!hasCrewAll) {
    targets.push({ targetKey: 'crew:all', targetName: 'Whole Crew' });
  }

  const normalizedInitKey = String(initialTargetKey || '').trim().toLowerCase();
  if (normalizedInitKey && !targets.some((t) => t.targetKey === normalizedInitKey)) {
    targets.unshift({
      targetKey: normalizedInitKey,
      targetName: initialTargetName || normalizedInitKey.split(':')[1] || normalizedInitKey,
    });
  }

  const selectedTargetKey = normalizedInitKey || targets[0]?.targetKey || 'crew:all';
  let selectedEmoji = hasOwn(EMOJI_BY_ID, initialEmoji) ? initialEmoji : 'fire';

  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  modalRoot.innerHTML = `
    <div class="modal-backdrop cheer-backdrop" id="cheer-modal-backdrop">
      <div class="modal cheer-modal" role="dialog" aria-modal="true" aria-labelledby="cheer-modal-title">
        <div class="cheer-modal-head">
          <div>
            <h2 id="cheer-modal-title">Drop a Cheer</h2>
            <p class="cheer-modal-sub">${
              isSamplePreview
                ? 'Sample preview mode — try posting a hype note!'
                : 'Send a quick 1-line boost to a teammate or the whole crew.'
            }</p>
          </div>
          <button type="button" class="btn btn-sm btn-quiet" id="cheer-modal-close">Close</button>
        </div>

        <form class="cheer-composer" id="cheer-composer-form" novalidate>
          <div class="field">
            <label for="cheer-target-select">Cheering for</label>
            <select id="cheer-target-select">
              ${targets
                .map(
                  (t) =>
                    `<option value="${esc(t.targetKey)}" data-name="${esc(t.targetName)}"${
                      t.targetKey === selectedTargetKey ? ' selected' : ''
                    }>${esc(t.targetName)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="field">
            <label>Pick your hype</label>
            <div class="cheer-emoji-grid" id="cheer-emoji-grid" role="group" aria-label="Cheer reaction emoji">
              ${REACTION_EMOJIS.map(
                (e) => `<button
                  type="button"
                  class="cheer-emoji-opt${e.id === selectedEmoji ? ' active' : ''}"
                  data-emoji="${e.id}"
                  aria-pressed="${e.id === selectedEmoji ? 'true' : 'false'}"
                ><span class="cheer-emoji-big" aria-hidden="true">${e.icon}</span><small>${esc(e.label)}</small></button>`
              ).join('')}
            </div>
          </div>

          <div class="field">
            <div class="cheer-label-row">
              <label for="cheer-text-input">Your cheer</label>
              <span class="cheer-char-count" id="cheer-char-count">0 / ${MAX_CHEER_LEN}</span>
            </div>
            <textarea
              id="cheer-text-input"
              rows="2"
              maxlength="${MAX_CHEER_LEN}"
              placeholder="Way to crush those miles today!"
              required
            ></textarea>
            <div class="cheer-quick-chips" id="cheer-quick-chips" aria-label="Quick cheer suggestions">
              ${QUICK_CHEER_CHIPS.map(
                (phrase) =>
                  `<button type="button" class="cheer-chip" data-chip="${esc(phrase)}">${esc(phrase)}</button>`
              ).join('')}
            </div>
          </div>

          <div class="cheer-error" id="cheer-modal-err" hidden></div>

          <div class="cheer-modal-actions">
            <button type="button" class="btn btn-quiet" id="cheer-modal-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="cheer-modal-submit">Send Cheer ${EMOJI_BY_ID[selectedEmoji].icon}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const backdrop = modalRoot.querySelector('#cheer-modal-backdrop');
  const form = modalRoot.querySelector('#cheer-composer-form');
  const selectEl = modalRoot.querySelector('#cheer-target-select');
  const textEl = modalRoot.querySelector('#cheer-text-input');
  const countEl = modalRoot.querySelector('#cheer-char-count');
  const errEl = modalRoot.querySelector('#cheer-modal-err');
  const submitBtn = modalRoot.querySelector('#cheer-modal-submit');

  const cleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
    document.body.style.overflow = prevOverflow;
    modalRoot.innerHTML = '';
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') cleanup();
  };
  document.addEventListener('keydown', onKeyDown);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanup();
  });
  modalRoot.querySelector('#cheer-modal-close')?.addEventListener('click', cleanup);
  modalRoot.querySelector('#cheer-modal-cancel')?.addEventListener('click', cleanup);

  const updateCounter = () => {
    const len = textEl.value.trim().length;
    countEl.textContent = `${len} / ${MAX_CHEER_LEN}`;
    countEl.classList.toggle('near-limit', len >= MAX_CHEER_LEN - 20 && len < MAX_CHEER_LEN);
    countEl.classList.toggle('at-limit', len >= MAX_CHEER_LEN);
  };
  textEl.addEventListener('input', () => {
    errEl.hidden = true;
    updateCounter();
  });

  modalRoot.querySelectorAll('#cheer-emoji-grid button').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedEmoji = btn.dataset.emoji;
      modalRoot.querySelectorAll('#cheer-emoji-grid button').forEach((b) => {
        const isSel = b.dataset.emoji === selectedEmoji;
        b.classList.toggle('active', isSel);
        b.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      });
      submitBtn.textContent = `Send Cheer ${EMOJI_BY_ID[selectedEmoji]?.icon || ''}`;
    });
  });

  modalRoot.querySelectorAll('#cheer-quick-chips button').forEach((chip) => {
    chip.addEventListener('click', () => {
      textEl.value = chip.dataset.chip || '';
      errEl.hidden = true;
      updateCounter();
      textEl.focus();
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = textEl.value.replace(/\s+/g, ' ').trim();
    if (!text) {
      errEl.textContent = 'Write a quick cheer (or tap a suggestion above).';
      errEl.hidden = false;
      textEl.focus();
      return;
    }
    if (text.length > MAX_CHEER_LEN) {
      errEl.textContent = `Keep cheers under ${MAX_CHEER_LEN} characters.`;
      errEl.hidden = false;
      return;
    }

    const opt = selectEl.options[selectEl.selectedIndex];
    const targetKey = selectEl.value;
    const targetName = opt?.dataset?.name || opt?.textContent || targetKey;

    submitBtn.disabled = true;
    errEl.hidden = true;

    try {
      if (typeof onSubmit === 'function') {
        await onSubmit({ scope, targetKey, targetName, emoji: selectedEmoji, text });
      }
      cleanup();
    } catch (err) {
      errEl.textContent = err?.message || 'Could not post cheer right now.';
      errEl.hidden = false;
      submitBtn.disabled = false;
    }
  });

  setTimeout(() => textEl?.focus(), 30);
}

/**
 * Wires delegated click interactions for `.react-pill`, cheer triggers, cheers feed expand/delete,
 * and cheer modal submission inside `container`. Safe to call on views whose child tables re-render.
 */
export function wireReactionInteractions(
  container,
  {
    scope = 'challenge7x7',
    reactionDoc: initialDoc,
    user = null,
    isAdmin = false,
    isSamplePreview = false,
    targetsList = [],
    onSignInHint = false,
    onRequireSignIn,
    onStateChange,
    onNavigate,
  } = {}
) {
  if (!container) return { destroy() {}, refreshFeed() {}, openCheer() {}, getReactionDoc: () => null };

  // Clean up any previous delegation bound to this container
  if (container._reactionsAbort) {
    container._reactionsAbort.abort();
  }
  const ac = new AbortController();
  container._reactionsAbort = ac;

  const reactionDoc = initialDoc || emptyReactionsDoc(scope);
  if (!reactionDoc.targets || typeof reactionDoc.targets !== 'object') reactionDoc.targets = {};
  if (!Array.isArray(reactionDoc.cheers)) reactionDoc.cheers = [];

  const effectiveUid = isSamplePreview ? SAMPLE_UID : user?.uid || null;
  const inFlight = new Set();

  function updateTargetStripsInDom(targetKey, poppedEmoji = null) {
    const strips = container.querySelectorAll('[data-react-strip]');
    for (const strip of strips) {
      if (strip.dataset.reactStrip !== targetKey) continue;
      const targetName = strip.dataset.reactTargetName || '';
      const compact = strip.dataset.compact === '1';
      strip.innerHTML = renderReactionStripInnerHTML({
        targetKey,
        targetName,
        reactionDoc,
        uid: effectiveUid,
        compact,
      });
      if (poppedEmoji) {
        const pill = strip.querySelector(`[data-react-emoji="${poppedEmoji}"]`);
        if (pill) {
          pill.classList.remove('react-pop');
          void pill.offsetWidth;
          pill.classList.add('react-pop');
        }
      }
    }
  }

  function refreshFeed() {
    const feeds = container.querySelectorAll('[data-cheers-feed]');
    for (const feed of feeds) {
      const expanded = feed.dataset.expanded === '1';
      feed.innerHTML = renderCrewCheersFeedInnerHTML({
        reactionDoc,
        uid: user?.uid || null,
        isAdmin,
        scope,
        onSignInHint,
        isSamplePreview,
        expanded,
      });
    }
  }

  async function handleToggle(pillBtn) {
    const targetKey = pillBtn.dataset.reactTarget;
    const emoji = pillBtn.dataset.reactEmoji;
    if (!targetKey || !hasOwn(EMOJI_BY_ID, emoji)) return;

    if (!isSamplePreview && !user) {
      showToast('Sign in to tap reactions and hype up the crew!');
      if (typeof onRequireSignIn === 'function') {
        onRequireSignIn({ reason: 'react', targetKey, emoji });
      }
      return;
    }

    const flightKey = `${targetKey}::${emoji}`;
    if (inFlight.has(flightKey)) return;

    // Deep-enough snapshot of this target entry for rollback
    const prevEntry = hasOwn(reactionDoc.targets, targetKey)
      ? {
          counts: { ...reactionDoc.targets[targetKey].counts },
          users: Object.fromEntries(
            Object.entries(reactionDoc.targets[targetKey].users || {}).map(([k, v]) => [k, [...v]])
          ),
        }
      : null;

    // Apply optimistic update
    const nextUsers = prevEntry ? { ...prevEntry.users } : {};
    const prevMine = hasOwn(nextUsers, effectiveUid) ? [...nextUsers[effectiveUid]] : [];
    const hadEmoji = prevMine.includes(emoji);
    const nextMine = hadEmoji ? prevMine.filter((x) => x !== emoji) : [...prevMine, emoji];
    if (nextMine.length > 0) nextUsers[effectiveUid] = nextMine;
    else delete nextUsers[effectiveUid];

    const nextCounts = recomputeCounts(nextUsers);
    if (Object.keys(nextUsers).length > 0) {
      reactionDoc.targets[targetKey] = { counts: nextCounts, users: nextUsers };
    } else {
      delete reactionDoc.targets[targetKey];
    }

    updateTargetStripsInDom(targetKey, emoji);
    if (typeof onStateChange === 'function') onStateChange(reactionDoc);

    if (isSamplePreview) return;

    inFlight.add(flightKey);
    try {
      const res = await apiFetch('/api/reactions/toggle', {
        method: 'POST',
        body: JSON.stringify({ scope, targetKey, emoji }),
      });

      const syncedUsers = hasOwn(reactionDoc.targets, targetKey)
        ? { ...reactionDoc.targets[targetKey].users }
        : {};
      if (Array.isArray(res.myEmojis) && res.myEmojis.length > 0) {
        syncedUsers[effectiveUid] = res.myEmojis;
      } else {
        delete syncedUsers[effectiveUid];
      }

      const syncedCounts = res.counts || emptyCounts();
      const total = Object.values(syncedCounts).reduce((s, n) => s + (Number(n) || 0), 0);
      if (total > 0 || Object.keys(syncedUsers).length > 0) {
        reactionDoc.targets[targetKey] = { counts: syncedCounts, users: syncedUsers };
      } else {
        delete reactionDoc.targets[targetKey];
      }

      updateTargetStripsInDom(targetKey);
      if (typeof onStateChange === 'function') onStateChange(reactionDoc);
    } catch (err) {
      // Rollback optimistic update on failure
      if (prevEntry) reactionDoc.targets[targetKey] = prevEntry;
      else delete reactionDoc.targets[targetKey];
      updateTargetStripsInDom(targetKey);
      if (typeof onStateChange === 'function') onStateChange(reactionDoc);
      showToast(esc(err?.message || 'Could not save reaction.'), 'bad');
    } finally {
      inFlight.delete(flightKey);
    }
  }

  function openCheer({ initialTargetKey = '', initialTargetName = '', initialEmoji = 'fire' } = {}) {
    openCheerModal({
      scope,
      targetsList,
      initialTargetKey,
      initialTargetName,
      initialEmoji,
      user,
      isSamplePreview,
      onRequireSignIn,
      onSubmit: async ({ targetKey, targetName, emoji, text }) => {
        if (isSamplePreview) {
          const sampleCheer = {
            id: `sample-${Date.now().toString(36)}`,
            targetKey,
            targetName,
            uid: SAMPLE_UID,
            handle: '',
            name: 'You (Preview)',
            emoji,
            text,
            createdAt: new Date().toISOString(),
          };
          reactionDoc.cheers = [sampleCheer, ...reactionDoc.cheers].slice(0, 60);
          refreshFeed();
          if (typeof onStateChange === 'function') onStateChange(reactionDoc);
          showToast('Preview cheer dropped! Sign in on the live board to post for real.', 'good');
          return;
        }

        const res = await apiFetch('/api/reactions/cheer', {
          method: 'POST',
          body: JSON.stringify({ scope, targetKey, targetName, emoji, text }),
        });
        if (Array.isArray(res.cheers)) {
          reactionDoc.cheers = res.cheers;
        } else if (res.cheer) {
          reactionDoc.cheers = [res.cheer, ...reactionDoc.cheers].slice(0, 60);
        }
        refreshFeed();
        if (typeof onStateChange === 'function') onStateChange(reactionDoc);
        showToast(`Cheer sent to ${esc(targetName)} ${EMOJI_BY_ID[emoji]?.icon || ''}`, 'good');
      },
    });
  }

  async function handleDeleteCheer(btn) {
    const cheerId = btn.dataset.deleteCheer;
    if (!cheerId) return;

    if (isSamplePreview) {
      reactionDoc.cheers = reactionDoc.cheers.filter((c) => c.id !== cheerId);
      refreshFeed();
      if (typeof onStateChange === 'function') onStateChange(reactionDoc);
      showToast('Preview cheer removed.');
      return;
    }

    if (!user) return;
    btn.disabled = true;
    try {
      const res = await apiFetch(
        `/api/reactions/cheer/${encodeURIComponent(scope)}/${encodeURIComponent(cheerId)}`,
        { method: 'DELETE' }
      );
      if (Array.isArray(res.cheers)) {
        reactionDoc.cheers = res.cheers;
      } else {
        reactionDoc.cheers = reactionDoc.cheers.filter((c) => c.id !== cheerId);
      }
      refreshFeed();
      if (typeof onStateChange === 'function') onStateChange(reactionDoc);
      showToast('Cheer removed.');
    } catch (err) {
      btn.disabled = false;
      showToast(esc(err?.message || 'Could not delete cheer.'), 'bad');
    }
  }

  container.addEventListener(
    'click',
    (e) => {
      const pill = e.target.closest('.react-pill[data-react-target][data-react-emoji]');
      if (pill && container.contains(pill)) {
        e.preventDefault();
        e.stopPropagation();
        handleToggle(pill);
        return;
      }

      const cheerTrigger = e.target.closest('[data-cheer-target]');
      if (cheerTrigger && container.contains(cheerTrigger)) {
        e.preventDefault();
        e.stopPropagation();
        openCheer({
          initialTargetKey: cheerTrigger.dataset.cheerTarget || '',
          initialTargetName: cheerTrigger.dataset.cheerName || '',
        });
        return;
      }

      const openBtn = e.target.closest('[data-open-cheer-modal]');
      if (openBtn && container.contains(openBtn)) {
        e.preventDefault();
        e.stopPropagation();
        openCheer();
        return;
      }

      const delBtn = e.target.closest('[data-delete-cheer]');
      if (delBtn && container.contains(delBtn)) {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteCheer(delBtn);
        return;
      }

      const expandBtn = e.target.closest('[data-cheers-expand]');
      if (expandBtn && container.contains(expandBtn)) {
        e.preventDefault();
        e.stopPropagation();
        const feed = expandBtn.closest('[data-cheers-feed]');
        if (feed) {
          feed.dataset.expanded = feed.dataset.expanded === '1' ? '0' : '1';
          refreshFeed();
        }
        return;
      }

      const signInBtn = e.target.closest('[data-cheers-signin]');
      if (signInBtn && container.contains(signInBtn)) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof onRequireSignIn === 'function') onRequireSignIn({ reason: 'hint' });
        return;
      }

      if (typeof onNavigate === 'function') {
        const senderLink = e.target.closest('.cheers-feed a[data-link]');
        if (senderLink && container.contains(senderLink)) {
          e.preventDefault();
          onNavigate(senderLink.getAttribute('href'));
        }
      }
    },
    { signal: ac.signal }
  );

  return {
    destroy() {
      ac.abort();
      if (container._reactionsAbort === ac) delete container._reactionsAbort;
    },
    refreshFeed,
    openCheer,
    getReactionDoc: () => reactionDoc,
  };
}
