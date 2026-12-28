import { convertMiles, distLabel, elevUnitShort, num } from './utils.js';
import { computeRunner7x7Insights } from './recap-7x7-insights.js';

export const WRAPPED_PHOTOS = [
  { slide: 0, src: '/assets/wrapped-7x7/photo-2.jpg', focusY: 0.30, label: 'Green Lake Crew' },
  { slide: 1, src: '/assets/wrapped-7x7/photo-4.jpg', focusY: 0.32, label: 'Snowy Trail Grit' },
  { slide: 2, src: '/assets/wrapped-7x7/photo-7.jpg', focusY: 0.42, label: 'Boathouse Huddle' },
  { slide: 3, src: '/assets/wrapped-7x7/photo-6.jpg', focusY: 0.44, label: 'Alki Holiday Run' },
  { slide: 4, src: '/assets/wrapped-7x7/photo-3.jpg', focusY: 0.25, label: 'No Human Is Limited' },
  { slide: 5, src: '/assets/wrapped-7x7/photo-5.jpg', focusY: 0.28, label: 'Morning Crew' },
  { slide: 6, src: '/assets/wrapped-7x7/photo-8.jpg', focusY: 0.50, label: 'Seattle Skyline' },
  { slide: 7, src: '/assets/wrapped-7x7/photo-1.jpg', focusY: 0.38, label: 'Green Lake Finishers' },
];

const DISPLAY_FONT = '"Big Shoulders Display", Impact, "Arial Narrow", sans-serif';
const TEXT_FONT = '"Libre Franklin", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('900 120px "Big Shoulders Display"'),
        document.fonts.load('700 44px "Big Shoulders Display"'),
        document.fonts.load('700 26px "Libre Franklin"'),
        document.fonts.load('500 22px "Libre Franklin"'),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    // ignore
  }
}

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === 'undefined') return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 5000);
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

function fillGlass(ctx, x, y, w, h, r, fill, stroke, lw = 2) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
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

function drawCoverPhoto(ctx, img, w, h, focusY = 0.35) {
  if (!img) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#091510');
    g.addColorStop(1, '#12261D');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (w - dw) / 2;
  const dy = -(dh - h) * focusY;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawPill(ctx, { x, y, text, color, bg, border, align = 'left', fontSize = 22, h = 48, padX = 24 }) {
  ctx.save();
  ctx.font = `800 ${fontSize}px ${TEXT_FONT}`;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = align === 'center' ? x - pw / 2 : x;
  fillGlass(ctx, px, y, pw, h, 999, bg, border, 2);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + pw / 2, y + h / 2 + 1);
  ctx.restore();
  return pw;
}

function drawWrappedFooter(ctx, { x, y, w, leftLabel }) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  const ty = y + 26;
  ctx.textBaseline = 'middle';
  ctx.font = `800 22px ${TEXT_FONT}`;
  const stravaW = ctx.measureText('STRAVA').width;
  ctx.font = `600 18px ${TEXT_FONT}`;
  const pbsW = ctx.measureText('POWERED BY ').width;

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244, 247, 244, 0.85)';
  ctx.font = `600 21px ${TEXT_FONT}`;
  ctx.fillText(truncateText(ctx, leftLabel, w - stravaW - pbsW - 22), x, ty);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FC5200';
  ctx.font = `800 22px ${TEXT_FONT}`;
  ctx.fillText('STRAVA', x + w, ty);

  ctx.fillStyle = 'rgba(244, 247, 244, 0.78)';
  ctx.font = `600 18px ${TEXT_FONT}`;
  ctx.fillText('POWERED BY ', x + w - stravaW - 3, ty);
  ctx.restore();
}

export function buildCrewSuperlatives(members = [], dates = [], units = 'imperial') {
  const uShort = distLabel(units).toUpperCase();
  const active = members.filter((m) => (Number(m.totalMiles) || 0) > 0);
  if (!active.length) return [];
  const insightsAll = active.map((m) => computeRunner7x7Insights(m, members, dates, units));

  const distLeader = [...insightsAll].sort((a, b) => b.totalMiles - a.totalMiles)[0];
  const bigDayLeader = [...insightsAll].sort((a, b) => b.biggestDayMiles - a.biggestDayMiles)[0];
  const elevLeader = [...insightsAll].sort((a, b) => b.totalElevationFt - a.totalElevationFt)[0];
  const metronomes = insightsAll.filter((i) => i.isFinisher && i.spreadMiles <= 1.65);
  const xmasRunners = insightsAll.filter((i) => i.didChristmasRun);

  const items = [
    {
      k: '★ DISTANCE LEADER',
      who: distLeader.member.name || distLeader.member.handle,
      val: `${convertMiles(distLeader.totalMiles, units).toFixed(1)} ${uShort}`,
      sub: distLeader.distanceComparison,
    },
    {
      k: '⚡ BIGGEST SINGLE DAY',
      who: bigDayLeader.member.name || bigDayLeader.member.handle,
      val: `${convertMiles(bigDayLeader.biggestDayMiles, units).toFixed(1)} ${uShort}`,
      sub: bigDayLeader.biggestDayLabel || 'SINGLE DAY',
    },
  ];
  if (elevLeader && elevLeader.totalElevationFt > 0) {
    const eVal = units === 'metric' ? Math.round(elevLeader.totalElevationFt * 0.3048) : elevLeader.totalElevationFt;
    items.push({
      k: '▲ MOUNTAIN GOAT',
      who: elevLeader.member.name || elevLeader.member.handle,
      val: `${num(eVal)} ${elevUnitShort(units).toUpperCase()}`,
      sub: elevLeader.climbComparison || 'MOST CLIMB',
    });
  }
  if (metronomes.length) {
    items.push({
      k: '◆ THE METRONOMES',
      who: metronomes.map((i) => i.member.name || i.member.handle).join(', '),
      val: '7 / 7',
      sub: 'LOCKED ON 7 MI/DAY',
    });
  }
  if (xmasRunners.length) {
    items.push({
      k: '🎄 CHRISTMAS DAY CREW',
      who: `${xmasRunners.length} of ${active.length} runners logged miles on Dec 25`,
      val: `${xmasRunners.length} RUNNERS`,
      sub: 'DEC 25 GRIT',
    });
  }
  return items;
}

export async function renderWrappedSlideCanvas(canvas, opts) {
  const {
    slideIndex = 0,
    member,
    members = [],
    dates = [],
    units = 'imperial',
    clubName = 'SLUUP Run Club',
  } = opts;

  await ensureFonts();
  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const ins = computeRunner7x7Insights(member, members, dates, units);
  const photoMeta = WRAPPED_PHOTOS[slideIndex] || WRAPPED_PHOTOS[0];
  const bgImg = await loadImg(photoMeta.src);

  const accent = ins.isFinisher ? '#F0C66B' : '#8BF08B';
  const accentBg = ins.isFinisher ? 'rgba(240, 198, 107, 0.22)' : 'rgba(139, 240, 139, 0.20)';
  const uShort = distLabel(units).toUpperCase();
  const padX = 74;
  const cw = W - padX * 2;

  // 1. Background photo + dual editorial scrim
  drawCoverPhoto(ctx, bgImg, W, H, photoMeta.focusY);

  const deepScrim = slideIndex === 5 || slideIndex === 6;
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  if (deepScrim) {
    scrim.addColorStop(0, 'rgba(6, 14, 10, 0.86)');
    scrim.addColorStop(0.28, 'rgba(6, 14, 10, 0.62)');
    scrim.addColorStop(0.65, 'rgba(6, 14, 10, 0.82)');
    scrim.addColorStop(1, 'rgba(5, 11, 8, 0.96)');
  } else {
    scrim.addColorStop(0, 'rgba(6, 14, 10, 0.80)');
    scrim.addColorStop(0.24, 'rgba(6, 14, 10, 0.28)');
    scrim.addColorStop(0.50, 'rgba(6, 14, 10, 0.44)');
    scrim.addColorStop(0.76, 'rgba(6, 14, 10, 0.88)');
    scrim.addColorStop(1, 'rgba(5, 11, 8, 0.97)');
  }
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  const bloom = ctx.createRadialGradient(W * 0.5, H * 0.16, 20, W * 0.5, H * 0.16, W * 0.72);
  bloom.addColorStop(0, ins.isFinisher ? 'rgba(240, 198, 107, 0.20)' : 'rgba(122, 208, 122, 0.20)');
  bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, W, H);

  // Top safe-zone brand eyebrow
  ctx.save();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(padX + 10, 214, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 40px ${DISPLAY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${String(clubName).toUpperCase()}  ·  7×7 WRAPPED`, padX + 30, 216);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244, 247, 244, 0.78)';
  ctx.font = `700 20px ${TEXT_FONT}`;
  ctx.fillText('DEC 21–27, 2026', W - padX, 216);
  ctx.restore();

  const footerY = H - 220;
  const host =
    typeof window !== 'undefined' && window.location?.host && !/^(localhost|127\.0\.0\.1)/i.test(window.location.host)
      ? `${window.location.host}/7x7`
      : `${clubName} · /7x7`;

  // Slide-specific high-end composition
  if (slideIndex === 0) {
    let y = 1090;
    drawPill(ctx, {
      x: padX,
      y,
      text: ins.isFinisher
        ? `★  OFFICIAL 7×7 FINISHER${ins.finisherNumber ? ` · #${String(ins.finisherNumber).padStart(2, '0')}` : ''}`
        : '✦  SLUUP 7×7 CREW CONTRIBUTOR',
      color: accent,
      bg: accentBg,
      border: accent,
    });
    y += 72;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 138px ${DISPLAY_FONT}`;
    ctx.fillText('YOU SHOWED UP.', padX, y);
    y += 142;

    ctx.fillStyle = accent;
    const upName = String(member.name || member.handle).toUpperCase();
    fitFontSize(ctx, upName, 900, 76, 44, DISPLAY_FONT, cw);
    ctx.fillText(upName, padX, y);
    y += 96;

    fillGlass(ctx, padX, y, cw, 166, 22, 'rgba(10, 20, 15, 0.76)', 'rgba(255, 255, 255, 0.22)', 2);
    ctx.fillStyle = 'rgba(220, 232, 225, 0.85)';
    ctx.font = `700 21px ${TEXT_FONT}`;
    ctx.fillText('7 HOLIDAY DAYS · ONE UNSTOPPABLE CREW', padX + 34, y + 30);

    const crewMi = convertMiles(ins.crew.totalMiles, units).toFixed(1);
    const line2 = `${crewMi} ${uShort}  ·  ${ins.crew.activeCount} RUNNERS  ·  ${ins.crew.finishersCount} FINISHERS`;
    ctx.fillStyle = '#FFFFFF';
    fitFontSize(ctx, line2, 900, 52, 30, DISPLAY_FONT, cw - 68);
    ctx.fillText(line2, padX + 34, y + 66);

    ctx.fillStyle = accent;
    ctx.font = `700 22px ${TEXT_FONT}`;
    ctx.fillText(ins.crew.crewJourney.toUpperCase(), padX + 34, y + 124);
    ctx.restore();
  } else if (slideIndex === 1) {
    let y = 1040;
    drawPill(ctx, { x: padX, y, text: `${String(member.name || member.handle).toUpperCase()} · BY THE NUMBERS`, color: accent, bg: accentBg, border: accent });
    y += 70;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const distStr = convertMiles(ins.totalMiles, units).toFixed(1);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 220px ${DISPLAY_FONT}`;
    ctx.fillText(distStr, padX, y - 16);
    const dw = ctx.measureText(distStr).width;
    ctx.fillStyle = accent;
    ctx.font = `800 76px ${DISPLAY_FONT}`;
    ctx.fillText(uShort, padX + dw + 18, y + 102);
    y += 210;

    const cards = [
      { lbl: 'EQUIVALENT TO', val: ins.distanceComparison, sub: 'IN 7 DAYS', hi: accent },
      { lbl: 'CREW SHARE', val: `${ins.crewSharePct.toFixed(1)}%`, sub: `OF ${convertMiles(ins.crew.totalMiles, units).toFixed(0)} ${uShort}`, hi: '#FFFFFF' },
      { lbl: 'CREW RANK', val: `#${ins.crewRank || 1}`, sub: `OF ${ins.crew.activeCount} ACTIVE`, hi: '#FFFFFF' },
    ];
    const gap = 18;
    const cardW = Math.floor((cw - gap * 2) / 3);
    cards.forEach((c, i) => {
      const cx = padX + i * (cardW + gap);
      fillGlass(ctx, cx, y, cardW, 184, 20, 'rgba(10, 20, 15, 0.78)', 'rgba(255, 255, 255, 0.20)', 2);
      ctx.fillStyle = 'rgba(205, 220, 211, 0.82)';
      ctx.font = `700 18px ${TEXT_FONT}`;
      ctx.fillText(c.lbl, cx + 22, y + 24);
      ctx.fillStyle = c.hi;
      fitFontSize(ctx, c.val, 900, 56, 26, DISPLAY_FONT, cardW - 40);
      ctx.fillText(c.val, cx + 22, y + 60);
      ctx.fillStyle = 'rgba(205, 220, 211, 0.75)';
      ctx.font = `700 17px ${TEXT_FONT}`;
      ctx.fillText(c.sub, cx + 22, y + 138);
    });
    ctx.restore();
  } else if (slideIndex === 2) {
    let y = 960;
    drawPill(ctx, { x: padX, y, text: 'YOUR 7-DAY SKYLINE', color: accent, bg: accentBg, border: accent });
    y += 68;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 84px ${DISPLAY_FONT}`;
    ctx.fillText('SEVEN DAYS. ZERO QUIT.', padX, y);
    y += 100;

    const boxH = 340;
    fillGlass(ctx, padX, y, cw, boxH, 24, 'rgba(10, 20, 15, 0.80)', 'rgba(255, 255, 255, 0.22)', 2);
    const maxV = Math.max(8, ...ins.daily.map((d) => d.miles || 0));
    const innerPad = 34;
    const innerW = cw - innerPad * 2;
    const barGap = 18;
    const colW = (innerW - barGap * 6) / 7;
    const barAreaH = 190;
    const baseY = y + 68 + barAreaH;

    ins.daily.forEach((d, idx) => {
      const cx = padX + innerPad + idx * (colW + barGap);
      const bw = Math.min(58, colW - 14);
      const bx = cx + (colW - bw) / 2;
      const mid = cx + colW / 2;
      const bh = d.miles > 0 ? Math.max(16, Math.round((d.miles / maxV) * barAreaH)) : 8;
      fillGlass(
        ctx,
        bx,
        baseY - bh,
        bw,
        bh,
        10,
        d.completed ? accent : d.miles > 0 ? 'rgba(240, 198, 107, 0.52)' : 'rgba(255, 255, 255, 0.16)',
        null
      );
      ctx.textAlign = 'center';
      if (d.miles > 0) {
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = d.isChristmas ? '#F0C66B' : '#FFFFFF';
        ctx.font = `800 22px ${TEXT_FONT}`;
        ctx.fillText(convertMiles(d.miles, units).toFixed(1), mid, baseY - bh - 8);
      }
      ctx.textBaseline = 'top';
      ctx.fillStyle = d.isChristmas ? '#F0C66B' : 'rgba(231, 236, 232, 0.85)';
      ctx.font = `700 18px ${TEXT_FONT}`;
      ctx.fillText(d.dow.toUpperCase(), mid, baseY + 14);
      ctx.fillText(d.isChristmas ? '25 ★' : String(d.day), mid, baseY + 38);
    });
    y += boxH + 24;

    fillGlass(ctx, padX, y, cw, 112, 20, accentBg, accent, 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.font = `800 20px ${TEXT_FONT}`;
    ctx.fillText('BIGGEST SINGLE DAY', padX + 30, y + 36);
    ctx.fillStyle = '#FFFFFF';
    const bigLine = `${convertMiles(ins.biggestDayMiles, units).toFixed(1)} ${uShort}${ins.biggestDayLabel ? `  ·  ${ins.biggestDayLabel}` : ''}`;
    ctx.font = `900 44px ${DISPLAY_FONT}`;
    ctx.fillText(bigLine, padX + 30, y + 76);
    ctx.restore();
  } else if (slideIndex === 3) {
    let y = 1040;
    fillGlass(ctx, padX, y, cw, 470, 28, 'rgba(10, 20, 15, 0.80)', accent, 3);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.font = `800 22px ${TEXT_FONT}`;
    ctx.fillText('7×7 SPECIAL AWARD UNLOCKED', W / 2, y + 40);

    // Medal circle
    ctx.beginPath();
    ctx.arc(W / 2, y + 136, 54, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#0B1611';
    ctx.font = `900 54px ${TEXT_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(ins.award.badgeIcon, W / 2, y + 138);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    fitFontSize(ctx, ins.award.title, 900, 96, 52, DISPLAY_FONT, cw - 80);
    ctx.fillText(ins.award.title, W / 2, y + 216);

    ctx.fillStyle = 'rgba(235, 242, 238, 0.90)';
    fitFontSize(ctx, ins.award.subtitle, 600, 27, 19, TEXT_FONT, cw - 80);
    ctx.fillText(ins.award.subtitle, W / 2, y + 324);

    if (ins.didChristmasRun) {
      drawPill(ctx, {
        x: W / 2,
        y: y + 382,
        text: `★  CHRISTMAS DAY RUN: ${convertMiles(ins.christmasDayMiles, units).toFixed(1)} ${uShort}`,
        color: '#F0C66B',
        bg: 'rgba(240, 198, 107, 0.20)',
        border: '#F0C66B',
        align: 'center',
        fontSize: 20,
      });
    }
    ctx.restore();
  } else if (slideIndex === 4) {
    let y = 1000;
    drawPill(ctx, { x: padX, y, text: 'NO EXCUSES · INSIDE OR OUT', color: accent, bg: accentBg, border: accent });
    y += 68;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 94px ${DISPLAY_FONT}`;
    ctx.fillText('NO HUMAN IS LIMITED.', padX, y);
    y += 112;

    const avgDisp = convertMiles(ins.avgMilesPerActiveDay, units).toFixed(1);
    const items = [
      { lbl: '7-MILE DAYS HIT', val: `${ins.daysCompleted} / 7`, sub: `${ins.activeDaysCount} ACTIVE DAYS`, hi: accent },
      { lbl: 'BEST STREAK', val: `${ins.bestStreak} DAYS`, sub: ins.bestStreak >= 7 ? 'PERFECT WEEK' : 'CONSECUTIVE 7+ MI', hi: '#FFFFFF' },
      { lbl: 'TIME ON FEET', val: ins.timeOnFeet ? ins.timeOnFeet.toUpperCase() : `${avgDisp} ${uShort}/DAY`, sub: ins.timeOnFeet ? 'MOVING TIME' : 'AVG PER RUN', hi: '#FFFFFF' },
      { lbl: ins.thirdMetric.label, val: ins.thirdMetric.value, sub: ins.thirdMetric.sub || '7×7 GRIT', hi: accent },
    ];
    const gap = 18;
    const cardW = Math.floor((cw - gap) / 2);
    const cardH = 178;
    items.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = padX + col * (cardW + gap);
      const cy = y + row * (cardH + gap);
      fillGlass(ctx, cx, cy, cardW, cardH, 22, 'rgba(10, 20, 15, 0.80)', 'rgba(255, 255, 255, 0.20)', 2);
      ctx.fillStyle = 'rgba(205, 220, 211, 0.82)';
      ctx.font = `700 19px ${TEXT_FONT}`;
      ctx.fillText(it.lbl, cx + 26, cy + 24);
      ctx.fillStyle = it.hi;
      fitFontSize(ctx, it.val, 900, 66, 36, DISPLAY_FONT, cardW - 52);
      ctx.fillText(it.val, cx + 26, cy + 56);
      ctx.fillStyle = 'rgba(205, 220, 211, 0.75)';
      ctx.font = `700 18px ${TEXT_FONT}`;
      ctx.fillText(it.sub, cx + 26, cy + 132);
    });
    ctx.restore();
  } else if (slideIndex === 5) {
    // ALL 15 PARTICIPANTS WITH STATS!
    let y = 278;
    drawPill(ctx, {
      x: padX,
      y,
      text: `THE CREW THAT DID IT · ${ins.crew.activeCount} RUNNERS · ${convertMiles(ins.crew.totalMiles, units).toFixed(1)} ${uShort}`,
      color: '#F0C66B',
      bg: 'rgba(240, 198, 107, 0.20)',
      border: '#F0C66B',
      fontSize: 20,
    });
    y += 68;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 84px ${DISPLAY_FONT}`;
    ctx.fillText('EVERY SINGLE RUNNER.', padX, y);
    y += 96;

    const runners = ins.crew.sortedActive;
    const availH = footerY - y - 24;
    const useTwoCol = runners.length > 9;
    const cols = useTwoCol ? 2 : 1;
    const rows = Math.ceil(runners.length / cols);
    const colGap = 16;
    const rowGap = 12;
    const cellW = cols === 2 ? Math.floor((cw - colGap) / 2) : cw;
    const cellH = Math.min(126, Math.max(76, Math.floor((availH - rowGap * Math.max(0, rows - 1)) / rows)));

    runners.forEach((r, idx) => {
      const rIns = computeRunner7x7Insights(r, members, dates, units);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const rx = padX + col * (cellW + colGap);
      const ry = y + row * (cellH + rowGap);
      const isHighlight = r.handle === member.handle;
      fillGlass(
        ctx,
        rx,
        ry,
        cellW,
        cellH,
        16,
        isHighlight ? 'rgba(240, 198, 107, 0.22)' : 'rgba(10, 20, 15, 0.80)',
        isHighlight ? '#F0C66B' : 'rgba(255, 255, 255, 0.18)',
        isHighlight ? 2.5 : 1.5
      );
      const cy = ry + cellH / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = idx === 0 ? '#F0C66B' : idx === 1 ? '#FFFFFF' : idx === 2 ? '#D49363' : 'rgba(205,220,211,0.65)';
      ctx.font = `900 ${cellH < 94 ? 32 : 38}px ${DISPLAY_FONT}`;
      ctx.fillText(String(idx + 1), rx + 28, cy + 2);

      // Right mileage + X/7 badge
      const pillW = 56;
      const pillH = 28;
      const pillX = rx + cellW - 14 - pillW;
      fillGlass(
        ctx,
        pillX,
        cy - pillH / 2,
        pillW,
        pillH,
        999,
        rIns.isFinisher ? '#F0C66B' : 'rgba(122, 208, 122, 0.20)',
        rIns.isFinisher ? '#F0C66B' : 'rgba(122, 208, 122, 0.45)',
        1.5
      );
      ctx.fillStyle = rIns.isFinisher ? '#0B1611' : '#8BF08B';
      ctx.font = `800 15px ${TEXT_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${rIns.daysCompleted}/7`, pillX + pillW / 2, cy + 1);

      const miStr = `${convertMiles(rIns.totalMiles, units).toFixed(1)}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${cellH < 94 ? 34 : 40}px ${DISPLAY_FONT}`;
      ctx.fillText(miStr, pillX - 10, cy + 2);
      const miW = ctx.measureText(miStr).width;

      const nx = rx + 54;
      const maxNW = Math.max(80, pillX - 10 - miW - 10 - nx);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${cellH < 94 ? 20 : 23}px ${TEXT_FONT}`;
      ctx.fillText(truncateText(ctx, r.name || r.handle, maxNW), nx, ry + Math.round(cellH * 0.18));

      ctx.fillStyle = rIns.isFinisher ? '#F0C66B' : '#8BF08B';
      ctx.font = `700 ${cellH < 94 ? 14 : 16}px ${TEXT_FONT}`;
      ctx.fillText(truncateText(ctx, rIns.award.title, maxNW), nx, ry + Math.round(cellH * 0.56));
    });
    ctx.restore();
  } else if (slideIndex === 6) {
    let y = 760;
    drawPill(ctx, { x: padX, y, text: 'SLUUP CREW HALL OF FAME', color: '#F0C66B', bg: 'rgba(240, 198, 107, 0.22)', border: '#F0C66B' });
    y += 68;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 88px ${DISPLAY_FONT}`;
    ctx.fillText('WEEK LEGENDS.', padX, y);
    y += 102;

    const supers = buildCrewSuperlatives(members, dates, units);
    const gap = 16;
    const cardH = Math.min(134, Math.floor((footerY - y - 24 - gap * Math.max(0, supers.length - 1)) / Math.max(1, supers.length)));
    supers.forEach((s, idx) => {
      const cy = y + idx * (cardH + gap);
      fillGlass(ctx, padX, cy, cw, cardH, 20, 'rgba(10, 20, 15, 0.80)', 'rgba(255, 255, 255, 0.20)', 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F0C66B';
      ctx.font = `800 18px ${TEXT_FONT}`;
      ctx.fillText(s.k, padX + 28, cy + 20);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 28px ${TEXT_FONT}`;
      ctx.fillText(truncateText(ctx, s.who, cw - 300), padX + 28, cy + 54);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 50px ${DISPLAY_FONT}`;
      ctx.fillText(s.val, padX + cw - 28, cy + 18);

      ctx.fillStyle = 'rgba(205, 220, 211, 0.78)';
      ctx.font = `700 17px ${TEXT_FONT}`;
      ctx.fillText(s.sub, padX + cw - 28, cy + 78);
    });
    ctx.restore();
  } else {
    // Slide 7: Finale Card
    let y = 980;
    fillGlass(ctx, padX, y, cw, 590, 28, 'rgba(10, 20, 15, 0.82)', accent, 3);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    drawPill(ctx, {
      x: W / 2,
      y: y + 36,
      text: ins.isFinisher
        ? `★  7×7 FINISHER${ins.finisherNumber ? ` · #${String(ins.finisherNumber).padStart(2, '0')}` : ''}  ·  2026`
        : '✦  SLUUP 7×7 WRAPPED · 2026',
      color: accent,
      bg: accentBg,
      border: accent,
      align: 'center',
    });

    const upName = String(member.name || member.handle).toUpperCase();
    ctx.fillStyle = '#FFFFFF';
    fitFontSize(ctx, upName, 900, 92, 48, DISPLAY_FONT, cw - 72);
    ctx.fillText(upName, W / 2, y + 112);

    ctx.fillStyle = accent;
    ctx.font = `800 26px ${TEXT_FONT}`;
    ctx.fillText(`${ins.award.badgeIcon}  ${ins.award.title}`, W / 2, y + 216);

    const bigDist = `${convertMiles(ins.totalMiles, units).toFixed(1)} ${uShort}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 132px ${DISPLAY_FONT}`;
    ctx.fillText(bigDist, W / 2, y + 260);

    ctx.fillStyle = 'rgba(235, 242, 238, 0.88)';
    const sumLine = `${ins.daysCompleted}/7 DAYS HIT   ·   ${ins.distanceComparison}   ·   ${ins.crewSharePct.toFixed(1)}% OF CREW`;
    fitFontSize(ctx, sumLine, 700, 22, 16, TEXT_FONT, cw - 68);
    ctx.fillText(sumLine, W / 2, y + 412);

    ctx.fillStyle = accent;
    const crewFoot = `SLUUP RUN CLUB: ${convertMiles(ins.crew.totalMiles, units).toFixed(1)} ${uShort} · ${ins.crew.activeCount} RUNNERS · ${ins.crew.finishersCount} FINISHERS`;
    fitFontSize(ctx, crewFoot, 800, 21, 15, TEXT_FONT, cw - 68);
    ctx.fillText(crewFoot, W / 2, y + 482);

    ctx.fillStyle = 'rgba(205, 220, 211, 0.78)';
    ctx.font = `600 20px ${TEXT_FONT}`;
    ctx.fillText(ins.crew.crewJourney.toUpperCase(), W / 2, y + 522);
    ctx.restore();
  }

  drawWrappedFooter(ctx, {
    x: padX,
    y: footerY,
    w: cw,
    leftLabel: `${host}  ·  @${member.handle}`,
  });
}
