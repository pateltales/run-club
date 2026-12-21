/**
 * Auto-Unlocked Badges & Runner Archetypes Engine
 *
 * Pure, zero-dependency module that computes runner badges, synthesized runner
 * archetypes, and lightweight Crew Hub highlight pills from either full
 * activity logs or summary profile documents.
 */

const EVEREST_FT = 29032;
const DAY_MS = 86400000;

const DAWN_NAME_RE = /morning|sunrise|dawn|early|5\s?am|6\s?am/i;
const NIGHT_NAME_RE = /night|evening|sunset|midnight|late|after\s?dark/i;

const COLORS = {
  moss: '#72B572',
  lake: '#64A3DA',
  ochre: '#D9A441',
  bib: '#E0443E',
  teal: '#4FC1C9',
  violet: '#B48BD8',
  strava: '#FC5200',
};

const SPORT_LABELS = {
  run: 'Runs',
  ride: 'Rides',
  swim: 'Swims',
  walk: 'Walks & hikes',
  snow: 'Snow',
  water: 'Water',
  workout: 'Workouts',
};

const TIER_LABELS_3 = ['', 'BRONZE', 'SILVER', 'GOLD'];
const TIER_LABELS_4 = ['', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];

function sportOf(t) {
  const s = String(t || '');
  if (/Run$|^Run|Wheelchair/i.test(s)) return 'run';
  if (/Ride|Velomobile|Handcycle|Cycling|Bike/i.test(s)) return 'ride';
  if (/Swim/i.test(s)) return 'swim';
  if (/Walk|Hike/i.test(s)) return 'walk';
  if (/Ski|Snowboard|Snowshoe|IceSkate/i.test(s)) return 'snow';
  if (/Kayak|Canoe|Row|Paddl|Surf|Sail|Windsurf|Kitesurf/i.test(s)) return 'water';
  return 'workout';
}

function fmtInt(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

function fmtDec(n, dec = 1) {
  return (Number(n) || 0).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function toDist(miles, units) {
  const m = Number(miles) || 0;
  return units === 'metric' ? m * 1.609344 : m;
}

function distUnit(units) {
  return units === 'metric' ? 'km' : 'mi';
}

function toElev(ft, units) {
  const f = Number(ft) || 0;
  return units === 'metric' ? Math.round(f * 0.3048) : Math.round(f);
}

function elevUnit(units) {
  return units === 'metric' ? 'm' : 'ft';
}

function parseStartHour(a) {
  if (a && typeof a.start_hour === 'number' && Number.isFinite(a.start_hour)) {
    const h = Math.floor(a.start_hour);
    if (h >= 0 && h <= 23) return h;
  }
  const rawIso = a?.start_date_local || a?.start_local || '';
  if (typeof rawIso === 'string') {
    const m = rawIso.match(/T(\d{2}):/);
    if (m) {
      const h = Number(m[1]);
      if (Number.isFinite(h) && h >= 0 && h <= 23) return h;
    }
  }
  return null;
}

function milesOf(a) {
  if (typeof a?.distance_miles === 'number' && Number.isFinite(a.distance_miles)) {
    return Math.max(0, a.distance_miles);
  }
  if (typeof a?.distance_m === 'number' && Number.isFinite(a.distance_m)) {
    return Math.max(0, a.distance_m / 1609.344);
  }
  return 0;
}

function computeLongestStreak(dates) {
  const valid = [...new Set(dates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))]
    .sort()
    .map((d) => Math.round(Date.parse(`${d}T12:00:00Z`) / DAY_MS));
  if (!valid.length) return { longest: 0, current: 0 };

  let best = 1;
  let cur = 1;
  for (let i = 1; i < valid.length; i++) {
    if (valid[i] - valid[i - 1] === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }

  // Compute current active streak (ending today or yesterday in UTC/local tolerance)
  const now = new Date();
  const todayUtcDay = Math.round(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0) / DAY_MS
  );
  const lastDay = valid[valid.length - 1];
  let current = 0;
  if (todayUtcDay - lastDay <= 1) {
    current = 1;
    for (let i = valid.length - 2; i >= 0; i--) {
      if (valid[i + 1] - valid[i] === 1) current += 1;
      else break;
    }
  }

  return { longest: best, current };
}

function computeActiveWeeksLast52(dates) {
  const now = new Date();
  const todayDay = Math.round(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0) / DAY_MS
  );
  const activeWeeks = new Set();
  for (const d of dates) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const actDay = Math.round(Date.parse(`${d}T12:00:00Z`) / DAY_MS);
    const diff = todayDay - actDay;
    if (diff >= -1 && diff < 364) {
      const weekIdx = Math.max(0, Math.floor(Math.max(0, diff) / 7));
      if (weekIdx < 52) activeWeeks.add(weekIdx);
    }
  }
  return activeWeeks.size;
}

function tierForThresholds(value, thresholds, tolerance = 0) {
  let tier = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (value + tolerance >= thresholds[i]) tier = i + 1;
  }
  const nextTarget = tier < thresholds.length ? thresholds[tier] : thresholds[thresholds.length - 1];
  return { tier, nextTarget, maxTier: thresholds.length };
}

// ─── Custom Geometric 24×24 Inline SVG Emblems ─────────────────────────────

const SVG_ICONS = {
  'dawn-patrol':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18"/><path d="M6 17a6 6 0 0 1 12 0"/><path d="M12 4v3"/><path d="M5.6 8.6l2.1 2.1"/><path d="M18.4 8.6l-2.1 2.1"/><path d="M7 20h10"/></svg>',
  'night-owl':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/><path d="M16.5 4.5v3"/><path d="M15 6h3"/><circle cx="19.5" cy="9.5" r=".8" fill="currentColor" stroke="none"/></svg>',
  'mountain-goat':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 19L9.5 6.5 14 14l2.8-4.5L21.5 19H2.5Z"/><path d="M7.2 11l2.3 1.4 2-1.8"/></svg>',
  'streak-demon':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 3c.5 3.2-2.2 5.2-2.2 8 0 1.4 1 2.5 2.2 2.5 1.5 0 2.5-1.3 2.5-3.2 2.4 1.6 3.5 3.9 3.5 6.2A6.5 6.5 0 0 1 5.5 16.5c0-3.2 2-5.4 4-7.6C11 7.2 12 5.4 12.5 3Z"/></svg>',
  'long-haul':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19L9.5 5"/><path d="M20 19L14.5 5"/><path d="M12 6.5v2"/><path d="M12 11.5v2.5"/><path d="M12 17v2"/></svg>',
  'race-hunter':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9.5h17"/><circle cx="6.2" cy="7.2" r=".7" fill="currentColor" stroke="none"/><circle cx="17.8" cy="7.2" r=".7" fill="currentColor" stroke="none"/><path d="M8.5 14.5h2.5l-1.5 2.5"/><path d="M13.5 13h2.5v4h-2.5z"/></svg>',
  'century-club':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="10" r="6.5"/><path d="M9.5 10l1.8 1.8 3.4-3.6"/><path d="M8.5 15.6L7 21l5-2.2L17 21l-1.5-5.4"/></svg>',
  'weekly-regular':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 14.5a4 4 0 0 1 .4-7.9A5.5 5.5 0 0 1 17.5 8a3.5 3.5 0 0 1 .5 6.9"/><path d="M8 17.5l-1 3"/><path d="M12 17.5l-1 3"/><path d="M16 17.5l-1 3"/></svg>',
  'multi-sport':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><polygon points="15.8 8.2 13.6 13.6 8.2 15.8 10.4 10.4 15.8 8.2"/></svg>',
  'challenge-7x7':
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 3.2v5.4c0 4.6-3.1 7.9-7.5 9.4-4.4-1.5-7.5-4.8-7.5-9.4V6.2L12 3Z"/><path d="M8.8 9.2h6.4l-3.6 6.8"/></svg>',
};

/**
 * Compute all 10 runner badges and supporting aggregate metrics.
 * Works with full `activities` arrays as well as lightweight `profile` docs.
 */
export function computeRunnerBadges(
  activities = [],
  { profile = {}, prs = {}, challengeMember = null, units = 'imperial' } = {}
) {
  const list = Array.isArray(activities) ? activities.filter(Boolean) : [];
  const dUnit = distUnit(units);
  const eUnit = elevUnit(units);

  let runCount = 0;
  let trailRunCount = 0;
  let dawnCount = 0;
  let nightCount = 0;
  let lifetimeElevFt = 0;
  let longestRunMiles = 0;
  let raceCount = 0;
  let lifetimeRunMiles = 0;
  let lifetimeAllMiles = 0;
  const sportSet = new Set();
  const allDates = [];

  for (const a of list) {
    const sport = a.sport || sportOf(a.sport_type);
    const sportType = String(a.sport_type || '');
    const miles = milesOf(a);
    const elevFt = Math.max(0, Number(a.elevation_gain_ft) || 0);
    const name = String(a.name || '');

    sportSet.add(sport);
    lifetimeElevFt += elevFt;
    lifetimeAllMiles += miles;
    if (a.date) allDates.push(a.date);
    if (a.is_race === true) raceCount += 1;

    if (sport === 'run') {
      runCount += 1;
      lifetimeRunMiles += miles;
      if (miles > longestRunMiles) longestRunMiles = miles;
      if (/trail/i.test(sportType) || /\btrail\b/i.test(name)) {
        trailRunCount += 1;
      }

      const hour = parseStartHour(a);
      if (hour !== null) {
        if (hour >= 4 && hour < 7) dawnCount += 1;
        else if (hour >= 20 || hour < 4) nightCount += 1;
      } else {
        if (DAWN_NAME_RE.test(name)) dawnCount += 1;
        if (NIGHT_NAME_RE.test(name)) nightCount += 1;
      }
    }
  }

  // Honor verified Strava PRs for Long-Haul Engine if an older PR run isn't in the slice
  if (prs && typeof prs === 'object') {
    if (prs.marathon && longestRunMiles < 26.2) longestRunMiles = 26.2;
    else if (prs.half_marathon && longestRunMiles < 13.1) longestRunMiles = 13.1;
  }

  // Fallback for lightweight summary-only callers (no activities array loaded)
  const effectiveRuns = list.length ? runCount : Math.max(0, Number(profile?.totalActivities) || 0);
  const effectiveMiles = list.length
    ? lifetimeRunMiles
    : Math.max(0, Number(profile?.ytdMiles) || 0);

  const { longest: longestStreakDays, current: currentStreakDays } = computeLongestStreak(allDates);
  const activeWeeks52 = computeActiveWeeksLast52(allDates);
  const distinctSports = sportSet.size;
  const sportNamesList = [...sportSet].map((s) => SPORT_LABELS[s] || s);

  // 1. Dawn Patrol (5 / 20 / 50)
  const dawnT = tierForThresholds(dawnCount, [5, 20, 50]);
  const dawnBadge = {
    id: 'dawn-patrol',
    name: 'Dawn Patrol',
    category: 'Timing',
    unlocked: dawnT.tier > 0,
    tier: dawnT.tier,
    tierLabel: TIER_LABELS_3[dawnT.tier],
    tagline:
      dawnT.tier === 3
        ? 'Sun chaser · 50+ early starts'
        : dawnT.tier === 2
          ? 'First light regular'
          : dawnT.tier === 1
            ? 'Up before the city wakes'
            : 'Log runs before 7 AM',
    detail:
      dawnCount > 0
        ? `${fmtInt(dawnCount)} early-morning ${dawnCount === 1 ? 'run' : 'runs'} logged`
        : 'Runs before 7 AM or named morning / sunrise',
    progress: dawnCount,
    target: dawnT.nextTarget,
    progressText:
      dawnT.tier === dawnT.maxTier
        ? `Maxed · ${fmtInt(dawnCount)} runs`
        : `${fmtInt(dawnCount)} / ${fmtInt(dawnT.nextTarget)} runs`,
    color: COLORS.ochre,
    svgIcon: SVG_ICONS['dawn-patrol'],
  };

  // 2. Night Owl (5 / 20 / 50)
  const nightT = tierForThresholds(nightCount, [5, 20, 50]);
  const nightBadge = {
    id: 'night-owl',
    name: 'Night Owl',
    category: 'Timing',
    unlocked: nightT.tier > 0,
    tier: nightT.tier,
    tierLabel: TIER_LABELS_3[nightT.tier],
    tagline:
      nightT.tier === 3
        ? 'Headlamp legend · 50+ night runs'
        : nightT.tier === 2
          ? 'After-dark regular'
          : nightT.tier === 1
            ? 'Chasing miles past dusk'
            : 'Log runs at 8 PM or later',
    detail:
      nightCount > 0
        ? `${fmtInt(nightCount)} evening or night ${nightCount === 1 ? 'run' : 'runs'} logged`
        : 'Runs after 8 PM or named night / evening / sunset',
    progress: nightCount,
    target: nightT.nextTarget,
    progressText:
      nightT.tier === nightT.maxTier
        ? `Maxed · ${fmtInt(nightCount)} runs`
        : `${fmtInt(nightCount)} / ${fmtInt(nightT.nextTarget)} runs`,
    color: COLORS.lake,
    svgIcon: SVG_ICONS['night-owl'],
  };

  // 3. Mountain Goat (10,000 / 29,032 / 87,096 ft)
  const elevT = tierForThresholds(lifetimeElevFt, [10000, EVEREST_FT, EVEREST_FT * 3]);
  const everests = lifetimeElevFt / EVEREST_FT;
  const elevDisp = toElev(lifetimeElevFt, units);
  const elevTargetDisp = toElev(elevT.nextTarget, units);
  const mountainBadge = {
    id: 'mountain-goat',
    name: 'Mountain Goat',
    category: 'Climbing',
    unlocked: elevT.tier > 0,
    tier: elevT.tier,
    tierLabel: TIER_LABELS_3[elevT.tier],
    tagline:
      elevT.tier === 3
        ? `3× Everest · ${fmtDec(everests, 1)}× summited`
        : elevT.tier === 2
          ? `Mt. Everest · ${fmtDec(everests, 1)}× climbed`
          : elevT.tier === 1
            ? 'Foothills climber'
            : `Climb ${fmtInt(toElev(10000, units))} ${eUnit} lifetime`,
    detail:
      lifetimeElevFt > 0
        ? `${fmtInt(elevDisp)} ${eUnit} climbed (${fmtDec(everests, 2)}× Everest)`
        : 'Total elevation gain across every activity',
    progress: elevDisp,
    target: elevTargetDisp,
    progressText:
      elevT.tier === elevT.maxTier
        ? `Maxed · ${fmtInt(elevDisp)} ${eUnit}`
        : `${fmtInt(elevDisp)} / ${fmtInt(elevTargetDisp)} ${eUnit}`,
    color: COLORS.moss,
    svgIcon: SVG_ICONS['mountain-goat'],
  };

  // 4. Streak Demon (5 / 10 / 21 days)
  const streakT = tierForThresholds(longestStreakDays, [5, 10, 21]);
  const streakBadge = {
    id: 'streak-demon',
    name: 'Streak Demon',
    category: 'Consistency',
    unlocked: streakT.tier > 0,
    tier: streakT.tier,
    tierLabel: TIER_LABELS_3[streakT.tier],
    tagline:
      streakT.tier === 3
        ? 'Unstoppable · 21+ days straight'
        : streakT.tier === 2
          ? 'Double-digit day streak'
          : streakT.tier === 1
            ? 'Momentum builder'
            : 'String together 5 straight days',
    detail:
      longestStreakDays > 0
        ? `Best: ${fmtInt(longestStreakDays)} consecutive ${longestStreakDays === 1 ? 'day' : 'days'}${currentStreakDays >= 2 ? ` · Active: ${currentStreakDays}d` : ''}`
        : 'Consecutive active calendar days',
    progress: longestStreakDays,
    target: streakT.nextTarget,
    progressText:
      streakT.tier === streakT.maxTier
        ? `Maxed · ${fmtInt(longestStreakDays)} days`
        : `${fmtInt(longestStreakDays)} / ${fmtInt(streakT.nextTarget)} days`,
    color: COLORS.bib,
    svgIcon: SVG_ICONS['streak-demon'],
  };

  // 5. Long-Haul Engine (10 / 13.1 / 26.2 / 31 mi)
  const longT = tierForThresholds(longestRunMiles, [10, 13.1, 26.2, 31], 0.05);
  const longDisp = +toDist(longestRunMiles, units).toFixed(1);
  const longTargetDisp = +toDist(longT.nextTarget, units).toFixed(1);
  const longBadge = {
    id: 'long-haul',
    name: 'Long-Haul Engine',
    category: 'Distance',
    unlocked: longT.tier > 0,
    tier: longT.tier,
    tierLabel: TIER_LABELS_4[longT.tier],
    tagline:
      longT.tier === 4
        ? 'Ultrarunner · 50K+ distance'
        : longT.tier === 3
          ? 'Marathon distance unlocked'
          : longT.tier === 2
            ? 'Half marathon distance'
            : longT.tier === 1
              ? 'Double-digit miler'
              : `Push a single run to ${fmtDec(toDist(10, units), 0)} ${dUnit}`,
    detail:
      longestRunMiles > 0
        ? `Longest single run: ${fmtDec(longDisp, 1)} ${dUnit}`
        : 'Measured by your longest single run',
    progress: longDisp,
    target: longTargetDisp,
    progressText:
      longT.tier === longT.maxTier
        ? `Maxed · ${fmtDec(longDisp, 1)} ${dUnit}`
        : `${fmtDec(longDisp, 1)} / ${fmtDec(longTargetDisp, 1)} ${dUnit}`,
    color: COLORS.moss,
    svgIcon: SVG_ICONS['long-haul'],
  };

  // 6. Race Hunter (1 / 5 / 10 races)
  const raceT = tierForThresholds(raceCount, [1, 5, 10]);
  const raceBadge = {
    id: 'race-hunter',
    name: 'Race Hunter',
    category: 'Racing',
    unlocked: raceT.tier > 0,
    tier: raceT.tier,
    tierLabel: TIER_LABELS_3[raceT.tier],
    tagline:
      raceT.tier === 3
        ? 'Veteran bib collector'
        : raceT.tier === 2
          ? 'Start-line regular'
          : raceT.tier === 1
            ? 'Pinned a bib & raced'
            : 'Tag a race activity on Strava',
    detail:
      raceCount > 0
        ? `${fmtInt(raceCount)} ${raceCount === 1 ? 'race' : 'races'} tagged in your log`
        : 'Activities marked as Race on Strava',
    progress: raceCount,
    target: raceT.nextTarget,
    progressText:
      raceT.tier === raceT.maxTier
        ? `Maxed · ${fmtInt(raceCount)} races`
        : `${fmtInt(raceCount)} / ${fmtInt(raceT.nextTarget)} races`,
    color: COLORS.bib,
    svgIcon: SVG_ICONS['race-hunter'],
  };

  // 7. Century Club (Runs: 50 / 100 / 250 / 500 OR Lifetime Miles: 500 / 1,000 / 2,500 / 5,000)
  const runCountT = tierForThresholds(effectiveRuns, [50, 100, 250, 500]);
  const runMilesT = tierForThresholds(effectiveMiles, [500, 1000, 2500, 5000]);
  const centuryTier = Math.max(runCountT.tier, runMilesT.tier);
  const nextRunTarget = centuryTier < 4 ? [50, 100, 250, 500][centuryTier] : 500;
  const nextMileTarget = centuryTier < 4 ? [500, 1000, 2500, 5000][centuryTier] : 5000;
  const runPct = nextRunTarget > 0 ? effectiveRuns / nextRunTarget : 0;
  const milePct = nextMileTarget > 0 ? effectiveMiles / nextMileTarget : 0;
  const useMilesTrack = milePct > runPct;
  const milesDisp = Math.round(toDist(effectiveMiles, units));
  const mileTargetDisp = Math.round(toDist(nextMileTarget, units));
  const centuryBadge = {
    id: 'century-club',
    name: 'Century Club',
    category: 'Milestone',
    unlocked: centuryTier > 0,
    tier: centuryTier,
    tierLabel: TIER_LABELS_4[centuryTier],
    tagline:
      centuryTier === 4
        ? '500+ runs or 5,000+ mi legend'
        : centuryTier === 3
          ? '250+ runs or 2,500+ mi logged'
          : centuryTier === 2
            ? '100+ runs or 1,000+ mi club'
            : centuryTier === 1
              ? '50+ runs or 500+ mi milestone'
              : 'Hit 50 runs or 500 lifetime mi',
    detail: `${fmtInt(effectiveRuns)} ${effectiveRuns === 1 ? 'run' : 'runs'} · ${fmtInt(milesDisp)} ${dUnit}`,
    progress: useMilesTrack ? milesDisp : effectiveRuns,
    target: useMilesTrack ? mileTargetDisp : nextRunTarget,
    progressText:
      centuryTier === 4
        ? `Maxed · ${fmtInt(effectiveRuns)} runs`
        : useMilesTrack
          ? `${fmtInt(milesDisp)} / ${fmtInt(mileTargetDisp)} ${dUnit}`
          : `${fmtInt(effectiveRuns)} / ${fmtInt(nextRunTarget)} runs`,
    color: COLORS.ochre,
    svgIcon: SVG_ICONS['century-club'],
  };

  // 8. All-Weather Regular (20 / 35 / 48 active weeks in last 52)
  const weeksT = tierForThresholds(activeWeeks52, [20, 35, 48]);
  const weeklyBadge = {
    id: 'weekly-regular',
    name: 'All-Weather Regular',
    category: 'Consistency',
    unlocked: weeksT.tier > 0,
    tier: weeksT.tier,
    tierLabel: TIER_LABELS_3[weeksT.tier],
    tagline:
      weeksT.tier === 3
        ? 'Rain or shine · 48+ weeks active'
        : weeksT.tier === 2
          ? 'Year-round fixture'
          : weeksT.tier === 1
            ? 'Steady weekly rhythm'
            : 'Stay active 20 weeks in a year',
    detail: `${fmtInt(activeWeeks52)} of the last 52 weeks active`,
    progress: activeWeeks52,
    target: weeksT.nextTarget,
    progressText:
      weeksT.tier === weeksT.maxTier
        ? `Maxed · ${fmtInt(activeWeeks52)} / 52 wks`
        : `${fmtInt(activeWeeks52)} / ${fmtInt(weeksT.nextTarget)} wks`,
    color: COLORS.lake,
    svgIcon: SVG_ICONS['weekly-regular'],
  };

  // 9. Hybrid Athlete (2 / 3 / 4 distinct sport categories)
  const sportT = tierForThresholds(distinctSports, [2, 3, 4]);
  const hybridBadge = {
    id: 'multi-sport',
    name: 'Hybrid Athlete',
    category: 'Variety',
    unlocked: sportT.tier > 0,
    tier: sportT.tier,
    tierLabel: TIER_LABELS_3[sportT.tier],
    tagline:
      sportT.tier === 3
        ? 'All-terrain multi-sport engine'
        : sportT.tier === 2
          ? 'Triple-threat mover'
          : sportT.tier === 1
            ? 'Cross-training dialed in'
            : 'Log activities in 2+ sports',
    detail:
      sportNamesList.length > 0
        ? sportNamesList.slice(0, 4).join(' · ')
        : 'Runs, rides, swims, hikes, snow & more',
    progress: distinctSports,
    target: sportT.nextTarget,
    progressText:
      sportT.tier === sportT.maxTier
        ? `Maxed · ${fmtInt(distinctSports)} sports`
        : `${fmtInt(distinctSports)} / ${fmtInt(sportT.nextTarget)} sports`,
    color: COLORS.teal,
    svgIcon: SVG_ICONS['multi-sport'],
  };

  // 10. 7×7 Finisher / Challenger
  const enrolled = Boolean(challengeMember && typeof challengeMember === 'object');
  const chalDays = Math.max(0, Number(challengeMember?.daysCompleted) || 0);
  const chalMiles = Math.max(0, Number(challengeMember?.totalMiles) || 0);
  const chalFinished = Boolean(challengeMember?.finished49);
  const chalTier = chalFinished ? 3 : chalDays >= 4 ? 2 : enrolled ? 1 : 0;
  const chalBadge = {
    id: 'challenge-7x7',
    name: chalFinished ? '7×7 Finisher' : chalTier === 2 ? '7×7 Grinder' : '7×7 Challenger',
    category: 'Challenge',
    unlocked: chalTier > 0,
    tier: chalTier,
    tierLabel: TIER_LABELS_3[chalTier],
    tagline: chalFinished
      ? '49 miles · 7 straight days done'
      : chalTier === 2
        ? 'Past halfway on the 7×7'
        : chalTier === 1
          ? 'Enrolled in the 7×7 Challenge'
          : 'Join the 7×7 Challenge',
    detail: enrolled
      ? `${fmtInt(chalDays)} / 7 days · ${fmtDec(toDist(chalMiles, units), 1)} ${dUnit} logged`
      : '7 miles a day for 7 days together',
    progress: chalFinished ? 7 : chalDays,
    target: 7,
    progressText: chalFinished
      ? 'Completed · 7 / 7 days'
      : enrolled
        ? `${fmtInt(chalDays)} / 7 days`
        : 'Join /7x7 to unlock',
    color: COLORS.ochre,
    svgIcon: SVG_ICONS['challenge-7x7'],
  };

  const badges = [
    dawnBadge,
    nightBadge,
    mountainBadge,
    streakBadge,
    longBadge,
    raceBadge,
    centuryBadge,
    weeklyBadge,
    hybridBadge,
    chalBadge,
  ];

  const byId = Object.fromEntries(badges.map((b) => [b.id, b]));
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return {
    badges,
    byId,
    unlockedCount,
    totalCount: badges.length,
    stats: {
      totalActivities: list.length || Math.max(0, Number(profile?.totalActivities) || 0),
      runCount: effectiveRuns,
      trailRunCount,
      dawnCount,
      nightCount,
      lifetimeMiles: +effectiveMiles.toFixed(1),
      lifetimeAllMiles: +lifetimeAllMiles.toFixed(1),
      lifetimeElevFt: Math.round(lifetimeElevFt),
      longestRunMiles: +longestRunMiles.toFixed(2),
      longestStreakDays,
      currentStreakDays,
      raceCount,
      activeWeeks52,
      distinctSports,
    },
  };
}

/**
 * Synthesize a memorable 2–4 word Runner Archetype, 1-line flavor copy,
 * accent color, and top trait tags from a runner's activities and badges.
 */
export function computeRunnerArchetype(activities = [], badgeResult = null, profile = {}) {
  const computed =
    badgeResult && Array.isArray(badgeResult.badges)
      ? badgeResult
      : Array.isArray(badgeResult)
        ? {
            badges: badgeResult,
            byId: Object.fromEntries(badgeResult.map((b) => [b.id, b])),
            unlockedCount: badgeResult.filter((b) => b.unlocked).length,
            totalCount: badgeResult.length,
            stats: computeRunnerBadges(activities, { profile }).stats,
          }
        : computeRunnerBadges(activities, { profile });

  const { badges, byId, unlockedCount, totalCount, stats = {} } = computed;
  const units = profile?.units === 'metric' ? 'metric' : 'imperial';
  const unlocked = badges.filter((b) => b.unlocked);

  // Brand-new or early runner state
  if (unlocked.length === 0) {
    const hasSomeActivity = (stats.totalActivities || 0) > 0 || (Number(profile?.totalActivities) || 0) > 0;
    return {
      title: hasSomeActivity ? 'Rising Crew Runner' : 'Fresh on the Roster',
      subtitle: hasSomeActivity
        ? 'Stacking early miles and warming up the legs — your first badge is right around the corner.'
        : 'Connect Strava or log your first miles to auto-unlock badges and reveal your archetype.',
      color: COLORS.moss,
      tags: hasSomeActivity ? ['Building Base'] : ['Ready to Roll'],
      unlockedCount: 0,
      totalCount,
    };
  }

  const tierOf = (id) => byId[id]?.tier || 0;
  const trailRatio = stats.runCount > 0 ? (stats.trailRunCount || 0) / stats.runCount : 0;
  const isTrailRunner = (stats.trailRunCount || 0) >= 5 && trailRatio >= 0.25;

  // Score candidate modifiers (prefixes)
  const prefixCandidates = [
    { key: 'dawn', label: 'Dawn Patrol', score: tierOf('dawn-patrol') * 12 + (stats.dawnCount >= 10 ? 5 : 0), color: COLORS.ochre },
    { key: 'night', label: 'Night Owl', score: tierOf('night-owl') * 12 + (stats.nightCount >= 10 ? 5 : 0), color: COLORS.lake },
    { key: 'chal', label: '7×7', score: tierOf('challenge-7x7') === 3 ? 34 : 0, color: COLORS.ochre },
    { key: 'weather', label: 'All-Weather', score: tierOf('weekly-regular') >= 2 ? tierOf('weekly-regular') * 11 : 0, color: COLORS.lake },
    { key: 'hybrid', label: 'Hybrid', score: tierOf('multi-sport') >= 2 ? tierOf('multi-sport') * 10 : 0, color: COLORS.teal },
    { key: 'trail', label: 'Trail', score: isTrailRunner ? 19 : 0, color: COLORS.moss },
    { key: 'century', label: 'Century', score: tierOf('century-club') >= 2 ? tierOf('century-club') * 9 : 0, color: COLORS.ochre },
  ].filter((c) => c.score > 0).sort((a, b) => b.score - a.score);

  // Score candidate core nouns
  const coreCandidates = [
    {
      key: 'goat',
      label: 'Mountain Goat',
      score: tierOf('mountain-goat') * 13 + (tierOf('mountain-goat') >= 2 ? 6 : 0),
      color: COLORS.moss,
      avoidPrefix: [],
    },
    {
      key: 'ultra',
      label: 'Ultra Engine',
      score: tierOf('long-haul') >= 4 ? 46 : 0,
      color: COLORS.moss,
      avoidPrefix: [],
    },
    {
      key: 'marathon',
      label: 'Marathon Machine',
      score: tierOf('long-haul') === 3 ? 35 : 0,
      color: COLORS.moss,
      avoidPrefix: [],
    },
    {
      key: 'streak',
      label: 'Streak Machine',
      score: tierOf('streak-demon') >= 2 ? tierOf('streak-demon') * 12 + 4 : tierOf('streak-demon') * 9,
      color: COLORS.bib,
      avoidPrefix: [],
    },
    {
      key: 'racer',
      label: 'Race Hunter',
      score: tierOf('race-hunter') >= 2 ? tierOf('race-hunter') * 12 + 2 : tierOf('race-hunter') * 8,
      color: COLORS.bib,
      avoidPrefix: [],
    },
    {
      key: 'explorer',
      label: isTrailRunner ? 'Trail Explorer' : 'Hybrid Athlete',
      score: tierOf('multi-sport') * 10,
      color: COLORS.teal,
      avoidPrefix: isTrailRunner ? ['trail'] : ['hybrid'],
    },
    {
      key: 'warrior',
      label: isTrailRunner ? 'Trail Warrior' : 'Road Warrior',
      score: tierOf('weekly-regular') * 10 + 1,
      color: COLORS.lake,
      avoidPrefix: isTrailRunner ? ['trail'] : [],
    },
    {
      key: 'distance',
      label: 'Long-Haul Runner',
      score: tierOf('long-haul') >= 1 && tierOf('long-haul') <= 2 ? tierOf('long-haul') * 11 : 0,
      color: COLORS.moss,
      avoidPrefix: [],
    },
    {
      key: 'century',
      label: 'Mile Crusher',
      score: tierOf('century-club') * 9 + 1,
      color: COLORS.ochre,
      avoidPrefix: ['century'],
    },
    {
      key: 'chal-grinder',
      label: '7×7 Grinder',
      score: tierOf('challenge-7x7') * 10,
      color: COLORS.ochre,
      avoidPrefix: ['chal'],
    },
  ].filter((c) => c.score > 0).sort((a, b) => b.score - a.score);

  let title = '';
  let accentColor = COLORS.moss;

  // Special legendary archetype if a runner has unlocked 9–10 badges with strong tiers
  const highTierCount = unlocked.filter((b) => b.tier >= 2).length;
  if (unlockedCount >= 9 && highTierCount >= 6) {
    title = isTrailRunner ? 'Apex Trail Legend' : 'All-Terrain Legend';
    accentColor = COLORS.ochre;
  } else if (coreCandidates.length > 0) {
    const core = coreCandidates[0];
    const prefix = prefixCandidates.find((p) => !core.avoidPrefix.includes(p.key));
    if (prefix) {
      title = `${prefix.label} ${core.label}`;
      accentColor = prefix.score >= core.score ? prefix.color : core.color;
    } else {
      title = core.label;
      accentColor = core.color;
    }
  } else if (prefixCandidates.length > 0) {
    const top = prefixCandidates[0];
    title = `${top.label} Runner`;
    accentColor = top.color;
  } else {
    title = 'Crew Trailblazer';
    accentColor = COLORS.moss;
  }

  // Build punchy 1-line flavor description grounded in real highlights
  const facts = [];
  if (tierOf('mountain-goat') >= 2 && stats.lifetimeElevFt) {
    facts.push(`${fmtDec(stats.lifetimeElevFt / EVEREST_FT, 1)}× Everest climbed`);
  } else if (tierOf('mountain-goat') === 1 && stats.lifetimeElevFt) {
    facts.push(`${fmtInt(toElev(stats.lifetimeElevFt, units))} ${elevUnit(units)} gained`);
  }
  if (tierOf('long-haul') >= 3 && stats.longestRunMiles) {
    facts.push(`${fmtDec(toDist(stats.longestRunMiles, units), 1)} ${distUnit(units)} long run`);
  }
  if (tierOf('streak-demon') >= 1 && stats.longestStreakDays) {
    facts.push(`${stats.longestStreakDays}-day best streak`);
  }
  if (tierOf('weekly-regular') >= 1 && stats.activeWeeks52) {
    facts.push(`${stats.activeWeeks52} active weeks this year`);
  }
  if (tierOf('dawn-patrol') >= 1 && stats.dawnCount) {
    facts.push(`${stats.dawnCount} sunrise starts`);
  }
  if (tierOf('night-owl') >= 1 && stats.nightCount) {
    facts.push(`${stats.nightCount} after-dark runs`);
  }
  if (tierOf('race-hunter') >= 1 && stats.raceCount) {
    facts.push(`${stats.raceCount} ${stats.raceCount === 1 ? 'race' : 'races'} pinned`);
  }
  if (tierOf('challenge-7x7') === 3) {
    facts.push('7×7 Challenge finisher');
  }

  const topFacts = facts.slice(0, 2);
  const subtitle =
    topFacts.length >= 2
      ? `Built on ${topFacts[0]} and ${topFacts[1]} — ${unlockedCount} of ${totalCount} crew badges earned.`
      : topFacts.length === 1
        ? `Powered by ${topFacts[0]} — ${unlockedCount} of ${totalCount} crew badges earned.`
        : `${unlockedCount} of ${totalCount} crew badges earned and climbing.`;

  // Top 3 unlocked badge tags ordered by tier desc
  const tags = [...unlocked]
    .sort((a, b) => b.tier - a.tier || b.progress - a.progress)
    .slice(0, 3)
    .map((b) => b.name);

  return {
    title,
    subtitle,
    color: accentColor,
    tags,
    unlockedCount,
    totalCount,
  };
}

/**
 * Lightweight micro-badge helper for Crew Hub directory cards.
 * Uses only the summary `profile` document — zero extra Firestore reads.
 */
export function computeCrewCardHighlight(profile = {}, units = 'imperial') {
  const p = profile || {};
  const isMetric = units === 'metric';
  const weeklyMiles = Math.max(0, Number(p.weeklyMiles) || 0);
  const weeklyRuns = Math.max(0, Number(p.weeklyRuns) || 0);
  const ytdMiles = Math.max(0, Number(p.ytdMiles) || 0);
  const totalActivities = Math.max(0, Number(p.totalActivities) || 0);

  if (weeklyMiles >= 50) {
    const label = isMetric ? '80+ km week' : '50+ mi week';
    return { emoji: '🔥', label, text: `🔥 ${label}`, tone: 'hot', color: COLORS.bib };
  }
  if (weeklyMiles >= 30) {
    const label = isMetric ? '50+ km week' : '30+ mi week';
    return { emoji: '🔥', label, text: `🔥 ${label}`, tone: 'hot', color: COLORS.bib };
  }
  if (weeklyMiles >= 15 && weeklyRuns >= 4) {
    const label = `${weeklyRuns} runs this wk`;
    return { emoji: '⚡', label, text: `⚡ ${label}`, tone: 'moss', color: COLORS.moss };
  }
  if (ytdMiles >= 1000) {
    const label = isMetric ? '1,600+ YTD km' : '1,000+ YTD mi';
    return { emoji: '🏔️', label, text: `🏔️ ${label}`, tone: 'gold', color: COLORS.ochre };
  }
  if (ytdMiles >= 500) {
    const label = isMetric ? '800+ YTD km' : '500+ YTD mi';
    return { emoji: '🏔️', label, text: `🏔️ ${label}`, tone: 'moss', color: COLORS.moss };
  }
  if (totalActivities >= 250) {
    const milestone = Math.floor(totalActivities / 50) * 50;
    const label = `${fmtInt(milestone)}+ logged`;
    return { emoji: '🏅', label, text: `🏅 ${label}`, tone: 'gold', color: COLORS.ochre };
  }
  if (totalActivities >= 100) {
    const label = '100+ Club';
    return { emoji: '🏅', label, text: `🏅 ${label}`, tone: 'lake', color: COLORS.lake };
  }
  if (weeklyMiles >= 10) {
    const dist = Math.round(toDist(weeklyMiles, units));
    const label = `${fmtInt(dist)} ${distUnit(units)} week`;
    return { emoji: '👟', label, text: `👟 ${label}`, tone: 'moss', color: COLORS.moss };
  }
  if (p.stravaConnected) {
    const label = 'Strava Live';
    return { emoji: '⚡', label, text: `⚡ ${label}`, tone: 'strava', color: COLORS.strava };
  }
  if (totalActivities > 0) {
    const label = `${fmtInt(totalActivities)} ${totalActivities === 1 ? 'activity' : 'activities'}`;
    return { emoji: '🏃', label, text: `🏃 ${label}`, tone: 'moss', color: COLORS.moss };
  }
  return { emoji: '🌱', label: 'New Crew', text: '🌱 New Crew', tone: 'new', color: COLORS.moss };
}
