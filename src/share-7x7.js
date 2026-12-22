import {
  convertMiles,
  distLabel,
  elevUnitShort,
  num,
  safeUrl,
} from './utils.js';

export const SHARE_FORMATS = {
  sticker: { id: 'sticker', label: 'Transparent', sub: 'IG Sticker', width: 1080, height: 1080 },
  story: { id: 'story', label: 'IG Story', sub: '9:16', width: 1080, height: 1920 },
  feed: { id: 'feed', label: 'IG Post', sub: '4:5', width: 1080, height: 1350 },
};

export const STICKER_STYLES = {
  light_ink: { id: 'light_ink', label: 'White Ink' },
  dark_ink: { id: 'dark_ink', label: 'Dark Ink' },
  tyvek: { id: 'tyvek', label: 'Tyvek Bib' },
};

export const SHARE_THEMES = {
  dark: { id: 'dark', label: 'Fog & Moss' },
  tyvek: { id: 'tyvek', label: 'Tyvek Bib' },
  photo: { id: 'photo', label: 'Photo Backdrop' },
};

const DISPLAY_FONT = "'Big Shoulders Display', 'Arial Narrow', 'Roboto Condensed', sans-serif";
const TEXT_FONT = "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif";

const PALETTES = {
  dark: {
    bg: '#0E1814',
    bgGrad: '#162820',
    surface: '#15221D',
    surfaceAlt: '#1B2B25',
    border: '#2A3D36',
    ink: '#E7ECE8',
    ink2: '#A4B3AC',
    ink3: '#74857E',
    accent: '#72B572',
    accentDark: '#2F5A37',
    accentBg: 'rgba(114, 181, 114, 0.16)',
    ochre: '#D9A441',
    ochreBg: 'rgba(217, 164, 65, 0.16)',
    bib: '#E0443E',
    strava: '#FC5200',
    bandBg: '#2F5D3A',
    bandInk: '#FFFFFF',
    isLight: false,
  },
  tyvek: {
    bg: '#F3F5F1',
    bgGrad: '#EAEEE7',
    surface: '#FFFFFF',
    surfaceAlt: '#E7ECE4',
    border: 'rgba(23, 36, 31, 0.14)',
    ink: '#17241F',
    ink2: '#4A5953',
    ink3: '#71817A',
    accent: '#2B6237',
    accentDark: '#1F4928',
    accentBg: 'rgba(43, 98, 55, 0.12)',
    ochre: '#A8741A',
    ochreBg: 'rgba(176, 125, 36, 0.14)',
    bib: '#C93832',
    strava: '#FC5200',
    bandBg: '#2B6237',
    bandInk: '#FFFFFF',
    isLight: true,
  },
  photo: {
    bg: '#0E1814',
    bgGrad: '#12201A',
    surface: 'rgba(14, 24, 20, 0.68)',
    surfaceAlt: 'rgba(22, 36, 30, 0.72)',
    border: 'rgba(231, 236, 232, 0.22)',
    ink: '#F2F6F3',
    ink2: '#C5D2CC',
    ink3: '#95A69E',
    accent: '#7EC97E',
    accentDark: '#2F5A37',
    accentBg: 'rgba(126, 201, 126, 0.24)',
    ochre: '#E5B454',
    ochreBg: 'rgba(229, 180, 84, 0.24)',
    bib: '#EF534D',
    strava: '#FC5200',
    bandBg: '#2F5D3A',
    bandInk: '#FFFFFF',
    isLight: false,
  },
  light_ink: {
    bg: 'transparent',
    surface: 'transparent',
    surfaceAlt: 'transparent',
    border: 'rgba(255, 255, 255, 0.28)',
    ink: '#FFFFFF',
    ink2: 'rgba(255, 255, 255, 0.84)',
    ink3: 'rgba(255, 255, 255, 0.56)',
    accent: '#7CE07C',
    accentDark: '#47A455',
    accentBg: 'rgba(124, 224, 124, 0.2)',
    ochre: '#F3C25A',
    ochreBg: 'rgba(243, 194, 90, 0.2)',
    bib: '#FF665E',
    strava: '#FC5200',
    checkInk: '#0D1914',
    trackBg: 'rgba(255, 255, 255, 0.24)',
    shadowColor: 'rgba(0, 0, 0, 0.56)',
    isLight: false,
  },
  dark_ink: {
    bg: 'transparent',
    surface: 'transparent',
    surfaceAlt: 'transparent',
    border: 'rgba(17, 28, 23, 0.24)',
    ink: '#111C17',
    ink2: 'rgba(17, 28, 23, 0.78)',
    ink3: 'rgba(17, 28, 23, 0.52)',
    accent: '#235B30',
    accentDark: '#174021',
    accentBg: 'rgba(35, 91, 48, 0.14)',
    ochre: '#A56D11',
    ochreBg: 'rgba(165, 109, 17, 0.16)',
    bib: '#C93832',
    strava: '#FC5200',
    checkInk: '#FFFFFF',
    trackBg: 'rgba(17, 28, 23, 0.18)',
    shadowColor: 'rgba(255, 255, 255, 0.45)',
    isLight: true,
  },
};

const imageCache = new Map();
let fontsLoaded = false;

export async function ensureShareFonts() {
  if (fontsLoaded || typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`900 120px ${DISPLAY_FONT}`),
      document.fonts.load(`800 64px ${DISPLAY_FONT}`),
      document.fonts.load(`700 40px ${DISPLAY_FONT}`),
      document.fonts.load(`700 32px ${TEXT_FONT}`),
      document.fonts.load(`600 28px ${TEXT_FONT}`),
      document.fonts.load(`500 26px ${TEXT_FONT}`),
      document.fonts.load(`400 24px ${TEXT_FONT}`),
    ]);
    await document.fonts.ready;
    fontsLoaded = true;
  } catch {
    // Proceed gracefully with fallback fonts if offline
  }
}

const PROXYABLE_AVATAR_HOSTS = new Set([
  'dgalywyr863hv.cloudfront.net',
  'd3nn82uaxijpm6.cloudfront.net',
  'lh3.googleusercontent.com',
]);

function resolveAvatarSrc(url) {
  const clean = safeUrl(url);
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return clean;
    }
    if (parsed.protocol === 'https:' && PROXYABLE_AVATAR_HOSTS.has(parsed.hostname.toLowerCase())) {
      return `/api/avatar-proxy?url=${encodeURIComponent(clean)}`;
    }
  } catch {
    return '';
  }
  return '';
}

export async function loadCanvasImage(src) {
  if (!src) return null;
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, p);
  const loaded = await p;
  if (!loaded) imageCache.delete(src);
  return loaded;
}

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

function truncateText(ctx, text, maxWidth) {
  const s = String(text || '');
  if (ctx.measureText(s).width <= maxWidth) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${s.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${s.slice(0, lo)}…` : '…';
}

function fitFontSize(ctx, text, weight, maxSize, minSize, family, maxWidth) {
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(String(text || '')).width <= maxWidth) return size;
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

function getInitials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';
}

function drawAvatar(ctx, img, name, cx, cy, radius, palette) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (img) {
    drawCoverImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    const g = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    g.addColorStop(0, palette.isLight ? '#2B6237' : '#264631');
    g.addColorStop(1, palette.isLight ? '#17241F' : '#0E1814');
    ctx.fillStyle = g;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = palette.isLight ? '#F3F5F1' : '#72B572';
    ctx.font = `800 ${Math.round(radius * 0.95)}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(name), cx, cy + Math.round(radius * 0.05));
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = palette.isLight ? 'rgba(23,36,31,0.18)' : 'rgba(231,236,232,0.22)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawTyvekPinHoles(ctx, x, y, w, h, holeBg = '#0E1814') {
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
    ctx.fillStyle = 'rgba(23, 36, 31, 0.22)';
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
    [w * 0.92, h * 0.14, 140, 620, 56],
    [w * 0.06, h * 0.86, 120, 540, 52],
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

function drawBackground(ctx, w, h, theme, palette, photoImg, isSticker) {
  ctx.clearRect(0, 0, w, h);

  if (isSticker) {
    if (theme === 'tyvek') {
      // Die-cut floating Tyvek bib card with transparent outer margin
      const m = 44;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      fillRoundRect(ctx, m, m, w - m * 2, h - m * 2, 24, palette.bg);
      ctx.restore();
      drawTyvekPinHoles(ctx, m, m, w - m * 2, h - m * 2, 'rgba(0,0,0,0.28)');
    }
    return;
  }

  if (theme === 'photo' && photoImg) {
    drawCoverImage(ctx, photoImg, 0, 0, w, h);
    // Editorial multi-stop scrim so top header & bottom stats stay ultra-legible
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(10, 18, 14, 0.62)');
    scrim.addColorStop(0.24, 'rgba(10, 18, 14, 0.28)');
    scrim.addColorStop(0.52, 'rgba(10, 18, 14, 0.54)');
    scrim.addColorStop(0.76, 'rgba(10, 18, 14, 0.86)');
    scrim.addColorStop(1, 'rgba(10, 18, 14, 0.95)');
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
    // Subtle outer frame & corner bib holes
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

  // Default Fog & Moss dark theme (also fallback if 'photo' has no photo selected yet)
  const bgGrad = ctx.createLinearGradient(0, 0, w * 0.4, h);
  bgGrad.addColorStop(0, '#12211B');
  bgGrad.addColorStop(0.45, '#0E1814');
  bgGrad.addColorStop(1, '#09110E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft moss radial glow
  const glow = ctx.createRadialGradient(w * 0.85, h * 0.14, 40, w * 0.85, h * 0.14, 580);
  glow.addColorStop(0, 'rgba(114, 181, 114, 0.18)');
  glow.addColorStop(1, 'rgba(114, 181, 114, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawTopographicContours(ctx, w, h, 'rgba(114, 181, 114, 0.055)');

  // Subtle architectural frame
  ctx.save();
  ctx.strokeStyle = 'rgba(114, 181, 114, 0.14)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 32, 32, w - 64, h - 64, 24);
  ctx.stroke();
  ctx.restore();
}

function drawBrandHeader(ctx, { x, y, w, clubName, rightText, palette, bandColor, theme }) {
  if (theme === 'tyvek') {
    // Classic Tyvek colored header band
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
    return y + 92;
  }

  ctx.save();
  // Accent dot + wordmark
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
  ctx.font = `600 23px ${TEXT_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightText, x + w, y + 23);

  // Thin rule underneath
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 54);
  ctx.lineTo(x + w, y + 54);
  ctx.stroke();
  ctx.restore();

  return y + 82;
}

function drawStatusPill(ctx, { x, y, text, color, bg, border }) {
  ctx.save();
  ctx.font = `700 22px ${TEXT_FONT}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 40;
  const ph = 46;
  fillRoundRect(ctx, x, y, pw, ph, 999, bg, border, 2);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 20, y + ph / 2 + 1);
  ctx.restore();
  return { width: pw, height: ph };
}

function drawProgressBar(ctx, x, y, w, h, pct, palette, segments = 7) {
  const clamped = Math.max(0, Math.min(100, pct));
  fillRoundRect(
    ctx,
    x,
    y,
    w,
    h,
    h / 2,
    palette.trackBg || (palette.isLight ? 'rgba(23, 36, 31, 0.11)' : 'rgba(231, 236, 232, 0.12)')
  );
  if (clamped > 0) {
    const fw = Math.max(h, (w * clamped) / 100);
    const g = ctx.createLinearGradient(x, y, x + fw, y);
    g.addColorStop(0, palette.accentDark);
    g.addColorStop(1, palette.accent);
    fillRoundRect(ctx, x, y, fw, h, h / 2, g);
  }
  if (segments > 1 && !palette.trackBg) {
    ctx.save();
    ctx.strokeStyle = palette.isLight ? 'rgba(243,245,241,0.65)' : 'rgba(14,24,20,0.55)';
    ctx.lineWidth = 3;
    for (let i = 1; i < segments; i++) {
      const sx = x + (w * i) / segments;
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, y + h);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawFooter(ctx, { x, y, w, palette, leftLabel, showStrava = true }) {
  ctx.save();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  const ty = y + 34;
  ctx.fillStyle = palette.ink2;
  ctx.font = `600 23px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, leftLabel, w * 0.6), x, ty);

  if (showStrava) {
    ctx.textAlign = 'right';
    ctx.font = `800 22px ${TEXT_FONT}`;
    ctx.fillStyle = palette.strava;
    const stravaW = ctx.measureText('STRAVA').width;
    ctx.fillText('STRAVA', x + w, ty);

    ctx.font = `600 18px ${TEXT_FONT}`;
    ctx.fillStyle = palette.ink3;
    ctx.fillText('POWERED BY ', x + w - stravaW - 4, ty);
  }
  ctx.restore();
}

function siteHostLabel(clubName) {
  if (typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.0\.0\.1)/i.test(window.location.host)) {
    return `${window.location.host}/7x7`;
  }
  return `${clubName || 'SLUUP Run Club'} · /7x7`;
}

function resolveThemeForFormat(theme, formatId, photoImg) {
  if (formatId === 'sticker') {
    if (theme === 'tyvek' || theme === 'dark_ink' || theme === 'light_ink') return theme;
    return 'light_ink';
  }
  if (theme === 'photo' && !photoImg) return 'dark';
  if (theme === 'light_ink') return 'dark';
  if (theme === 'dark_ink') return 'tyvek';
  return PALETTES[theme] ? theme : 'dark';
}

// ─── PERSONAL 7×7 DAILY CHECK-IN CARD ────────────────────────
export async function renderPersonal7x7Card(canvas, opts) {
  const {
    member,
    dates,
    todayIso,
    dailyTargetMiles = 7,
    totalTargetMiles = 49,
    units = 'imperial',
    clubName = 'SLUUP Run Club',
    format = 'sticker',
    theme = 'light_ink',
    photoImg = null,
    showHandle = true,
  } = opts;

  await ensureShareFonts();
  const fmt = SHARE_FORMATS[format] || SHARE_FORMATS.sticker;
  const isSticker = fmt.id === 'sticker';
  const effectiveTheme = resolveThemeForFormat(theme, fmt.id, photoImg);
  const palette = PALETTES[effectiveTheme] || PALETTES.dark;

  canvas.width = fmt.width;
  canvas.height = fmt.height;
  const ctx = canvas.getContext('2d');
  const W = fmt.width;
  const H = fmt.height;

  const isMetric = units === 'metric';
  const uShort = distLabel(units);
  const totalDisp = convertMiles(member.totalMiles || 0, units);
  const targetDisp = convertMiles(totalTargetMiles, units);
  const pct = Math.min(100, Math.round(((member.totalMiles || 0) / totalTargetMiles) * 100));
  const daysCompleted = Number(member.daysCompleted) || 0;
  const bestStreak = Number(member.bestStreak) || 0;
  const elevVal = isMetric
    ? Math.round((Number(member.totalElevationFt) || 0) * 0.3048)
    : Math.round(Number(member.totalElevationFt) || 0);
  const bigDayDisp = convertMiles(member.biggestDayMiles || 0, units);

  const firstIso = dates[0]?.iso || '2026-12-21';
  const lastIso = dates[dates.length - 1]?.iso || '2026-12-27';
  const activeIdx = dates.findIndex((d) => d.iso === todayIso);
  const isBefore = todayIso < firstIso;
  const isAfter = todayIso > lastIso;
  const dayNum = isBefore ? 0 : isAfter ? 7 : activeIdx + 1;
  const todayCell = activeIdx >= 0 ? member.days?.[todayIso] : null;
  const isFinisher = Boolean(member.finished49 || daysCompleted === 7);

  // Compute smart status pill + insight tagline
  let statusText = `7×7 CHALLENGE · ${daysCompleted}/7 DAYS`;
  let statusColor = palette.accent;
  let statusBg = palette.accentBg;
  let statusBorder = palette.accent;

  if (isFinisher) {
    statusText = '★ 49-MILE FINISHER · 7 OF 7 COMPLETE';
    statusColor = palette.ochre;
    statusBg = palette.ochreBg;
    statusBorder = palette.ochre;
  } else if (todayCell?.completed) {
    statusText = `✓ DAY ${dayNum} OF 7 COMPLETE`;
  } else if (todayCell && todayCell.miles > 0) {
    const rem = Math.max(0, dailyTargetMiles - todayCell.miles);
    statusText = `DAY ${dayNum} IN PROGRESS · ${convertMiles(rem, units).toFixed(1)} ${uShort.toUpperCase()} LEFT`;
    statusColor = palette.ochre;
    statusBg = palette.ochreBg;
    statusBorder = palette.ochre;
  } else if (isBefore) {
    statusText = 'DEC 21–27 · LOCKED IN FOR 7×7';
    statusColor = palette.ochre;
    statusBg = palette.ochreBg;
    statusBorder = palette.ochre;
  } else if (dayNum > 0) {
    statusText = `DAY ${dayNum} OF 7 · ${daysCompleted}/7 DAYS HIT`;
  }

  let insightLine = '';
  if (isFinisher) {
    insightLine = `All 7 days finished — ${totalDisp.toFixed(1)} ${uShort} logged across the week.`;
  } else if (todayCell?.completed) {
    const actName = todayCell.activities?.[0]?.name;
    const todayDisp = convertMiles(todayCell.miles, units).toFixed(1);
    insightLine = actName
      ? `Today: ${todayDisp} ${uShort} (${actName})`
      : `Today's ${todayDisp} ${uShort} is in the books.`;
  } else if (bestStreak >= 2) {
    const remTotal = Math.max(0, totalTargetMiles - (member.totalMiles || 0));
    insightLine = `${bestStreak}-day streak active · ${convertMiles(remTotal, units).toFixed(1)} ${uShort} to 49 ${uShort === 'km' ? 'mi equiv' : 'mi'}.`;
  } else if (isBefore) {
    insightLine = `${isMetric ? '11.3 km (7 mi)' : '7 miles'} a day for 7 straight days. Runs & walks count.`;
  } else {
    const remTotal = Math.max(0, totalTargetMiles - (member.totalMiles || 0));
    insightLine = `${convertMiles(remTotal, units).toFixed(1)} ${uShort} remaining toward the ${Math.round(targetDisp)} ${uShort} goal.`;
  }

  const avatarSrc = resolveAvatarSrc(member.avatarUrl);
  const avatarImg = avatarSrc ? await loadCanvasImage(avatarSrc) : null;

  drawBackground(ctx, W, H, effectiveTheme, palette, photoImg, isSticker);

  // ── PURE STRAVA-STYLE TRANSPARENT OVERLAY (White Ink / Dark Ink, zero boxes) ──
  if (isSticker && effectiveTheme !== 'tyvek') {
    const padX = 72;
    const cw = W - padX * 2;
    const cx = W / 2;

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.56)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 1. Minimal eyebrow
    let cy = 88;
    ctx.fillStyle = palette.accent;
    ctx.font = `700 24px ${TEXT_FONT}`;
    ctx.fillText(`●  ${String(clubName || 'SLUUP RUN CLUB').toUpperCase()}  ·  7×7 CHALLENGE`, cx, cy);
    cy += 42;

    // 2. Runner name & status
    const runnerTitle = String(member.name || member.handle).toUpperCase();
    ctx.fillStyle = palette.ink;
    fitFontSize(ctx, runnerTitle, 900, 62, 38, DISPLAY_FONT, cw);
    ctx.fillText(runnerTitle, cx, cy);
    cy += 68;

    const subLine = showHandle ? `@${member.handle}  ·  ${statusText}` : statusText;
    ctx.fillStyle = palette.ink2;
    fitFontSize(ctx, subLine, 600, 24, 18, TEXT_FONT, cw);
    ctx.fillText(subLine, cx, cy);
    cy += 58;

    // 3. Giant centered Strava-style Distance Lockup
    ctx.fillStyle = palette.ink2;
    ctx.font = `700 22px ${TEXT_FONT}`;
    ctx.fillText('7×7 DISTANCE', cx, cy);
    cy += 28;

    const bigNum = totalDisp.toFixed(1);
    const goalSuffix = ` / ${Math.round(targetDisp)} ${uShort.toUpperCase()}`;
    ctx.font = `900 218px ${DISPLAY_FONT}`;
    const bigW = ctx.measureText(bigNum).width;
    ctx.font = `800 68px ${DISPLAY_FONT}`;
    const sufW = ctx.measureText(goalSuffix).width;
    const lockupStartX = cx - (bigW + sufW) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.ink;
    ctx.font = `900 218px ${DISPLAY_FONT}`;
    ctx.fillText(bigNum, lockupStartX, cy - 12);

    ctx.fillStyle = palette.accent;
    ctx.font = `800 68px ${DISPLAY_FONT}`;
    ctx.fillText(goalSuffix, lockupStartX + bigW, cy + 104);
    cy += 206;

    // 4. Sleek hairline progress bar (no heavy box)
    drawProgressBar(ctx, padX + 40, cy, cw - 80, 12, pct, palette, 7);
    cy += 52;

    // 5. Box-free 7-day circle check-in strip
    const colW = cw / 7;
    dates.forEach((d, idx) => {
      const colCx = padX + colW * idx + colW / 2;
      const cell = member.days?.[d.iso] || { miles: 0, completed: false };
      const isToday = d.iso === todayIso;
      const isFuture = d.iso > todayIso;
      const miles = Number(cell.miles) || 0;
      const fillPct = Math.min(100, Math.round((miles / dailyTargetMiles) * 100));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isToday ? palette.accent : palette.ink2;
      ctx.font = `700 20px ${TEXT_FONT}`;
      ctx.fillText(d.dow.toUpperCase(), colCx, cy);

      const ringY = cy + 62;
      const ringR = 26;
      if (cell.completed) {
        ctx.beginPath();
        ctx.arc(colCx, ringY, ringR, 0, Math.PI * 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();

        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = palette.checkInk || '#0D1914';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(colCx - 11, ringY + 1);
        ctx.lineTo(colCx - 3, ringY + 9);
        ctx.lineTo(colCx + 12, ringY - 8);
        ctx.stroke();
        ctx.restore();
      } else if (miles > 0) {
        ctx.beginPath();
        ctx.arc(colCx, ringY, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = palette.trackBg;
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(colCx, ringY, ringR, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * fillPct) / 100);
        ctx.strokeStyle = palette.ochre;
        ctx.lineWidth = 5.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(colCx, ringY, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = isToday ? palette.accent : palette.border;
        ctx.lineWidth = isToday ? 4 : 3;
        ctx.stroke();
      }

      ctx.textBaseline = 'top';
      if (miles > 0) {
        ctx.fillStyle = cell.completed ? palette.ink : palette.ochre;
        ctx.font = `800 24px ${TEXT_FONT}`;
        ctx.fillText(convertMiles(miles, units).toFixed(1), colCx, ringY + 38);
      } else {
        ctx.fillStyle = palette.ink3;
        ctx.font = `600 18px ${TEXT_FONT}`;
        ctx.fillText(isToday ? 'TODAY' : isFuture ? '·' : '—', colCx, ringY + 41);
      }
    });
    cy += 156;

    // 6. Floating 3-Column Metrics separated only by hairlines (zero boxes)
    const thirdStat =
      elevVal > 0
        ? { lbl: 'ELEVATION', val: `${num(elevVal)} ${elevUnitShort(units).toUpperCase()}` }
        : { lbl: 'BIGGEST DAY', val: `${bigDayDisp.toFixed(1)} ${uShort.toUpperCase()}` };
    const cols = [
      { lbl: 'DAYS HIT', val: `${daysCompleted} / 7`, color: isFinisher ? palette.ochre : palette.accent },
      { lbl: 'STREAK', val: `${bestStreak} ${bestStreak === 1 ? 'DAY' : 'DAYS'}`, color: palette.ink },
      { lbl: thirdStat.lbl, val: thirdStat.val, color: palette.ink },
    ];
    const colSpan = cw / 3;
    cols.forEach((c, i) => {
      const mCx = padX + colSpan * i + colSpan / 2;
      if (i > 0) {
        ctx.save();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padX + colSpan * i, cy + 8);
        ctx.lineTo(padX + colSpan * i, cy + 92);
        ctx.stroke();
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.ink2;
      ctx.font = `700 19px ${TEXT_FONT}`;
      ctx.fillText(c.lbl, mCx, cy);

      ctx.fillStyle = c.color;
      fitFontSize(ctx, c.val, 900, 62, 34, DISPLAY_FONT, colSpan - 26);
      ctx.fillText(c.val, mCx, cy + 28);
    });

    // 7. Minimal floating footer
    drawFooter(ctx, {
      x: padX + 20,
      y: H - 118,
      w: cw - 40,
      palette,
      leftLabel: showHandle ? `${siteHostLabel(clubName)}  ·  @${member.handle}` : siteHostLabel(clubName),
      showStrava: true,
    });
    ctx.restore();
    return;
  }

  // ── TYVEK DIE-CUT STICKER (1080×1080 floating bib on transparent edges) ──
  if (isSticker) {
    const padX = 92;
    const cw = W - padX * 2;

    ctx.save();
    let cy = 112;
    cy = drawBrandHeader(ctx, {
      x: padX,
      y: cy,
      w: cw,
      clubName,
      rightText: '7×7 CHALLENGE',
      palette,
      bandColor: isFinisher ? palette.ochre : palette.bandBg,
      theme: effectiveTheme,
    });

    // Runner name + status
    ctx.fillStyle = palette.ink;
    ctx.font = `900 72px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, String(member.name || member.handle).toUpperCase(), cw), padX, cy);
    cy += 78;

    if (showHandle) {
      ctx.fillStyle = palette.ink2;
      ctx.font = `600 26px ${TEXT_FONT}`;
      ctx.fillText(`@${member.handle} · ${statusText}`, padX, cy);
      cy += 52;
    } else {
      ctx.fillStyle = statusColor;
      ctx.font = `700 24px ${TEXT_FONT}`;
      ctx.fillText(statusText, padX, cy);
      cy += 48;
    }

    // Giant distance number
    ctx.fillStyle = palette.ink;
    ctx.font = `900 198px ${DISPLAY_FONT}`;
    const bigNum = totalDisp.toFixed(1);
    ctx.fillText(bigNum, padX, cy - 10);
    const numW = ctx.measureText(bigNum).width;

    ctx.fillStyle = palette.accent;
    ctx.font = `800 64px ${DISPLAY_FONT}`;
    ctx.fillText(`/ ${Math.round(targetDisp)} ${uShort.toUpperCase()}`, padX + numW + 18, cy + 86);
    cy += 190;

    // Progress bar
    drawProgressBar(ctx, padX, cy, cw, 20, pct, palette, 7);
    cy += 42;

    // 7-Day compact pill strip
    const gap = 14;
    const pillW = Math.floor((cw - gap * 6) / 7);
    const pillH = 146;
    drawSevenDayPills(ctx, {
      x: padX,
      y: cy,
      pillW,
      pillH,
      gap,
      dates,
      member,
      todayIso,
      dailyTargetMiles,
      units,
      palette,
      isTransparentSticker: false,
    });
    cy += pillH + 28;

    // Bottom stat line — auto-fit so elevation/streak never truncates
    ctx.fillStyle = palette.ink;
    const statSummary = `${daysCompleted}/7 DAYS HIT  ·  ${bestStreak}D STREAK  ·  ${
      elevVal > 0 ? `${num(elevVal)} ${elevUnitShort(units).toUpperCase()} CLIMB` : `${bigDayDisp.toFixed(1)} ${uShort.toUpperCase()} BEST DAY`
    }`;
    fitFontSize(ctx, statSummary, 800, 40, 22, DISPLAY_FONT, cw);
    ctx.fillText(statSummary, padX, cy);

    drawFooter(ctx, {
      x: padX,
      y: H - 160,
      w: cw,
      palette,
      leftLabel: siteHostLabel(clubName),
      showStrava: true,
    });
    ctx.restore();
    return;
  }

  // ── STORY (9:16) & FEED (4:5) FULL EDITORIAL CARDS ──
  const isStory = fmt.id === 'story';
  const isTyvekFeed = !isStory && effectiveTheme === 'tyvek';
  const padX = isStory ? 74 : 68;
  const cw = W - padX * 2;
  // Story reserves generous top (215px) & bottom (240px) Instagram UI safe zones;
  // Tyvek Feed clears top & bottom corner pin-holes (at y=72 and y=H-72).
  let y = isStory ? 215 : isTyvekFeed ? 104 : 74;

  // 1. Brand Header
  y = drawBrandHeader(ctx, {
    x: padX,
    y,
    w: cw,
    clubName,
    rightText: '7×7 CHALLENGE · DEC 21–27',
    palette,
    bandColor: isFinisher ? palette.ochre : palette.bandBg,
    theme: effectiveTheme,
  });

  // In photo mode on Story, push the main card block slightly lower so the photo breathes in the upper third
  if (effectiveTheme === 'photo' && photoImg && isStory) {
    y += 145;
  } else if (isStory) {
    y += 28;
  } else {
    y += isTyvekFeed ? 2 : 8;
  }

  // 2. Runner Identity Row
  const avatarR = isStory ? 52 : isTyvekFeed ? 40 : 44;
  drawAvatar(ctx, avatarImg, member.name || member.handle, padX + avatarR, y + avatarR, avatarR, palette);

  const textX = padX + avatarR * 2 + 28;
  const maxNameW = cw - (avatarR * 2 + 28);
  ctx.save();
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${isStory ? 66 : 54}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, String(member.name || member.handle).toUpperCase(), maxNameW), textX, y + 2);

  const subParts = [];
  if (showHandle) subParts.push(`@${member.handle}`);
  if (member.basedIn) subParts.push(member.basedIn);
  if (member.stravaConnected) subParts.push('Strava Synced');
  ctx.fillStyle = palette.ink2;
  ctx.font = `500 24px ${TEXT_FONT}`;
  ctx.fillText(truncateText(ctx, subParts.join('  ·  ') || '7×7 Runner', maxNameW), textX, y + (isStory ? 70 : 56));
  ctx.restore();

  y += avatarR * 2 + (isStory ? 44 : isTyvekFeed ? 20 : 28);

  // 3. Status Pill
  drawStatusPill(ctx, {
    x: padX,
    y,
    text: statusText,
    color: statusColor,
    bg: statusBg,
    border: statusBorder,
  });
  y += isStory ? 76 : isTyvekFeed ? 58 : 64;

  // 4. Hero Progress Card
  const heroCardH = isStory ? 355 : isTyvekFeed ? 268 : 292;
  fillRoundRect(ctx, padX, y, cw, heroCardH, 22, palette.surface, palette.border, 2);

  const hx = padX + 40;
  const hw = cw - 80;
  let hy = y + (isStory ? 34 : 22);

  // Small label + % right
  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `600 22px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('TOTAL 7×7 DISTANCE', hx, hy);

  ctx.fillStyle = isFinisher ? palette.ochre : palette.accent;
  ctx.font = `900 40px ${DISPLAY_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, hx + hw, hy - 8);
  ctx.restore();

  hy += isStory ? 38 : 28;

  // Giant mileage readout
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const bigSize = isStory ? 186 : isTyvekFeed ? 142 : 154;
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${bigSize}px ${DISPLAY_FONT}`;
  const numStr = totalDisp.toFixed(1);
  ctx.fillText(numStr, hx, hy - 8);
  const numW = ctx.measureText(numStr).width;

  ctx.fillStyle = palette.ink2;
  ctx.font = `800 ${isStory ? 66 : 50}px ${DISPLAY_FONT}`;
  ctx.fillText(`/ ${Math.round(targetDisp)} ${uShort.toUpperCase()}`, hx + numW + 18, hy + (isStory ? 84 : 62));
  ctx.restore();

  hy += isStory ? 186 : isTyvekFeed ? 136 : 148;

  // 7-segment progress bar
  drawProgressBar(ctx, hx, hy, hw, 22, pct, palette, 7);
  hy += isStory ? 42 : 30;

  // Insight tagline
  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `500 24px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, insightLine, hw), hx, hy);
  ctx.restore();

  y += heroCardH + (isStory ? 34 : isTyvekFeed ? 20 : 24);

  // 5. 7-Day Check-In Pill Grid
  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `700 21px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('DAILY CHECK-INS · 7 MI / DAY GOAL', padX, y);
  ctx.restore();
  y += 34;

  const pillGap = 14;
  const pillW = Math.floor((cw - pillGap * 6) / 7);
  const pillH = isStory ? 204 : isTyvekFeed ? 162 : 172;
  drawSevenDayPills(ctx, {
    x: padX,
    y,
    pillW,
    pillH,
    gap: pillGap,
    dates,
    member,
    todayIso,
    dailyTargetMiles,
    units,
    palette,
  });
  y += pillH + (isStory ? 34 : isTyvekFeed ? 20 : 24);

  // 6. 3-Column Metrics Strip
  const statH = isStory ? 156 : isTyvekFeed ? 126 : 136;
  const statGap = 18;
  const statW = Math.floor((cw - statGap * 2) / 3);
  const thirdStat =
    elevVal > 0
      ? { label: 'ELEVATION GAIN', value: `${num(elevVal)} ${elevUnitShort(units).toUpperCase()}` }
      : { label: 'BIGGEST DAY', value: `${bigDayDisp.toFixed(1)} ${uShort.toUpperCase()}` };
  const stats = [
    { label: '7-MI DAYS HIT', value: `${daysCompleted} / 7`, highlight: isFinisher ? palette.ochre : palette.accent },
    { label: 'BEST STREAK', value: `${bestStreak} ${bestStreak === 1 ? 'DAY' : 'DAYS'}`, highlight: palette.ink },
    { label: thirdStat.label, value: thirdStat.value, highlight: palette.ink },
  ];

  stats.forEach((st, i) => {
    const sx = padX + i * (statW + statGap);
    fillRoundRect(ctx, sx, y, statW, statH, 18, palette.surface, palette.border, 2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.ink2;
    ctx.font = `600 18px ${TEXT_FONT}`;
    ctx.fillText(st.label, sx + 22, y + (isStory ? 22 : 18));

    ctx.fillStyle = st.highlight;
    const fitted = fitFontSize(ctx, st.value, 900, isStory ? 66 : 54, 32, DISPLAY_FONT, statW - 44);
    const valTop = y + (isStory ? 58 : 48) + Math.round(((isStory ? 66 : 54) - fitted) * 0.35);
    ctx.fillText(st.value, sx + 22, valTop);
    ctx.restore();
  });

  // 7. Footer (inside safe zone & clear of Tyvek corner pin-holes)
  const footerY = isStory ? H - 255 : isTyvekFeed ? H - 150 : H - 102;
  drawFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    palette,
    leftLabel: showHandle ? `${siteHostLabel(clubName)}  ·  @${member.handle}` : siteHostLabel(clubName),
    showStrava: true,
  });
}

function drawSevenDayPills(ctx, opts) {
  const {
    x,
    y,
    pillW,
    pillH,
    gap,
    dates,
    member,
    todayIso,
    dailyTargetMiles,
    units,
    palette,
    isTransparentSticker = false,
  } = opts;

  const isCompact = pillH < 170;

  dates.forEach((d, idx) => {
    const px = x + idx * (pillW + gap);
    const cell = member.days?.[d.iso] || { miles: 0, completed: false };
    const isToday = d.iso === todayIso;
    const isFuture = d.iso > todayIso;
    const miles = Number(cell.miles) || 0;
    const distDisp = convertMiles(miles, units);
    const fillPct = Math.min(100, Math.round((miles / dailyTargetMiles) * 100));

    let bg = isTransparentSticker ? 'rgba(14, 24, 20, 0.72)' : palette.surface;
    let border = palette.border;
    let lw = 2;

    if (cell.completed) {
      bg = isTransparentSticker ? 'rgba(47, 90, 55, 0.85)' : palette.accentBg;
      border = palette.accent;
      lw = isToday ? 4 : 2.5;
    } else if (miles > 0) {
      bg = isTransparentSticker ? 'rgba(130, 92, 24, 0.75)' : palette.ochreBg;
      border = palette.ochre;
      lw = isToday ? 4 : 2.5;
    } else if (isToday) {
      border = palette.accent;
      lw = 3.5;
    }

    fillRoundRect(ctx, px, y, pillW, pillH, 16, bg, border, lw);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const cx = px + pillW / 2;

    // Day of week
    ctx.fillStyle = isToday ? palette.accent : palette.ink2;
    ctx.font = `700 ${isCompact ? 16 : 18}px ${TEXT_FONT}`;
    ctx.fillText(d.dow.toUpperCase(), cx, y + (isCompact ? 12 : 16));

    // Day number
    ctx.fillStyle = palette.ink;
    ctx.font = `900 ${isCompact ? 28 : 34}px ${DISPLAY_FONT}`;
    ctx.fillText(d.day, cx, y + (isCompact ? 32 : 38));

    // Status icon circle
    const iconY = y + Math.round(pillH * (isCompact ? 0.60 : 0.58));
    const iconR = isCompact ? 15 : 19;
    if (cell.completed) {
      ctx.beginPath();
      ctx.arc(cx, iconY, iconR, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.strokeStyle = palette.isLight ? '#FFFFFF' : '#0E1814';
      ctx.lineWidth = isCompact ? 3.5 : 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const s = iconR / 19;
      ctx.beginPath();
      ctx.moveTo(cx - 8 * s, iconY + 1 * s);
      ctx.lineTo(cx - 2 * s, iconY + 7 * s);
      ctx.lineTo(cx + 9 * s, iconY - 6 * s);
      ctx.stroke();
    } else if (miles > 0) {
      // Mini progress ring
      ctx.beginPath();
      ctx.arc(cx, iconY, iconR - 1, 0, Math.PI * 2);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = isCompact ? 3.5 : 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, iconY, iconR - 1, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * fillPct) / 100);
      ctx.strokeStyle = palette.ochre;
      ctx.lineWidth = isCompact ? 4 : 4.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.ink3;
      ctx.font = `700 ${isCompact ? 24 : 28}px ${TEXT_FONT}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(isFuture ? '·' : '—', cx, iconY);
    }

    // Distance label at bottom of pill
    ctx.textBaseline = 'bottom';
    if (miles > 0) {
      ctx.fillStyle = cell.completed ? palette.accent : palette.ochre;
      ctx.font = `800 ${isCompact ? 21 : 24}px ${TEXT_FONT}`;
      ctx.fillText(distDisp.toFixed(1), cx, y + pillH - (isCompact ? 10 : 14));
    } else {
      ctx.fillStyle = palette.ink3;
      ctx.font = `600 ${isCompact ? 15 : 17}px ${TEXT_FONT}`;
      ctx.fillText(isToday ? 'TODAY' : isFuture ? '' : '0.0', cx, y + pillH - (isCompact ? 12 : 16));
    }
    ctx.restore();
  });
}

// ─── 7×7 CREW SNAPSHOT CARD ──────────────────────────────────
export async function renderCrew7x7Card(canvas, opts) {
  const {
    members = [],
    dates,
    todayIso,
    totalTargetMiles = 49,
    units = 'imperial',
    clubName = 'SLUUP Run Club',
    format = 'sticker',
    theme = 'light_ink',
    photoImg = null,
  } = opts;

  await ensureShareFonts();
  const fmt = SHARE_FORMATS[format] || SHARE_FORMATS.sticker;
  const isSticker = fmt.id === 'sticker';
  const effectiveTheme = resolveThemeForFormat(theme, fmt.id, photoImg);
  const palette = PALETTES[effectiveTheme] || PALETTES.dark;

  canvas.width = fmt.width;
  canvas.height = fmt.height;
  const ctx = canvas.getContext('2d');
  const W = fmt.width;
  const H = fmt.height;

  const isMetric = units === 'metric';
  const uShort = distLabel(units);
  const participantCount = members.length;
  const groupMilesRaw = members.reduce((s, m) => s + (Number(m.totalMiles) || 0), 0);
  const groupGoalRaw = Math.max(totalTargetMiles, participantCount * totalTargetMiles);
  const groupPct = participantCount > 0 ? Math.min(100, Math.round((groupMilesRaw / groupGoalRaw) * 100)) : 0;

  const firstIso = dates[0]?.iso || '2026-12-21';
  const lastIso = dates[dates.length - 1]?.iso || '2026-12-27';
  const activeIdx = dates.findIndex((d) => d.iso === todayIso);
  const isBefore = todayIso < firstIso;
  const isAfter = todayIso > lastIso;
  const isLive = !isBefore && !isAfter;
  const daysElapsed = isBefore ? 0 : isAfter ? 7 : activeIdx + 1;

  const totalCheckins = members.reduce((s, m) => s + (Number(m.daysCompleted) || 0), 0);
  const totalPossible = Math.max(1, participantCount * 7);
  const todayDoneCount = isLive ? members.filter((m) => m.days?.[todayIso]?.completed).length : 0;
  const onTrackCount = members.filter((m) => {
    if (isBefore) return true;
    const needed = isAfter ? 7 : Math.max(1, daysElapsed - 1);
    return (m.daysCompleted || 0) >= needed;
  }).length;
  const finished49Count = members.filter((m) => m.finished49 || (m.daysCompleted || 0) === 7).length;

  const daySummaries = dates.map((d) => {
    let completed = 0;
    let miles = 0;
    for (const m of members) {
      const c = m.days?.[d.iso];
      if (!c) continue;
      miles += Number(c.miles) || 0;
      if (c.completed) completed += 1;
    }
    return { ...d, completed, miles };
  });

  const sortedBoard = [...members].sort(
    (a, b) => (b.daysCompleted || 0) - (a.daysCompleted || 0) || (b.totalMiles || 0) - (a.totalMiles || 0)
  );
  // Show everyone participating who has logged > 0 distance (exclude runners at 0)
  const activeRunners = sortedBoard.filter((m) => (Number(m.totalMiles) || 0) > 0);

  // Preload avatars for all active runners in parallel
  const activeAvatars = await Promise.all(
    activeRunners.map((m) => {
      const src = resolveAvatarSrc(m.avatarUrl);
      return src ? loadCanvasImage(src) : Promise.resolve(null);
    })
  );

  const distLeader = activeRunners.length
    ? [...activeRunners].sort((a, b) => (b.totalMiles || 0) - (a.totalMiles || 0))[0]
    : null;
  const bigDayLeader = activeRunners.length
    ? [...activeRunners].sort((a, b) => (b.biggestDayMiles || 0) - (a.biggestDayMiles || 0))[0]
    : null;
  const elevLeader = activeRunners.length
    ? [...activeRunners].sort((a, b) => (b.totalElevationFt || 0) - (a.totalElevationFt || 0))[0]
    : null;

  const statusText = isBefore
    ? 'DEC 21–27 · STARTING SOON'
    : isLive
      ? `● LIVE · DAY ${activeIdx + 1} OF 7 (${dates[activeIdx].dow.toUpperCase()} DEC ${dates[activeIdx].day})`
      : '✓ CHALLENGE COMPLETE · DEC 21–27';

  drawBackground(ctx, W, H, effectiveTheme, palette, photoImg, isSticker);

  // ── PURE STRAVA-STYLE TRANSPARENT CREW OVERLAY (White Ink / Dark Ink, zero boxes) ──
  if (isSticker && effectiveTheme !== 'tyvek') {
    const padX = 68;
    const cw = W - padX * 2;
    const cx = W / 2;
    const manyRunners = activeRunners.length >= 6;

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.56)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 1. Minimal eyebrow
    let cy = manyRunners ? 56 : 72;
    ctx.fillStyle = palette.accent;
    ctx.font = `700 22px ${TEXT_FONT}`;
    ctx.fillText(`●  ${String(clubName || 'SLUUP RUN CLUB').toUpperCase()}  ·  7×7 CREW`, cx, cy);
    cy += 32;

    ctx.fillStyle = palette.ink2;
    ctx.font = `600 21px ${TEXT_FONT}`;
    ctx.fillText(statusText, cx, cy);
    cy += manyRunners ? 36 : 46;

    // 2. Giant centered Crew Total
    const gmSize = manyRunners ? 150 : 178;
    const sufSize = manyRunners ? 50 : 56;
    const gmStr = num(convertMiles(groupMilesRaw, units), 1);
    const goalSuffix = ` / ${num(Math.round(convertMiles(groupGoalRaw, units)))} ${uShort.toUpperCase()}`;
    ctx.font = `900 ${gmSize}px ${DISPLAY_FONT}`;
    const gmW = ctx.measureText(gmStr).width;
    ctx.font = `800 ${sufSize}px ${DISPLAY_FONT}`;
    const sufW = ctx.measureText(goalSuffix).width;
    const startX = cx - (gmW + sufW) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.ink;
    ctx.font = `900 ${gmSize}px ${DISPLAY_FONT}`;
    ctx.fillText(gmStr, startX, cy - 10);

    ctx.fillStyle = palette.accent;
    ctx.font = `800 ${sufSize}px ${DISPLAY_FONT}`;
    ctx.fillText(goalSuffix, startX + gmW, cy + (manyRunners ? 70 : 84));
    cy += manyRunners ? 142 : 168;

    // 3. Sleek hairline progress bar
    drawProgressBar(ctx, padX + 36, cy, cw - 72, 11, groupPct, palette, 7);
    cy += 28;

    // 4. Centered KPI summary line
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.ink2;
    const crewSubLine = `${participantCount} RUNNERS   ·   ${isLive ? `${todayDoneCount}/${participantCount} DONE TODAY` : `${totalCheckins}/${totalPossible} DAYS HIT`}   ·   ${groupPct}%`;
    fitFontSize(ctx, crewSubLine, 700, 22, 17, TEXT_FONT, cw);
    ctx.fillText(crewSubLine, cx, cy);
    cy += manyRunners ? 38 : 46;

    // 5. All active (>0) runners — adaptive 1-col or 2-col layout
    const footerY = H - 108;
    const availH = Math.max(120, footerY - cy - 16);
    drawAdaptiveCrewList(ctx, {
      runners: activeRunners,
      avatars: activeAvatars,
      x: padX,
      y: cy,
      w: cw,
      availH,
      dates,
      units,
      uShort,
      palette,
      framed: false,
      maxSingleCol: 8,
      maxRowH: 82,
      emptyText: participantCount > 0 ? 'No miles logged yet — first run shows up here!' : 'Waiting for the first 7×7 runners to join!',
    });

    drawFooter(ctx, {
      x: padX + 20,
      y: footerY,
      w: cw - 40,
      palette,
      leftLabel: `Track live · ${siteHostLabel(clubName)}`,
      showStrava: true,
    });
    ctx.restore();
    return;
  }

  // ── TYVEK DIE-CUT CREW STICKER ──
  if (isSticker) {
    const padX = 92;
    const cw = W - padX * 2;
    const manyRunners = activeRunners.length >= 5;

    ctx.save();
    let cy = 112;
    cy = drawBrandHeader(ctx, {
      x: padX,
      y: cy,
      w: cw,
      clubName,
      rightText: '7×7 CREW',
      palette,
      bandColor: palette.bandBg,
      theme: effectiveTheme,
    });

    const gmSize = manyRunners ? 138 : 168;
    ctx.fillStyle = palette.ink;
    ctx.font = `900 ${gmSize}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const gmStr = num(convertMiles(groupMilesRaw, units), 1);
    ctx.fillText(gmStr, padX, cy - 10);
    const gmW = ctx.measureText(gmStr).width;

    ctx.fillStyle = palette.accent;
    ctx.font = `800 ${manyRunners ? 46 : 54}px ${DISPLAY_FONT}`;
    ctx.fillText(
      `/ ${num(Math.round(convertMiles(groupGoalRaw, units)))} ${uShort.toUpperCase()}`,
      padX + gmW + 14,
      cy + (manyRunners ? 60 : 76)
    );
    cy += manyRunners ? 132 : 162;

    drawProgressBar(ctx, padX, cy, cw, 18, groupPct, palette, 7);
    cy += 32;

    ctx.fillStyle = palette.ink2;
    const crewSubLine = `${participantCount} RUNNERS  ·  ${isLive ? `${todayDoneCount}/${participantCount} DONE TODAY` : `${totalCheckins}/${totalPossible} DAYS HIT`}  ·  ${groupPct}%`;
    fitFontSize(ctx, crewSubLine, 700, 23, 17, TEXT_FONT, cw);
    ctx.fillText(crewSubLine, padX, cy);
    cy += manyRunners ? 36 : 44;

    const footerY = H - 160;
    const availH = Math.max(120, footerY - cy - 16);
    drawAdaptiveCrewList(ctx, {
      runners: activeRunners,
      avatars: activeAvatars,
      x: padX,
      y: cy,
      w: cw,
      availH,
      dates,
      units,
      uShort,
      palette,
      framed: true,
      maxSingleCol: 6,
      maxRowH: 80,
      emptyText: participantCount > 0 ? 'No miles logged yet — first run shows up here!' : 'Waiting for the first 7×7 runners to join!',
    });

    drawFooter(ctx, {
      x: padX,
      y: footerY,
      w: cw,
      palette,
      leftLabel: siteHostLabel(clubName),
      showStrava: true,
    });
    ctx.restore();
    return;
  }

  // ── STORY (9:16) & FEED (4:5) ──
  const isStory = fmt.id === 'story';
  const isTyvekFeed = !isStory && effectiveTheme === 'tyvek';
  const padX = isStory ? 74 : 68;
  const cw = W - padX * 2;
  let y = isStory ? 215 : isTyvekFeed ? 104 : 70;

  // 1. Brand Header
  y = drawBrandHeader(ctx, {
    x: padX,
    y,
    w: cw,
    clubName,
    rightText: 'THE 7×7 CHALLENGE',
    palette,
    bandColor: palette.bandBg,
    theme: effectiveTheme,
  });

  if (effectiveTheme === 'photo' && photoImg && isStory) {
    y += 45;
  } else if (isStory) {
    y += 18;
  } else {
    y += isTyvekFeed ? 0 : 6;
  }

  // 2. Status Pill + Title
  drawStatusPill(ctx, {
    x: padX,
    y,
    text: statusText,
    color: isBefore ? palette.ochre : palette.accent,
    bg: isBefore ? palette.ochreBg : palette.accentBg,
    border: isBefore ? palette.ochre : palette.accent,
  });
  y += isStory ? 62 : isTyvekFeed ? 52 : 56;

  ctx.save();
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${isStory ? 84 : isTyvekFeed ? 62 : 68}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('7×7 CREW SNAPSHOT', padX, y);
  ctx.restore();
  y += isStory ? 90 : isTyvekFeed ? 64 : 72;

  // 3. Group Distance Hero Card
  const goalH = isStory ? 290 : isTyvekFeed ? 216 : 236;
  fillRoundRect(ctx, padX, y, cw, goalH, 22, palette.surface, palette.border, 2);

  const gx = padX + 36;
  const gw = cw - 72;
  let gy = y + (isStory ? 28 : 18);

  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `600 21px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('GROUP DISTANCE PROGRESS', gx, gy);

  ctx.fillStyle = palette.accent;
  ctx.font = `900 42px ${DISPLAY_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${groupPct}%`, gx + gw, gy - 8);
  ctx.restore();

  gy += isStory ? 30 : 22;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${isStory ? 122 : isTyvekFeed ? 92 : 100}px ${DISPLAY_FONT}`;
  const gmText = num(convertMiles(groupMilesRaw, units), 1);
  ctx.fillText(gmText, gx, gy - 6);
  const gmW = ctx.measureText(gmText).width;

  ctx.fillStyle = palette.ink2;
  ctx.font = `800 ${isStory ? 50 : 40}px ${DISPLAY_FONT}`;
  ctx.fillText(
    `/ ${num(Math.round(convertMiles(groupGoalRaw, units)))} ${uShort.toUpperCase()}`,
    gx + gmW + 14,
    gy + (isStory ? 54 : 40)
  );
  ctx.restore();

  gy += isStory ? 122 : isTyvekFeed ? 88 : 98;
  drawProgressBar(ctx, gx, gy, gw, 18, groupPct, palette, 7);
  gy += isStory ? 34 : 24;

  // 3 inline mini KPIs
  const kpis = [
    { val: num(participantCount), lbl: 'RUNNERS IN' },
    {
      val: isLive ? `${todayDoneCount}/${participantCount}` : `${totalCheckins}/${totalPossible}`,
      lbl: isLive ? 'DONE TODAY' : '7-MI DAYS HIT',
    },
    { val: num(isAfter ? finished49Count : onTrackCount), lbl: isAfter ? '49-MI FINISHERS' : 'ON TRACK' },
  ];
  const kw = gw / 3;
  kpis.forEach((k, i) => {
    const kx = gx + i * kw;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.accent;
    ctx.font = `900 ${isStory ? 46 : 36}px ${DISPLAY_FONT}`;
    ctx.fillText(k.val, kx, gy);
    const vw = ctx.measureText(k.val).width;
    ctx.fillStyle = palette.ink2;
    ctx.font = `600 17px ${TEXT_FONT}`;
    ctx.fillText(k.lbl, kx + vw + 10, gy + (isStory ? 15 : 10));
    ctx.restore();
  });

  y += goalH + (isStory ? 28 : isTyvekFeed ? 16 : 20);

  // 4. Mini 7-Day Crew Activity Bars
  const barBoxH = isStory ? 168 : isTyvekFeed ? 124 : 138;
  fillRoundRect(ctx, padX, y, cw, barBoxH, 18, palette.surface, palette.border, 2);

  const bx = padX + 30;
  const bw = cw - 60;
  const maxDayMiles = Math.max(1, ...daySummaries.map((d) => d.miles));
  const colGap = 16;
  const colW = (bw - colGap * 6) / 7;
  const maxBarH = isStory ? 74 : isTyvekFeed ? 46 : 54;
  const barBottomY = y + barBoxH - 34;

  daySummaries.forEach((d, i) => {
    const cx = bx + i * (colW + colGap);
    const isToday = d.iso === todayIso;
    const bh = d.miles > 0 ? Math.max(10, Math.round((d.miles / maxDayMiles) * maxBarH)) : 6;
    const barColor =
      d.miles <= 0
        ? palette.isLight
          ? 'rgba(23,36,31,0.12)'
          : 'rgba(231,236,232,0.12)'
        : isToday
          ? palette.accent
          : palette.isLight
            ? 'rgba(43,98,55,0.58)'
            : 'rgba(114,181,114,0.55)';

    fillRoundRect(ctx, cx + 10, barBottomY - bh, colW - 20, bh, 6, barColor);

    ctx.save();
    ctx.textAlign = 'center';
    if (d.miles > 0) {
      ctx.fillStyle = isToday ? palette.accent : palette.ink;
      ctx.font = `700 19px ${TEXT_FONT}`;
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${convertMiles(d.miles, units).toFixed(0)}`, cx + colW / 2, barBottomY - bh - 5);
    }
    ctx.fillStyle = isToday ? palette.accent : palette.ink2;
    ctx.font = `700 17px ${TEXT_FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`${d.dow.toUpperCase()} ${d.day}`, cx + colW / 2, barBottomY + 7);
    ctx.restore();
  });

  y += barBoxH + (isStory ? 28 : isTyvekFeed ? 16 : 20);

  // 5. Leaderboard — show ALL active (>0) runners
  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `700 20px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    activeRunners.length ? `CREW LEADERBOARD · ${activeRunners.length} ACTIVE` : 'CREW LEADERBOARD',
    padX,
    y
  );
  ctx.restore();
  y += 30;

  const footerY = isStory ? H - 255 : isTyvekFeed ? H - 150 : H - 96;
  const showSuperlatives = isStory && groupMilesRaw > 0 && Boolean(distLeader) && activeRunners.length <= 6;
  const superlativesReserve = showSuperlatives ? 134 : 0;
  const listAvailH = Math.max(120, footerY - y - 18 - superlativesReserve);

  const listEndY = drawAdaptiveCrewList(ctx, {
    runners: activeRunners,
    avatars: activeAvatars,
    x: padX,
    y,
    w: cw,
    availH: listAvailH,
    dates,
    units,
    uShort,
    palette,
    framed: true,
    maxSingleCol: isStory ? 9 : 7,
    maxRowH: isStory ? 94 : isTyvekFeed ? 78 : 84,
    emptyText: participantCount > 0 ? 'No miles logged yet — first run shows up here!' : 'Waiting for the first 7×7 runners to join!',
  });

  // 6. Week Highlights / Superlatives (Story format when room permits)
  if (showSuperlatives) {
    const sy = listEndY + 14;
    const pills = [
      {
        k: 'DISTANCE LEADER',
        v: `${convertMiles(distLeader.totalMiles || 0, units).toFixed(1)} ${uShort}`,
        who: distLeader.name || distLeader.handle,
      },
      {
        k: 'BIGGEST DAY',
        v: `${convertMiles(bigDayLeader?.biggestDayMiles || 0, units).toFixed(1)} ${uShort}`,
        who: bigDayLeader?.name || bigDayLeader?.handle || '—',
      },
      {
        k: 'MOST CLIMB',
        v: `${num(isMetric ? Math.round((elevLeader?.totalElevationFt || 0) * 0.3048) : elevLeader?.totalElevationFt || 0)} ${elevUnitShort(units)}`,
        who: elevLeader?.name || elevLeader?.handle || '—',
      },
    ];
    const pGap = 16;
    const pW = Math.floor((cw - pGap * 2) / 3);
    const pH = 110;
    if (sy + pH <= footerY - 14) {
      pills.forEach((p, i) => {
        const px = padX + i * (pW + pGap);
        fillRoundRect(ctx, px, sy, pW, pH, 16, palette.surfaceAlt, palette.border, 2);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = palette.ink3;
        ctx.font = `700 16px ${TEXT_FONT}`;
        ctx.fillText(p.k, px + 20, sy + 14);

        ctx.fillStyle = palette.accent;
        const valText = p.v.toUpperCase();
        fitFontSize(ctx, valText, 900, 40, 24, DISPLAY_FONT, pW - 36);
        ctx.fillText(valText, px + 20, sy + 36);

        ctx.fillStyle = palette.ink2;
        ctx.font = `600 18px ${TEXT_FONT}`;
        ctx.fillText(truncateText(ctx, p.who, pW - 36), px + 20, sy + 78);
        ctx.restore();
      });
    }
  }

  // 7. Footer (clear of Tyvek corner pin-holes)
  drawFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    palette,
    leftLabel: `Track live · ${siteHostLabel(clubName)}`,
    showStrava: true,
  });
}

function drawAdaptiveCrewList(ctx, opts) {
  const {
    runners,
    avatars,
    x,
    y,
    w,
    availH,
    dates,
    units,
    uShort,
    palette,
    framed = true,
    maxSingleCol = 7,
    maxRowH = 84,
    emptyText = 'No miles logged yet.',
  } = opts;

  const n = runners.length;
  if (!n) {
    if (framed) {
      fillRoundRect(ctx, x, y, w, 108, 16, palette.surface, palette.border, 2);
    }
    ctx.save();
    ctx.fillStyle = palette.ink2;
    ctx.font = `600 25px ${TEXT_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emptyText, x + w / 2, y + 54);
    ctx.restore();
    return y + 108;
  }

  // Use 2-column grid when many active runners would make single-column rows too short (<54px)
  const singleGap = framed ? (n >= 7 ? 7 : 10) : 0;
  const singleRowH = Math.floor((availH - singleGap * Math.max(0, n - 1)) / n);
  const useTwoCol = n > maxSingleCol || singleRowH < 54;

  if (!useTwoCol) {
    const rowH = Math.min(maxRowH, Math.max(54, singleRowH));
    let cy = y;
    runners.forEach((m, i) => {
      if (framed) {
        fillRoundRect(ctx, x, cy, w, rowH, rowH < 68 ? 12 : 16, palette.surface, palette.border, 2);
      } else if (i > 0) {
        ctx.save();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 12, cy);
        ctx.lineTo(x + w - 12, cy);
        ctx.stroke();
        ctx.restore();
      }
      drawCrewRowContent(ctx, {
        x,
        y: cy,
        w,
        h: rowH,
        rank: i + 1,
        member: m,
        avatarImg: avatars[i],
        dates,
        units,
        uShort,
        palette,
        compact: rowH < 88,
      });
      cy += rowH + singleGap;
    });
    return cy - singleGap;
  }

  // 2-column compact leaderboard grid (supports 8–24+ active participants cleanly!)
  const rows = Math.ceil(n / 2);
  const colGap = 16;
  const colW = Math.floor((w - colGap) / 2);
  const rowGap = framed ? (rows >= 8 ? 6 : 9) : 2;
  const rowH = Math.min(76, Math.max(44, Math.floor((availH - rowGap * Math.max(0, rows - 1)) / rows)));

  runners.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const rx = x + col * (colW + colGap);
    const ry = y + row * (rowH + rowGap);

    if (framed) {
      fillRoundRect(ctx, rx, ry, colW, rowH, 12, palette.surface, palette.border, 1.5);
    } else if (row > 0) {
      ctx.save();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx + 6, ry);
      ctx.lineTo(rx + colW - 6, ry);
      ctx.stroke();
      ctx.restore();
    }

    drawCrewTwoColCell(ctx, {
      x: rx,
      y: ry,
      w: colW,
      h: rowH,
      rank: i + 1,
      member: m,
      avatarImg: avatars[i],
      dates,
      units,
      uShort,
      palette,
    });
  });

  return y + rows * rowH + Math.max(0, rows - 1) * rowGap;
}

function drawCrewTwoColCell(ctx, { x, y, w, h, rank, member, avatarImg, dates, units, uShort, palette }) {
  const cy = y + h / 2;
  const rankColors = { 1: palette.ochre, 2: palette.ink, 3: '#C88557' };
  const ultraTight = h < 54;

  ctx.save();
  // Rank
  ctx.fillStyle = rankColors[rank] || palette.ink3;
  ctx.font = `900 ${ultraTight ? 28 : 34}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rank), x + 22, cy + 1);

  // Avatar
  const avR = ultraTight ? 15 : 19;
  drawAvatar(ctx, avatarImg, member.name || member.handle, x + 54, cy, avR, palette);

  // Right-aligned mileage + X/7
  const totalDisp = convertMiles(member.totalMiles || 0, units).toFixed(1);
  const daysHit = Number(member.daysCompleted) || 0;
  const rx = x + w - 12;

  const pillW = 46;
  const pillH = ultraTight ? 24 : 26;
  const pillX = rx - pillW;
  fillRoundRect(
    ctx,
    pillX,
    cy - pillH / 2,
    pillW,
    pillH,
    999,
    daysHit === 7 ? palette.ochre : palette.accentBg,
    daysHit === 7 ? palette.ochre : palette.border,
    1.2
  );
  ctx.fillStyle = daysHit === 7 ? '#0E1814' : palette.accent;
  ctx.font = `800 ${ultraTight ? 13 : 15}px ${TEXT_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${daysHit}/7`, pillX + pillW / 2, cy + 1);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${ultraTight ? 28 : 34}px ${DISPLAY_FONT}`;
  const miText = `${totalDisp} ${uShort.toUpperCase()}`;
  ctx.fillText(miText, pillX - 10, cy + 1);
  const miW = ctx.measureText(miText).width;

  // Name (+ mini 7-day dots when h >= 58)
  const nx = x + 54 + avR + 12;
  const maxNameW = Math.max(70, pillX - 10 - miW - 10 - nx);
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.ink;
  ctx.font = `700 ${ultraTight ? 19 : 21}px ${TEXT_FONT}`;
  if (h >= 60) {
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, member.name || member.handle, maxNameW), nx, y + Math.round(h * 0.16));
    const dotY = y + Math.round(h * 0.72);
    const dotR = 4.5;
    const dotStep = 14;
    dates.forEach((d, idx) => {
      const c = member.days?.[d.iso];
      ctx.beginPath();
      ctx.arc(nx + dotR + idx * dotStep, dotY, dotR, 0, Math.PI * 2);
      ctx.fillStyle = c?.completed
        ? palette.accent
        : (c?.miles || 0) > 0
          ? palette.ochre
          : palette.isLight
            ? 'rgba(23,36,31,0.16)'
            : 'rgba(231,236,232,0.18)';
      ctx.fill();
    });
  } else {
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, member.name || member.handle, maxNameW), nx, cy);
  }
  ctx.restore();
}

function drawCrewRowContent(ctx, { x, y, w, h, rank, member, avatarImg, dates, units, uShort, palette, compact }) {
  const cy = y + h / 2;
  const rankColors = { 1: palette.ochre, 2: palette.ink, 3: '#C88557' };
  const tight = h < 70;

  ctx.save();
  // Rank
  ctx.fillStyle = rankColors[rank] || palette.ink3;
  ctx.font = `900 ${tight ? 36 : compact ? 42 : 48}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rank), x + 36, cy + 2);

  // Avatar
  const r = tight ? 20 : compact ? 24 : 28;
  drawAvatar(ctx, avatarImg, member.name || member.handle, x + 92, cy, r, palette);

  // Runner Name + mini 7-day dots
  const nx = x + 136;
  const rightColW = 225;
  const maxNameW = Math.max(120, w - 136 - rightColW - 18);

  ctx.fillStyle = palette.ink;
  ctx.font = `700 ${tight ? 22 : compact ? 25 : 27}px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    truncateText(ctx, member.name || member.handle, maxNameW),
    nx,
    y + (tight ? Math.round(h * 0.14) : compact ? 14 : 17)
  );

  // 7 mini day status dots underneath the name
  const dotY = y + (tight ? Math.round(h * 0.74) : compact ? 58 : 64);
  const dotR = tight ? 5.5 : 7;
  const dotStep = tight ? 18 : 22;
  dates.forEach((d, idx) => {
    const c = member.days?.[d.iso];
    const dcx = nx + dotR + idx * dotStep;
    ctx.beginPath();
    ctx.arc(dcx, dotY, dotR, 0, Math.PI * 2);
    if (c?.completed) {
      ctx.fillStyle = palette.accent;
    } else if ((c?.miles || 0) > 0) {
      ctx.fillStyle = palette.ochre;
    } else {
      ctx.fillStyle = palette.isLight ? 'rgba(23,36,31,0.16)' : 'rgba(231,236,232,0.16)';
    }
    ctx.fill();
  });

  // Right-aligned total miles + X/7 pill
  const totalDisp = convertMiles(member.totalMiles || 0, units).toFixed(1);
  const daysHit = Number(member.daysCompleted) || 0;
  const rx = x + w - 24;

  // Days pill
  const pillW = tight ? 58 : 66;
  const pillH = tight ? 28 : 34;
  const pillX = rx - pillW;
  const pillY = cy - pillH / 2;
  fillRoundRect(
    ctx,
    pillX,
    pillY,
    pillW,
    pillH,
    999,
    daysHit === 7 ? palette.ochre : palette.accentBg,
    daysHit === 7 ? palette.ochre : palette.border,
    1.5
  );
  ctx.fillStyle = daysHit === 7 ? '#0E1814' : palette.accent;
  ctx.font = `800 ${tight ? 16 : 19}px ${TEXT_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${daysHit}/7`, pillX + pillW / 2, cy + 1);

  // Miles number left of days pill
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${tight ? 36 : compact ? 42 : 48}px ${DISPLAY_FONT}`;
  ctx.fillText(`${totalDisp} ${uShort.toUpperCase()}`, pillX - 16, cy + 2);

  ctx.restore();
}

export function buildCaptionText({ cardType, member, members, units, clubName, todayIso, dates }) {
  const uShort = distLabel(units);
  const host = siteHostLabel(clubName);
  if (cardType === 'personal' && member) {
    const dist = convertMiles(member.totalMiles || 0, units).toFixed(1);
    const days = member.daysCompleted || 0;
    const activeIdx = dates.findIndex((d) => d.iso === todayIso);
    const dayTag = activeIdx >= 0 ? `Day ${activeIdx + 1}/7` : `${days}/7 days`;
    return `${dayTag} of the ${clubName} 7×7 Challenge — ${dist} ${uShort} logged (${days}/7 days hit)! Track along at ${host}`;
  }
  const totalMiles = members.reduce((s, m) => s + (Number(m.totalMiles) || 0), 0);
  return `${clubName} 7×7 Challenge update: ${members.length} runners, ${convertMiles(totalMiles, units).toFixed(1)} ${uShort} logged together! Follow live at ${host}`;
}
