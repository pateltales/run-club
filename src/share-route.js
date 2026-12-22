import {
  clusterHomeRoutes,
  decodePolyline,
  drawGlowingRoute,
  projectPolylineToBox,
  routeCentroid,
} from './polyline.js';
import { ensureShareFonts } from './share-7x7.js';
import {
  PRETTY_SPORT,
  SPORTS_META,
  SPORT_OF,
  convertMiles,
  distLabel,
  elevOf,
  elevUnitShort,
  fmtDate,
  hms,
  mmss,
  num,
} from './utils.js';

export const ROUTE_FORMATS = {
  sticker: { id: 'sticker', label: 'Transparent', sub: 'IG Sticker', width: 1080, height: 1080 },
  story: { id: 'story', label: 'IG Story', sub: '9:16', width: 1080, height: 1920 },
  feed: { id: 'feed', label: 'IG Post', sub: '4:5', width: 1080, height: 1350 },
};

export const ROUTE_STICKER_STYLES = {
  light_ink: { id: 'light_ink', label: 'White Ink' },
  dark_ink: { id: 'dark_ink', label: 'Dark Ink' },
  strava_orange: { id: 'strava_orange', label: 'Strava Orange' },
};

export const ROUTE_CARD_THEMES = {
  dark: { id: 'dark', label: 'Fog & Moss' },
  tyvek: { id: 'tyvek', label: 'Tyvek Bib' },
  photo: { id: 'photo', label: 'Photo Backdrop' },
};

const DISPLAY_FONT = "'Big Shoulders Display', 'Arial Narrow', 'Roboto Condensed', sans-serif";
const TEXT_FONT = "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif";

const PALETTES = {
  dark: {
    bg: '#0E1814',
    surface: '#15221D',
    surfaceAlt: '#1B2B25',
    border: '#2A3D36',
    gridLine: 'rgba(114, 181, 114, 0.085)',
    ink: '#E7ECE8',
    ink2: '#A4B3AC',
    ink3: '#74857E',
    accent: '#72B572',
    lake: '#64A3DA',
    ochre: '#D9A441',
    bib: '#E0443E',
    strava: '#FC5200',
    bandBg: '#2F5D3A',
    bandInk: '#FFFFFF',
    routeStroke: '#72B572',
    routeGlow: 'rgba(114, 181, 114, 0.48)',
    startDot: '#E7ECE8',
    endDot: '#FC5200',
    endpointStroke: '#0E1814',
    isLight: false,
  },
  tyvek: {
    bg: '#F3F5F1',
    surface: '#FFFFFF',
    surfaceAlt: '#E7ECE4',
    border: 'rgba(23, 36, 31, 0.14)',
    gridLine: 'rgba(23, 36, 31, 0.065)',
    ink: '#17241F',
    ink2: '#4A5953',
    ink3: '#71817A',
    accent: '#2B6237',
    lake: '#2C5F8A',
    ochre: '#A8741A',
    bib: '#E0443E',
    strava: '#FC5200',
    bandBg: '#2B6237',
    bandInk: '#FFFFFF',
    routeStroke: '#2B6237',
    routeGlow: 'rgba(43, 98, 55, 0.24)',
    startDot: '#17241F',
    endDot: '#E0443E',
    endpointStroke: '#F3F5F1',
    isLight: true,
  },
  photo: {
    bg: '#0E1814',
    surface: 'rgba(14, 24, 20, 0.62)',
    surfaceAlt: 'rgba(22, 36, 30, 0.72)',
    border: 'rgba(231, 236, 232, 0.24)',
    gridLine: 'rgba(255, 255, 255, 0.1)',
    ink: '#F2F6F3',
    ink2: '#C5D2CC',
    ink3: '#95A69E',
    accent: '#7CE07C',
    lake: '#64A3DA',
    ochre: '#E5B454',
    bib: '#E0443E',
    strava: '#FC5200',
    bandBg: '#2F5D3A',
    bandInk: '#FFFFFF',
    routeStroke: '#FC5200',
    routeGlow: 'rgba(252, 82, 0, 0.56)',
    startDot: '#7CE07C',
    endDot: '#FFFFFF',
    endpointStroke: 'rgba(14, 24, 20, 0.85)',
    isLight: false,
  },
  light_ink: {
    bg: 'transparent',
    surface: 'transparent',
    border: 'rgba(255, 255, 255, 0.3)',
    gridLine: 'rgba(255, 255, 255, 0.14)',
    ink: '#FFFFFF',
    ink2: 'rgba(255, 255, 255, 0.84)',
    ink3: 'rgba(255, 255, 255, 0.6)',
    accent: '#7CE07C',
    lake: '#64A3DA',
    ochre: '#F3C25A',
    bib: '#FF665E',
    strava: '#FC5200',
    routeStroke: '#FFFFFF',
    routeGlow: 'rgba(255, 255, 255, 0.44)',
    startDot: '#7CE07C',
    endDot: '#FFFFFF',
    endpointStroke: 'rgba(0, 0, 0, 0.52)',
    shadowColor: 'rgba(0, 0, 0, 0.58)',
    isLight: false,
  },
  dark_ink: {
    bg: 'transparent',
    surface: 'transparent',
    border: 'rgba(17, 28, 23, 0.25)',
    gridLine: 'rgba(17, 28, 23, 0.12)',
    ink: '#111C17',
    ink2: 'rgba(17, 28, 23, 0.78)',
    ink3: 'rgba(17, 28, 23, 0.54)',
    accent: '#235B30',
    lake: '#2C5F8A',
    ochre: '#A56D11',
    bib: '#C93832',
    strava: '#FC5200',
    routeStroke: '#111C17',
    routeGlow: 'rgba(255, 255, 255, 0.4)',
    startDot: '#235B30',
    endDot: '#111C17',
    endpointStroke: 'rgba(255, 255, 255, 0.75)',
    shadowColor: 'rgba(255, 255, 255, 0.46)',
    isLight: true,
  },
  strava_orange: {
    bg: 'transparent',
    surface: 'transparent',
    border: 'rgba(255, 255, 255, 0.3)',
    gridLine: 'rgba(252, 82, 0, 0.18)',
    ink: '#FFFFFF',
    ink2: 'rgba(255, 255, 255, 0.85)',
    ink3: 'rgba(255, 255, 255, 0.6)',
    accent: '#FC5200',
    lake: '#64A3DA',
    ochre: '#F3C25A',
    bib: '#FF665E',
    strava: '#FC5200',
    routeStroke: '#FC5200',
    routeGlow: 'rgba(252, 82, 0, 0.56)',
    startDot: '#7CE07C',
    endDot: '#FFFFFF',
    endpointStroke: 'rgba(0, 0, 0, 0.56)',
    shadowColor: 'rgba(0, 0, 0, 0.62)',
    isLight: false,
  },
};

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth = 2) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function fitFontSize(ctx, text, weight, maxSize, minSize, family, maxWidth) {
  let size = maxSize;
  const s = String(text || '');
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(s).width <= maxWidth) return size;
    size -= 2;
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  return minSize;
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawTyvekPinHoles(ctx, x, y, w, h, holeBg = '#17241F') {
  const offset = 38;
  const r = 13;
  const pts = [
    [x + offset, y + offset],
    [x + w - offset, y + offset],
    [x + offset, y + h - offset],
    [x + w - offset, y + h - offset],
  ];
  for (const [px, py] of pts) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(23, 36, 31, 0.2)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = holeBg;
    ctx.fill();
    ctx.restore();
  }
}

function drawTopographicContours(ctx, w, h, strokeColor) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  const centers = [
    [w * 0.9, h * 0.14, 140, 620, 56],
    [w * 0.08, h * 0.86, 120, 540, 52],
  ];
  for (const [cx, cy, rMin, rMax, step] of centers) {
    for (let r = rMin; r <= rMax; r += step) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.18, r * 0.86, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCardBackground(ctx, w, h, theme, palette, photoImg, isSticker) {
  ctx.clearRect(0, 0, w, h);
  if (isSticker) return;

  if (theme === 'photo' && photoImg) {
    drawCoverImage(ctx, photoImg, 0, 0, w, h);
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(10, 18, 14, 0.68)');
    scrim.addColorStop(0.24, 'rgba(10, 18, 14, 0.34)');
    scrim.addColorStop(0.56, 'rgba(10, 18, 14, 0.56)');
    scrim.addColorStop(0.8, 'rgba(10, 18, 14, 0.88)');
    scrim.addColorStop(1, 'rgba(10, 18, 14, 0.96)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (theme === 'tyvek') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#F5F7F3');
    grad.addColorStop(1, '#E8EDE5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawTopographicContours(ctx, w, h, 'rgba(23, 36, 31, 0.045)');
    const inset = 34;
    ctx.save();
    ctx.strokeStyle = 'rgba(23, 36, 31, 0.12)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, inset, inset, w - inset * 2, h - inset * 2, 18);
    ctx.stroke();
    ctx.restore();
    drawTyvekPinHoles(ctx, inset, inset, w - inset * 2, h - inset * 2, '#17241F');
    return;
  }

  // Fog & Moss dark card
  const bgGrad = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bgGrad.addColorStop(0, '#12211B');
  bgGrad.addColorStop(0.48, '#0E1814');
  bgGrad.addColorStop(1, '#09110E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.42, 560);
  glow.addColorStop(0, 'rgba(114, 181, 114, 0.14)');
  glow.addColorStop(1, 'rgba(114, 181, 114, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawTopographicContours(ctx, w, h, 'rgba(114, 181, 114, 0.055)');

  ctx.save();
  ctx.strokeStyle = 'rgba(114, 181, 114, 0.14)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 32, 32, w - 64, h - 64, 24);
  ctx.stroke();
  ctx.restore();
}

function drawBrandHeader(ctx, { x, y, w, clubName, rightText, palette, bandColor, theme }) {
  if (theme === 'tyvek') {
    fillRoundRect(ctx, x, y, w, 66, 10, bandColor || palette.bandBg);
    ctx.save();
    ctx.fillStyle = palette.bandInk;
    ctx.font = `900 36px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(clubName || 'SLUUP RUN CLUB').toUpperCase(), x + 24, y + 34);

    ctx.font = `700 22px ${TEXT_FONT}`;
    ctx.textAlign = 'right';
    ctx.globalAlpha = 0.92;
    ctx.fillText(rightText, x + w - 24, y + 34);
    ctx.restore();
    return y + 90;
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 11, y + 22, 9, 0, Math.PI * 2);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  ctx.fillStyle = palette.ink;
  ctx.font = `900 44px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(clubName || 'SLUUP RUN CLUB').toUpperCase(), x + 32, y + 23);

  ctx.fillStyle = palette.ink2;
  ctx.font = `600 22px ${TEXT_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightText, x + w, y + 23);

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 54);
  ctx.lineTo(x + w, y + 54);
  ctx.stroke();
  ctx.restore();

  return y + 80;
}

function drawFooter(ctx, { x, y, w, palette, leftLabel }) {
  ctx.save();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  const ty = y + 34;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `800 22px ${TEXT_FONT}`;
  ctx.fillStyle = palette.strava;
  const stravaW = ctx.measureText('STRAVA').width;
  ctx.fillText('STRAVA', x + w, ty);

  ctx.font = `600 18px ${TEXT_FONT}`;
  ctx.fillStyle = palette.ink3;
  const pbsW = ctx.measureText('POWERED BY ').width;
  ctx.fillText('POWERED BY ', x + w - stravaW - 4, ty);

  const maxLeftW = Math.max(120, w - stravaW - pbsW - 28);
  ctx.fillStyle = palette.ink2;
  ctx.textAlign = 'left';
  fitFontSize(ctx, leftLabel, 600, 22, 16, TEXT_FONT, maxLeftW);
  ctx.fillText(String(leftLabel || ''), x, ty);
  ctx.restore();
}

function resolveTheme(theme, formatId, photoImg) {
  if (formatId === 'sticker') {
    if (theme === 'light_ink' || theme === 'dark_ink' || theme === 'strava_orange') return theme;
    return 'light_ink';
  }
  if (theme === 'photo' && !photoImg) return 'dark';
  if (theme === 'light_ink' || theme === 'strava_orange') return 'dark';
  if (theme === 'dark_ink') return 'tyvek';
  return PALETTES[theme] ? theme : 'dark';
}

function formatCoordsLabel(centroid) {
  if (!centroid) return '';
  const [lat, lng] = centroid;
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns} · ${Math.abs(lng).toFixed(2)}°${ew}`;
}

function resolveSportRouteColors(theme, palette, sportKey, isRace) {
  if (theme === 'light_ink' || theme === 'dark_ink' || theme === 'strava_orange') {
    return {
      stroke: palette.routeStroke,
      glow: palette.routeGlow,
      accent: isRace && theme !== 'dark_ink' ? palette.ochre : palette.accent,
    };
  }
  if (theme === 'photo') {
    return {
      stroke: isRace ? '#F3C25A' : '#FC5200',
      glow: isRace ? 'rgba(243, 194, 90, 0.55)' : 'rgba(252, 82, 0, 0.58)',
      accent: palette.accent,
    };
  }
  if (theme === 'tyvek') {
    if (isRace) {
      return { stroke: '#E0443E', glow: 'rgba(224, 68, 62, 0.25)', accent: '#E0443E' };
    }
    if (sportKey === 'ride') {
      return { stroke: '#2C5F8A', glow: 'rgba(44, 95, 138, 0.24)', accent: '#2C5F8A' };
    }
    if (sportKey === 'walk') {
      return { stroke: '#A8741A', glow: 'rgba(168, 116, 26, 0.24)', accent: '#A8741A' };
    }
    return { stroke: palette.routeStroke, glow: palette.routeGlow, accent: palette.accent };
  }
  // Dark (Fog & Moss)
  if (isRace) {
    return { stroke: '#FC5200', glow: 'rgba(252, 82, 0, 0.52)', accent: '#D9A441' };
  }
  const spColor = SPORTS_META[sportKey]?.color || '#72B572';
  const r = parseInt(spColor.slice(1, 3), 16) || 114;
  const g = parseInt(spColor.slice(3, 5), 16) || 181;
  const b = parseInt(spColor.slice(5, 7), 16) || 114;
  return {
    stroke: spColor,
    glow: `rgba(${r}, ${g}, ${b}, 0.5)`,
    accent: spColor,
  };
}

function getActivityMetrics(activity, units, profile, showHeartRate) {
  const sport = activity?.sport || SPORT_OF(activity?.sport_type);
  const sp = SPORTS_META[sport] || SPORTS_META.run;
  const isMetric = units === 'metric';
  const movingSec = Math.max(0, Number(activity?.moving_time || activity?.elapsed_time) || 0);

  let distVal = 0;
  let distUnit = '';
  let distDisplay = '';
  if (sp.distKind === 'swim') {
    const meters = Number(activity?.distance_m) || 0;
    distVal = isMetric ? meters : meters * 1.09361;
    distUnit = isMetric ? 'M' : 'YD';
    distDisplay = num(Math.round(distVal));
  } else if (sp.distKind === 'long') {
    const miles =
      activity?.distance_miles != null
        ? Number(activity.distance_miles) || 0
        : (Number(activity?.distance_m) || 0) / 1609.344;
    distVal = isMetric ? convertMiles(miles, 'metric') : miles;
    distUnit = distLabel(units).toUpperCase();
    distDisplay = distVal >= 100 ? distVal.toFixed(1) : distVal.toFixed(2);
  }

  let primaryMetric = null;
  if (sp.metric === 'pace' && distVal > 0.08 && movingSec > 0) {
    primaryMetric = {
      label: 'PACE',
      value: `${mmss(movingSec / distVal)} /${distUnit}`,
    };
  } else if (sp.metric === 'swimpace' && distVal > 20 && movingSec > 0) {
    primaryMetric = {
      label: 'PACE',
      value: `${mmss(movingSec / (distVal / 100))} /100${distUnit}`,
    };
  } else if (sp.metric === 'speed' && distVal > 0.08 && movingSec > 0) {
    primaryMetric = {
      label: 'AVG SPEED',
      value: `${(distVal / (movingSec / 3600)).toFixed(1)} ${isMetric ? 'KM/H' : 'MPH'}`,
    };
  }

  const elevVal = sp.elev ? Math.round(elevOf(activity || {}, units)) : 0;
  const hrAllowed = showHeartRate && profile?.showHeartRate !== false;
  const avgHr = hrAllowed && Number(activity?.average_heartrate) > 0 ? Math.round(Number(activity.average_heartrate)) : 0;

  const isDurationHero = sp.distKind === 'none' || distVal <= 0.01;
  const heroValue = isDurationHero ? hms(movingSec) : distDisplay;
  const heroUnit = isDurationHero ? 'MOVING TIME' : distUnit;

  const secondary = [];
  if (primaryMetric) secondary.push(primaryMetric);
  if (!isDurationHero && movingSec > 0) {
    secondary.push({ label: 'TIME', value: hms(movingSec) });
  }
  if (elevVal > 0) {
    secondary.push({
      label: 'CLIMB',
      value: `${num(elevVal)} ${elevUnitShort(units).toUpperCase()}`,
    });
  }
  if (avgHr > 0) {
    secondary.push({ label: 'AVG HR', value: `${avgHr} BPM` });
  }
  if (secondary.length === 0) {
    secondary.push({
      label: 'ACTIVITY',
      value: PRETTY_SPORT(activity?.sport_type || sp.noun).toUpperCase(),
    });
  }

  return {
    sport,
    sp,
    distVal,
    distUnit,
    distDisplay,
    movingSec,
    elevVal,
    avgHr,
    isDurationHero,
    heroValue,
    heroUnit,
    primaryMetric,
    secondary,
  };
}

/**
 * Draw an intentional minimalist pace/elevation wave emblem when an activity has no GPS polyline
 * (e.g. treadmill, track, indoor ride, or older CSV import).
 */
function drawNoGpsArtwork(ctx, box, routeColors, palette, activity, isSticker) {
  const { x, y, w, h } = box;
  const cx = x + w / 2;
  const cy = y + h / 2;

  // Deterministic gentle rhythm bars inspired by pace/elevation telemetry
  const seed = String(activity?.id || activity?.name || 'run')
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const barCount = 29;
  const waveW = Math.min(w * 0.78, 660);
  const maxBarH = Math.min(h * 0.44, 150);
  const startX = cx - waveW / 2;
  const stepX = waveW / (barCount - 1);

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const envelope = Math.sin(t * Math.PI);
    const wobble = 0.55 + 0.45 * Math.sin(t * 11.3 + (seed % 17));
    const bh = Math.max(12, maxBarH * envelope * wobble);
    const bx = startX + i * stepX;

    ctx.strokeStyle = routeColors.stroke;
    ctx.globalAlpha = 0.3 + 0.7 * envelope;
    ctx.lineWidth = 8;
    if (routeColors.glow && routeColors.glow !== 'none') {
      ctx.shadowColor = routeColors.glow;
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.moveTo(bx, cy - bh / 2);
    ctx.lineTo(bx, cy + bh / 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink3;
  ctx.font = `700 20px ${TEXT_FONT}`;
  if (isSticker && palette.shadowColor) {
    ctx.shadowColor = palette.shadowColor;
    ctx.shadowBlur = 12;
  }
  ctx.fillText('INDOOR / NO GPS ROUTE', cx, cy + maxBarH / 2 + 28);
  ctx.restore();
}

function drawRouteStageFrame(ctx, box, theme, palette, centroidLabel) {
  if (theme === 'photo') {
    // Open editorial corner brackets so the photo stays the hero
    const len = 28;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2.5;
    const corners = [
      [box.x, box.y + len, box.x, box.y, box.x + len, box.y],
      [box.x + box.w - len, box.y, box.x + box.w, box.y, box.x + box.w, box.y + len],
      [box.x, box.y + box.h - len, box.x, box.y + box.h, box.x + len, box.y + box.h],
      [box.x + box.w - len, box.y + box.h, box.x + box.w, box.y + box.h, box.x + box.w, box.y + box.h - len],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of corners) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    fillRoundRect(ctx, box.x, box.y, box.w, box.h, 24, palette.surface, palette.border, 2);

    // Subtle cartographic gridlines inside card stage
    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.clip();
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1.5;
    const cols = 6;
    const rows = 4;
    for (let i = 1; i < cols; i++) {
      const gx = box.x + (box.w * i) / cols;
      ctx.beginPath();
      ctx.moveTo(gx, box.y);
      ctx.lineTo(gx, box.y + box.h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const gy = box.y + (box.h * j) / rows;
      ctx.beginPath();
      ctx.moveTo(box.x, gy);
      ctx.lineTo(box.x + box.w, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (centroidLabel) {
    ctx.save();
    ctx.fillStyle = palette.ink3;
    ctx.font = `600 18px ${TEXT_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(centroidLabel, box.x + box.w - 22, box.y + box.h - 16);
    ctx.restore();
  }
}

function drawMetricsRow(ctx, { x, y, w, items, palette, isSticker, isCardBox, cardH = 128, maxFont = 56 }) {
  const count = items.length;
  if (!count) return;
  const gap = isCardBox ? 16 : 0;
  const colW = (w - gap * (count - 1)) / count;

  items.forEach((item, idx) => {
    const sx = x + idx * (colW + gap);
    const mCx = sx + colW / 2;

    if (isCardBox) {
      fillRoundRect(ctx, sx, y, colW, cardH, 16, palette.surface, palette.border, 2);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.ink2;
      ctx.font = `700 17px ${TEXT_FONT}`;
      ctx.fillText(item.label, sx + 20, y + 18);

      ctx.fillStyle = item.color || palette.ink;
      const fitted = fitFontSize(ctx, item.value, 900, maxFont, 26, DISPLAY_FONT, colW - 36);
      const valTop = y + 48 + Math.round((maxFont - fitted) * 0.35);
      ctx.fillText(item.value, sx + 20, valTop);
      ctx.restore();
    } else {
      if (idx > 0) {
        ctx.save();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, y + 8);
        ctx.lineTo(sx, y + 86);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      if (isSticker && palette.shadowColor) {
        ctx.shadowColor = palette.shadowColor;
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 3;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.ink2;
      ctx.font = `700 19px ${TEXT_FONT}`;
      ctx.fillText(item.label, mCx, y);

      ctx.fillStyle = item.color || palette.ink;
      const fitted = fitFontSize(ctx, item.value, 900, maxFont, 26, DISPLAY_FONT, colW - 22);
      ctx.fillText(item.value, mCx, y + 26 + Math.round((maxFont - fitted) * 0.25));
      ctx.restore();
    }
  });
}

// ─── SINGLE ACTIVITY ROUTE STICKER & CARD ────────────────────

export async function renderActivityRouteCard(canvas, opts = {}) {
  const {
    activity = {},
    profile = {},
    units = 'imperial',
    clubName = 'SLUUP Run Club',
    format = 'sticker',
    theme = 'light_ink',
    photoImg = null,
    showTitle = true,
    showHandle = true,
    showHeartRate = true,
  } = opts;

  await ensureShareFonts();
  const fmt = ROUTE_FORMATS[format] || ROUTE_FORMATS.sticker;
  const isSticker = fmt.id === 'sticker';
  const effectiveTheme = resolveTheme(theme, fmt.id, photoImg);
  const palette = PALETTES[effectiveTheme] || PALETTES.dark;

  canvas.width = fmt.width;
  canvas.height = fmt.height;
  const ctx = canvas.getContext('2d');
  const W = fmt.width;
  const H = fmt.height;

  const metrics = getActivityMetrics(activity, units, profile, showHeartRate);
  const routeColors = resolveSportRouteColors(effectiveTheme, palette, metrics.sport, Boolean(activity.is_race));
  const rawPoly = activity.summary_polyline || activity.map?.summary_polyline || '';
  const geoPts = decodePolyline(rawPoly);
  const hasRoute = geoPts.length >= 2;
  const centroid = hasRoute ? routeCentroid(geoPts) : null;
  const coordsLabel = formatCoordsLabel(centroid);

  const sportLabel = PRETTY_SPORT(activity.sport_type || metrics.sp.noun).toUpperCase();
  const dateLabel = activity.date
    ? fmtDate(activity.date, { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()
    : '';
  const titleText = String(activity.name || sportLabel).toUpperCase();
  const handle = profile?.handle ? `@${profile.handle}` : '';
  const footerLeft =
    showHandle && handle
      ? `${handle}  ·  ${clubName || 'SLUUP Run Club'}`
      : clubName || 'SLUUP Run Club';

  drawCardBackground(ctx, W, H, effectiveTheme, palette, photoImg, isSticker);

  // ── 100% TRANSPARENT IG STICKER MODE (ZERO BOXES) ──
  if (isSticker) {
    const padX = 70;
    const cw = W - padX * 2;
    const cx = W / 2;

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Top eyebrow
    let cy = 66;
    ctx.fillStyle = activity.is_race ? palette.ochre : routeColors.accent;
    ctx.font = `700 22px ${TEXT_FONT}`;
    const eyebrowParts = [activity.is_race ? `★ RACE · ${sportLabel}` : `● ${sportLabel}`];
    if (dateLabel) eyebrowParts.push(dateLabel);
    ctx.fillText(eyebrowParts.join('   ·   '), cx, cy);
    cy += 38;

    // Optional activity title
    if (showTitle) {
      ctx.fillStyle = palette.ink;
      const tSize = fitFontSize(ctx, titleText, 900, 58, 32, DISPLAY_FONT, cw);
      ctx.fillText(titleText, cx, cy);
      cy += Math.round(tSize * 1.05) + 14;
    } else {
      cy += 10;
    }
    ctx.restore();

    // Glowing GPS route trace centerpiece (pure alpha background)
    const routeBox = {
      x: 92,
      y: cy,
      w: W - 184,
      h: Math.max(290, 588 - cy),
    };

    if (hasRoute) {
      const projected = projectPolylineToBox(geoPts, routeBox, { padding: 22 });
      drawGlowingRoute(ctx, projected, {
        strokeColor: routeColors.stroke,
        glowColor: routeColors.glow,
        lineWidth: 10.5,
        showEndpoints: true,
        startColor: palette.startDot,
        endColor: palette.endDot,
        endpointStroke: palette.endpointStroke,
      });
    } else {
      drawNoGpsArtwork(ctx, routeBox, routeColors, palette, activity, true);
    }

    // Hero Distance / Duration lockup
    const heroY = 602;
    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.textBaseline = 'top';

    const heroNumText = metrics.heroValue;
    const heroUnitText = ` ${metrics.heroUnit}`;
    let bigFont = 166;
    let unitFont = 66;
    while (bigFont > 84) {
      ctx.font = `900 ${bigFont}px ${DISPLAY_FONT}`;
      const w1 = ctx.measureText(heroNumText).width;
      ctx.font = `800 ${unitFont}px ${DISPLAY_FONT}`;
      const w2 = ctx.measureText(heroUnitText).width;
      if (w1 + w2 <= cw) break;
      bigFont -= 8;
      unitFont = Math.max(38, Math.round(bigFont * 0.4));
    }
    ctx.font = `900 ${bigFont}px ${DISPLAY_FONT}`;
    const numW = ctx.measureText(heroNumText).width;
    ctx.font = `800 ${unitFont}px ${DISPLAY_FONT}`;
    const unitW = ctx.measureText(heroUnitText).width;
    const startX = cx - (numW + unitW) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.ink;
    ctx.font = `900 ${bigFont}px ${DISPLAY_FONT}`;
    ctx.fillText(heroNumText, startX, heroY);

    ctx.fillStyle = routeColors.stroke;
    ctx.font = `800 ${unitFont}px ${DISPLAY_FONT}`;
    ctx.fillText(heroUnitText, startX + numW, heroY + Math.round(bigFont - unitFont * 1.18));
    ctx.restore();

    // Floating secondary metrics row
    drawMetricsRow(ctx, {
      x: padX,
      y: 794,
      w: cw,
      items: metrics.secondary.slice(0, 4),
      palette,
      isSticker: true,
      isCardBox: false,
      maxFont: 56,
    });

    // Floating footer
    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
    drawFooter(ctx, {
      x: padX + 12,
      y: H - 104,
      w: cw - 24,
      palette,
      leftLabel: footerLeft,
    });
    ctx.restore();
    return;
  }

  // ── FULL EDITORIAL STORY (9:16) & FEED (4:5) CARDS ──
  const isStory = fmt.id === 'story';
  const isTyvekFeed = !isStory && effectiveTheme === 'tyvek';
  const padX = isStory ? 74 : 68;
  const cw = W - padX * 2;
  let y = isStory ? 210 : isTyvekFeed ? 104 : 74;

  // 1. Brand Header
  y = drawBrandHeader(ctx, {
    x: padX,
    y,
    w: cw,
    clubName,
    rightText: dateLabel ? `${sportLabel} · ${dateLabel}` : sportLabel,
    palette,
    bandColor: activity.is_race ? palette.bib : routeColors.accent,
    theme: effectiveTheme,
  });

  y += isStory ? 20 : 4;

  // 2. Title & Runner Subline
  if (showTitle) {
    ctx.save();
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleSize = fitFontSize(ctx, titleText, 900, isStory ? 74 : 58, 34, DISPLAY_FONT, cw);
    ctx.fillText(titleText, padX, y);
    y += Math.round(titleSize * 1.02) + 8;
    ctx.restore();
  }

  const subParts = [];
  if (profile?.name) subParts.push(profile.name);
  if (showHandle && handle) subParts.push(handle);
  if (activity.is_race) subParts.push('★ RACE');
  if (subParts.length) {
    ctx.save();
    ctx.fillStyle = palette.ink2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    fitFontSize(ctx, subParts.join('  ·  '), 600, 23, 17, TEXT_FONT, cw);
    ctx.fillText(subParts.join('  ·  '), padX, y);
    ctx.restore();
    y += isStory ? 44 : 34;
  }

  // 3. Featured GPS Route Canvas Box
  const footerY = isStory ? H - 252 : isTyvekFeed ? H - 148 : H - 102;
  const heroBlockH = isStory ? 210 : isTyvekFeed ? 152 : 168;
  const statsBlockH = isStory ? 148 : isTyvekFeed ? 116 : 126;
  const gapAfterRoute = isStory ? 34 : 20;
  const gapAfterHero = isStory ? 26 : 18;
  const reservedBottom = heroBlockH + statsBlockH + gapAfterRoute + gapAfterHero + 26;
  const routeBoxH = Math.max(260, footerY - y - reservedBottom);
  const routeBox = { x: padX, y, w: cw, h: routeBoxH };

  drawRouteStageFrame(ctx, routeBox, effectiveTheme, palette, coordsLabel);

  if (hasRoute) {
    const projected = projectPolylineToBox(geoPts, routeBox, { padding: isStory ? 56 : 42 });
    drawGlowingRoute(ctx, projected, {
      strokeColor: routeColors.stroke,
      glowColor: routeColors.glow,
      lineWidth: isStory ? 11 : 9.5,
      showEndpoints: true,
      startColor: palette.startDot,
      endColor: palette.endDot,
      endpointStroke: palette.endpointStroke,
    });
  } else {
    drawNoGpsArtwork(ctx, routeBox, routeColors, palette, activity, false);
  }

  y += routeBoxH + gapAfterRoute;

  // 4. Hero Distance / Time Lockup
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink2;
  ctx.font = `700 20px ${TEXT_FONT}`;
  ctx.fillText(metrics.isDurationHero ? 'MOVING TIME' : 'DISTANCE', padX, y);

  const heroNum = metrics.heroValue;
  const heroUnit = ` ${metrics.heroUnit}`;
  let bigSz = isStory ? 168 : isTyvekFeed ? 124 : 138;
  let unitSz = Math.round(bigSz * 0.42);
  while (bigSz > 72) {
    ctx.font = `900 ${bigSz}px ${DISPLAY_FONT}`;
    const w1 = ctx.measureText(heroNum).width;
    ctx.font = `800 ${unitSz}px ${DISPLAY_FONT}`;
    const w2 = ctx.measureText(heroUnit).width;
    if (w1 + w2 <= cw) break;
    bigSz -= 6;
    unitSz = Math.max(36, Math.round(bigSz * 0.42));
  }
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${bigSz}px ${DISPLAY_FONT}`;
  ctx.fillText(heroNum, padX, y + 22);
  const wNum = ctx.measureText(heroNum).width;

  ctx.fillStyle = routeColors.stroke;
  ctx.font = `800 ${unitSz}px ${DISPLAY_FONT}`;
  ctx.fillText(heroUnit, padX + wNum + 6, y + 22 + Math.round(bigSz - unitSz * 1.18));
  ctx.restore();

  y += heroBlockH + gapAfterHero;

  // 5. Secondary Metrics Cards
  drawMetricsRow(ctx, {
    x: padX,
    y,
    w: cw,
    items: metrics.secondary.slice(0, 4),
    palette,
    isSticker: false,
    isCardBox: effectiveTheme !== 'photo',
    cardH: statsBlockH,
    maxFont: isStory ? 58 : 48,
  });

  // 6. Footer
  drawFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    palette,
    leftLabel: footerLeft,
  });
}

// ─── "YEAR OF ROUTES" LAYERED GPS ARTWORK & ROUTE GRID ───────

function selectGridRoutes(decodedRoutes, maxTiles) {
  if (decodedRoutes.length <= maxTiles) return decodedRoutes;
  // Prioritize races + evenly sampled chronological routes so full year variety shines
  const picked = new Map();
  const add = (item) => {
    if (picked.size < maxTiles && !picked.has(item.id)) {
      picked.set(item.id, item);
    }
  };
  decodedRoutes.filter((r) => r.activity?.is_race).slice(0, 4).forEach(add);
  const step = decodedRoutes.length / maxTiles;
  for (let i = 0; i < maxTiles; i++) {
    const item = decodedRoutes[Math.min(decodedRoutes.length - 1, Math.floor(i * step))];
    if (item) add(item);
  }
  for (const item of decodedRoutes) {
    if (picked.size >= maxTiles) break;
    add(item);
  }
  return [...picked.values()];
}

function drawLayeredCityMap(ctx, box, homeRoutes, bounds, routeColors, palette, isSticker) {
  if (!homeRoutes.length || !bounds) return;
  const count = homeRoutes.length;

  // Adaptive opacity & stroke width so dense corridors glow brightly without muddying
  const lineWidth = count <= 6 ? 6.5 : count <= 25 ? 4.8 : count <= 80 ? 3.5 : 2.5;
  const mainAlpha = count <= 3 ? 0.92 : count <= 10 ? 0.62 : count <= 35 ? 0.42 : count <= 90 ? 0.28 : 0.2;
  const glowAlpha = count <= 10 ? 0.22 : count <= 40 ? 0.13 : 0.08;

  const projectedList = homeRoutes.map((item) =>
    projectPolylineToBox(item.points, box, { padding: isSticker ? 24 : 38, bounds })
  );

  // Pass 1: Soft ambient corridor aura
  if (routeColors.glow && routeColors.glow !== 'none') {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = routeColors.glow;
    ctx.lineWidth = lineWidth * 2.5;
    ctx.globalAlpha = glowAlpha;
    for (let i = 0; i < projectedList.length; i++) {
      const pts = projectedList[i];
      if (pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Pass 2: Layered translucent GPS lines (repeated streets/trails stack into bright glowing corridors)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = routeColors.stroke;
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = mainAlpha;
  for (let i = 0; i < projectedList.length; i++) {
    const pts = projectedList[i];
    if (pts.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    ctx.stroke();
  }
  ctx.restore();

  // Pass 3: Subtle crisp highlight thread on top of the main stroke when count is small
  if (count <= 5) {
    for (let i = 0; i < projectedList.length; i++) {
      drawGlowingRoute(ctx, projectedList[i], {
        strokeColor: routeColors.stroke,
        glowColor: 'none',
        lineWidth: Math.max(2.5, lineWidth * 0.55),
        showEndpoints: count <= 2,
        startColor: palette.startDot,
        endColor: palette.endDot,
        endpointStroke: palette.endpointStroke,
        alpha: 0.75,
      });
    }
  }
}

function drawRouteGridArt(ctx, box, decodedRoutes, routeColors, palette, units, isSticker, theme) {
  if (!decodedRoutes.length) return;

  const isTall = box.h / Math.max(1, box.w) > 1.15;
  let cols;
  let rows;
  const n = decodedRoutes.length;
  if (n === 1) {
    cols = 1;
    rows = 1;
  } else if (n <= 4) {
    cols = 2;
    rows = 2;
  } else if (n <= 9) {
    cols = 3;
    rows = 3;
  } else if (n <= 16) {
    cols = 4;
    rows = 4;
  } else {
    cols = 4;
    rows = isTall ? 5 : 4;
    if (n >= 20 && !isTall) {
      cols = 5;
      rows = 4;
    }
  }

  const maxTiles = cols * rows;
  const tiles = selectGridRoutes(decodedRoutes, maxTiles);
  const gap = cols >= 4 ? 14 : 18;
  const innerPad = isSticker ? 6 : 18;
  const availW = box.w - innerPad * 2;
  const availH = box.h - innerPad * 2;
  const cellW = (availW - gap * (cols - 1)) / cols;
  const cellH = (availH - gap * (rows - 1)) / rows;
  const showMiniDist = cols <= 3;
  const uShort = distLabel(units).toUpperCase();
  const lw = cols === 1 ? 10 : cols === 2 ? 7 : cols === 3 ? 5.2 : 3.8;

  tiles.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = box.x + innerPad + col * (cellW + gap);
    const cy = box.y + innerPad + row * (cellH + gap);

    if (!isSticker && theme !== 'photo') {
      fillRoundRect(ctx, cx, cy, cellW, cellH, 12, palette.surfaceAlt || palette.surface, palette.border, 1.5);
    }

    const routeCell = {
      x: cx,
      y: cy,
      w: cellW,
      h: showMiniDist ? cellH - 26 : cellH,
    };
    const projected = projectPolylineToBox(item.points, routeCell, { padding: cols >= 4 ? 10 : 16 });
    const isRace = Boolean(item.activity?.is_race);

    drawGlowingRoute(ctx, projected, {
      strokeColor: isRace && theme !== 'dark_ink' ? palette.ochre : routeColors.stroke,
      glowColor: routeColors.glow,
      lineWidth: lw,
      showEndpoints: cols <= 2,
      startColor: palette.startDot,
      endColor: palette.endDot,
      endpointStroke: palette.endpointStroke,
      alpha: 0.96,
      glowAlpha: 0.34,
    });

    if (showMiniDist && item.activity) {
      const miles =
        item.activity.distance_miles != null
          ? Number(item.activity.distance_miles) || 0
          : (Number(item.activity.distance_m) || 0) / 1609.344;
      const distDisp = convertMiles(miles, units);
      if (distDisp > 0.05) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = palette.ink3;
        ctx.font = `700 16px ${TEXT_FONT}`;
        if (isSticker && palette.shadowColor) {
          ctx.shadowColor = palette.shadowColor;
          ctx.shadowBlur = 10;
        }
        ctx.fillText(`${distDisp.toFixed(1)} ${uShort}`, cx + cellW / 2, cy + cellH - 6);
        ctx.restore();
      }
    }
  });
}

export async function renderYearOfRoutesCard(canvas, opts = {}) {
  const {
    activities = [],
    year = 'all',
    sportMeta = null,
    profile = {},
    units = 'imperial',
    clubName = 'SLUUP Run Club',
    format = 'sticker',
    theme = 'light_ink',
    photoImg = null,
    showHandle = true,
    layoutMode = 'map', // 'map' | 'grid'
  } = opts;

  await ensureShareFonts();
  const fmt = ROUTE_FORMATS[format] || ROUTE_FORMATS.sticker;
  const isSticker = fmt.id === 'sticker';
  const effectiveTheme = resolveTheme(theme, fmt.id, photoImg);
  const palette = PALETTES[effectiveTheme] || PALETTES.dark;

  canvas.width = fmt.width;
  canvas.height = fmt.height;
  const ctx = canvas.getContext('2d');
  const W = fmt.width;
  const H = fmt.height;

  const yearStr = String(year || 'all');
  const isAll = yearStr === 'all' || yearStr === '';
  const yearActs = (activities || []).filter((a) => isAll || String(a.date || '').startsWith(yearStr));

  const decodedItems = [];
  for (let i = 0; i < yearActs.length; i++) {
    const a = yearActs[i];
    const raw = a.summary_polyline || a.map?.summary_polyline || '';
    if (!raw) continue;
    const pts = decodePolyline(raw);
    if (pts.length >= 2) {
      decodedItems.push({ id: String(a.id || i), activity: a, points: pts });
    }
  }

  const statSource = decodedItems.length > 0 ? decodedItems.map((d) => d.activity) : yearActs;
  const totalMiles = statSource.reduce(
    (sum, a) => sum + (a.distance_miles != null ? Number(a.distance_miles) || 0 : (Number(a.distance_m) || 0) / 1609.344),
    0
  );
  const totalDistDisp = convertMiles(totalMiles, units);
  const uShort = distLabel(units).toUpperCase();
  const totalElevDisp = Math.round(statSource.reduce((sum, a) => sum + elevOf(a, units), 0));
  const totalMovingSec = statSource.reduce((sum, a) => sum + (Number(a.moving_time) || 0), 0);

  const sportKey = sportMeta?.key || (statSource[0]?.sport || 'run');
  const routeColors = resolveSportRouteColors(effectiveTheme, palette, sportKey, false);

  const clustered = layoutMode === 'map' ? clusterHomeRoutes(decodedItems, 25) : null;
  const cityLabel = profile?.basedIn ? String(profile.basedIn).toUpperCase() : '';
  const coordsLabel = clustered?.center ? formatCoordsLabel(clustered.center) : '';
  const mapCornerCaption =
    layoutMode === 'map' && clustered?.homeRoutes?.length
      ? [
          cityLabel || coordsLabel,
          clustered.awayRoutes.length > 0 ? `+${clustered.awayRoutes.length} AWAY` : '',
        ]
          .filter(Boolean)
          .join('  ·  ')
      : '';

  const headline = isAll ? 'ALL-TIME ROUTES' : `${yearStr} ROUTES`;
  const sportNounUpper = sportMeta?.label ? String(sportMeta.label).toUpperCase() : '';
  const eyebrow = sportNounUpper
    ? `${sportNounUpper}  ·  ${layoutMode === 'grid' ? 'ROUTE COLLECTION' : 'GPS HEATMAP'}`
    : layoutMode === 'grid'
      ? 'ROUTE COLLECTION'
      : 'YEAR OF ROUTES';
  const handle = profile?.handle ? `@${profile.handle}` : '';
  const footerLeft =
    showHandle && handle ? `${handle}  ·  ${clubName || 'SLUUP Run Club'}` : clubName || 'SLUUP Run Club';

  const distStatStr =
    totalDistDisp >= 100
      ? `${num(Math.round(totalDistDisp))} ${uShort}`
      : `${totalDistDisp.toFixed(1)} ${uShort}`;
  const thirdStat =
    totalElevDisp > 0
      ? { label: 'TOTAL CLIMB', value: `${num(totalElevDisp)} ${elevUnitShort(units).toUpperCase()}` }
      : { label: 'MOVING TIME', value: `${Math.max(1, Math.round(totalMovingSec / 3600))} HRS` };

  const summaryCols = [
    { label: 'ROUTES', value: num(decodedItems.length), color: routeColors.stroke },
    { label: 'DISTANCE', value: distStatStr, color: palette.ink },
    { label: thirdStat.label, value: thirdStat.value, color: palette.ink },
  ];

  drawCardBackground(ctx, W, H, effectiveTheme, palette, photoImg, isSticker);

  // ── 100% TRANSPARENT IG STICKER MODE ──
  if (isSticker) {
    const padX = 70;
    const cw = W - padX * 2;
    const cx = W / 2;

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    let cy = 62;
    ctx.fillStyle = routeColors.stroke;
    ctx.font = `700 22px ${TEXT_FONT}`;
    ctx.fillText(`●  ${eyebrow}`, cx, cy);
    cy += 36;

    ctx.fillStyle = palette.ink;
    const hSize = fitFontSize(ctx, headline, 900, 82, 46, DISPLAY_FONT, cw);
    ctx.fillText(headline, cx, cy);
    cy += Math.round(hSize * 0.98) + 8;

    const subText = [
      profile?.name ? String(profile.name) : '',
      showHandle && handle ? handle : '',
      mapCornerCaption,
    ]
      .filter(Boolean)
      .join('  ·  ');
    if (subText) {
      ctx.fillStyle = palette.ink2;
      fitFontSize(ctx, subText, 600, 22, 16, TEXT_FONT, cw);
      ctx.fillText(subText, cx, cy);
      cy += 36;
    }
    ctx.restore();

    const artBox = { x: 76, y: cy + 8, w: W - 152, h: Math.max(380, 774 - (cy + 8)) };

    if (decodedItems.length === 0) {
      drawNoGpsArtwork(ctx, artBox, routeColors, palette, { id: headline }, true);
    } else if (layoutMode === 'grid') {
      drawRouteGridArt(ctx, artBox, decodedItems, routeColors, palette, units, true, effectiveTheme);
    } else {
      drawLayeredCityMap(ctx, artBox, clustered.homeRoutes, clustered.bounds, routeColors, palette, true);
    }

    drawMetricsRow(ctx, {
      x: padX,
      y: 794,
      w: cw,
      items: summaryCols,
      palette,
      isSticker: true,
      isCardBox: false,
      maxFont: 62,
    });

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
    drawFooter(ctx, {
      x: padX + 12,
      y: H - 102,
      w: cw - 24,
      palette,
      leftLabel: footerLeft,
    });
    ctx.restore();
    return;
  }

  // ── FULL EDITORIAL STORY (9:16) & FEED (4:5) CARDS ──
  const isStory = fmt.id === 'story';
  const isTyvekFeed = !isStory && effectiveTheme === 'tyvek';
  const padX = isStory ? 74 : 68;
  const cw = W - padX * 2;
  let y = isStory ? 210 : isTyvekFeed ? 104 : 74;

  y = drawBrandHeader(ctx, {
    x: padX,
    y,
    w: cw,
    clubName,
    rightText: eyebrow,
    palette,
    bandColor: routeColors.accent,
    theme: effectiveTheme,
  });

  y += isStory ? 22 : 4;

  // Headline + runner subline
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink;
  const titleSz = fitFontSize(ctx, headline, 900, isStory ? 96 : 74, 48, DISPLAY_FONT, cw);
  ctx.fillText(headline, padX, y);
  y += Math.round(titleSz * 0.96) + 8;

  const subParts = [];
  if (profile?.name) subParts.push(profile.name);
  if (showHandle && handle) subParts.push(handle);
  if (cityLabel) subParts.push(profile.basedIn);
  if (subParts.length) {
    ctx.fillStyle = palette.ink2;
    fitFontSize(ctx, subParts.join('  ·  '), 600, 24, 17, TEXT_FONT, cw);
    ctx.fillText(subParts.join('  ·  '), padX, y);
    y += isStory ? 44 : 34;
  }
  ctx.restore();

  const footerY = isStory ? H - 252 : isTyvekFeed ? H - 148 : H - 102;
  const statsH = isStory ? 156 : isTyvekFeed ? 120 : 132;
  const gapAfterArt = isStory ? 34 : 22;
  const artBoxH = Math.max(360, footerY - y - statsH - gapAfterArt - 28);
  const artBox = { x: padX, y, w: cw, h: artBoxH };

  drawRouteStageFrame(ctx, artBox, effectiveTheme, palette, mapCornerCaption || coordsLabel);

  if (decodedItems.length === 0) {
    drawNoGpsArtwork(ctx, artBox, routeColors, palette, { id: headline }, false);
  } else if (layoutMode === 'grid') {
    drawRouteGridArt(ctx, artBox, decodedItems, routeColors, palette, units, false, effectiveTheme);
  } else {
    drawLayeredCityMap(ctx, artBox, clustered.homeRoutes, clustered.bounds, routeColors, palette, false);
  }

  y += artBoxH + gapAfterArt;

  drawMetricsRow(ctx, {
    x: padX,
    y,
    w: cw,
    items: summaryCols,
    palette,
    isSticker: false,
    isCardBox: effectiveTheme !== 'photo',
    cardH: statsH,
    maxFont: isStory ? 64 : 52,
  });

  drawFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    palette,
    leftLabel: footerLeft,
  });
}

// ─── SHARE CAPTION BUILDER ───────────────────────────────────

export function buildRouteCaption({
  mode = 'activity',
  activity = null,
  year = 'all',
  count = 0,
  totalDistLabel = '',
  profile = {},
  units = 'imperial',
  clubName = 'SLUUP Run Club',
} = {}) {
  const club = clubName || 'SLUUP Run Club';
  const handle = profile?.handle ? `@${profile.handle}` : '';

  if (mode === 'year') {
    const label = !year || year === 'all' ? 'All-time' : String(year);
    const parts = [`${label} in GPS lines — ${num(count)} ${count === 1 ? 'route' : 'routes'}`];
    if (totalDistLabel) parts[0] += ` and ${totalDistLabel}`;
    parts[0] += ` logged with ${club}.`;
    if (handle) parts.push(handle);
    parts.push('#RunClub #YearOfRoutes #Strava');
    return parts.join('\n');
  }

  if (activity) {
    const metrics = getActivityMetrics(activity, units, profile, true);
    const bits = [];
    if (!metrics.isDurationHero) {
      bits.push(`${metrics.distDisplay} ${metrics.distUnit.toLowerCase()}`);
    }
    if (metrics.primaryMetric) {
      bits.push(metrics.primaryMetric.value.toLowerCase());
    }
    if (metrics.movingSec > 0) {
      bits.push(hms(metrics.movingSec));
    }
    if (metrics.elevVal > 0) {
      bits.push(`${num(metrics.elevVal)} ${elevUnitShort(units)} climb`);
    }
    const line1 = `${activity.name || PRETTY_SPORT(activity.sport_type || 'Activity')} — ${bits.join(' · ')}`;
    const line2 = handle ? `${club} · ${handle}` : club;
    return `${line1}\n${line2}\n#RunClub #Strava`;
  }

  return `${club} GPS route trace\n#RunClub #Strava`;
}
