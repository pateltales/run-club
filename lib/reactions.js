import crypto from 'crypto';

export const REACTION_SCOPES = ['challenge7x7', 'crew'];
export const REACTION_EMOJIS = ['fire', 'salute', 'zap', 'goat'];
export const EMOJI_ICONS = {
  fire: '🔥',
  salute: '🫡',
  zap: '⚡',
  goat: '🐐',
};

export const TARGET_KEY_RE = /^[a-z0-9][a-z0-9_:-]{1,60}$/;
const CHEER_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SCOPE_SET = new Set(REACTION_SCOPES);
const EMOJI_SET = new Set(REACTION_EMOJIS);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);

const MAX_CHEERS = 60;
const MAX_TARGETS_PER_SCOPE = 400;
const MAX_USERS_PER_TARGET = 500;
const MAX_CHEER_TEXT_LEN = 120;
const MAX_TARGET_NAME_LEN = 80;

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.has(key);
}

function emptyCounts() {
  return { fire: 0, salute: 0, zap: 0, goat: 0 };
}

function sanitizeUserEmojiList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (EMOJI_SET.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function recomputeCounts(usersMap) {
  const counts = emptyCounts();
  if (!usersMap || typeof usersMap !== 'object') return counts;
  for (const [uid, list] of Object.entries(usersMap)) {
    if (!isSafeKey(uid)) continue;
    for (const emoji of sanitizeUserEmojiList(list)) {
      counts[emoji] += 1;
    }
  }
  return counts;
}

function normalizeTargets(rawTargets) {
  const out = {};
  if (!rawTargets || typeof rawTargets !== 'object') return out;
  for (const [k, entry] of Object.entries(rawTargets)) {
    if (!TARGET_KEY_RE.test(k) || !isSafeKey(k)) continue;
    if (!entry || typeof entry !== 'object') continue;
    const cleanUsers = {};
    const rawUsers = entry.users && typeof entry.users === 'object' ? entry.users : {};
    for (const [uid, list] of Object.entries(rawUsers)) {
      if (!isSafeKey(uid)) continue;
      const valid = sanitizeUserEmojiList(list);
      if (valid.length > 0) cleanUsers[uid] = valid;
    }
    if (Object.keys(cleanUsers).length > 0) {
      out[k] = {
        counts: recomputeCounts(cleanUsers),
        users: cleanUsers,
      };
    }
  }
  return out;
}

function normalizeScopeDoc(scope, raw) {
  const targets = normalizeTargets(raw?.targets);
  const cheers = Array.isArray(raw?.cheers) ? raw.cheers.slice(0, MAX_CHEERS) : [];
  return {
    scope,
    targets,
    cheers,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

function sanitizeTargetName(rawName, targetKey) {
  const cleaned = String(rawName || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TARGET_NAME_LEN);
  if (cleaned) return cleaned;
  if (targetKey === 'crew:all') return 'The Crew';
  const parts = String(targetKey || '').split(':');
  return (parts[1] || targetKey || 'Runner').slice(0, MAX_TARGET_NAME_LEN);
}

async function lookupSenderIdentity(db, user) {
  let handle = '';
  let name = '';
  try {
    const snap = await db.collection('profiles').where('ownerId', '==', user.uid).limit(1).get();
    if (!snap.empty) {
      const p = snap.docs[0].data() || {};
      handle = String(p.handle || '').trim().toLowerCase().slice(0, 30);
      name = String(p.name || '').trim().slice(0, 80);
    }
  } catch (err) {
    console.warn('reactions sender profile lookup warning:', err?.message || err);
  }
  if (!name) {
    name = String(user.name || '').trim().slice(0, 80) || 'Crew Runner';
  }
  return { handle, name };
}

/**
 * Registers Crew Hype Reactions & Mini Check-In Cheers routes.
 * Stores 1 Firestore document per scope: `reactions/challenge7x7` and `reactions/crew`.
 */
export function registerReactionRoutes(app, { db, requireAuth, isClubAdmin }) {
  // ─── Toggle a reaction emoji on a target ────────────────────
  app.post('/api/reactions/toggle', requireAuth, async (req, res) => {
    try {
      const scope = String(req.body?.scope || '').trim();
      const targetKey = String(req.body?.targetKey || '').trim().toLowerCase();
      const emoji = String(req.body?.emoji || '').trim().toLowerCase();

      if (!SCOPE_SET.has(scope)) {
        return res.status(400).json({ error: 'Invalid reactions scope.' });
      }
      if (!TARGET_KEY_RE.test(targetKey) || !isSafeKey(targetKey)) {
        return res.status(400).json({ error: 'Invalid reaction target key.' });
      }
      if (!EMOJI_SET.has(emoji)) {
        return res.status(400).json({ error: 'Invalid reaction emoji.' });
      }

      const uid = String(req.user?.uid || '');
      if (!isSafeKey(uid) || uid.length > 128) {
        return res.status(401).json({ error: 'Invalid authenticated user.' });
      }

      const ref = db.collection('reactions').doc(scope);
      const nowIso = new Date().toISOString();

      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const docData = normalizeScopeDoc(scope, snap.exists ? snap.data() : null);

        const existingTarget = Object.prototype.hasOwnProperty.call(docData.targets, targetKey)
          ? docData.targets[targetKey]
          : null;

        if (!existingTarget && Object.keys(docData.targets).length >= MAX_TARGETS_PER_SCOPE) {
          const err = new Error('Reaction target limit reached for this board.');
          err.status = 400;
          throw err;
        }

        const users = existingTarget ? { ...existingTarget.users } : {};
        const prevList = Object.prototype.hasOwnProperty.call(users, uid)
          ? sanitizeUserEmojiList(users[uid])
          : [];

        const hasEmoji = prevList.includes(emoji);
        let myEmojis;
        if (hasEmoji) {
          myEmojis = prevList.filter((e) => e !== emoji);
        } else {
          if (!Object.prototype.hasOwnProperty.call(users, uid) && Object.keys(users).length >= MAX_USERS_PER_TARGET) {
            const err = new Error('Reaction capacity reached for this target.');
            err.status = 400;
            throw err;
          }
          myEmojis = [...prevList, emoji];
        }

        if (myEmojis.length > 0) {
          users[uid] = myEmojis;
        } else {
          delete users[uid];
        }

        const counts = recomputeCounts(users);
        if (Object.keys(users).length > 0) {
          docData.targets[targetKey] = { counts, users };
        } else {
          delete docData.targets[targetKey];
        }

        docData.updatedAt = nowIso;
        tx.set(ref, docData);
        return { targetKey, counts, myEmojis };
      });

      return res.json(result);
    } catch (err) {
      if (err?.status) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('reactions toggle error:', err);
      return res.status(500).json({ error: 'Could not update reaction right now.' });
    }
  });

  // ─── Post a 1-line check-in cheer ───────────────────────────
  app.post('/api/reactions/cheer', requireAuth, async (req, res) => {
    try {
      const scope = String(req.body?.scope || '').trim();
      const targetKey = String(req.body?.targetKey || '').trim().toLowerCase();
      const emoji = String(req.body?.emoji || 'fire').trim().toLowerCase();
      const text = String(req.body?.text || '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!SCOPE_SET.has(scope)) {
        return res.status(400).json({ error: 'Invalid reactions scope.' });
      }
      if (!TARGET_KEY_RE.test(targetKey) || !isSafeKey(targetKey)) {
        return res.status(400).json({ error: 'Invalid cheer target.' });
      }
      if (!EMOJI_SET.has(emoji)) {
        return res.status(400).json({ error: 'Invalid cheer emoji.' });
      }
      if (!text || text.length > MAX_CHEER_TEXT_LEN) {
        return res.status(400).json({
          error: `Cheer message must be between 1 and ${MAX_CHEER_TEXT_LEN} characters.`,
        });
      }

      const uid = String(req.user?.uid || '');
      if (!isSafeKey(uid) || uid.length > 128) {
        return res.status(401).json({ error: 'Invalid authenticated user.' });
      }

      const targetName = sanitizeTargetName(req.body?.targetName, targetKey);
      const { handle, name } = await lookupSenderIdentity(db, req.user);
      const nowIso = new Date().toISOString();

      const cheer = {
        id: `ch_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
        targetKey,
        targetName,
        uid,
        handle,
        name,
        emoji,
        text,
        createdAt: nowIso,
      };

      const ref = db.collection('reactions').doc(scope);
      const cheers = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const docData = normalizeScopeDoc(scope, snap.exists ? snap.data() : null);
        const nextCheers = [cheer, ...docData.cheers].slice(0, MAX_CHEERS);
        docData.cheers = nextCheers;
        docData.updatedAt = nowIso;
        tx.set(ref, docData);
        return nextCheers;
      });

      return res.json({ cheer, cheers });
    } catch (err) {
      if (err?.status) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('reactions cheer error:', err);
      return res.status(500).json({ error: 'Could not post cheer right now.' });
    }
  });

  // ─── Delete a cheer (author or club admin) ──────────────────
  app.delete('/api/reactions/cheer/:scope/:cheerId', requireAuth, async (req, res) => {
    try {
      const scope = String(req.params?.scope || '').trim();
      const cheerId = String(req.params?.cheerId || '').trim();

      if (!SCOPE_SET.has(scope)) {
        return res.status(400).json({ error: 'Invalid reactions scope.' });
      }
      if (!CHEER_ID_RE.test(cheerId)) {
        return res.status(400).json({ error: 'Invalid cheer ID.' });
      }

      const uid = String(req.user?.uid || '');
      if (!isSafeKey(uid)) {
        return res.status(401).json({ error: 'Invalid authenticated user.' });
      }

      const ref = db.collection('reactions').doc(scope);
      const preSnap = await ref.get();
      if (!preSnap.exists) {
        return res.status(404).json({ error: 'Cheer not found.' });
      }
      const preCheers = Array.isArray(preSnap.data()?.cheers) ? preSnap.data().cheers : [];
      const found = preCheers.find((c) => c && c.id === cheerId);
      if (!found) {
        return res.status(404).json({ error: 'Cheer not found.' });
      }

      let admin = false;
      if (found.uid !== uid) {
        admin = Boolean(await isClubAdmin(req.user));
        if (!admin) {
          return res.status(403).json({ error: 'You can only delete your own cheers.' });
        }
      }

      const nowIso = new Date().toISOString();
      const cheers = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          const err = new Error('Cheer not found.');
          err.status = 404;
          throw err;
        }
        const docData = normalizeScopeDoc(scope, snap.data());
        const target = docData.cheers.find((c) => c && c.id === cheerId);
        if (!target) {
          const err = new Error('Cheer not found.');
          err.status = 404;
          throw err;
        }
        if (target.uid !== uid && !admin) {
          const err = new Error('You can only delete your own cheers.');
          err.status = 403;
          throw err;
        }
        const nextCheers = docData.cheers.filter((c) => c && c.id !== cheerId);
        docData.cheers = nextCheers;
        docData.updatedAt = nowIso;
        tx.set(ref, docData);
        return nextCheers;
      });

      return res.json({ deleted: true, cheerId, cheers });
    } catch (err) {
      if (err?.status) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('reactions delete cheer error:', err);
      return res.status(500).json({ error: 'Could not delete cheer right now.' });
    }
  });
}
