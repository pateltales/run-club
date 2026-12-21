import { generateDemoRoutePolyline } from './polyline.js';

export const BAND_COLORS = [
  '#2F5D3A',
  '#B07D24',
  '#2C5F8A',
  '#1F6A72',
  '#C62F2B',
  '#6B4FA0',
  '#8A5A2B',
];

export const SPORTS_META = {
  run: {
    label: 'Runs',
    noun: 'run',
    nouns: 'runs',
    since: 'Running',
    days: 'days out running',
    distKind: 'long',
    metric: 'pace',
    elev: true,
    color: '#72B572',
    bucketsImperial: [
      [0, 3, 'Under 3 mi'],
      [3, 5, '3 to 5 mi'],
      [5, 8, '5 to 8 mi'],
      [8, 12, '8 to 12 mi'],
      [12, 20, '12 to 20 mi'],
      [20, 1e9, '20 mi and up'],
    ],
    bucketsMetric: [
      [0, 5, 'Under 5 km'],
      [5, 8, '5 to 8 km'],
      [8, 13, '8 to 13 km'],
      [13, 21, '13 to 21 km'],
      [21, 32, '21 to 32 km'],
      [32, 1e9, '32 km and up'],
    ],
    fastMinImperial: 3,
    fastMinMetric: 5,
  },
  ride: {
    label: 'Rides',
    noun: 'ride',
    nouns: 'rides',
    since: 'Riding',
    days: 'days out riding',
    distKind: 'long',
    metric: 'speed',
    elev: true,
    color: '#64A3DA',
    bucketsImperial: [
      [0, 10, 'Under 10 mi'],
      [10, 25, '10 to 25 mi'],
      [25, 50, '25 to 50 mi'],
      [50, 100, '50 to 100 mi'],
      [100, 1e9, '100 mi and up'],
    ],
    bucketsMetric: [
      [0, 15, 'Under 15 km'],
      [15, 40, '15 to 40 km'],
      [40, 80, '40 to 80 km'],
      [80, 160, '80 to 160 km'],
      [160, 1e9, '160 km and up'],
    ],
    fastMinImperial: 10,
    fastMinMetric: 15,
  },
  swim: {
    label: 'Swims',
    noun: 'swim',
    nouns: 'swims',
    since: 'Swimming',
    days: 'days in the water',
    distKind: 'swim',
    metric: 'swimpace',
    elev: false,
    color: '#4FC1C9',
    bucketsImperial: [
      [0, 500, 'Under 500 yd'],
      [500, 1000, '500 to 1,000 yd'],
      [1000, 2000, '1,000 to 2,000 yd'],
      [2000, 1e9, '2,000 yd and up'],
    ],
    bucketsMetric: [
      [0, 500, 'Under 500 m'],
      [500, 1000, '500 to 1,000 m'],
      [1000, 2000, '1,000 to 2,000 m'],
      [2000, 1e9, '2,000 m and up'],
    ],
    fastMinImperial: 500,
    fastMinMetric: 500,
  },
  walk: {
    label: 'Walks & hikes',
    noun: 'walk or hike',
    nouns: 'walks and hikes',
    since: 'Walking and hiking',
    days: 'days out walking',
    distKind: 'long',
    metric: 'pace',
    elev: true,
    color: '#D9A441',
    bucketsImperial: [
      [0, 2, 'Under 2 mi'],
      [2, 5, '2 to 5 mi'],
      [5, 10, '5 to 10 mi'],
      [10, 1e9, '10 mi and up'],
    ],
    bucketsMetric: [
      [0, 3, 'Under 3 km'],
      [3, 8, '3 to 8 km'],
      [8, 16, '8 to 16 km'],
      [16, 1e9, '16 km and up'],
    ],
    fastMinImperial: 2,
    fastMinMetric: 3,
  },
  snow: {
    label: 'Snow',
    noun: 'snow day',
    nouns: 'snow days',
    since: 'On snow',
    days: 'days on snow',
    distKind: 'long',
    metric: 'speed',
    elev: true,
    color: '#A9C8E8',
    bucketsImperial: [
      [0, 5, 'Under 5 mi'],
      [5, 15, '5 to 15 mi'],
      [15, 1e9, '15 mi and up'],
    ],
    bucketsMetric: [
      [0, 8, 'Under 8 km'],
      [8, 25, '8 to 25 km'],
      [25, 1e9, '25 km and up'],
    ],
    fastMinImperial: 5,
    fastMinMetric: 8,
  },
  water: {
    label: 'Water',
    noun: 'paddle or row',
    nouns: 'water sessions',
    since: 'On the water',
    days: 'days on the water',
    distKind: 'long',
    metric: 'speed',
    elev: false,
    color: '#5FB0A0',
    bucketsImperial: [
      [0, 2, 'Under 2 mi'],
      [2, 5, '2 to 5 mi'],
      [5, 1e9, '5 mi and up'],
    ],
    bucketsMetric: [
      [0, 3, 'Under 3 km'],
      [3, 8, '3 to 8 km'],
      [8, 1e9, '8 km and up'],
    ],
    fastMinImperial: 2,
    fastMinMetric: 3,
  },
  workout: {
    label: 'Workouts',
    noun: 'workout',
    nouns: 'workouts',
    since: 'Training',
    days: 'training days',
    distKind: 'none',
    metric: 'time',
    elev: false,
    color: '#B48BD8',
    bucketsImperial: [
      [0, 1800, 'Under 30 min'],
      [1800, 3600, '30 to 60 min'],
      [3600, 5400, '60 to 90 min'],
      [5400, 1e9, '90 min and up'],
    ],
    bucketsMetric: [
      [0, 1800, 'Under 30 min'],
      [1800, 3600, '30 to 60 min'],
      [3600, 5400, '60 to 90 min'],
      [5400, 1e9, '90 min and up'],
    ],
    fastMinImperial: 0,
    fastMinMetric: 0,
  },
};

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

export const PRETTY_SPORT = (t) =>
  String(t || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^E Bike/, 'E-bike')
    .replace(/^E Mountain/, 'E-mountain');

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

export const pad = (n) => String(n).padStart(2, '0');
export const yr = (d) => String(d || '').slice(0, 4);
export const num = (n, dec = 0) =>
  (Number(n) || 0).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });

export const fmtDate = (d, o = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  if (!d) return '';
  return new Date(`${d}T00:00:00`).toLocaleDateString('en-US', o);
};

export const isoLocal = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const getDoy = (s) => {
  const d = new Date(`${s}T00:00:00`);
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
};

export const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
export const hms = (s) => {
  s = Math.round(Number(s) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

export const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export function zonedISO(date, time, tz) {
  const [y, mo, d] = String(date || '2026-01-01').split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h || 0, mi || 0);
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
        .formatToParts(new Date(guess))
        .map((p) => [p.type, p.value])
    );
    const asIfUTC = Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute
    );
    return new Date(guess - (asIfUTC - guess)).toISOString();
  } catch {
    return new Date(guess).toISOString();
  }
}

export function raceDay(r) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: r.tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(r.start));
  } catch {
    return String(r.start || '').slice(0, 10);
  }
}

export function clockText(ms) {
  const h = Math.floor(ms / 36e5) % 24;
  const m = Math.floor(ms / 6e4) % 60;
  const s = Math.floor(ms / 1e3) % 60;
  return `and ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

export function initialsImage(name) {
  const ini = (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#22402A'/><stop offset='1' stop-color='#0E1814'/></linearGradient></defs><rect width='400' height='500' fill='url(#g)'/><text x='200' y='290' font-family='Arial Narrow, Arial, sans-serif' font-weight='700' font-size='150' fill='#72B572' text-anchor='middle'>${esc(ini)}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function convertMiles(miles, units) {
  return units === 'metric' ? (Number(miles) || 0) * 1.609344 : Number(miles) || 0;
}

export function distLabel(units) {
  return units === 'metric' ? 'km' : 'mi';
}

export function distUnitWord(units) {
  return units === 'metric' ? 'kilometers' : 'miles';
}

export function elevOf(a, units) {
  const ft = Number(a.elevation_gain_ft) || 0;
  return units === 'metric' ? Math.round(ft * 0.3048) : ft;
}

export function elevUnitShort(units) {
  return units === 'metric' ? 'm' : 'ft';
}

export function elevUnitWord(units) {
  return units === 'metric' ? 'meters' : 'feet';
}

export function showToast(html, tone = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(el._timer);
  el.className = tone;
  el.innerHTML = html;
  el.hidden = false;
  el._timer = setTimeout(() => {
    el.hidden = true;
  }, 5500);
}

export function safeUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function slugifyHandle(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 30);
}

export async function compressImageToWebP(file, maxEdge = 1400, quality = 0.78) {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file'));
      el.src = imgUrl;
    });
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    // Step down quality if needed so dataUrl stays comfortably under 200KB for Firestore
    let q = quality;
    let out = canvas.toDataURL('image/webp', q);
    while (out.length > 210000 && q > 0.35) {
      q -= 0.1;
      out = canvas.toDataURL('image/webp', q);
    }
    if (out.length > 240000) {
      const c2 = document.createElement('canvas');
      c2.width = Math.round(w * 0.7);
      c2.height = Math.round(h * 0.7);
      c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
      out = c2.toDataURL('image/webp', 0.7);
    }
    return out;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function buildSamplePreviewData() {
  const today = new Date();
  const futureDate = (days) => new Date(today.getTime() + days * 864e5).toISOString().slice(0, 10);
  const activities = [];
  const names = [
    'Morning Green Lake Loop',
    'Tempo Progression',
    'Discovery Park Trail',
    'Sunday Long Run',
    'Track 800m Repeats',
    'Easy Recovery Miles',
  ];
  for (let d = 0; d < 420; d++) {
    if (d % 2 === 0 || d % 7 === 0) {
      const dt = new Date(today.getTime() - d * 864e5).toISOString().slice(0, 10);
      const isLong = d % 7 === 0;
      const isRace = d === 35 || d === 160;
      const miles = isRace ? (d === 35 ? 13.15 : 6.22) : isLong ? 11.4 + (d % 5) : 4.2 + (d % 4);
      const pace = isRace ? 445 : 495 + (d % 35);
      const moving = Math.round(miles * pace);
      activities.push({
        id: `demo-${d}`,
        name: isRace ? (d === 35 ? 'Emerald City Half' : 'Summer 10K Classic') : names[d % names.length],
        date: dt,
        start_hour: d % 4 === 0 ? 6 : d % 11 === 0 ? 20 : 17,
        sport: 'run',
        sport_type: d % 9 === 0 ? 'TrailRun' : 'Run',
        distance_m: Math.round(miles * 1609.344),
        distance_miles: +miles.toFixed(2),
        moving_time: moving,
        elapsed_time: Math.round(moving * 1.03),
        elevation_gain_ft: Math.round(miles * 42),
        is_race: isRace,
        kudos: 18,
        average_heartrate: isRace ? 172 : 146 + (d % 18),
        summary_polyline: generateDemoRoutePolyline(d),
        strava_url: 'https://www.strava.com',
      });
    } else if (d % 5 === 0) {
      const miles = 24 + (d % 15);
      const moving = Math.round((miles / 16.5) * 3600);
      activities.push({
        id: `demo-ride-${d}`,
        name: 'Lake Washington Loop',
        date: new Date(today.getTime() - d * 864e5).toISOString().slice(0, 10),
        start_hour: 8,
        sport: 'ride',
        sport_type: 'Ride',
        distance_m: Math.round(miles * 1609.344),
        distance_miles: miles,
        moving_time: moving,
        elapsed_time: moving + 240,
        elevation_gain_ft: 940,
        is_race: false,
        kudos: 12,
        average_heartrate: 141,
        summary_polyline: generateDemoRoutePolyline(d + 3),
        strava_url: 'https://www.strava.com',
      });
    }
  }
  return {
    profile: {
      handle: 'sample-runner',
      ownerId: 'sample',
      name: 'Alex Rivera',
      basedIn: 'Seattle',
      runningSince: 2021,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles',
      units: 'imperial',
      sports: [],
      showHeartRate: true,
      maxHr: 192,
      onlyPublicActivities: false,
      isPublic: true,
      stravaConnected: false,
      heroPhotoUrl: '',
      weeklyMiles: 32.4,
      weeklyRuns: 4,
      ytdMiles: 684,
      totalActivities: activities.length,
      lastSyncedAt: today.toISOString(),
    },
    log: {
      athlete: { name: 'Alex Rivera', city: 'Seattle', state: 'WA', country: 'US' },
      activities,
      prs: {
        '5k': { time: '21:18', date: futureDate(-160), name: 'Summer 10K Classic', strava_url: 'https://www.strava.com' },
        '10k': { time: '44:22', date: futureDate(-160), name: 'Summer 10K Classic', strava_url: 'https://www.strava.com' },
        half_marathon: { time: '1:36:45', date: futureDate(-35), name: 'Emerald City Half', strava_url: 'https://www.strava.com' },
      },
      syncedAt: today.toISOString(),
    },
    races: [
      {
        id: 'sample-race-1',
        name: 'Seattle Marathon',
        shortName: 'Seattle',
        event: 'Full marathon',
        type: 'Road run',
        date: futureDate(68),
        startTime: '07:00',
        location: 'Seattle, WA',
        distance: '26.2 mi',
        elevation: '~820 ft',
        courseNote: 'Rolling city loop with lakefront miles and bridge climbs.',
        color: '#2F5D3A',
      },
      {
        id: 'sample-race-2',
        name: 'Chuckanut 50K',
        shortName: 'Chuckanut',
        event: 'Trail 50K',
        type: 'Trail run',
        date: futureDate(142),
        startTime: '08:00',
        location: 'Bellingham, WA',
        distance: '31.1 mi',
        elevation: '~7,000 ft',
        courseNote: 'Fast interurban start into sustained singletrack climbs.',
        color: '#2C5F8A',
      },
    ],
    photos: [],
  };
}

const STRAVA_MARK_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/></svg>';

export function stravaConnectButtonHTML({ href = '', id = '', compact = false, disabled = false } = {}) {
  const cls = `btn-connect-strava${compact ? ' compact' : ''}`;
  const idAttr = id ? ` id="${esc(id)}"` : '';
  const inner = `${STRAVA_MARK_SVG}<span>Connect with <span class="strava-word">STRAVA</span></span>`;
  if (href) {
    return `<a href="${esc(href)}" class="${cls}"${idAttr}>${inner}</a>`;
  }
  return `<button type="button" class="${cls}"${idAttr}${disabled ? ' disabled' : ''}>${inner}</button>`;
}

export function isStravaActivityUrl(u) {
  const s = safeUrl(u);
  return /^https:\/\/(www\.)?strava\.com\/activities\/\d+/i.test(s);
}

export function viewOnStravaHTML(url) {
  if (!isStravaActivityUrl(url)) return '';
  return `<a class="strava-view-link" href="${esc(safeUrl(url))}" target="_blank" rel="noopener">View on Strava</a>`;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function localDateFromIso(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Parse a GPX or TCX XML file in the browser to auto-fill distance, duration,
 * elevation gain, date, sport, and activity name.
 */
export function parseGpxOrTcx(xmlText) {
  const parser = new DOMParser();
  const xml = parser.parseFromString(String(xmlText || ''), 'application/xml');
  if (xml.querySelector('parsererror')) {
    throw new Error('Could not read XML file. Please upload a valid .gpx or .tcx file.');
  }

  const isTcx = xml.getElementsByTagName('TrainingCenterDatabase').length > 0 ||
    xml.getElementsByTagName('Trackpoint').length > 0;

  if (isTcx) {
    const act = xml.getElementsByTagName('Activity')[0];
    const sportAttr = act?.getAttribute('Sport') || '';
    const sport = /walk|hik/i.test(sportAttr) ? 'walk' : 'run';
    const notes = xml.getElementsByTagName('Notes')[0]?.textContent?.trim() || '';
    const idIso = xml.getElementsByTagName('Id')[0]?.textContent?.trim() || '';

    let distMeters = 0;
    let totalSec = 0;
    const laps = [...xml.getElementsByTagName('Lap')];
    for (const lap of laps) {
      distMeters += Number(lap.getElementsByTagName('DistanceMeters')[0]?.textContent) || 0;
      totalSec += Number(lap.getElementsByTagName('TotalTimeSeconds')[0]?.textContent) || 0;
    }

    const tps = [...xml.getElementsByTagName('Trackpoint')];
    let firstTime = idIso;
    let lastTime = '';
    let prevLat = null;
    let prevLon = null;
    let prevEle = null;
    let computedDist = 0;
    let elevGainM = 0;

    for (const tp of tps) {
      const t = tp.getElementsByTagName('Time')[0]?.textContent?.trim();
      if (t) {
        if (!firstTime) firstTime = t;
        lastTime = t;
      }
      const pos = tp.getElementsByTagName('Position')[0];
      if (pos) {
        const lat = Number(pos.getElementsByTagName('LatitudeDegrees')[0]?.textContent);
        const lon = Number(pos.getElementsByTagName('LongitudeDegrees')[0]?.textContent);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          if (prevLat !== null) computedDist += haversineMeters(prevLat, prevLon, lat, lon);
          prevLat = lat;
          prevLon = lon;
        }
      }
      const ele = Number(tp.getElementsByTagName('AltitudeMeters')[0]?.textContent);
      if (Number.isFinite(ele)) {
        if (prevEle !== null && ele - prevEle > 1.5) elevGainM += ele - prevEle;
        prevEle = ele;
      }
    }

    if (distMeters <= 0) distMeters = computedDist;
    if (totalSec <= 0 && firstTime && lastTime) {
      totalSec = Math.max(0, (Date.parse(lastTime) - Date.parse(firstTime)) / 1000);
    }

    const miles = +(distMeters / 1609.344).toFixed(2);
    if (!miles || miles <= 0) throw new Error('No distance data found in TCX file.');
    return {
      name: notes.slice(0, 120),
      date: firstTime ? localDateFromIso(firstTime) : '',
      sport,
      miles,
      minutes: totalSec > 0 ? Math.max(1, Math.round(totalSec / 60)) : undefined,
      elevationFt: Math.round(elevGainM * 3.28084),
    };
  }

  // GPX parsing
  const trk = xml.getElementsByTagName('trk')[0];
  const name =
    trk?.getElementsByTagName('name')[0]?.textContent?.trim() ||
    xml.getElementsByTagName('name')[0]?.textContent?.trim() ||
    '';
  const typeTxt = trk?.getElementsByTagName('type')[0]?.textContent?.trim() || '';
  const sport = /walk|hik/i.test(typeTxt) ? 'walk' : 'run';

  const pts = [...xml.getElementsByTagName('trkpt')];
  if (!pts.length) {
    throw new Error('No GPS trackpoints found in GPX file.');
  }

  let distMeters = 0;
  let elevGainM = 0;
  let prevLat = null;
  let prevLon = null;
  let prevEle = null;
  let firstTime = '';
  let lastTime = '';

  for (const pt of pts) {
    const lat = Number(pt.getAttribute('lat'));
    const lon = Number(pt.getAttribute('lon'));
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      if (prevLat !== null) distMeters += haversineMeters(prevLat, prevLon, lat, lon);
      prevLat = lat;
      prevLon = lon;
    }
    const eleTxt = pt.getElementsByTagName('ele')[0]?.textContent;
    if (eleTxt != null && eleTxt !== '') {
      const ele = Number(eleTxt);
      if (Number.isFinite(ele)) {
        if (prevEle !== null && ele - prevEle > 1.5) elevGainM += ele - prevEle;
        prevEle = ele;
      }
    }
    const t = pt.getElementsByTagName('time')[0]?.textContent?.trim();
    if (t) {
      if (!firstTime) firstTime = t;
      lastTime = t;
    }
  }

  const miles = +(distMeters / 1609.344).toFixed(2);
  if (!miles || miles <= 0) throw new Error('Could not compute distance from GPX trackpoints.');
  const totalSec =
    firstTime && lastTime ? Math.max(0, (Date.parse(lastTime) - Date.parse(firstTime)) / 1000) : 0;

  return {
    name: name.slice(0, 120),
    date: firstTime ? localDateFromIso(firstTime) : '',
    sport,
    miles,
    minutes: totalSec > 0 ? Math.max(1, Math.round(totalSec / 60)) : undefined,
    elevationFt: Math.round(elevGainM * 3.28084),
  };
}
