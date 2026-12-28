import { convertMiles, distLabel, num } from './utils.js';
import { computeRunner7x7Insights } from './recap-7x7-insights.js';

export const RECAP_FORMATS = {
  sticker: { id: 'sticker', label: 'Transparent', sub: 'IG Sticker', width: 1080, height: 1080 },
  story: { id: 'story', label: 'IG Story', sub: '9:16', width: 1080, height: 1920 },
  feed: { id: 'feed', label: 'IG Post', sub: '4:5', width: 1080, height: 1350 },
};

export const RECAP_STICKER_STYLES = {
  light_ink: { id: 'light_ink', label: 'White Ink' },
  dark_ink: { id: 'dark_ink', label: 'Dark Ink' },
  gold_bib: { id: 'gold_bib', label: 'Gold Bib' },
};

export const RECAP_THEMES = {
  gold: { id: 'gold', label: 'Finisher Gold' },
  gold_bib: { id: 'gold_bib', label: 'Gold Bib' },
  light: { id: 'light', label: 'Light' },
  photo: { id: 'photo', label: 'My Photo' },
};

const DISPLAY_FONT = '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif';
const TEXT_FONT = '"Libre Franklin", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const RECAP_PALETTES = {
  gold: {
    bgTop: '#08130E',
    bgBot: '#0F2019',
    glowFinisher: 'rgba(229, 184, 92, 0.22)',
    glowContrib: 'rgba(114, 181, 114, 0.22)',
    surface: 'rgba(19, 34, 27, 0.88)',
    surfaceAlt: 'rgba(13, 25, 20, 0.78)',
    border: 'rgba(229, 184, 92, 0.28)',
    borderSoft: 'rgba(231, 236, 232, 0.14)',
    ink: '#F4F7F4',
    ink2: '#AFC0B6',
    ink3: '#748C80',
    gold: '#F0C66B',
    goldDeep: '#C9963A',
    goldBg: 'rgba(240, 198, 107, 0.16)',
    emerald: '#7AD07A',
    emeraldBg: 'rgba(122, 208, 122, 0.16)',
    strava: '#FC5200',
    trackBg: 'rgba(231, 236, 232, 0.12)',
    bandText: '#0C1510',
    isLight: false,
  },
  gold_bib: {
    bgTop: '#F8F4E8',
    bgBot: '#EEE7D4',
    glowFinisher: 'rgba(201, 150, 58, 0.14)',
    glowContrib: 'rgba(43, 98, 55, 0.12)',
    surface: '#FFFDF7',
    surfaceAlt: '#F3ECDA',
    border: 'rgba(166, 124, 46, 0.34)',
    borderSoft: 'rgba(22, 34, 28, 0.14)',
    ink: '#15201B',
    ink2: '#46584E',
    ink3: '#738279',
    gold: '#B68020',
    goldDeep: '#966512',
    goldBg: 'rgba(182, 128, 32, 0.14)',
    emerald: '#286437',
    emeraldBg: 'rgba(40, 100, 55, 0.12)',
    strava: '#FC5200',
    trackBg: 'rgba(21, 32, 27, 0.10)',
    bandText: '#141D18',
    isLight: true,
  },
  light: {
    bgTop: '#F7F5EE',
    bgBot: '#EBE7DB',
    glowFinisher: 'rgba(182, 128, 32, 0.12)',
    glowContrib: 'rgba(43, 98, 55, 0.10)',
    surface: '#FFFFFF',
    surfaceAlt: '#F1EEE4',
    border: 'rgba(22, 36, 31, 0.14)',
    borderSoft: 'rgba(22, 36, 31, 0.11)',
    ink: '#16241F',
    ink2: '#4A5D54',
    ink3: '#76867E',
    gold: '#B87E1E',
    goldDeep: '#966512',
    goldBg: 'rgba(184, 126, 30, 0.13)',
    emerald: '#2B6237',
    emeraldBg: 'rgba(43, 98, 55, 0.12)',
    strava: '#FC5200',
    trackBg: 'rgba(22, 36, 31, 0.10)',
    bandText: '#FFFFFF',
    isLight: true,
  },
  photo: {
    bgTop: '#0B1410',
    bgBot: '#09120E',
    glowFinisher: 'rgba(240, 198, 107, 0.18)',
    glowContrib: 'rgba(122, 208, 122, 0.18)',
    surface: 'rgba(10, 19, 15, 0.78)',
    surfaceAlt: 'rgba(10, 19, 15, 0.66)',
    border: 'rgba(240, 198, 107, 0.34)',
    borderSoft: 'rgba(255, 255, 255, 0.20)',
    ink: '#FFFFFF',
    ink2: '#D7E2DC',
    ink3: '#A5B7AE',
    gold: '#F5CD74',
    goldDeep: '#D49E3B',
    goldBg: 'rgba(245, 205, 116, 0.22)',
    emerald: '#8AE38A',
    emeraldBg: 'rgba(138, 227, 138, 0.20)',
    strava: '#FC5200',
    trackBg: 'rgba(255, 255, 255, 0.18)',
    bandText: '#0C1510',
    isLight: false,
  },
  light_ink: {
    surface: 'rgba(12, 22, 18, 0.28)',
    surfaceAlt: 'rgba(12, 22, 18, 0.24)',
    border: 'rgba(255, 255, 255, 0.34)',
    borderSoft: 'rgba(255, 255, 255, 0.24)',
    ink: '#FFFFFF',
    ink2: 'rgba(255, 255, 255, 0.90)',
    ink3: 'rgba(255, 255, 255, 0.68)',
    gold: '#F8D47C',
    goldDeep: '#E0AE49',
    goldBg: 'rgba(248, 212, 124, 0.22)',
    emerald: '#8CF08C',
    emeraldBg: 'rgba(140, 240, 140, 0.22)',
    strava: '#FF6B2B',
    trackBg: 'rgba(255, 255, 255, 0.28)',
    shadowColor: 'rgba(0, 0, 0, 0.62)',
    isLight: false,
  },
  dark_ink: {
    surface: 'rgba(255, 255, 255, 0.28)',
    surfaceAlt: 'rgba(255, 255, 255, 0.22)',
    border: 'rgba(16, 26, 22, 0.28)',
    borderSoft: 'rgba(16, 26, 22, 0.20)',
    ink: '#111D18',
    ink2: 'rgba(17, 29, 24, 0.84)',
    ink3: 'rgba(17, 29, 24, 0.60)',
    gold: '#9E6B12',
    goldDeep: '#7C510A',
    goldBg: 'rgba(158, 107, 18, 0.16)',
    emerald: '#1B5E2E',
    emeraldBg: 'rgba(27, 94, 46, 0.16)',
    strava: '#E04700',
    trackBg: 'rgba(17, 29, 24, 0.20)',
    shadowColor: 'rgba(255, 255, 255, 0.72)',
    isLight: true,
  },
};

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('900 96px "Big Shoulders Display"'),
        document.fonts.load('700 40px "Big Shoulders Display"'),
        document.fonts.load('700 24px "Libre Franklin"'),
        document.fonts.load('500 22px "Libre Franklin"'),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    // fallback system fonts
  }
}

function resolveAvatarSrc(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  if (typeof window !== 'undefined' && trimmed.startsWith(window.location.origin)) return trimmed;
  return `/api/avatar-proxy?url=${encodeURIComponent(trimmed)}`;
}

function loadCanvasImage(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === 'undefined') return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth = 1.5) {
  ctx.save();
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
  ctx.restore();
}

function truncateText(ctx, text, maxW) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxW) return str;
  const ell = '…';
  let lo = 0;
  let hi = str.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(str.slice(0, mid) + ell).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return str.slice(0, Math.max(1, lo)) + ell;
}

function fitFontSize(ctx, text, weight, maxSize, minSize, fontFamily, maxW) {
  let sz = maxSize;
  while (sz > minSize) {
    ctx.font = `${weight} ${sz}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxW) break;
    sz -= 2;
  }
  ctx.font = `${weight} ${sz}px ${fontFamily}`;
  return sz;
}

function initialsOf(name) {
  return (
    String(name || '?')
      .trim()
      .split(/\s+/)
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

function drawAvatar(ctx, img, name, cx, cy, r, palette, accentColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = palette.isLight ? '#E7E1CF' : '#182C23';
  ctx.fill();

  if (img) {
    ctx.save();
    ctx.clip();
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.max((r * 2) / iw, (r * 2) / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = accentColor;
    ctx.font = `900 ${Math.round(r * 0.92)}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initialsOf(name), cx, cy + 2);
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(2.5, r * 0.08);
  ctx.stroke();
  ctx.restore();
}

function drawCoverImage(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function drawContoursAndSparkles(ctx, w, h, color, isFinisher) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  const centers = [
    { cx: w * 0.88, cy: h * 0.14, count: 6, step: 56 },
    { cx: w * 0.12, cy: h * 0.86, count: 5, step: 64 },
  ];
  for (const c of centers) {
    for (let i = 1; i <= c.count; i++) {
      ctx.beginPath();
      const r = i * c.step;
      ctx.ellipse(c.cx, c.cy, r * 1.18, r * 0.84, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (isFinisher) {
    // Subtle gold celebration star-dust specks in upper corners
    const specks = [
      [0.10, 0.08, 4], [0.16, 0.13, 2.5], [0.84, 0.09, 3.5], [0.91, 0.15, 2.5],
      [0.78, 0.18, 2.2], [0.22, 0.06, 2.5], [0.88, 0.24, 3], [0.08, 0.21, 2.2],
    ];
    ctx.fillStyle = color;
    for (const [fx, fy, rad] of specks) {
      ctx.beginPath();
      ctx.arc(w * fx, h * fy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGoldBibFrame(ctx, w, h, isSticker, isFinisher) {
  const pad = isSticker ? 44 : 26;
  const rw = w - pad * 2;
  const rh = h - pad * 2;
  const rad = isSticker ? 30 : 20;

  ctx.save();
  if (isSticker) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
  }
  const grad = ctx.createLinearGradient(0, pad, 0, pad + rh);
  grad.addColorStop(0, '#FBF7EC');
  grad.addColorStop(1, '#EFE7D2');
  fillRoundRect(ctx, pad, pad, rw, rh, rad, grad);
  ctx.restore();

  // Outer gold foil double border
  ctx.save();
  const goldGrad = ctx.createLinearGradient(pad, pad, pad + rw, pad + rh);
  if (isFinisher) {
    goldGrad.addColorStop(0, '#E3B95D');
    goldGrad.addColorStop(0.5, '#B68020');
    goldGrad.addColorStop(1, '#E6C26F');
  } else {
    goldGrad.addColorStop(0, '#4E8F5B');
    goldGrad.addColorStop(0.5, '#286437');
    goldGrad.addColorStop(1, '#4E8F5B');
  }
  roundRectPath(ctx, pad + 6, pad + 6, rw - 12, rh - 12, Math.max(12, rad - 4));
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle horizontal Tyvek fiber lines
  ctx.strokeStyle = 'rgba(130, 108, 60, 0.055)';
  ctx.lineWidth = 1;
  for (let y = pad + 26; y < pad + rh - 20; y += 14) {
    ctx.beginPath();
    ctx.moveTo(pad + 18, y);
    ctx.lineTo(pad + rw - 18, y);
    ctx.stroke();
  }

  // 4 corner safety-pin punch holes
  const inset = isSticker ? 82 : 68;
  const holes = [
    [inset, inset],
    [w - inset, inset],
    [inset, h - inset],
    [w - inset, h - inset],
  ];
  for (const [hx, hy] of holes) {
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.fillStyle = isSticker ? 'rgba(20, 24, 21, 0.20)' : '#D5CCB5';
    ctx.fill();
    ctx.strokeStyle = isFinisher ? 'rgba(182, 128, 32, 0.48)' : 'rgba(40, 100, 55, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawRecapBackground(ctx, w, h, theme, palette, photoImg, isSticker, isFinisher) {
  ctx.clearRect(0, 0, w, h);
  if (isSticker && theme !== 'gold_bib') {
    return;
  }
  if (theme === 'gold_bib') {
    if (!isSticker) {
      ctx.fillStyle = '#0D1712';
      ctx.fillRect(0, 0, w, h);
    }
    drawGoldBibFrame(ctx, w, h, isSticker, isFinisher);
    return;
  }
  if (theme === 'photo' && photoImg) {
    drawCoverImage(ctx, photoImg, w, h);
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(7, 14, 11, 0.72)');
    scrim.addColorStop(0.42, 'rgba(7, 14, 11, 0.56)');
    scrim.addColorStop(1, 'rgba(7, 14, 11, 0.90)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.16, 20, w * 0.5, h * 0.16, w * 0.78);
  glow.addColorStop(0, isFinisher ? palette.glowFinisher : palette.glowContrib);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawContoursAndSparkles(
    ctx,
    w,
    h,
    palette.isLight
      ? isFinisher
        ? 'rgba(182, 128, 32, 0.08)'
        : 'rgba(40, 100, 55, 0.07)'
      : isFinisher
        ? 'rgba(240, 198, 107, 0.085)'
        : 'rgba(122, 208, 122, 0.075)',
    isFinisher
  );
}

function drawRecapHeader(ctx, { x, y, w, clubName, rightText, palette, theme, isFinisher }) {
  if (theme === 'gold_bib') {
    const bandH = 68;
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    if (isFinisher) {
      grad.addColorStop(0, '#C9963A');
      grad.addColorStop(0.5, '#E4BA5E');
      grad.addColorStop(1, '#B88324');
    } else {
      grad.addColorStop(0, '#286437');
      grad.addColorStop(1, '#3B814C');
    }
    fillRoundRect(ctx, x, y, w, bandH, 10, grad);

    ctx.save();
    ctx.fillStyle = isFinisher ? '#121C16' : '#FFFFFF';
    ctx.font = `900 35px ${DISPLAY_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(clubName || 'SLUUP RUN CLUB').toUpperCase(), x + 24, y + bandH / 2 + 1);

    ctx.font = `700 20px ${TEXT_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(rightText, x + w - 24, y + bandH / 2 + 1);
    ctx.restore();
    return y + bandH + 24;
  }

  ctx.save();
  const dotColor = isFinisher ? palette.gold : palette.emerald;
  ctx.beginPath();
  ctx.arc(x + 9, y + 20, 8, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  ctx.fill();

  ctx.fillStyle = palette.ink;
  ctx.font = `900 42px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(clubName || 'SLUUP RUN CLUB').toUpperCase(), x + 30, y + 22);

  ctx.fillStyle = palette.ink2;
  ctx.font = `600 21px ${TEXT_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(rightText, x + w, y + 22);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 52);
  ctx.lineTo(x + w, y + 52);
  ctx.stroke();
  ctx.restore();
  return y + 72;
}

function drawRecapFooter(ctx, { x, y, w, palette, leftLabel }) {
  ctx.save();
  ctx.strokeStyle = palette.borderSoft || palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  const textY = y + 24;
  ctx.textBaseline = 'middle';

  ctx.font = `800 21px ${TEXT_FONT}`;
  const stravaW = ctx.measureText('STRAVA').width;
  ctx.font = `600 17px ${TEXT_FONT}`;
  const pbsW = ctx.measureText('POWERED BY ').width;
  const rightTotalW = stravaW + pbsW + 18;

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.ink2;
  ctx.font = `600 21px ${TEXT_FONT}`;
  ctx.fillText(truncateText(ctx, leftLabel, w - rightTotalW), x, textY);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.strava;
  ctx.font = `800 21px ${TEXT_FONT}`;
  ctx.fillText('STRAVA', x + w, textY);

  ctx.fillStyle = palette.ink2;
  ctx.font = `600 17px ${TEXT_FONT}`;
  ctx.fillText('POWERED BY ', x + w - stravaW - 3, textY);
  ctx.restore();
}

function drawPill(ctx, { x, y, text, color, bg, border, align = 'left', fontSize = 21, padX = 20, h = 44 }) {
  ctx.save();
  ctx.font = `800 ${fontSize}px ${TEXT_FONT}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = align === 'center' ? x - pw / 2 : x;
  fillRoundRect(ctx, px, y, pw, h, 999, bg, border, 2);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + pw / 2, y + h / 2 + 1);
  ctx.restore();
  return pw;
}

/**
 * Draws the Mon–Sun 7-day vertical skyline bar chart with dashed 7-mi goal line
 * and a subtle gold star above Dec 25 (Christmas Day) when miles > 0.
 */
function drawSevenDaySkyline(ctx, opts) {
  const {
    x,
    y,
    w,
    h,
    daily,
    dailyTargetMiles = 7,
    units = 'imperial',
    palette,
    accentColor,
    isTransparent = false,
  } = opts;

  if (!isTransparent) {
    fillRoundRect(ctx, x, y, w, h, 18, palette.surface, palette.borderSoft || palette.border, 2);
  }

  const padX = isTransparent ? 6 : 28;
  const innerW = w - padX * 2;
  const maxVal = Math.max(dailyTargetMiles * 1.15, ...daily.map((d) => d.miles || 0));
  const topLabelSpace = isTransparent ? 44 : 46;
  const botLabelSpace = isTransparent ? 46 : 48;
  const barAreaH = Math.max(44, h - topLabelSpace - botLabelSpace);
  const barBaseY = y + topLabelSpace + barAreaH;

  // Dashed 7-mi goal reference line (clean, no overlapping bar text)
  const goalH = Math.round((dailyTargetMiles / maxVal) * barAreaH);
  const goalY = barBaseY - goalH;
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = palette.isLight ? 'rgba(22, 36, 31, 0.22)' : 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + padX, goalY);
  ctx.lineTo(x + w - padX, goalY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const gap = 16;
  const colW = (innerW - gap * 6) / 7;

  daily.forEach((d, idx) => {
    const cx = x + padX + idx * (colW + gap);
    const barW = Math.max(22, Math.min(54, colW - 18));
    const bx = cx + (colW - barW) / 2;
    const midX = cx + colW / 2;
    const miles = d.miles || 0;
    const bh = miles > 0 ? Math.max(12, Math.round((miles / maxVal) * barAreaH)) : 7;

    let fill;
    if (d.completed) {
      const bGrad = ctx.createLinearGradient(0, barBaseY - bh, 0, barBaseY);
      bGrad.addColorStop(0, accentColor);
      bGrad.addColorStop(1, palette.isLight ? accentColor : 'rgba(255,255,255,0.22)');
      fill = accentColor;
    } else if (miles > 0) {
      fill = palette.isLight ? 'rgba(182, 128, 32, 0.55)' : 'rgba(240, 198, 107, 0.52)';
    } else {
      fill = palette.trackBg;
    }

    fillRoundRect(ctx, bx, barBaseY - bh, barW, bh, 8, fill);

    ctx.save();
    ctx.textAlign = 'center';
    if (miles > 0) {
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = d.completed ? palette.ink : palette.ink2;
      ctx.font = `800 ${isTransparent ? 21 : 20}px ${TEXT_FONT}`;
      const numLabel = convertMiles(miles, units).toFixed(1);
      ctx.fillText(numLabel, midX, barBaseY - bh - 6);

      if (d.isChristmas) {
        ctx.fillStyle = palette.gold;
        ctx.font = `800 17px ${TEXT_FONT}`;
        ctx.fillText('★', midX, barBaseY - bh - 28);
      }
    }

    // Bottom day label
    ctx.textBaseline = 'top';
    ctx.fillStyle = d.isChristmas ? palette.gold : d.completed ? palette.ink : palette.ink3;
    ctx.font = `700 16px ${TEXT_FONT}`;
    ctx.fillText(d.dow.toUpperCase(), midX, barBaseY + 10);

    ctx.fillStyle = d.isChristmas ? palette.gold : palette.ink2;
    ctx.font = `800 17px ${TEXT_FONT}`;
    ctx.fillText(d.isChristmas ? '25 ★' : String(d.day), midX, barBaseY + 28);
    ctx.restore();
  });
}

function siteHostLabel(clubName) {
  if (typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.0\.0\.1)/i.test(window.location.host)) {
    return `${window.location.host}/7x7`;
  }
  return `${clubName || 'SLUUP Run Club'} · /7x7`;
}

function resolveTheme(theme, formatId, photoImg) {
  if (formatId === 'sticker') {
    return RECAP_STICKER_STYLES[theme] ? theme : 'light_ink';
  }
  if (theme === 'photo' && !photoImg) return 'gold';
  return RECAP_THEMES[theme] ? theme : 'gold';
}

export async function renderCompletion7x7Card(canvas, opts) {
  const {
    member,
    members = [],
    dates = [],
    dailyTargetMiles = 7,
    units = 'imperial',
    clubName = 'SLUUP Run Club',
    showHandle = true,
    format = 'sticker',
    theme = 'light_ink',
    photoImg = null,
  } = opts;

  await ensureFonts();
  const fmt = RECAP_FORMATS[format] || RECAP_FORMATS.sticker;
  const isSticker = fmt.id === 'sticker';
  const effectiveTheme = resolveTheme(theme, fmt.id, photoImg);
  const palette = RECAP_PALETTES[effectiveTheme] || RECAP_PALETTES.gold;

  canvas.width = fmt.width;
  canvas.height = fmt.height;
  const ctx = canvas.getContext('2d');
  const W = fmt.width;
  const H = fmt.height;

  const ins = computeRunner7x7Insights(member, members, dates, units);
  const avatarImg = await loadCanvasImage(resolveAvatarSrc(member?.avatarUrl));

  const uShort = distLabel(units).toUpperCase();
  const totalDisp = convertMiles(ins.totalMiles, units);
  const bigDayDisp = convertMiles(ins.biggestDayMiles, units);
  const accentColor = ins.isFinisher ? palette.gold : palette.emerald;
  const accentBg = ins.isFinisher ? palette.goldBg : palette.emeraldBg;

  const editionText = ins.isFinisher
    ? `★  OFFICIAL 7×7 FINISHER${ins.finisherNumber ? `  ·  #${String(ins.finisherNumber).padStart(2, '0')}` : ''}`
    : '✦  SLUUP 7×7 CREW CONTRIBUTOR';

  drawRecapBackground(ctx, W, H, effectiveTheme, palette, photoImg, isSticker, ins.isFinisher);

  // ── 1. TRANSPARENT IG STICKER (White Ink / Dark Ink, zero boxes) ──
  if (isSticker && effectiveTheme !== 'gold_bib') {
    const padX = 68;
    const cw = W - padX * 2;
    const cx = W / 2;

    ctx.save();
    ctx.shadowColor = palette.shadowColor || 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Eyebrow
    let cy = 62;
    ctx.fillStyle = accentColor;
    ctx.font = `800 22px ${TEXT_FONT}`;
    ctx.fillText(`${ins.isFinisher ? '★' : '✦'}  ${String(clubName || 'SLUUP RUN CLUB').toUpperCase()}  ·  7×7 FINISHER CARD`, cx, cy);
    cy += 34;

    // Edition subtitle
    ctx.fillStyle = palette.ink2;
    ctx.font = `700 20px ${TEXT_FONT}`;
    ctx.fillText(`${editionText.replace(/^[★✦]\s*/, '')}  ·  DEC 21–27, 2026`, cx, cy);
    cy += 42;

    // Runner Name
    const nameStr = String(member.name || member.handle).toUpperCase();
    ctx.fillStyle = palette.ink;
    fitFontSize(ctx, nameStr, 900, 74, 44, DISPLAY_FONT, cw);
    ctx.fillText(nameStr, cx, cy);
    cy += 76;

    // Earned Award badge
    const awardLine = `${ins.award.badgeIcon}  ${ins.award.title}`;
    drawPill(ctx, {
      x: cx,
      y: cy,
      text: awardLine,
      color: accentColor,
      bg: accentBg,
      border: accentColor,
      align: 'center',
      fontSize: 20,
      padX: 22,
      h: 42,
    });
    cy += 58;

    // Giant Distance Hero
    const bigNum = totalDisp.toFixed(1);
    const unitStr = ` ${uShort}`;
    ctx.font = `900 184px ${DISPLAY_FONT}`;
    const numW = ctx.measureText(bigNum).width;
    ctx.font = `800 66px ${DISPLAY_FONT}`;
    const uW = ctx.measureText(unitStr).width;
    const startX = cx - (numW + uW) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.ink;
    ctx.font = `900 184px ${DISPLAY_FONT}`;
    ctx.fillText(bigNum, startX, cy - 10);

    ctx.fillStyle = accentColor;
    ctx.font = `800 66px ${DISPLAY_FONT}`;
    ctx.fillText(unitStr, startX + numW, cy + 80);
    cy += 168;

    // Fun comparison line
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.ink2;
    const compLine = `= ${ins.distanceComparison}   ·   ${ins.crewSharePct.toFixed(1)}% OF CREW MILES`;
    fitFontSize(ctx, compLine, 700, 22, 16, TEXT_FONT, cw);
    ctx.fillText(compLine, cx, cy);
    cy += 38;

    // 7-Day Skyline Bars (floating, transparent)
    drawSevenDaySkyline(ctx, {
      x: padX,
      y: cy,
      w: cw,
      h: 204,
      daily: ins.daily,
      dailyTargetMiles,
      units,
      palette,
      accentColor,
      isTransparent: true,
    });
    cy += 218;

    // 3-Column Metrics separated by hairlines
    const cols = [
      { lbl: 'DAYS HIT', val: `${ins.daysCompleted} / 7`, color: accentColor },
      { lbl: ins.biggestDayLabel ? `BEST (${ins.biggestDayLabel})` : 'BIGGEST DAY', val: `${bigDayDisp.toFixed(1)} ${uShort}`, color: palette.ink },
      { lbl: ins.thirdMetric.label, val: ins.thirdMetric.value, color: palette.ink },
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
        ctx.lineTo(padX + colSpan * i, cy + 84);
        ctx.stroke();
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.ink2;
      ctx.font = `700 18px ${TEXT_FONT}`;
      ctx.fillText(c.lbl, mCx, cy);

      ctx.fillStyle = c.color;
      fitFontSize(ctx, c.val, 900, 56, 30, DISPLAY_FONT, colSpan - 22);
      ctx.fillText(c.val, mCx, cy + 26);
    });

    drawRecapFooter(ctx, {
      x: padX + 16,
      y: H - 106,
      w: cw - 32,
      palette,
      leftLabel: showHandle ? `${siteHostLabel(clubName)}  ·  @${member.handle}` : siteHostLabel(clubName),
    });
    ctx.restore();
    return;
  }

  // ── 2. GOLD RACE BIB STICKER (1080×1080 die-cut keepsake bib) ──
  if (isSticker) {
    const padX = 92;
    const cw = W - padX * 2;

    ctx.save();
    let cy = 110;
    cy = drawRecapHeader(ctx, {
      x: padX,
      y: cy,
      w: cw,
      clubName,
      rightText: '7×7 FINISHER · DEC 21–27',
      palette,
      theme: effectiveTheme,
      isFinisher: ins.isFinisher,
    });

    // Runner row + Edition seal
    const avR = 38;
    drawAvatar(ctx, avatarImg, member.name || member.handle, padX + avR, cy + avR, avR, palette, accentColor);
    const tx = padX + avR * 2 + 22;
    const maxNW = cw - avR * 2 - 22;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.ink;
    const upName = String(member.name || member.handle).toUpperCase();
    fitFontSize(ctx, upName, 900, 58, 36, DISPLAY_FONT, maxNW);
    ctx.fillText(truncateText(ctx, upName, maxNW), tx, cy + 2);

    ctx.fillStyle = accentColor;
    ctx.font = `800 21px ${TEXT_FONT}`;
    ctx.fillText(truncateText(ctx, `${ins.award.badgeIcon} ${ins.award.title}  ·  ${editionText.replace(/^[★✦]\s*/, '')}`, maxNW), tx, cy + 56);
    cy += avR * 2 + 20;

    // Giant distance + comparison right beside it
    ctx.fillStyle = palette.ink;
    ctx.font = `900 162px ${DISPLAY_FONT}`;
    const bigNum = totalDisp.toFixed(1);
    ctx.fillText(bigNum, padX, cy - 12);
    const numW = ctx.measureText(bigNum).width;

    ctx.fillStyle = accentColor;
    ctx.font = `800 56px ${DISPLAY_FONT}`;
    ctx.fillText(uShort, padX + numW + 14, cy + 16);

    ctx.fillStyle = palette.ink2;
    const compSub = `= ${ins.distanceComparison} · ${ins.crewSharePct.toFixed(1)}% OF CREW`;
    fitFontSize(ctx, compSub, 700, 21, 15, TEXT_FONT, Math.max(180, cw - numW - 20));
    ctx.fillText(compSub, padX + numW + 14, cy + 88);
    cy += 150;

    // 7-Day Skyline Bars
    drawSevenDaySkyline(ctx, {
      x: padX,
      y: cy,
      w: cw,
      h: 214,
      daily: ins.daily,
      dailyTargetMiles,
      units,
      palette,
      accentColor,
      isTransparent: false,
    });
    cy += 230;

    // Bottom KPI summary strip
    const statLine = `${ins.daysCompleted}/7 DAYS HIT   ·   BEST ${bigDayDisp.toFixed(1)} ${uShort}${ins.biggestDayLabel ? ` (${ins.biggestDayLabel})` : ''}   ·   ${ins.thirdMetric.value}`;
    ctx.fillStyle = palette.ink;
    fitFontSize(ctx, statLine, 800, 36, 20, DISPLAY_FONT, cw);
    ctx.fillText(statLine, padX, cy);

    drawRecapFooter(ctx, {
      x: padX,
      y: H - 160,
      w: cw,
      palette,
      leftLabel: showHandle ? `${siteHostLabel(clubName)}  ·  @${member.handle}` : siteHostLabel(clubName),
    });
    ctx.restore();
    return;
  }

  // ── 3. STORY (9:16) & FEED (4:5) FULL CELEBRATION KEEPSAKE CARDS ──
  const isStory = fmt.id === 'story';
  const isBibFeed = !isStory && effectiveTheme === 'gold_bib';
  const padX = isStory ? 74 : 68;
  const cw = W - padX * 2;
  let y = isStory ? 215 : isBibFeed ? 104 : 70;

  // 1. Header
  y = drawRecapHeader(ctx, {
    x: padX,
    y,
    w: cw,
    clubName,
    rightText: '7×7 CHALLENGE · DEC 21–27, 2026',
    palette,
    theme: effectiveTheme,
    isFinisher: ins.isFinisher,
  });

  if (effectiveTheme === 'photo' && photoImg && isStory) {
    y += 90;
  } else if (isStory) {
    y += 18;
  } else {
    y += isBibFeed ? 0 : 4;
  }

  // 2. Official Finisher / Contributor Edition Pill
  drawPill(ctx, {
    x: padX,
    y,
    text: editionText,
    color: accentColor,
    bg: accentBg,
    border: accentColor,
    fontSize: isStory ? 22 : 19,
    padX: 22,
    h: isStory ? 46 : 40,
  });
  y += isStory ? 66 : isBibFeed ? 52 : 56;

  // 3. Runner Identity Row
  const avatarR = isStory ? 52 : isBibFeed ? 38 : 42;
  drawAvatar(ctx, avatarImg, member.name || member.handle, padX + avatarR, y + avatarR, avatarR, palette, accentColor);
  const textX = padX + avatarR * 2 + 26;
  const maxNameW = cw - (avatarR * 2 + 26);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink;
  const upName = String(member.name || member.handle).toUpperCase();
  fitFontSize(ctx, upName, 900, isStory ? 66 : 52, 36, DISPLAY_FONT, maxNameW);
  ctx.fillText(truncateText(ctx, upName, maxNameW), textX, y + 2);

  const subParts = [];
  if (showHandle) subParts.push(`@${member.handle}`);
  if (member.basedIn) subParts.push(member.basedIn);
  if (ins.crewRank) subParts.push(`#${ins.crewRank} of ${ins.crew.activeCount} active`);
  ctx.fillStyle = palette.ink2;
  ctx.font = `500 ${isStory ? 23 : 21}px ${TEXT_FONT}`;
  ctx.fillText(truncateText(ctx, subParts.join('  ·  ') || 'SLUUP 7×7 Runner', maxNameW), textX, y + (isStory ? 68 : 54));
  ctx.restore();

  y += avatarR * 2 + (isStory ? 30 : isBibFeed ? 16 : 22);

  // 4. Earned Award Banner Card
  const awardH = isStory ? 112 : isBibFeed ? 96 : 100;
  fillRoundRect(ctx, padX, y, cw, awardH, 18, accentBg, accentColor, 2);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = accentColor;
  ctx.font = `800 ${isStory ? 18 : 16}px ${TEXT_FONT}`;
  ctx.fillText('7×7 SPECIAL AWARD', padX + 28, y + (isStory ? 16 : 13));

  ctx.fillStyle = palette.ink;
  const awardHeading = `${ins.award.badgeIcon}  ${ins.award.title}`;
  fitFontSize(ctx, awardHeading, 900, isStory ? 46 : 38, 26, DISPLAY_FONT, cw - 56);
  ctx.fillText(awardHeading, padX + 28, y + (isStory ? 38 : 31));

  ctx.fillStyle = palette.ink2;
  ctx.font = `500 ${isStory ? 20 : 18}px ${TEXT_FONT}`;
  ctx.fillText(truncateText(ctx, ins.award.subtitle, cw - 56), padX + 28, y + (isStory ? 80 : 68));
  ctx.restore();

  y += awardH + (isStory ? 26 : isBibFeed ? 14 : 18);

  // 5. Giant Hero Mileage Card + Real-World Comparison
  const heroH = isStory ? 268 : isBibFeed ? 196 : 212;
  fillRoundRect(ctx, padX, y, cw, heroH, 22, palette.surface, palette.border, 2);

  const hx = padX + 36;
  const hw = cw - 72;
  let hy = y + (isStory ? 26 : 18);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink2;
  ctx.font = `700 ${isStory ? 20 : 18}px ${TEXT_FONT}`;
  ctx.fillText('TOTAL 7×7 DISTANCE', hx, hy);

  ctx.textAlign = 'right';
  ctx.fillStyle = accentColor;
  ctx.font = `900 ${isStory ? 34 : 28}px ${DISPLAY_FONT}`;
  ctx.fillText(`${ins.crewSharePct.toFixed(1)}% OF CREW`, hx + hw, hy - 4);
  ctx.restore();

  hy += isStory ? 30 : 22;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const bigSize = isStory ? 164 : isBibFeed ? 122 : 132;
  ctx.fillStyle = palette.ink;
  ctx.font = `900 ${bigSize}px ${DISPLAY_FONT}`;
  const numStr = totalDisp.toFixed(1);
  ctx.fillText(numStr, hx, hy - 8);
  const numW = ctx.measureText(numStr).width;

  ctx.fillStyle = accentColor;
  ctx.font = `800 ${isStory ? 60 : 46}px ${DISPLAY_FONT}`;
  ctx.fillText(uShort, hx + numW + 16, hy + (isStory ? 74 : 52));
  ctx.restore();

  hy += isStory ? 160 : isBibFeed ? 116 : 126;

  // Real-world fun comparison tagline inside hero card
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink2;
  const compTags = [`= ${ins.distanceComparison}`];
  if (ins.climbComparison) compTags.push(ins.climbComparison);
  else if (ins.didChristmasRun) compTags.push('★ RAN ON CHRISTMAS DAY');
  const compStr = compTags.join('   ·   ');
  fitFontSize(ctx, compStr, 700, isStory ? 22 : 19, 15, TEXT_FONT, hw);
  ctx.fillText(compStr, hx, hy);
  ctx.restore();

  y += heroH + (isStory ? 26 : isBibFeed ? 14 : 18);

  // 6. Mon–Sun 7-Day Skyline Bar Chart
  ctx.save();
  ctx.fillStyle = palette.ink2;
  ctx.font = `700 ${isStory ? 20 : 18}px ${TEXT_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    ins.didChristmasRun ? 'YOUR 7-DAY SKYLINE  ·  ★ CHRISTMAS DAY RUN' : 'YOUR 7-DAY SKYLINE  ·  DEC 21–27',
    padX,
    y
  );
  ctx.restore();
  y += isStory ? 30 : 26;

  const skyH = isStory ? 248 : isBibFeed ? 164 : 184;
  drawSevenDaySkyline(ctx, {
    x: padX,
    y,
    w: cw,
    h: skyH,
    daily: ins.daily,
    dailyTargetMiles,
    units,
    palette,
    accentColor,
    isTransparent: false,
  });
  y += skyH + (isStory ? 26 : isBibFeed ? 14 : 18);

  // 7. 3-Column Insight Strip
  const statH = isStory ? 148 : isBibFeed ? 112 : 122;
  const statGap = 16;
  const statW = Math.floor((cw - statGap * 2) / 3);
  const stats = [
    {
      label: 'DAYS HIT',
      value: `${ins.daysCompleted} / 7`,
      sub: ins.bestStreak >= 7 ? 'PERFECT STREAK' : `${ins.bestStreak}-DAY STREAK`,
      highlight: accentColor,
    },
    {
      label: 'BIGGEST DAY',
      value: `${bigDayDisp.toFixed(1)} ${uShort}`,
      sub: ins.biggestDayLabel || 'SINGLE DAY',
      highlight: palette.ink,
    },
    {
      label: ins.thirdMetric.label,
      value: ins.thirdMetric.value,
      sub: ins.thirdMetric.sub || '',
      highlight: palette.ink,
    },
  ];

  stats.forEach((st, i) => {
    const sx = padX + i * (statW + statGap);
    fillRoundRect(ctx, sx, y, statW, statH, 16, palette.surface, palette.borderSoft || palette.border, 2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.ink2;
    ctx.font = `700 ${isStory ? 17 : 15}px ${TEXT_FONT}`;
    ctx.fillText(st.label, sx + 20, y + (isStory ? 18 : 14));

    ctx.fillStyle = st.highlight;
    const maxValSz = isStory ? 56 : 44;
    const fitted = fitFontSize(ctx, st.value, 900, maxValSz, 26, DISPLAY_FONT, statW - 36);
    ctx.fillText(st.value, sx + 20, y + (isStory ? 44 : 36) + Math.round((maxValSz - fitted) * 0.25));

    if (st.sub) {
      ctx.fillStyle = palette.ink3;
      ctx.font = `700 ${isStory ? 16 : 14}px ${TEXT_FONT}`;
      ctx.fillText(truncateText(ctx, st.sub, statW - 36), sx + 20, y + statH - (isStory ? 30 : 24));
    }
    ctx.restore();
  });
  y += statH + (isStory ? 24 : 16);

  // 8. Story-only Crew Celebration Milestone Strip
  const footerY = isStory ? H - 255 : isBibFeed ? H - 150 : H - 96;
  if (isStory && y + 84 <= footerY - 14) {
    const crewH = 82;
    fillRoundRect(ctx, padX, y, cw, crewH, 16, palette.surfaceAlt, palette.borderSoft || palette.border, 1.5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const crewDisp = convertMiles(ins.crew.totalMiles, units).toFixed(1);
    const crewLine1 = `${String(clubName || 'SLUUP RUN CLUB').toUpperCase()} TOGETHER: ${crewDisp} ${uShort}  ·  ${ins.crew.activeCount} RUNNERS  ·  ${ins.crew.finishersCount} FINISHERS`;
    ctx.fillStyle = palette.ink;
    fitFontSize(ctx, crewLine1, 800, 21, 15, TEXT_FONT, cw - 36);
    ctx.fillText(crewLine1, padX + cw / 2, y + 29);

    const crewSub = ins.crew.crewClimbNote
      ? `${ins.crew.crewJourney}  ·  ${ins.crew.crewClimbNote}`
      : ins.crew.crewJourney;
    ctx.fillStyle = accentColor;
    ctx.font = `700 18px ${TEXT_FONT}`;
    ctx.fillText(truncateText(ctx, crewSub.toUpperCase(), cw - 36), padX + cw / 2, y + 57);
    ctx.restore();
  }

  // 9. Footer
  drawRecapFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    palette,
    leftLabel: showHandle ? `${siteHostLabel(clubName)}  ·  @${member.handle}` : siteHostLabel(clubName),
  });
}

export function buildRecapCaptionText({ member, members, dates, units = 'imperial', clubName = 'SLUUP Run Club' }) {
  const ins = computeRunner7x7Insights(member, members, dates, units);
  const uShort = distLabel(units);
  const dist = convertMiles(ins.totalMiles, units).toFixed(1);
  const crewDist = convertMiles(ins.crew.totalMiles, units).toFixed(1);
  const host = siteHostLabel(clubName);

  if (ins.isFinisher) {
    return `7×7 Challenge COMPLETE! ${dist} ${uShort} across 7 straight days (${ins.distanceComparison.toLowerCase()}) — earned "${ins.award.title}" with ${clubName} (${crewDist} ${uShort} together across ${ins.crew.activeCount} runners)! ${host}`;
  }
  return `Wrapped the ${clubName} 7×7 Challenge with ${dist} ${uShort} (${ins.daysCompleted}/7 days hit · "${ins.award.title}") — ${ins.crew.activeCount} of us logged ${crewDist} ${uShort} together! ${host}`;
}
