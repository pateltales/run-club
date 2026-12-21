import { computeCrewCardHighlight } from './badges.js';
import { esc } from './utils.js';

function safeHex(color, fallback = '#72B572') {
  return typeof color === 'string' && /^#[0-9a-f]{3,8}$/i.test(color.trim())
    ? color.trim()
    : fallback;
}

function tierClass(tierLabel) {
  const k = String(tierLabel || '').toLowerCase();
  if (k === 'platinum') return 'tier-platinum';
  if (k === 'gold') return 'tier-gold';
  if (k === 'silver') return 'tier-silver';
  if (k === 'bronze') return 'tier-bronze';
  return 'tier-locked';
}

function progressPercent(badge) {
  const prog = Number(badge?.progress) || 0;
  const target = Number(badge?.target) || 0;
  if (badge?.unlocked && String(badge?.progressText || '').startsWith('Maxed')) return 100;
  if (badge?.unlocked && String(badge?.progressText || '').startsWith('Completed')) return 100;
  if (target <= 0) return badge?.unlocked ? 100 : 0;
  const raw = Math.round((prog / target) * 100);
  if (!badge?.unlocked) return Math.max(0, Math.min(98, raw));
  return Math.max(8, Math.min(100, raw));
}

/**
 * Compact Runner Archetype pill for the profile hero (under #hero-name)
 * or section headers. Clicking jumps smoothly to #badges.
 */
export function renderArchetypePillHTML(archetype) {
  if (!archetype || !archetype.title) return '';
  const color = safeHex(archetype.color, '#72B572');
  const countTxt =
    typeof archetype.unlockedCount === 'number' && typeof archetype.totalCount === 'number'
      ? `<span class="archetype-pill-count">${archetype.unlockedCount}/${archetype.totalCount}</span>`
      : '';
  return `<a class="archetype-pill" href="#badges" style="--arch-accent:${color}" title="Jump to Badges &amp; Archetype">
    <span class="archetype-pill-dot" aria-hidden="true"></span>
    <span class="archetype-pill-label">${esc(archetype.title)}</span>
    ${countTxt}
  </a>`;
}

/**
 * Lightweight micro-badge pill for Crew Hub directory cards.
 * Accepts either a precomputed highlight object or a summary `profile` doc.
 */
export function renderCrewCardHighlightHTML(profileOrHighlight, units = 'imperial') {
  if (!profileOrHighlight) return '';
  const h =
    typeof profileOrHighlight.label === 'string' && typeof profileOrHighlight.tone === 'string'
      ? profileOrHighlight
      : computeCrewCardHighlight(profileOrHighlight, units);
  if (!h || !h.label) return '';
  const tone = /^[a-z0-9-]+$/i.test(h.tone || '') ? h.tone : 'moss';
  return `<span class="crew-mini-badge tone-${tone}" style="--mini-accent:${safeHex(h.color)}">${
    h.emoji ? `<span class="crew-mini-ico" aria-hidden="true">${esc(h.emoji)}</span>` : ''
  }<span>${esc(h.label)}</span></span>`;
}

function renderBadgeCardHTML(badge) {
  const color = safeHex(badge.color, '#72B572');
  const pct = progressPercent(badge);
  const state = badge.unlocked ? 'unlocked' : 'locked';
  const isMaxed =
    badge.unlocked &&
    (String(badge.progressText || '').startsWith('Maxed') ||
      String(badge.progressText || '').startsWith('Completed'));
  const tClass = tierClass(badge.tierLabel);
  const ribbonText = badge.unlocked ? badge.tierLabel || 'UNLOCKED' : 'LOCKED';

  return `<article class="badge-card ${state}${isMaxed ? ' maxed' : ''}" data-badge-id="${esc(badge.id)}" data-badge-state="${state}" style="--badge-accent:${color}">
    <div class="badge-card-top">
      <div class="badge-emblem" aria-hidden="true">${badge.svgIcon || ''}</div>
      <span class="badge-tier ${tClass}">${esc(ribbonText)}</span>
    </div>
    <div class="badge-card-body">
      <div class="badge-cat">${esc(badge.category || '')}</div>
      <h4 class="badge-name">${esc(badge.name)}</h4>
      <p class="badge-tagline">${esc(badge.tagline)}</p>
      <p class="badge-detail">${esc(badge.detail)}</p>
    </div>
    <div class="badge-prog">
      <div class="badge-prog-meta">
        <span>${esc(badge.progressText)}</span>
        <span class="badge-prog-pct">${isMaxed ? 'MAX' : `${pct}%`}</span>
      </div>
      <div class="badge-prog-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(badge.name)} progress">
        <span style="width:${pct}%"></span>
      </div>
    </div>
  </article>`;
}

/**
 * Editorial #badges section for /@handle profile pages:
 * Archetype Banner Card + filterable responsive Badge Grid.
 */
export function renderBadgesSectionHTML({ badges, archetype, profile, units } = {}) {
  const list = Array.isArray(badges)
    ? badges
    : Array.isArray(badges?.badges)
      ? badges.badges
      : [];

  const unlockedList = list.filter((b) => b.unlocked);
  const lockedList = list.filter((b) => !b.unlocked);
  const unlockedCount = unlockedList.length;
  const totalCount = list.length;
  const unlockPct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  // Sort unlocked first (highest tier first), then locked closest to unlocking
  const ordered = [
    ...unlockedList.sort((a, b) => (b.tier || 0) - (a.tier || 0)),
    ...lockedList.sort((a, b) => progressPercent(b) - progressPercent(a)),
  ];

  const arch = archetype || {
    title: 'Rising Crew Runner',
    subtitle: 'Auto-unlocked from your training log, climbs, streaks, and crew challenges.',
    color: '#72B572',
    tags: [],
  };
  const archColor = safeHex(arch.color, '#72B572');
  const tags = Array.isArray(arch.tags) ? arch.tags.slice(0, 3) : [];
  const runnerName = profile?.name ? `${profile.name}'s` : 'Runner';

  return `<section id="badges" class="badges-section" data-units="${esc(units || 'imperial')}">
    <div class="wrap">
      <div class="sec-head">
        <h2>Badges &amp; archetype</h2>
        <p class="sec-note">Auto-unlocked from ${esc(runnerName)} runs, climbs, streaks, races, and crew challenges.</p>
      </div>

      <div class="archetype-banner" style="--arch-accent:${archColor}">
        <div class="archetype-banner-main">
          <div class="archetype-eyebrow">
            <span class="archetype-pill-dot" aria-hidden="true"></span>
            <span>Runner Archetype</span>
          </div>
          <h3 class="archetype-title">${esc(arch.title)}</h3>
          <p class="archetype-sub">${esc(arch.subtitle)}</p>
          ${
            tags.length
              ? `<div class="archetype-tags">${tags
                  .map((t) => `<span class="archetype-tag">${esc(t)}</span>`)
                  .join('')}</div>`
              : ''
          }
        </div>
        <div class="archetype-banner-side">
          <div class="archetype-score">
            <div class="archetype-score-num">
              <strong>${unlockedCount}</strong>
              <span>/ ${totalCount} unlocked</span>
            </div>
            <div class="archetype-score-bar" aria-hidden="true">
              <span style="width:${unlockPct}%"></span>
            </div>
          </div>
          <div class="badge-filters" role="group" aria-label="Filter badges">
            <button type="button" data-badge-filter="all" aria-pressed="true">All (${totalCount})</button>
            <button type="button" data-badge-filter="unlocked" aria-pressed="false">Unlocked (${unlockedCount})</button>
            <button type="button" data-badge-filter="locked" aria-pressed="false">In Progress (${lockedList.length})</button>
          </div>
        </div>
      </div>

      <div class="badge-grid" data-badge-grid>
        ${ordered.map(renderBadgeCardHTML).join('')}
      </div>
      <p class="badges-empty" data-badges-empty hidden></p>
    </div>
  </section>`;
}

/**
 * Wire the All / Unlocked / In Progress filter pills inside the #badges section.
 */
export function wireBadgesSection(sectionEl) {
  if (!sectionEl) return;
  const buttons = [...sectionEl.querySelectorAll('[data-badge-filter]')];
  const cards = [...sectionEl.querySelectorAll('.badge-card')];
  const emptyEl = sectionEl.querySelector('[data-badges-empty]');
  if (!buttons.length) return;

  const applyFilter = (mode) => {
    buttons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.badgeFilter === mode));
    });

    let visible = 0;
    cards.forEach((card) => {
      const state = card.dataset.badgeState;
      const show = mode === 'all' || state === mode;
      card.hidden = !show;
      if (show) visible += 1;
    });

    if (emptyEl) {
      if (visible === 0) {
        emptyEl.hidden = false;
        emptyEl.textContent =
          mode === 'unlocked'
            ? 'No badges unlocked yet — log a few more runs to earn your first ribbon.'
            : mode === 'locked'
              ? 'Every single badge is unlocked. Legendary shelf.'
              : 'No badges to display yet.';
      } else {
        emptyEl.hidden = true;
      }
    }
  };

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFilter(btn.dataset.badgeFilter || 'all');
    });
  });
}
