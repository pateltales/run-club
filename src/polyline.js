/**
 * Google Encoded Polyline utilities, latitude-aware map projection,
 * Strava-style glowing GPS route rendering, home-area route clustering,
 * and deterministic Seattle demo GPS polylines.
 */

const EARTH_RADIUS_KM = 6371;

/**
 * Decode a Google Encoded Polyline string (precision 1e5) into [[lat, lng], ...].
 * Safely handles empty, non-string, or truncated/malformed inputs.
 *
 * @param {string} encoded
 * @returns {Array<[number, number]>}
 */
export function decodePolyline(encoded) {
  if (typeof encoded !== 'string' || encoded.length === 0) return [];
  const points = [];
  const len = encoded.length;
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    // Decode latitude delta
    let shift = 0;
    let result = 0;
    let byte = 0;
    let valid = false;
    while (index < len) {
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) return points;
      result |= (byte & 0x1f) << shift;
      shift += 5;
      if (byte < 0x20) {
        valid = true;
        break;
      }
      if (shift > 35) return points;
    }
    if (!valid) break;
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    // Decode longitude delta
    shift = 0;
    result = 0;
    valid = false;
    while (index < len) {
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) return points;
      result |= (byte & 0x1f) << shift;
      shift += 5;
      if (byte < 0x20) {
        valid = true;
        break;
      }
      if (shift > 35) return points;
    }
    if (!valid) break;
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    const dLat = lat / 1e5;
    const dLng = lng / 1e5;
    if (
      Number.isFinite(dLat) &&
      Number.isFinite(dLng) &&
      dLat >= -90 &&
      dLat <= 90 &&
      dLng >= -180 &&
      dLng <= 180
    ) {
      points.push([dLat, dLng]);
    }
  }

  return points;
}

function encodeSignedInt(num) {
  let sgn = num << 1;
  if (num < 0) sgn = ~sgn;
  let out = '';
  while (sgn >= 0x20) {
    out += String.fromCharCode((0x20 | (sgn & 0x1f)) + 63);
    sgn >>>= 5;
  }
  out += String.fromCharCode(sgn + 63);
  return out;
}

/**
 * Encode an array of [lat, lng] coordinates into a Google Encoded Polyline string (precision 1e5).
 *
 * @param {Array<[number, number]>} points
 * @returns {string}
 */
export function encodePolyline(points) {
  if (!Array.isArray(points) || points.length === 0) return '';
  let out = '';
  let prevLat = 0;
  let prevLng = 0;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const rawLat = Number(pt[0]);
    const rawLng = Number(pt[1]);
    if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) continue;
    const lat = Math.round(rawLat * 1e5);
    const lng = Math.round(rawLng * 1e5);
    out += encodeSignedInt(lat - prevLat);
    out += encodeSignedInt(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return out;
}

/**
 * Haversine distance in kilometers between two [lat, lng] coordinates.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/**
 * Compute bounding box across one or more arrays of [lat, lng] points.
 *
 * @param {Array<Array<[number, number]>>} pointLists
 * @returns {{ minLat: number, maxLat: number, minLng: number, maxLng: number } | null}
 */
export function computeGeoBounds(pointLists) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let count = 0;

  for (const list of pointLists || []) {
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const pt = list[i];
      if (!pt || pt.length < 2) continue;
      const lat = pt[0];
      const lng = pt[1];
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      count++;
    }
  }
  if (!count) return null;
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * Compute average [lat, lng] centroid of a polyline.
 */
export function routeCentroid(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let sumLat = 0;
  let sumLng = 0;
  for (let i = 0; i < points.length; i++) {
    sumLat += points[i][0];
    sumLng += points[i][1];
  }
  return [sumLat / points.length, sumLng / points.length];
}

/**
 * Cluster decoded route entries ({ points, ... }) around the runner's densest home area
 * within `radiusKm` (default 25 km), so vacation runs in distant cities don't compress
 * the home city map to a tiny dot.
 *
 * @param {Array<{ points: Array<[number, number]>, activity?: object }>} routeItems
 * @param {number} [radiusKm=25]
 * @returns {{ homeRoutes: Array, awayRoutes: Array, center: [number, number] | null, bounds: object | null }}
 */
export function clusterHomeRoutes(routeItems, radiusKm = 25) {
  const valid = [];
  for (const item of routeItems || []) {
    if (!item?.points || item.points.length < 2) continue;
    const c = routeCentroid(item.points);
    if (c) valid.push({ ...item, centroid: c });
  }
  if (valid.length === 0) {
    return { homeRoutes: [], awayRoutes: [], center: null, bounds: null };
  }
  if (valid.length === 1) {
    return {
      homeRoutes: valid,
      awayRoutes: [],
      center: valid[0].centroid,
      bounds: computeGeoBounds([valid[0].points]),
    };
  }

  // Sample up to 160 candidate medoids evenly across valid routes for fast O(N*M) clustering
  const sampleStep = Math.max(1, Math.floor(valid.length / 160));
  const candidates = [];
  for (let i = 0; i < valid.length; i += sampleStep) {
    candidates.push(valid[i]);
  }

  let bestMedoid = candidates[0];
  let bestCount = -1;
  for (let i = 0; i < candidates.length; i++) {
    const [clat, clng] = candidates[i].centroid;
    let neighbors = 0;
    for (let j = 0; j < valid.length; j++) {
      const [lat, lng] = valid[j].centroid;
      // Fast lat/lng pre-filter (~0.25 deg lat is ~27 km)
      if (Math.abs(lat - clat) > radiusKm / 90) continue;
      if (haversineKm(clat, clng, lat, lng) <= radiusKm) {
        neighbors++;
      }
    }
    if (neighbors > bestCount) {
      bestCount = neighbors;
      bestMedoid = candidates[i];
    }
  }

  const [mLat, mLng] = bestMedoid.centroid;
  const homeRoutes = [];
  const awayRoutes = [];
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    const [lat, lng] = item.centroid;
    if (haversineKm(mLat, mLng, lat, lng) <= radiusKm) {
      homeRoutes.push(item);
    } else {
      awayRoutes.push(item);
    }
  }

  // Refine center to median of home route centroids
  const lats = homeRoutes.map((r) => r.centroid[0]).sort((a, b) => a - b);
  const lngs = homeRoutes.map((r) => r.centroid[1]).sort((a, b) => a - b);
  const mid = Math.floor(homeRoutes.length / 2);
  const center = [lats[mid], lngs[mid]];

  // Filter extreme GPS glitch points (> radiusKm * 2.2 from home center) when computing shared bounds
  const maxPointKm = radiusKm * 2.2;
  const cleanLists = homeRoutes.map((r) =>
    r.points.filter(([lat, lng]) => haversineKm(center[0], center[1], lat, lng) <= maxPointKm)
  );
  const bounds = computeGeoBounds(cleanLists.filter((l) => l.length >= 2)) || computeGeoBounds(homeRoutes.map((r) => r.points));

  return { homeRoutes, awayRoutes, center, bounds };
}

/**
 * Project [lat, lng] points into canvas pixel coordinates inside `box` ({ x, y, w, h })
 * using a cosine-corrected equirectangular projection so higher latitudes (e.g. Seattle 47.6°N)
 * preserve true geographic proportions without horizontal stretching.
 *
 * @param {Array<[number, number]>} points
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {{ padding?: number, bounds?: { minLat: number, maxLat: number, minLng: number, maxLng: number } }} [opts]
 * @returns {Array<[number, number]>}
 */
export function projectPolylineToBox(points, box, opts = {}) {
  if (!Array.isArray(points) || points.length === 0 || !box) return [];
  const padding = Number(opts.padding) || 0;
  const innerW = Math.max(1, (Number(box.w) || 0) - padding * 2);
  const innerH = Math.max(1, (Number(box.h) || 0) - padding * 2);

  const bounds = opts.bounds || computeGeoBounds([points]);
  if (!bounds) return [];

  const { minLat, maxLat, minLng, maxLng } = bounds;
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.max(0.1, Math.cos((midLat * Math.PI) / 180));

  const spanX = (maxLng - minLng) * cosLat;
  const spanY = maxLat - minLat;

  // Handle degenerate single-point or zero-area tracks gracefully
  if (spanX < 1e-7 && spanY < 1e-7) {
    const cx = box.x + padding + innerW / 2;
    const cy = box.y + padding + innerH / 2;
    return points.map(() => [cx, cy]);
  }

  const safeSpanX = Math.max(spanX, spanY * 0.05, 1e-6);
  const safeSpanY = Math.max(spanY, spanX * 0.05, 1e-6);
  const scale = Math.min(innerW / safeSpanX, innerH / safeSpanY);

  const drawnW = spanX * scale;
  const drawnH = spanY * scale;
  const offsetX = box.x + padding + (innerW - drawnW) / 2;
  const offsetY = box.y + padding + (innerH - drawnH) / 2;

  const projected = new Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const lat = points[i][0];
    const lng = points[i][1];
    const px = offsetX + (lng - minLng) * cosLat * scale;
    const py = offsetY + (maxLat - lat) * scale;
    projected[i] = [px, py];
  }
  return projected;
}

function tracePolylinePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
}

/**
 * Draw a crisp, rounded-cap glowing Strava-style GPS route trace with optional start/finish markers.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<[number, number]>} projectedPts
 * @param {{
 *   strokeColor?: string,
 *   glowColor?: string,
 *   lineWidth?: number,
 *   showEndpoints?: boolean,
 *   startColor?: string,
 *   endColor?: string,
 *   endpointStroke?: string,
 *   alpha?: number,
 *   glowAlpha?: number,
 * }} [opts]
 */
export function drawGlowingRoute(ctx, projectedPts, opts = {}) {
  if (!ctx || !Array.isArray(projectedPts) || projectedPts.length === 0) return;

  const {
    strokeColor = '#FC5200',
    glowColor = 'rgba(252, 82, 0, 0.42)',
    lineWidth = 7,
    showEndpoints = true,
    startColor = '#72B572',
    endColor = '#FFFFFF',
    endpointStroke = 'rgba(14, 24, 20, 0.72)',
    alpha = 1,
    glowAlpha = null,
  } = opts;

  if (projectedPts.length === 1) {
    if (showEndpoints) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(projectedPts[0][0], projectedPts[0][1], Math.max(4, lineWidth * 0.8), 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: Ambient outer glow halo
  if (glowColor && glowColor !== 'none') {
    ctx.save();
    ctx.globalAlpha = glowAlpha != null ? glowAlpha : Math.min(1, alpha * 0.55);
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = lineWidth * 2.45;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = Math.max(8, lineWidth * 2.2);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    tracePolylinePath(ctx, projectedPts);
    ctx.stroke();
    ctx.restore();
  }

  // Pass 2: Crisp main glowing stroke
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  if (glowColor && glowColor !== 'none') {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = Math.max(4, lineWidth * 1.15);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  tracePolylinePath(ctx, projectedPts);
  ctx.stroke();
  ctx.restore();

  // Optional start & finish dots
  if (showEndpoints) {
    const first = projectedPts[0];
    const last = projectedPts[projectedPts.length - 1];
    const dx = last[0] - first[0];
    const dy = last[1] - first[1];
    const distPx = Math.hypot(dx, dy);
    const dotR = Math.max(4.5, lineWidth * 0.82);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1;

    if (distPx < dotR * 2.4) {
      // Closed loop: clean concentric start/finish marker
      ctx.beginPath();
      ctx.arc(first[0], first[1], dotR + 2, 0, Math.PI * 2);
      ctx.fillStyle = endColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = endpointStroke;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(first[0], first[1], Math.max(2.5, dotR * 0.52), 0, Math.PI * 2);
      ctx.fillStyle = startColor;
      ctx.fill();
    } else {
      // Start dot
      ctx.beginPath();
      ctx.arc(first[0], first[1], dotR, 0, Math.PI * 2);
      ctx.fillStyle = startColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = endpointStroke;
      ctx.stroke();

      // Finish dot
      ctx.beginPath();
      ctx.arc(last[0], last[1], dotR + 0.5, 0, Math.PI * 2);
      ctx.fillStyle = endColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = strokeColor;
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ─── DETERMINISTIC SEATTLE DEMO GPS ROUTES ───────────────────

// Realistic Seattle running corridor waypoints ([lat, lng]) around 47.60–47.69°N, -122.42 to -122.27°W.
// Overlapping corridors (Green Lake, Lake Union, Burke-Gilman, Ship Canal, Waterfront, Discovery Park,
// Arboretum/Montlake, Seward Park) create a vivid authentic Seattle heatmap in Year of Routes!
const SEATTLE_TEMPLATES = [
  // 0: Green Lake Outer Loop (~3.2 mi)
  [
    [47.6806, -122.3284], [47.6836, -122.3324], [47.6852, -122.3388], [47.6834, -122.3456],
    [47.6795, -122.3484], [47.6746, -122.3462], [47.6720, -122.3402], [47.6724, -122.3331],
    [47.6754, -122.3278], [47.6788, -122.3266], [47.6806, -122.3284],
  ],
  // 1: Lake Union Cheshiahud Loop (~6.2 mi)
  [
    [47.6266, -122.3368], [47.6328, -122.3418], [47.6416, -122.3444], [47.6486, -122.3474],
    [47.6512, -122.3412], [47.6494, -122.3338], [47.6462, -122.3264], [47.6418, -122.3228],
    [47.6342, -122.3256], [47.6278, -122.3284], [47.6254, -122.3324], [47.6266, -122.3368],
  ],
  // 2: Discovery Park Bluff & Lighthouse Figure-8 (~5.1 mi)
  [
    [47.6572, -122.4052], [47.6626, -122.4114], [47.6656, -122.4192], [47.6628, -122.4274],
    [47.6616, -122.4352], [47.6572, -122.4302], [47.6546, -122.4208], [47.6568, -122.4134],
    [47.6524, -122.4094], [47.6502, -122.4168], [47.6534, -122.4046], [47.6572, -122.4052],
  ],
  // 3: Elliott Bay Waterfront & Myrtle Edwards Out-and-Back (~5.5 mi)
  [
    [47.6064, -122.3398], [47.6114, -122.3468], [47.6176, -122.3548], [47.6228, -122.3622],
    [47.6278, -122.3714], [47.6316, -122.3792], [47.6276, -122.3710], [47.6224, -122.3618],
    [47.6172, -122.3542], [47.6110, -122.3464], [47.6064, -122.3398],
  ],
  // 4: Burke-Gilman Trail (Gas Works -> UW -> Magnuson) (~8.4 mi)
  [
    [47.6458, -122.3344], [47.6494, -122.3264], [47.6512, -122.3156], [47.6518, -122.3042],
    [47.6574, -122.2974], [47.6656, -122.2928], [47.6744, -122.2856], [47.6808, -122.2752],
    [47.6836, -122.2646], [47.6798, -122.2614], [47.6742, -122.2738], [47.6652, -122.2922],
    [47.6524, -122.3048], [47.6496, -122.3258], [47.6458, -122.3344],
  ],
  // 5: Montlake Cut, Washington Park Arboretum & Foster Island Loop (~6.8 mi)
  [
    [47.6464, -122.3136], [47.6428, -122.3016], [47.6388, -122.2942], [47.6334, -122.2954],
    [47.6264, -122.2974], [47.6242, -122.3022], [47.6304, -122.3046], [47.6368, -122.3042],
    [47.6416, -122.3068], [47.6464, -122.3136],
  ],
  // 6: Ballard Locks, Fremont Canal & Gas Works Loop (~7.4 mi)
  [
    [47.6502, -122.3498], [47.6562, -122.3612], [47.6624, -122.3764], [47.6656, -122.3912],
    [47.6694, -122.3996], [47.6658, -122.3982], [47.6634, -122.3886], [47.6584, -122.3742],
    [47.6524, -122.3596], [47.6484, -122.3484], [47.6462, -122.3352], [47.6502, -122.3498],
  ],
  // 7: Green Lake to Lake Union & Back Long Run (~11.5 mi)
  [
    [47.6806, -122.3284], [47.6742, -122.3318], [47.6656, -122.3346], [47.6568, -122.3358],
    [47.6486, -122.3342], [47.6442, -122.3256], [47.6348, -122.3252], [47.6264, -122.3338],
    [47.6334, -122.3422], [47.6432, -122.3452], [47.6512, -122.3446], [47.6624, -122.3418],
    [47.6728, -122.3408], [47.6795, -122.3476], [47.6848, -122.3388], [47.6806, -122.3284],
  ],
  // 8: Seward Park Peninsula & Lake Washington Blvd (~6.0 mi)
  [
    [47.5594, -122.2636], [47.5608, -122.2564], [47.5582, -122.2484], [47.5536, -122.2452],
    [47.5476, -122.2478], [47.5468, -122.2546], [47.5514, -122.2594], [47.5568, -122.2614],
    [47.5658, -122.2664], [47.5734, -122.2712], [47.5662, -122.2668], [47.5594, -122.2636],
  ],
  // 9: Volunteer Park, Capitol Hill & Interlaken Ridge (~5.2 mi)
  [
    [47.6302, -122.3152], [47.6348, -122.3156], [47.6392, -122.3122], [47.6376, -122.3068],
    [47.6328, -122.3092], [47.6282, -122.3134], [47.6238, -122.3176], [47.6264, -122.3212],
    [47.6302, -122.3152],
  ],
];

function catmullRomInterpolate(waypoints, segmentsPerSpan = 5) {
  if (!waypoints || waypoints.length < 2) return waypoints || [];
  const out = [];
  const n = waypoints.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 = waypoints[Math.max(0, i - 1)];
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    const p3 = waypoints[Math.min(n - 1, i + 2)];

    for (let s = 0; s < segmentsPerSpan; s++) {
      const t = s / segmentsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const lat =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lng =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([lat, lng]);
    }
  }
  out.push(waypoints[n - 1]);
  return out;
}

const demoPolylineCache = new Map();

/**
 * Deterministic generator producing varied, realistic-looking Seattle running loop
 * and out-and-back GPS polylines (encoded in Google Polyline format).
 *
 * @param {number} [seedIndex=0]
 * @returns {string}
 */
export function generateDemoRoutePolyline(seedIndex = 0) {
  const idx = Math.abs(Math.floor(Number(seedIndex) || 0));
  const cacheKey = idx % 60;
  if (demoPolylineCache.has(cacheKey)) return demoPolylineCache.get(cacheKey);

  // Weight favorite Seattle loops (Green Lake, Lake Union, Waterfront, Burke-Gilman) slightly higher
  // so layered "Year of Routes" artwork develops organic glowing corridors
  const weightedOrder = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 4, 8, 9, 1, 3];
  const tplIdx = weightedOrder[cacheKey % weightedOrder.length];
  const base = SEATTLE_TEMPLATES[tplIdx];

  // Deterministic PRNG for natural GPS drift & slight route variation across repeated runs
  let s = (cacheKey * 2654435761 + 1013904223) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const variant = Math.floor(cacheKey / weightedOrder.length);
  const driftLat = (rand() - 0.5) * 0.0005 * (variant > 0 ? 1 : 0.25);
  const driftLng = (rand() - 0.5) * 0.0007 * (variant > 0 ? 1 : 0.25);
  const reverseDir = variant % 2 === 1;

  const waypoints = (reverseDir ? [...base].reverse() : base).map(([lat, lng], i, arr) => {
    const isEnd = i === 0 || i === arr.length - 1;
    const jitter = isEnd ? 0.00012 : 0.00042;
    return [
      lat + driftLat + (rand() - 0.5) * jitter,
      lng + driftLng + (rand() - 0.5) * jitter * 1.35,
    ];
  });

  const smooth = catmullRomInterpolate(waypoints, 5);
  const encoded = encodePolyline(smooth);
  demoPolylineCache.set(cacheKey, encoded);
  return encoded;
}
