import { convertMiles, distLabel, elevUnitShort, num } from './utils.js';

export const CHRISTMAS_ISO = '2026-12-25';
const MARATHON_MILES = 26.2;
const HALF_MARATHON_MILES = 13.1;
const SPACE_NEEDLE_FT = 605;
const MT_RAINIER_FT = 14411;

export function formatDurationHM(totalSec) {
  const sec = Math.max(0, Math.round(Number(totalSec) || 0));
  if (sec <= 0) return '';
  const mins = Math.round(sec / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatShortDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mo = months[Number(m[2]) - 1] || '';
  return `${mo} ${Number(m[3])}`;
}

export function sortChallengeBoard(members = []) {
  return [...members].sort(
    (a, b) =>
      (Number(b.daysCompleted) || 0) - (Number(a.daysCompleted) || 0) ||
      (Number(b.totalMiles) || 0) - (Number(a.totalMiles) || 0) ||
      String(a.name || a.handle || '').localeCompare(String(b.name || b.handle || ''))
  );
}

export function computeCrewRecapSummary(allMembers = [], dates = []) {
  const sorted = sortChallengeBoard(allMembers);
  const active = sorted.filter((m) => (Number(m.totalMiles) || 0) > 0);
  const finishers = active.filter((m) => Boolean(m.finished49) || (Number(m.daysCompleted) || 0) >= 7);
  const totalMiles = active.reduce((s, m) => s + (Number(m.totalMiles) || 0), 0);
  const totalElevationFt = active.reduce((s, m) => s + (Number(m.totalElevationFt) || 0), 0);
  const totalMovingSec = active.reduce((s, m) => s + (Number(m.totalMovingSec) || 0), 0);
  const totalDaysHit = active.reduce((s, m) => s + (Number(m.daysCompleted) || 0), 0);
  const christmasRunners = active.filter((m) => (Number(m.days?.[CHRISTMAS_ISO]?.miles) || 0) > 0);

  const distLeader = active.length
    ? [...active].sort((a, b) => (Number(b.totalMiles) || 0) - (Number(a.totalMiles) || 0))[0]
    : null;
  const bigDayLeader = active.length
    ? [...active].sort((a, b) => (Number(b.biggestDayMiles) || 0) - (Number(a.biggestDayMiles) || 0))[0]
    : null;
  const elevLeader = active.length
    ? [...active].sort((a, b) => (Number(b.totalElevationFt) || 0) - (Number(a.totalElevationFt) || 0))[0]
    : null;

  const dayTotals = dates.map((d) => {
    let miles = 0;
    let completed = 0;
    for (const m of active) {
      const c = m.days?.[d.iso];
      if (!c) continue;
      miles += Number(c.miles) || 0;
      if (c.completed) completed += 1;
    }
    return { ...d, miles: +miles.toFixed(2), completed };
  });

  // Fun crew-wide geography comparison
  let crewJourney = `${(totalMiles / MARATHON_MILES).toFixed(1)} marathons combined`;
  if (totalMiles >= 750) crewJourney = 'Seattle → San Francisco together';
  else if (totalMiles >= 500) crewJourney = 'Seattle → Crater Lake & back';
  else if (totalMiles >= 300) crewJourney = 'Seattle → Portland & back';
  else if (totalMiles >= 170) crewJourney = 'Seattle → Portland together';

  const rainierPct = Math.round((totalElevationFt / MT_RAINIER_FT) * 100);
  const crewClimbNote =
    totalElevationFt >= MT_RAINIER_FT
      ? `${(totalElevationFt / MT_RAINIER_FT).toFixed(1)}× Mt. Rainier climbed`
      : rainierPct >= 75
        ? `${rainierPct}% of Mt. Rainier climbed`
        : totalElevationFt >= SPACE_NEEDLE_FT
          ? `${(totalElevationFt / SPACE_NEEDLE_FT).toFixed(1)}× Space Needles climbed`
          : '';

  return {
    enrolledCount: sorted.length,
    activeCount: active.length,
    finishersCount: finishers.length,
    totalMiles: +totalMiles.toFixed(2),
    totalElevationFt: Math.round(totalElevationFt),
    totalMovingSec: Math.round(totalMovingSec),
    totalDaysHit,
    christmasCount: christmasRunners.length,
    distLeader,
    bigDayLeader,
    elevLeader,
    dayTotals,
    crewJourney,
    crewClimbNote,
    sortedActive: active,
    finishers,
  };
}

function buildDistanceComparison(totalMiles) {
  if (totalMiles >= MARATHON_MILES * 1.45) {
    return `${(totalMiles / MARATHON_MILES).toFixed(1)} MARATHONS`;
  }
  if (totalMiles >= MARATHON_MILES * 0.92) {
    return totalMiles >= MARATHON_MILES ? `${(totalMiles / MARATHON_MILES).toFixed(1)}× MARATHON` : 'ALMOST A MARATHON';
  }
  if (totalMiles >= HALF_MARATHON_MILES) {
    return `${(totalMiles / HALF_MARATHON_MILES).toFixed(1)}× HALF MARATHON`;
  }
  const loops = Math.max(1, Math.round(totalMiles / 2.8));
  return `${loops}× GREEN LAKE LOOPS`;
}

function buildClimbComparison(elevFt) {
  const ft = Math.max(0, Number(elevFt) || 0);
  if (ft < 450) return '';
  const needles = ft / SPACE_NEEDLE_FT;
  return `${needles.toFixed(1)}× SPACE NEEDLES`;
}

export function computeRunner7x7Insights(member, allMembers = [], dates = [], units = 'imperial') {
  const crew = computeCrewRecapSummary(allMembers, dates);
  const totalMiles = Math.max(0, Number(member?.totalMiles) || 0);
  const daysCompleted = Math.max(0, Number(member?.daysCompleted) || 0);
  const bestStreak = Math.max(0, Number(member?.bestStreak) || 0);
  const totalElevationFt = Math.max(0, Math.round(Number(member?.totalElevationFt) || 0));
  const totalMovingSec = Math.max(0, Math.round(Number(member?.totalMovingSec) || 0));
  const isFinisher = Boolean(member?.finished49) || daysCompleted >= 7;

  const daily = dates.map((d) => {
    const cell = member?.days?.[d.iso] || {};
    const miles = Math.max(0, Number(cell.miles) || 0);
    return {
      ...d,
      miles,
      completed: Boolean(cell.completed),
      count: Number(cell.count) || (miles > 0 ? 1 : 0),
      isChristmas: d.iso === CHRISTMAS_ISO,
    };
  });

  const activeDays = daily.filter((d) => d.miles > 0);
  const activeDaysCount = activeDays.length;
  const avgMilesPerActiveDay = activeDaysCount > 0 ? totalMiles / activeDaysCount : 0;

  // Biggest day (re-derive fallback from daily if missing)
  let biggestDayMiles = Math.max(0, Number(member?.biggestDayMiles) || 0);
  let biggestDayDate = member?.biggestDayDate || '';
  if (!biggestDayMiles && activeDays.length) {
    const best = [...activeDays].sort((a, b) => b.miles - a.miles)[0];
    biggestDayMiles = best.miles;
    biggestDayDate = best.iso;
  }

  const xmasCell = daily.find((d) => d.isChristmas);
  const christmasDayMiles = xmasCell?.miles || 0;
  const didChristmasRun = christmasDayMiles > 0;
  const didChristmas7 = Boolean(xmasCell?.completed);

  // Daily spread across all 7 days for finishers (detects "The Metronome")
  let spreadMiles = Infinity;
  if (activeDaysCount >= 5) {
    const vals = activeDays.map((d) => d.miles);
    spreadMiles = Math.max(...vals) - Math.min(...vals);
  }

  // Crew rank & finisher number
  const rankIdx = crew.sortedActive.findIndex((m) => m.handle === member?.handle);
  const crewRank = rankIdx >= 0 ? rankIdx + 1 : null;
  const finIdx = crew.finishers.findIndex((m) => m.handle === member?.handle);
  const finisherNumber = finIdx >= 0 ? finIdx + 1 : null;
  const crewSharePct = crew.totalMiles > 0 ? (totalMiles / crew.totalMiles) * 100 : 0;

  // Determine unique, flattering data-driven 7x7 Award
  const isDistLeader = Boolean(crew.distLeader && crew.distLeader.handle === member?.handle && totalMiles > 0);
  const isElevLeader = Boolean(crew.elevLeader && crew.elevLeader.handle === member?.handle && totalElevationFt >= 800);
  const isBigDayLeader = Boolean(crew.bigDayLeader && crew.bigDayLeader.handle === member?.handle && biggestDayMiles >= 10);

  let award = {
    code: 'contributor',
    title: 'CREW CONTRIBUTOR',
    subtitle: 'Powered SLUUP Run Club through holiday week',
    badgeIcon: '✦',
  };

  if (isDistLeader) {
    award = {
      code: 'distance_leader',
      title: 'DISTANCE LEADER',
      subtitle: `#1 mileage across the entire SLUUP 7×7 crew`,
      badgeIcon: '★',
    };
  } else if (biggestDayMiles >= 26.0) {
    award = {
      code: 'single_day_marathon',
      title: 'SINGLE-DAY MARATHONER',
      subtitle: `Dropped a ${convertMiles(biggestDayMiles, units).toFixed(1)} ${distLabel(units)} marathon inside 7×7 week`,
      badgeIcon: '★',
    };
  } else if (isElevLeader || (totalElevationFt >= 2000 && !isBigDayLeader)) {
    award = {
      code: 'mountain_goat',
      title: 'MOUNTAIN GOAT',
      subtitle: `Conquered ${num(units === 'metric' ? Math.round(totalElevationFt * 0.3048) : totalElevationFt)} ${elevUnitShort(units)} of vertical climb`,
      badgeIcon: '▲',
    };
  } else if (isFinisher && spreadMiles <= 1.65) {
    award = {
      code: 'metronome',
      title: 'THE METRONOME',
      subtitle: `Locked in 7 straight days within a ${convertMiles(spreadMiles, units).toFixed(1)} ${distLabel(units)} window`,
      badgeIcon: '◆',
    };
  } else if (avgMilesPerActiveDay >= 10.2 || biggestDayMiles >= 13.1) {
    award = {
      code: 'big_day_crusher',
      title: 'BIG-DAY CRUSHER',
      subtitle: `Averaged ${convertMiles(avgMilesPerActiveDay, units).toFixed(1)} ${distLabel(units)} every day you laced up`,
      badgeIcon: '⚡',
    };
  } else if (isFinisher && didChristmas7) {
    award = {
      code: 'xmas_finisher',
      title: 'CHRISTMAS DAY FINISHER',
      subtitle: `Hit 7 for 7 including ${convertMiles(christmasDayMiles, units).toFixed(1)} ${distLabel(units)} on Christmas Day`,
      badgeIcon: '★',
    };
  } else if (isFinisher) {
    award = {
      code: 'finisher',
      title: '7-FOR-7 FINISHER',
      subtitle: 'Cleared the 7-mile daily goal all 7 straight days',
      badgeIcon: '★',
    };
  } else if (daysCompleted >= 5 || totalMiles >= 40) {
    award = {
      code: 'grinder',
      title: 'HOLIDAY GRINDER',
      subtitle: `Showed up strong for ${daysCompleted} full 7-mile days`,
      badgeIcon: '◆',
    };
  } else if (didChristmasRun) {
    award = {
      code: 'xmas_warrior',
      title: 'CHRISTMAS DAY RUNNER',
      subtitle: `Logged ${convertMiles(christmasDayMiles, units).toFixed(1)} ${distLabel(units)} on Christmas Day`,
      badgeIcon: '✦',
    };
  } else if (activeDaysCount >= 4) {
    award = {
      code: 'steady_spark',
      title: 'STEADY CREW SPARK',
      subtitle: `Showed up on ${activeDaysCount} of 7 holiday days for the crew`,
      badgeIcon: '✦',
    };
  }

  // Secondary celebration tags
  const tags = [];
  if (isFinisher && finisherNumber) {
    tags.push(`FINISHER #${String(finisherNumber).padStart(2, '0')}`);
  }
  if (didChristmas7) {
    tags.push('CHRISTMAS 7+ MI');
  } else if (didChristmasRun) {
    tags.push('RAN ON CHRISTMAS');
  }
  if (bestStreak >= 7) {
    tags.push('7-DAY PERFECT STREAK');
  } else if (bestStreak >= 3) {
    tags.push(`${bestStreak}-DAY STREAK`);
  }
  if (crewSharePct >= 5) {
    tags.push(`${crewSharePct.toFixed(1)}% OF CREW MILES`);
  }

  const distanceComparison = buildDistanceComparison(totalMiles);
  const climbComparison = buildClimbComparison(totalElevationFt);
  const timeOnFeet = formatDurationHM(totalMovingSec);
  const biggestDayLabel = biggestDayDate ? formatShortDate(biggestDayDate).toUpperCase() : '';

  // Choose the most flattering 3rd metric so a runner with 0 recorded elevation never sees "0 FT"
  let thirdMetric;
  if (totalElevationFt >= 600) {
    const elevVal = units === 'metric' ? Math.round(totalElevationFt * 0.3048) : totalElevationFt;
    thirdMetric = {
      label: 'CLIMB GAINED',
      value: `${num(elevVal)} ${elevUnitShort(units).toUpperCase()}`,
      sub: climbComparison,
    };
  } else if (timeOnFeet) {
    thirdMetric = {
      label: 'TIME ON FEET',
      value: timeOnFeet.toUpperCase(),
      sub: `${activeDaysCount} ACTIVE ${activeDaysCount === 1 ? 'DAY' : 'DAYS'}`,
    };
  } else {
    thirdMetric = {
      label: 'CREW SHARE',
      value: `${crewSharePct.toFixed(1)}%`,
      sub: `OF ${convertMiles(crew.totalMiles, units).toFixed(0)} ${distLabel(units).toUpperCase()}`,
    };
  }

  return {
    member,
    crew,
    totalMiles,
    daysCompleted,
    bestStreak,
    totalElevationFt,
    totalMovingSec,
    timeOnFeet,
    isFinisher,
    finisherNumber,
    crewRank,
    crewSharePct,
    activeDaysCount,
    avgMilesPerActiveDay,
    biggestDayMiles,
    biggestDayDate,
    biggestDayLabel,
    christmasDayMiles,
    didChristmasRun,
    didChristmas7,
    spreadMiles,
    daily,
    award,
    tags,
    distanceComparison,
    climbComparison,
    thirdMetric,
  };
}
