export const CHALLENGE_7X7 = {
  id: 'dec-2026-7x7',
  title: 'The 7×7 Challenge',
  startDate: '2026-12-21',
  endDate: '2026-12-27',
  dates: [
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ],
  dailyTargetMiles: 7,
  totalTargetMiles: 49,
  eligibleSports: ['run', 'walk'],
};

const DATE_SET = new Set(CHALLENGE_7X7.dates);
const SPORT_SET = new Set(CHALLENGE_7X7.eligibleSports);

/**
 * Compute per-day and aggregate 7x7 Challenge metrics from a runner's activities.
 * Counts runs and walks/hikes between 2026-12-21 and 2026-12-27 inclusive.
 */
export function compute7x7Stats(activities = []) {
  const days = {};
  for (const d of CHALLENGE_7X7.dates) {
    days[d] = {
      miles: 0,
      runMiles: 0,
      walkMiles: 0,
      count: 0,
      completed: false,
      activities: [],
    };
  }

  let totalMiles = 0;
  let totalElevationFt = 0;
  let totalMovingSec = 0;
  let biggestDayMiles = 0;
  let biggestDayDate = '';

  for (const a of activities) {
    if (!a || !DATE_SET.has(a.date) || !SPORT_SET.has(a.sport)) continue;
    const miles = Math.max(0, Number(a.distance_miles) || 0);
    const bucket = days[a.date];
    bucket.miles = +(bucket.miles + miles).toFixed(2);
    if (a.sport === 'run') bucket.runMiles = +(bucket.runMiles + miles).toFixed(2);
    else bucket.walkMiles = +(bucket.walkMiles + miles).toFixed(2);
    bucket.count += 1;
    if (bucket.activities.length < 5) {
      bucket.activities.push({
        name: String(a.name || a.sport_type || 'Activity').slice(0, 80),
        miles: +miles.toFixed(2),
        sport: a.sport,
        url: String(a.strava_url || ''),
      });
    }
    totalMiles += miles;
    totalElevationFt += Math.max(0, Math.round(Number(a.elevation_gain_ft) || 0));
    totalMovingSec += Math.max(0, Math.round(Number(a.moving_time) || 0));
  }

  let daysCompleted = 0;
  let curStreak = 0;
  let bestStreak = 0;

  for (const d of CHALLENGE_7X7.dates) {
    const b = days[d];
    // Round to 1 decimal place so 6.96 mi GPS watches still credit 7.0 mi fairly
    b.completed = Math.round(b.miles * 10) / 10 >= CHALLENGE_7X7.dailyTargetMiles;
    if (b.completed) {
      daysCompleted += 1;
      curStreak += 1;
      if (curStreak > bestStreak) bestStreak = curStreak;
    } else {
      curStreak = 0;
    }
    if (b.miles > biggestDayMiles) {
      biggestDayMiles = b.miles;
      biggestDayDate = d;
    }
  }

  return {
    days,
    totalMiles: +totalMiles.toFixed(2),
    daysCompleted,
    bestStreak,
    totalElevationFt,
    totalMovingSec,
    biggestDayMiles: +biggestDayMiles.toFixed(2),
    biggestDayDate,
    finished49: totalMiles >= CHALLENGE_7X7.totalTargetMiles - 0.05 && daysCompleted === 7,
  };
}

/**
 * Recompute and save a runner's challenge7x7/{uid} document if they are enrolled.
 */
export async function syncChallengeMemberIfEnrolled(db, uid, profile, activities) {
  const ref = db.collection('challenge7x7').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const stats = compute7x7Stats(activities);
  const nowIso = new Date().toISOString();
  const payload = {
    challengeId: CHALLENGE_7X7.id,
    uid,
    handle: profile.handle,
    name: profile.name || profile.handle,
    basedIn: profile.basedIn || '',
    avatarUrl: String(profile.stravaAvatarUrl || ''),
    isPublic: true,
    stravaConnected: Boolean(profile.stravaConnected),
    ...stats,
    updatedAt: nowIso,
  };
  await ref.set(payload, { merge: true });
  return payload;
}
