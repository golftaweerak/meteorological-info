/**
 * Mode 1 Renderer — 1A: Weather Radar (dBZ / Doppler) & Vertical Cb Cross-section
 *                   1B: Satellite Channels (VIS / IR / WV) Dual-band Space vs Atmosphere
 * Strictly ZERO ctx.roundRect calls! Uses Halton Float32Array rain particles & Bezier clouds.
 */

import { getRadarStormCells, computeRadarProbe, computeSatelliteChannel } from '../core/physics-remote-sensing.js?v=46';
import {
  halton,
  getCleanLabelColors,
  flushCleanLabels,
  drawCleanLabel,
  drawThailandOutline,
  drawAnvilCbCloud,
  drawLowBezierCloud,
  drawCirrusBezier,
  drawSoftAnvilCb,
  drawSoftLowCloud,
  drawSoftCirrus,
  getSoftCloudStamp
} from './backdrop.js?v=46';
import { drawAsiaThailandBasemap } from '../../share/realworld/cartography-engine.js?v=13';

const RAIN_N = 32;
const rainSeed = new Float32Array(RAIN_N * 2);
for (let i = 0; i < RAIN_N; i += 1) {
  rainSeed[i * 2] = halton(i + 1, 2);
  rainSeed[i * 2 + 1] = halton(i + 1, 3);
}

let lastRadarDisc = null;
export function getLastRadarDisc() {
  return lastRadarDisc;
}

function render1ARadar(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const anim = state.playing ? timeSec : 0.2;
  const probe = computeRadarProbe(state);
  const cells = getRadarStormCells(state.stormIntensityDbz, {
    radarTimeSec: state.radarTimeSec || 0,
    stormSpeedMs: state.stormSpeedMs,
    stormDirDeg: state.stormDirDeg
  });

  const showCross = !narrow && h >= 210;
  const discZoneW = showCross ? w * 0.54 : w;
  const cx = x + discZoneW * 0.5;
  const cy = y + h * 0.50;
  const r = Math.max(58, Math.min(discZoneW * 0.42, h * 0.42));
  lastRadarDisc = { cx, cy, r };

  // Radar dark scope circle
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 17, 28, 0.92)' : 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Real Natural Earth 50m Thailand–Gulf–Andaman basemap inside radar scope (fallback to outline in Node)
  const scopeRect = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
  const bm = drawAsiaThailandBasemap(ctx, scopeRect, {
    bounds: [95.0, 5.2, 106.8, 21.0],
    isDark: true,
    dpr: opts.dpr || 1,
    highlightThailand: true
  });
  if (!bm.ready) {
    drawThailandOutline(ctx, cx - r * 0.92, cy - r * 0.92, r * 1.84, r * 1.84, 'rgba(16, 185, 129, 0.14)', 'rgba(52, 211, 153, 0.45)', 1.2);
  } else {
    ctx.fillStyle = 'rgba(4, 16, 24, 0.38)';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Range rings (80 / 160 / 240 km)
  if (state.layers?.showRangeRings !== false) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
    ctx.lineWidth = 1;
    [0.33, 0.66, 1.0].forEach((f) => {
      ctx.beginPath(); ctx.arc(cx, cy, r * f, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();
  }

  // Organic multi-lobe FBM storm echo cells (dBZ reflectivity OR Doppler velocity colors)
  const stormSpdMs = Math.max(0, Math.min(35, Number(state.stormSpeedMs ?? 12)));
  const windRadDopp = (((Number(state.stormDirDeg ?? 45)) - 90) * Math.PI) / 180;
  for (let ci = 0; ci < cells.length; ci += 1) {
    const c = cells[ci];
    const sx = cx + c.cx * r;
    const sy = cy + c.cy * r;
    const dbzFactor = Math.max(0.55, Math.min(1.15, 0.55 + ((c.peakDbz - 15) / 53) * 0.60));
    const sr = c.rOuter * r * dbzFactor;
    const lobes = 4;
    for (let lb = 0; lb < lobes; lb += 1) {
      const ang = halton(ci * 7 + lb + 1, 2) * Math.PI * 2;
      const off = lb === 0 ? 0 : sr * (0.18 + halton(ci * 5 + lb + 2, 3) * 0.28);
      const lx = sx + Math.cos(ang) * off;
      const ly = sy + Math.sin(ang) * off;
      const lr = sr * (lb === 0 ? 1.0 : (0.58 + halton(ci * 3 + lb + 3, 5) * 0.28));
      const grad = ctx.createRadialGradient(lx, ly, lr * 0.06, lx, ly, lr);
      if (state.dopplerMode) {
        const radToCell = Math.atan2(c.cy, c.cx);
        const radialDot = Math.cos(windRadDopp - radToCell);
        const vr = stormSpdMs * radialDot;
        const absVr = Math.abs(vr);
        const vFrac = Math.min(1, absVr / 16);
        const echoAlpha = Math.max(0.45, Math.min(1.0, dbzFactor));
        if (absVr < 1.5) {
          const a0 = (0.42 * echoAlpha).toFixed(2);
          const a1 = (0.20 * echoAlpha).toFixed(2);
          grad.addColorStop(0, `rgba(148, 163, 184, ${a0})`);
          grad.addColorStop(0.6, `rgba(100, 116, 139, ${a1})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        } else if (vr < 0) {
          const a0 = ((0.30 + 0.52 * vFrac) * echoAlpha).toFixed(2);
          const a1 = ((0.16 + 0.30 * vFrac) * echoAlpha).toFixed(2);
          grad.addColorStop(0, `rgba(6, 182, 212, ${a0})`);
          grad.addColorStop(0.55, `rgba(16, 185, 129, ${a1})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        } else {
          const a0 = ((0.30 + 0.52 * vFrac) * echoAlpha).toFixed(2);
          const a1 = ((0.16 + 0.30 * vFrac) * echoAlpha).toFixed(2);
          grad.addColorStop(0, `rgba(239, 68, 68, ${a0})`);
          grad.addColorStop(0.55, `rgba(245, 158, 11, ${a1})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        }
      } else if (c.peakDbz >= 55) {
        grad.addColorStop(0, lb === 0 ? 'rgba(168, 85, 247, 0.88)' : 'rgba(220, 38, 38, 0.72)');
        grad.addColorStop(0.32, 'rgba(220, 38, 38, 0.72)');
        grad.addColorStop(0.62, 'rgba(217, 119, 6, 0.54)');
        grad.addColorStop(0.84, 'rgba(16, 185, 129, 0.36)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else if (c.peakDbz >= 45) {
        grad.addColorStop(0, 'rgba(220, 38, 38, 0.74)');
        grad.addColorStop(0.45, 'rgba(217, 119, 6, 0.58)');
        grad.addColorStop(0.75, 'rgba(16, 185, 129, 0.40)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else if (c.peakDbz >= 30) {
        grad.addColorStop(0, 'rgba(217, 119, 6, 0.68)');
        grad.addColorStop(0.55, 'rgba(16, 185, 129, 0.42)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      } else {
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.58)');
        grad.addColorStop(0.65, 'rgba(16, 185, 129, 0.26)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle storm motion vector arrow on primary cell (visible even when paused)
  const spdMs = Math.max(0, Math.min(35, Number(state.stormSpeedMs ?? 12)));
  if (spdMs > 0 && cells.length > 0) {
    const c0 = cells[0];
    const ax0 = cx + c0.cx * r;
    const ay0 = cy + c0.cy * r;
    const windRad = (((Number(state.stormDirDeg ?? 45)) - 90) * Math.PI) / 180;
    const arrowLen = Math.max(20, Math.min(54, 16 + spdMs * 1.15));
    const ax1 = ax0 + Math.cos(windRad) * arrowLen;
    const ay1 = ay0 + Math.sin(windRad) * arrowLen;
    const headLen = 8;
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.82)';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ax0, ay0);
    ctx.lineTo(ax1, ay1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(ax1, ay1);
    ctx.lineTo(ax1 - headLen * Math.cos(windRad - 0.45), ay1 - headLen * Math.sin(windRad - 0.45));
    ctx.lineTo(ax1 - headLen * Math.cos(windRad + 0.45), ay1 - headLen * Math.sin(windRad + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Sweeping radar beam (rotates smoothly when playing, static angle when paused)
  const sweepAng = (anim * 1.1 - Math.PI * 0.35);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.92)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepAng) * r, cy + Math.sin(sweepAng) * r);
  ctx.stroke();

  const wedge = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  wedge.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
  wedge.addColorStop(1, 'rgba(52, 211, 153, 0.04)');
  ctx.fillStyle = wedge;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, sweepAng - 0.38, sweepAng);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Outer rim
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.65)' : 'rgba(5, 150, 105, 0.68)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

  // Probe crosshair
  const px = cx + probe.probeX * r;
  const py = cy + probe.probeY * r;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(px, py, 8, 0, Math.PI * 2);
  ctx.moveTo(px - 13, py); ctx.lineTo(px + 13, py);
  ctx.moveTo(px, py - 13); ctx.lineTo(px, py + 13);
  ctx.stroke();
  ctx.restore();

  const queue = [
    { text: state.dopplerMode ? 'โหมดดอปเพลอร์: สี=ความเร็วลม (ฟ้า=เข้าหา, เทา≈0, แดง=ออก)' : 'เรดาร์ตรวจอากาศ dBZ (แตะเลือกจุดตรวจ)', sx: cx, sy: cy - r - 12, priority: 1, opts: { fontSize: narrow ? 9.5 : 10.5, tier: 'primary' } },
    { text: `${probe.dbz} dBZ • ${probe.rainRateMmHr} mm/hr • ${probe.severityTh}`, sx: cx, sy: cy + r + 15, priority: 1, opts: { fontSize: narrow ? 10 : 11, tier: 'primary' } }
  ];

  // Right-side vertical cloud cross-section (multi-ridge terrain + Anvil Cb floating >= 22px above ridge)
  if (showCross) {
    const rx = x + w * 0.56;
    const rw = w * 0.41;
    const groundBaseY = y + h * 0.80;
    const ridgeTopY = groundBaseY - Math.min(34, h * 0.10);
    const cloudBaseY = ridgeTopY - 34; // strictly >= 22px above terrain ridge!
    const cloudH = Math.max(54, Math.min(130, (probe.dbz / 65) * (h * 0.46) + 28));
    const cbCenterX = rx + rw * 0.5;

    // Subtle backdrop with crisp Light-Mode contrast & altitude reference ticks (0 / 5 / 10 km)
    const bg = ctx.createLinearGradient(0, y + 20, 0, groundBaseY);
    bg.addColorStop(0, isDark ? 'rgba(6, 11, 25, 0.36)' : 'rgba(100, 116, 139, 0.28)');
    bg.addColorStop(0.55, isDark ? 'rgba(15, 23, 42, 0.26)' : 'rgba(148, 163, 184, 0.22)');
    bg.addColorStop(1, isDark ? 'rgba(6, 78, 59, 0.22)' : 'rgba(186, 230, 253, 0.42)');
    ctx.fillStyle = bg;
    ctx.fillRect(rx, y + 22, rw, groundBaseY - (y + 22));
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(30,41,59,0.22)';
    ctx.setLineDash([3, 4]);
    ctx.font = '600 9px Sarabun, sans-serif';
    ctx.fillStyle = isDark ? '#94a3b8' : '#334155';
    ctx.textAlign = 'left';
    for (const [frac, kmLbl] of [[0.14, '10 km'], [0.54, '5 km'], [0.96, '0 km']]) {
      const gy = y + 22 + frac * (groundBaseY - (y + 22));
      ctx.beginPath(); ctx.moveTo(rx, gy); ctx.lineTo(rx + rw, gy); ctx.stroke();
      ctx.fillText(kmLbl, rx + 4, gy - 3);
    }
    ctx.restore();

    // Multi-ridge curved terrain
    const tg = ctx.createLinearGradient(0, ridgeTopY, 0, groundBaseY + 20);
    tg.addColorStop(0, isDark ? '#065f46' : '#059669');
    tg.addColorStop(1, isDark ? '#0b221a' : '#047857');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(rx, groundBaseY + 18);
    ctx.lineTo(rx, groundBaseY);
    ctx.quadraticCurveTo(rx + rw * 0.22, ridgeTopY - 4, rx + rw * 0.42, groundBaseY - 12);
    ctx.quadraticCurveTo(rx + rw * 0.68, ridgeTopY + 4, rx + rw * 0.86, groundBaseY - 6);
    ctx.lineTo(rx + rw, groundBaseY);
    ctx.lineTo(rx + rw, groundBaseY + 18);
    ctx.closePath();
    ctx.fill();

    // Halton Float32Array rain streaks (density scales with dBZ)
    if (probe.dbz >= 15) {
      const nDrops = Math.max(4, Math.round(((probe.dbz - 10) / 55) * RAIN_N));
      ctx.strokeStyle = probe.dbz >= 45 ? 'rgba(125, 211, 252, 0.85)' : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = probe.dbz >= 45 ? 1.8 : 1.2;
      for (let i = 0; i < nDrops; i += 1) {
        const dx = cbCenterX - rw * 0.24 + rainSeed[i * 2] * (rw * 0.48);
        const t = (rainSeed[i * 2 + 1] + anim * 1.4) % 1;
        const dy = cloudBaseY + t * (groundBaseY - cloudBaseY - 12);
        ctx.beginPath();
        ctx.moveTo(dx, dy);
        ctx.lineTo(dx - 2, dy + 8);
        ctx.stroke();
      }
    }

    // Soft volumetric Anvil Cb or low cloud based on intensity (skip cloud when clear sky < 15 dBZ)
    if (probe.dbz >= 32) {
      drawSoftAnvilCb(ctx, cbCenterX, cloudBaseY, Math.min(rw * 0.78, 195), cloudH, isDark);
    } else if (probe.dbz >= 15) {
      drawSoftLowCloud(ctx, cbCenterX, cloudBaseY, Math.min(rw * 0.62, 150), Math.max(26, cloudH * 0.5), isDark);
    }

    if (state.layers?.showSecondaryLabels !== false) {
      queue.push({ text: 'ภาพตัดขวางเมฆ & ฝน ณ จุดตรวจ', sx: cbCenterX, sy: y + 14, priority: 2, opts: { fontSize: 11, tier: 'secondary' } });
    }
    const cloudHeightLabel = probe.dbz >= 45 ? 'ยอดเมฆสูง ~13 km' : (probe.dbz >= 30 ? 'ยอดเมฆสูง ~7 km' : (probe.dbz >= 15 ? 'ยอดเมฆสูง ~2.5 km' : 'ไร้ฝน / เมฆบาง'));
    queue.push({ text: probe.dopplerMode ? `${probe.dopplerDirTh} (${probe.dopplerMs} m/s)` : cloudHeightLabel, sx: cbCenterX, sy: groundBaseY + 26, priority: 1, opts: { fontSize: 10.5, tier: 'primary' } });
  }

  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 5, dropSecondary: narrow });
  return { probe, droppedLabels: 0, pillRects: 0 };
}

function render1BSatellite(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const sat = computeSatelliteChannel({ channel: state.satChannel, isDaytime: state.isDaytime, upperMoisturePct: state.upperMoisturePct });
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const padX = Math.max(14, w * 0.04);
  const colW = (w - padX * 2) / 4;

  // Top band: Spaceborne Satellite image swatch (grayscale brightness 0..100)
  const satTop = y + 28;
  const satH = Math.max(52, h * 0.28);
  const satBot = satTop + satH;

  // Bottom band: Atmospheric cross-section aligned directly under each column
  const atmoTop = satBot + 28;
  const groundY = y + h - 28;

  // Subtle atmosphere backdrop
  const bg = ctx.createLinearGradient(0, atmoTop, 0, groundY);
  bg.addColorStop(0, isDark ? 'rgba(6, 11, 25, 0.30)' : 'rgba(186, 230, 253, 0.45)');
  bg.addColorStop(1, isDark ? 'rgba(14, 116, 144, 0.16)' : 'rgba(224, 242, 254, 0.65)');
  ctx.fillStyle = bg;
  ctx.fillRect(x + padX, atmoTop, w - padX * 2, groundY - atmoTop);

  // Ground / sea base strip
  ctx.fillStyle = isDark ? '#065f46' : '#059669';
  ctx.fillRect(x + padX, groundY, w - padX * 2, 10);

  const queue = [
    { text: `ภาพดาวเทียม: ${sat.nameTh} • ${sat.isDaytime ? 'กลางวัน' : 'กลางคืน'}`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 10.5 : 12, tier: 'primary' } }
  ];

  sat.objects.forEach((obj, i) => {
    const cx = x + padX + i * colW + colW * 0.5;
    const bx = x + padX + i * colW + 4;
    const bw = colW - 8;

    // Satellite pixel brightness swatch + soft FBM cloud-top texture
    const lum = Math.round((obj.brightness / 100) * 245);
    ctx.fillStyle = `rgb(${Math.round(lum * 0.35)},${Math.round(lum * 0.38)},${Math.round(lum * 0.42)})`;
    ctx.fillRect(bx, satTop, bw, satH);
    const stamp = getSoftCloudStamp();
    if (stamp && typeof ctx.drawImage === 'function' && obj.brightness > 5) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, satTop, bw, satH);
      ctx.clip();
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(bx, satTop, bw, satH);
      const puffs = obj.id === 'surface' ? 3 : 6;
      for (let p = 0; p < puffs; p += 1) {
        const px = bx + halton(p + i * 5 + 1, 2) * bw;
        const py = satTop + halton(p + i * 3 + 2, 3) * satH;
        const pw = bw * (obj.id === 'cirrus' ? 0.78 : 0.60);
        const ph = satH * (obj.id === 'cirrus' ? 0.44 : 0.68);
        ctx.globalAlpha = Math.min(0.65, (obj.brightness / 100) * 0.55);
        ctx.drawImage(stamp, px - pw * 0.5, py - ph * 0.5, pw, ph);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(bx, satTop, bw, satH);
    }
    ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.25)' : 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, satTop, bw, satH);

    // Brightness % inside swatch with guaranteed high-contrast text (flip to dark ink above ~43% lum)
    const textInk = lum > 110 ? '#0f172a' : '#f8fafc';
    const textHalo = lum > 110 ? 'rgba(248,250,252,0.88)' : 'rgba(6,11,25,0.88)';
    drawCleanLabel(ctx, `${obj.brightness}%`, cx, satTop + satH * 0.44, stageRect, { isDark, color: textInk, haloColor: textHalo, fontSize: narrow ? 11 : 13, tier: 'primary' });
    if (!narrow && state.layers?.showSecondaryLabels !== false) {
      const shortNote = obj.noteTh.replace(/\s*\(.*?\)/g, '');
      drawCleanLabel(ctx, shortNote.length > 14 ? shortNote.slice(0, 12) : shortNote, cx, satTop + satH * 0.76, stageRect, { isDark, color: textInk, haloColor: textHalo, fontSize: 9.5, tier: 'secondary' });
    }

    // Matching soft volumetric cloud in atmospheric cross-section directly below
    const cloudBase = groundY - 24;
    if (obj.id === 'cb') {
      drawSoftAnvilCb(ctx, cx, cloudBase, Math.min(bw * 0.92, 118), Math.max(46, (groundY - atmoTop) * 0.78), isDark);
    } else if (obj.id === 'stratus') {
      drawSoftLowCloud(ctx, cx, groundY - 22, Math.min(bw * 0.90, 110), 22, isDark);
    } else if (obj.id === 'cirrus') {
      drawSoftCirrus(ctx, cx, atmoTop + (groundY - atmoTop) * 0.22, Math.min(bw * 0.92, 116), 20, isDark);
    }

    queue.push({ text: obj.shortTh, sx: cx, sy: satBot + 14, priority: 1, opts: { fontSize: narrow ? 9.5 : 10.5, tier: 'primary' } });
    queue.push({ text: `${obj.altKm} km • ${obj.topTempC > 0 ? '+' : ''}${obj.topTempC}°C`, sx: cx, sy: groundY + 18, priority: 1, opts: { fontSize: narrow ? 9 : 10, tier: 'primary' } });
  });

  if (!narrow && state.layers?.showSecondaryLabels !== false) {
    drawCleanLabel(ctx, 'มุมมองดาวเทียม', x + padX + 4, satTop - 10, stageRect, { isDark, fontSize: 9.5, tier: 'secondary', align: 'left' });
    drawCleanLabel(ctx, 'ภาพตัดขวางบรรยากาศ', x + padX + 8, atmoTop + 14, stageRect, { isDark, fontSize: 9.5, tier: 'secondary', align: 'left' });
  }
  if (!sat.isDaytime && sat.channel === 'vis') {
    queue.push({
      text: narrow
        ? '02:00 น. VIS มืดสนิท! สลับไป IR อินฟราเรด'
        : '02:00 น. ช่อง VIS มืดสนิท! ลองกดสลับไปช่อง "IR อินฟราเรด" เพื่อเห็นยอดเมฆพายุ',
      sx: x + w * 0.5,
      sy: satTop + 18,
      priority: 1,
      opts: { color: '#fde047', haloColor: 'rgba(6, 11, 25, 0.94)', fontSize: narrow ? 9.5 : 10.5, weight: '700', tier: 'primary' }
    });
  } else if (!sat.isDaytime && sat.channel === 'ir' && state.satNightStormHint) {
    queue.push({
      text: 'IR เห็นยอดเมฆพายุเย็นจัด (-62°C) สว่างจ้าแม้ตอนตี 2!',
      sx: x + w * 0.5,
      sy: satBot + 24,
      priority: 2,
      opts: { color: isDark ? '#6ee7b7' : '#047857', fontSize: narrow ? 9.2 : 10.5, weight: '700', tier: 'primary' }
    });
  }
  flushCleanLabels(ctx, queue, { minX: x + 6, maxX: x + w - 6, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: false });
  return { sat, droppedLabels: 0, pillRects: 0 };
}

export function renderMode1RemoteSensing(ctx, stageRect, state, timeSec, opts = {}) {
  if (state.mode1SubView === '1B') {
    return render1BSatellite(ctx, stageRect, state, opts);
  }
  return render1ARadar(ctx, stageRect, state, timeSec, opts);
}
