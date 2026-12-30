/**
 * Mode 4 Renderer — Full Interactive Synoptic Map (4A) & Tropical Cyclone Lab (4B)
 * procedural-science-illustration Compliant:
 * - Marching-squares isobars (2/4 hPa) with clean pressure labels, H/L, ITCZ, fronts & 6 Thai stations
 * - CCW NH cyclone spiral map + vertical Eye/Eyewall/Rainbands cross-section + ocean SST bar + TMD D/TS/TY scale
 * - Strictly ZERO ctx.roundRect calls & ZERO Emoji characters!
 */

import {
  evaluateSynopticPressureField,
  computeSynopticStationAtNorm,
  getSynopticMapFeatures,
  computeCycloneTrackState
} from '../core/physics-synoptic-map.js?v=39';
import { decomposeWindBarbs } from '../core/physics-station-model.js?v=39';
import { drawOktasCircle, drawWindBarb } from './mode2-station-model.js?v=39';
import {
  halton,
  getCleanLabelColors,
  flushCleanLabels,
  drawCleanLabel,
  SE_ASIA_SYNOPTIC_POLYS,
  SYNOPTIC_THAILAND_POLY,
  drawPolyList,
  drawVectorArrow,
  drawWmoFrontLine,
  drawAnvilCbCloud,
  drawLowBezierCloud
} from './backdrop.js?v=39';
import { drawAsiaThailandBasemap } from '../../share/realworld/cartography-engine.js?v=11';
import { StreamlineField2D } from '../../share/realworld/flow-streamlines.js?v=11';
import { renderCycloneDiorama3D } from '../../share/realworld/weather-diorama-engine.js?v=11';

const synFlowField = new StreamlineField2D(1100, 5);
const SYN_LONLAT = {
  CMI: [98.98, 18.79], KKN: [102.82, 16.43], UBN: [104.86, 15.24],
  BKK: [100.50, 13.75], PKT: [98.39, 7.88], SKA: [100.59, 7.19]
};

const SPIRAL_N = 64;
const spiralSeed = new Float32Array(SPIRAL_N * 2);
for (let i = 0; i < SPIRAL_N; i += 1) {
  spiralSeed[i * 2] = halton(i + 1, 2);
  spiralSeed[i * 2 + 1] = halton(i + 1, 3);
}

function render4ASynopticMap(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const feat = getSynopticMapFeatures(state.synopticSeason || 'winter-high');

  const padTop = 26;
  const padBot = narrow ? 36 : 32;
  const availH = Math.max(120, h - padTop - padBot);
  const mapW = Math.min(w - 28, availH * 1.38);
  const mapH = Math.min(availH, mapW / 1.38);
  const mapX = x + (w - mapW) * 0.5;
  const mapY = y + padTop;
  const mapRect = { x: mapX, y: mapY, w: mapW, h: mapH };

  // Real Natural Earth 50m SE Asia–Thailand–South China Sea basemap (fallback in Node)
  const bm = drawAsiaThailandBasemap(ctx, mapRect, {
    bounds: [86.0, 2.0, 124.0, 34.0],
    isDark,
    dpr: opts.dpr || 1,
    highlightThailand: true
  });
  if (!bm.ready) {
    const sea = ctx.createLinearGradient(0, mapY, 0, mapY + mapH);
    sea.addColorStop(0, isDark ? 'rgba(9, 28, 48, 0.85)' : 'rgba(186, 230, 253, 0.65)');
    sea.addColorStop(1, isDark ? 'rgba(7, 36, 52, 0.90)' : 'rgba(125, 211, 252, 0.50)');
    ctx.fillStyle = sea;
    ctx.fillRect(mapX, mapY, mapW, mapH);

    drawPolyList(
      ctx,
      SE_ASIA_SYNOPTIC_POLYS,
      mapX, mapY, mapW, mapH,
      isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(226, 232, 240, 0.92)',
      isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.45)',
      1.1
    );
    drawPolyList(
      ctx,
      [SYNOPTIC_THAILAND_POLY],
      mapX, mapY, mapW, mapH,
      isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(16, 185, 129, 0.25)',
      isDark ? 'rgba(52, 211, 153, 0.72)' : 'rgba(5, 150, 105, 0.72)',
      1.5
    );
  }

  // Live 1,100 RK2 wind streamlines aligned with synoptic pressure gradient + 55 deg NH deflection
  if (bm.ready) {
    const eps = 0.03;
    const defl = (55 * Math.PI) / 180;
    const sampleSynWind = (u, v) => {
      const dpdx = (evaluateSynopticPressureField(u + eps, v, feat.season.id) - evaluateSynopticPressureField(u - eps, v, feat.season.id)) / (2 * eps);
      const dpdy = (evaluateSynopticPressureField(u, v + eps, feat.season.id) - evaluateSynopticPressureField(u, v - eps, feat.season.id)) / (2 * eps);
      const pgfX = -dpdx;
      const pgfY = -dpdy;
      const mag = Math.hypot(pgfX, pgfY);
      if (mag < 0.8) return { vx: 0, vy: 0, skip: true };
      const spd = Math.min(1, mag / 30);
      const wx = (pgfX * Math.cos(defl) - pgfY * Math.sin(defl)) / mag;
      const wy = (pgfX * Math.sin(defl) + pgfY * Math.cos(defl)) / mag;
      return { vx: wx * 0.085 * (0.4 + spd), vy: wy * 0.085 * (0.4 + spd), speed: spd };
    };
    ctx.save();
    ctx.beginPath(); ctx.rect(mapX, mapY, mapW, mapH); ctx.clip();
    synFlowField.render(ctx, mapRect, sampleSynWind, opts.dtSec || 0, {
      cacheKey: `m4a:${feat.season.id}:${Math.round(mapW)}x${Math.round(mapH)}`,
      preSteps: 9,
      lineWidth: 1.05,
      alpha: isDark ? 0.48 : 0.40,
      arrowStride: 48,
      colorFn: (_s, spd, a) => isDark
        ? `rgba(125, 211, 252, ${(a * (0.42 + spd * 0.58)).toFixed(3)})`
        : `rgba(3, 105, 161, ${(a * (0.42 + spd * 0.58)).toFixed(3)})`
    });
    ctx.restore();
  }

  // Clip isobars, ITCZ & fronts strictly inside map rect
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapW, mapH);
  ctx.clip();

  if (state.showIsobars !== false) {
    const step = Number(state.isobarInterval || 4);
    const cols = 38;
    const rows = 30;
    const cw = mapW / cols;
    const ch = mapH / rows;
    ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.58)' : 'rgba(30, 58, 138, 0.52)';
    ctx.lineWidth = 1.4;
    for (let lv = 984; lv <= 1032; lv += step) {
      let labelPt = null;
      ctx.beginPath();
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const p00 = evaluateSynopticPressureField(i / cols, j / rows, feat.season.id) - lv;
          const p10 = evaluateSynopticPressureField((i + 1) / cols, j / rows, feat.season.id) - lv;
          const p01 = evaluateSynopticPressureField(i / cols, (j + 1) / rows, feat.season.id) - lv;
          const p11 = evaluateSynopticPressureField((i + 1) / cols, (j + 1) / rows, feat.season.id) - lv;
          const pts = [];
          if (p00 * p10 < 0) pts.push([mapX + (i + p00 / (p00 - p10)) * cw, mapY + j * ch]);
          if (p10 * p11 < 0) pts.push([mapX + (i + 1) * cw, mapY + (j + p10 / (p10 - p11)) * ch]);
          if (p01 * p11 < 0) pts.push([mapX + (i + p01 / (p01 - p11)) * cw, mapY + (j + 1) * ch]);
          if (p00 * p01 < 0) pts.push([mapX + i * cw, mapY + (j + p00 / (p00 - p01)) * ch]);
          if (pts.length >= 2) {
            ctx.moveTo(pts[0][0], pts[0][1]);
            ctx.lineTo(pts[1][0], pts[1][1]);
            if (!labelPt && i > 4 && i < cols - 5 && j > 2 && j < rows - 3 && lv % 4 === 0) {
              labelPt = [(pts[0][0] + pts[1][0]) * 0.5, (pts[0][1] + pts[1][1]) * 0.5];
            }
          }
        }
      }
      ctx.stroke();
      if (labelPt && !narrow && state.layers?.showSecondaryLabels !== false) {
        drawCleanLabel(ctx, `${lv}`, labelPt[0], labelPt[1], stageRect, {
          isDark, color: isDark ? '#bae6fd' : '#1e3a8a', fontSize: 9, weight: '600', tier: 'secondary'
        });
      }
    }
  }

  // ITCZ Monsoon trough dashed amber line
  if (feat.itcz) {
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    feat.itcz.forEach(([nx, ny], idx) => {
      const px = mapX + nx * mapW;
      const py = mapY + ny * mapH;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
    const mid = feat.itcz[Math.floor(feat.itcz.length / 2)];
    drawCleanLabel(ctx, 'ร่องมรสุม (ITCZ)', mapX + mid[0] * mapW, mapY + mid[1] * mapH - 12, stageRect, {
      isDark, color: isDark ? '#fcd34d' : '#b45309', fontSize: narrow ? 9.5 : 10.5, weight: '700', tier: 'primary'
    });
  }

  // Seasonal front line (side = 1 puts cold-front triangles pointing South toward warm air / Thailand)
  if (feat.front) {
    const fPts = feat.front.pts.map(([nx, ny]) => [mapX + nx * mapW, mapY + ny * mapH]);
    drawWmoFrontLine(ctx, fPts, feat.front.type, feat.front.side ?? 1, 36, 7.5);
  }
  ctx.restore();

  // Subtle frame
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.34)' : 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // H / L centers (textbook frameless symbols)
  for (const c of feat.centers) {
    const hx = mapX + c.x * mapW;
    const hy = mapY + c.y * mapH;
    drawCleanLabel(ctx, c.type, hx, hy, stageRect, {
      isDark, color: c.type === 'H' ? '#2563eb' : '#dc2626', haloColor: isDark ? '#060b19f0' : '#f8fafcf0', fontSize: narrow ? 19 : 23, weight: '700', tier: 'primary'
    });
    drawCleanLabel(ctx, `${c.p} hPa`, hx, hy + 16, stageRect, { isDark, fontSize: narrow ? 9 : 10, tier: 'primary' });
  }

  // 6 Thai synoptic stations projected to exact geographic lon/lat
  const ink = isDark ? '#f8fafc' : '#0f172a';
  for (const s of feat.stations) {
    const ll = SYN_LONLAT[s.id];
    const gp = (bm.ready && ll) ? bm.geoProj.project(ll[0], ll[1]) : null;
    const sx = (gp && gp.valid) ? gp.x : mapX + s.x * mapW;
    const sy = (gp && gp.valid) ? gp.y : mapY + s.y * mapH;
    const uPlot = (sx - mapX) / mapW;
    const vPlot = (sy - mapY) / mapH;
    const stLive = computeSynopticStationAtNorm(uPlot, vPlot, feat.season.id, s);
    drawOktasCircle(ctx, sx, sy, narrow ? 4.4 : 5.2, stLive.oktas, ink, ink);
    drawWindBarb(ctx, sx, sy, narrow ? 4.4 : 5.2, stLive.windDirDeg, decomposeWindBarbs(stLive.windKt), ink, narrow ? 18 : (h < 270 ? 17 : 22));
    if (!narrow && h >= 270 && state.layers?.showSecondaryLabels !== false) {
      drawCleanLabel(ctx, stLive.pppCode, sx + 9, sy - 8, stageRect, { isDark, color: isDark ? '#7dd3fc' : '#1d4ed8', fontSize: 9, tier: 'secondary', align: 'left' });
    }
  }

  const queue = [
    { text: `แผนที่อากาศผิวพื้น: ${feat.season.nameTh} ${state.showIsobars !== false ? `(ไอโซบาร์ทุก ${state.isobarInterval || 4} hPa)` : ''}`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } },
    { text: narrow ? 'H = ความกดสูง • L = ความกดต่ำ' : 'ทะเลจีนใต้ (ขวา) • ทะเลอันดามัน (ซ้ายล่าง) • 6 สถานีตรวจอากาศไทย', sx: x + w * 0.5, sy: mapY + mapH + 15, priority: 1, opts: { fontSize: narrow ? 9 : 10.5, tier: 'secondary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 5, dropSecondary: narrow || state.layers?.showSecondaryLabels === false });
  return { feat, droppedLabels: 0, pillRects: 0 };
}

function render4BCycloneLab(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const cy = computeCycloneTrackState({
    sstC: state.cycloneSstC ?? 29.0,
    baseWindKt: state.cycloneWindKt ?? 60,
    landfallPct: state.cycloneLandfallPct ?? 0
  });
  const anim = state.playing ? timeSec : 0.2;

  // Reserve bottom strip for TMD D / TS / TY scale bar
  const scaleH = 44;
  const contentTop = y + 24;
  const contentH = Math.max(96, h - 24 - scaleH - 12);

  // WebGL2 3D Tropical Cyclone Vortex Diorama (graceful 2D fallback in Node / no-WebGL)
  const dio = opts.preferDiagram2D ? { rendered: false } : renderCycloneDiorama3D(ctx, { x, y: contentTop, w, h: contentH }, cy, opts.camera3d || {}, anim, { isDark, dpr: opts.dpr || 1 });
  if (dio.rendered) {
    const barY = contentTop + contentH + 14;
    const barX = x + (narrow ? 18 : 34);
    const barW = w - (narrow ? 36 : 68);
    const wD = (34 / 130) * barW;
    const wTS = (30 / 130) * barW;
    const wTY = barW - wD - wTS;
    ctx.fillStyle = '#059669'; ctx.fillRect(barX, barY, wD, 14);
    ctx.fillStyle = '#d97706'; ctx.fillRect(barX + wD, barY, wTS, 14);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(barX + wD + wTS, barY, wTY, 14);
    const mx = barX + Math.min(1, cy.maxWindKt / 130) * barW;
    ctx.strokeStyle = isDark ? '#f8fafc' : '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(mx, barY - 5); ctx.lineTo(mx, barY + 19); ctx.stroke();

    const a = dio.anchors;
    const statusBanner = cy.onLand
      ? 'ขึ้นฝั่งชนเทือกเขาอันนัม • ตัดพลังงานทะเล + แรงเสียดทาน → พายุอ่อนกำลัง!'
      : (!cy.sstSufficient
        ? 'SST < 26.5°C • พลังงานความร้อนแฝงไม่พอ → ตาพายุฝ่อสลาย!'
        : 'ทะเลอุ่น ≥ 26.5°C • สูบความร้อนแฝงเลี้ยงกำแพงตาพายุต่อเนื่อง');
    const bannerCol = cy.onLand ? (isDark ? '#fde68a' : '#b45309') : (!cy.sstSufficient ? (isDark ? '#93c5fd' : '#1d4ed8') : (isDark ? '#fdba74' : '#c2410c'));
    const queue = [
      { text: `${cy.code}: ${cy.nameTh} • ${cy.maxWindKt} kt (${cy.kmh} km/h) • ~${cy.centralPressureHpa} hPa (ลากหมุน 3 มิติได้)`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.2 : 11.2, tier: 'primary' } },
      { text: statusBanner, sx: x + w * 0.5, sy: y + 27, priority: 1, opts: { color: bannerCol, fontSize: narrow ? 8.6 : 9.8, weight: '700', tier: 'primary' } },
      { text: 'D (<34 kt)', sx: barX + wD * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } },
      { text: 'TS (34–63 kt)', sx: barX + wD + wTS * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } },
      { text: 'TY (≥64 kt)', sx: barX + wD + wTS + wTY * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } }
    ];
    if (cy.eyeVisible && a.eye.visible) {
      queue.push({ text: 'ตาพายุ (Eye)', sx: a.eye.sx, sy: a.eye.sy, priority: 1, opts: { color: isDark ? '#fde047' : '#b45309', fontSize: 10, weight: '700', tier: 'primary' } });
    }
    if (a.eyewall.visible && !narrow) {
      queue.push({ text: 'กำแพงตาพายุ', sx: a.eyewall.sx + 28, sy: a.eyewall.sy - 14, priority: 2, opts: { fontSize: 9.5, align: 'left', tier: 'secondary' } });
    }
    if (a.sea.visible) {
      queue.push({ text: `ทะเลจีนใต้ • SST ${cy.sstC}°C`, sx: a.sea.sx, sy: a.sea.sy, priority: 2, opts: { fontSize: 9.5, tier: 'primary' } });
    }
    if (a.land.visible) {
      queue.push({ text: 'ไทย–เวียดนาม', sx: a.land.sx, sy: a.land.sy, priority: 2, opts: { fontSize: 9.5, tier: 'primary' } });
    }
    flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: narrow || state.layers?.showSecondaryLabels === false });
    return { cyclone: cy, droppedLabels: 0, pillRects: 0 };
  }

  const dual = !narrow && w >= 640;
  const leftW = dual ? w * 0.48 : w - 24;
  const leftX = x + 12;

  // --- LEFT (or full narrow): South China Sea -> Vietnam -> Thailand track map ---
  const seaGrad = ctx.createLinearGradient(0, contentTop, 0, contentTop + contentH);
  seaGrad.addColorStop(0, isDark ? 'rgba(9, 28, 48, 0.85)' : 'rgba(186, 230, 253, 0.65)');
  seaGrad.addColorStop(1, isDark ? 'rgba(6, 40, 56, 0.90)' : 'rgba(125, 211, 252, 0.55)');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(leftX, contentTop, leftW, contentH);

  drawPolyList(
    ctx,
    SE_ASIA_SYNOPTIC_POLYS,
    leftX, contentTop, leftW, contentH,
    isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(226, 232, 240, 0.92)',
    isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.45)',
    1.0
  );
  drawPolyList(
    ctx,
    [SYNOPTIC_THAILAND_POLY],
    leftX, contentTop, leftW, contentH,
    isDark ? 'rgba(16, 185, 129, 0.30)' : 'rgba(16, 185, 129, 0.25)',
    isDark ? '#34d399' : '#059669',
    1.3
  );

  // Track polyline: South China Sea (0.82, 0.56) -> Vietnam coast (0.61, 0.54) -> Thailand NE (0.45, 0.52)
  const trStart = [leftX + 0.82 * leftW, contentTop + 0.58 * contentH];
  const trCoast = [leftX + 0.62 * leftW, contentTop + 0.54 * contentH];
  const trEnd = [leftX + 0.43 * leftW, contentTop + 0.51 * contentH];
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.72)' : 'rgba(180, 83, 9, 0.72)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(trStart[0], trStart[1]); ctx.lineTo(trCoast[0], trCoast[1]); ctx.lineTo(trEnd[0], trEnd[1]); ctx.stroke();
  ctx.restore();

  // Piecewise interpolation so cyclone crosses Vietnam coastline EXACTLY at landfallPct === 20%
  const lf = cy.landfallPct / 100;
  let cx; let cyY;
  if (lf <= 0.20) {
    const t = lf / 0.20;
    cx = trStart[0] + (trCoast[0] - trStart[0]) * t;
    cyY = trStart[1] + (trCoast[1] - trStart[1]) * t;
  } else {
    const t = (lf - 0.20) / 0.80;
    cx = trCoast[0] + (trEnd[0] - trCoast[0]) * t;
    cyY = trCoast[1] + (trEnd[1] - trCoast[1]) * t;
  }
  const maxR = Math.max(22, Math.min(leftW * 0.20, contentH * 0.26) * (0.65 + cy.rainBandIntensity * 0.42));

  // CCW Northern Hemisphere spiral particles (Halton Float32Array)
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftX, contentTop, leftW, contentH);
  ctx.clip();
  for (let i = 0; i < SPIRAL_N; i += 1) {
    const rNorm = 0.16 + spiralSeed[i * 2] * 0.84;
    const baseA = spiralSeed[i * 2 + 1] * Math.PI * 2;
    const theta = baseA - anim * (1.2 + cy.rainBandIntensity * 1.4) + rNorm * 2.2;
    const pr = rNorm * maxR;
    const px = cx + Math.cos(theta) * pr;
    const py = cyY + Math.sin(theta) * pr;
    const tx = Math.sin(theta);
    const ty = -Math.cos(theta);
    ctx.strokeStyle = cy.code === 'TY'
      ? `rgba(248, 113, 113, ${0.28 + (1 - rNorm) * 0.55})`
      : (cy.code === 'TS' ? `rgba(251, 191, 36, ${0.28 + (1 - rNorm) * 0.5})` : `rgba(52, 211, 153, ${0.28 + (1 - rNorm) * 0.5})`);
    ctx.lineWidth = rNorm < 0.45 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(px - tx * 4, py - ty * 4);
    ctx.lineTo(px + tx * 4, py + ty * 4);
    ctx.stroke();
  }
  // Eye center marker
  ctx.fillStyle = cy.eyeVisible ? (isDark ? '#0f172a' : '#f8fafc') : cy.color;
  ctx.beginPath(); ctx.arc(cx, cyY, cy.eyeVisible ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = cy.color; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.32)' : 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(leftX, contentTop, leftW, contentH);

  // --- RIGHT (desktop / landscape): Vertical Eye / Eyewall / Rainbands cross-section ---
  if (dual) {
    const rx = x + w * 0.51;
    const rw = w * 0.47;
    const seaTopY = contentTop + contentH * 0.78;
    const cloudBaseY = seaTopY - 26;

    // Sky gradient
    const sky = ctx.createLinearGradient(0, contentTop, 0, seaTopY);
    sky.addColorStop(0, isDark ? '#061124' : '#bae6fd');
    sky.addColorStop(1, isDark ? '#0c233a' : '#e0f2fe');
    ctx.fillStyle = sky;
    ctx.fillRect(rx, contentTop, rw, seaTopY - contentTop);

    // Ocean vs land strip colored by SST warmth (26.5°C threshold!)
    const warmRatio = Math.max(0, Math.min(1, (cy.sstC - 22) / 10));
    const seaCol = cy.onLand
      ? (isDark ? '#065f46' : '#059669')
      : (cy.sstSufficient ? `rgba(${Math.round(14 + warmRatio * 200)}, ${Math.round(110 - warmRatio * 20)}, ${Math.round(160 - warmRatio * 100)}, 0.85)` : 'rgba(56, 189, 248, 0.52)');
    ctx.fillStyle = seaCol;
    ctx.fillRect(rx, seaTopY, rw, contentTop + contentH - seaTopY);

    // Eyewall Cb towers flanking Eye — clamped & clipped strictly inside sky box
    const midX = rx + rw * 0.5;
    const eyeGap = cy.eyeVisible ? Math.min(34, rw * 0.12) : 4;
    const rawTowerH = (seaTopY - contentTop) * (0.40 + cy.rainBandIntensity * 0.34);
    const towerH = Math.max(30, Math.min(rawTowerH, cloudBaseY - contentTop - 16));
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, contentTop, rw, seaTopY - contentTop);
    ctx.clip();
    drawAnvilCbCloud(ctx, midX - eyeGap - rw * 0.15, cloudBaseY, rw * 0.32, towerH, isDark);
    drawAnvilCbCloud(ctx, midX + eyeGap + rw * 0.15, cloudBaseY, rw * 0.32, towerH, isDark);
    if (cy.rainBandIntensity > 0.45) {
      drawLowBezierCloud(ctx, rx + rw * 0.11, cloudBaseY - 2, rw * 0.18, 22, isDark);
      drawLowBezierCloud(ctx, rx + rw * 0.89, cloudBaseY - 2, rw * 0.18, 22, isDark);
    }

    // Sinking dry air arrow in eye + rising latent heat arrows from warm sea (high contrast in Light & Dark)
    const eyeAccent = isDark ? '#fde047' : '#b45309';
    if (cy.eyeVisible) {
      drawVectorArrow(ctx, midX, contentTop + 26, midX, seaTopY - 34, eyeAccent, 2.0, 7);
      drawCleanLabel(ctx, 'ตาพายุ', midX, contentTop + 16, stageRect, { isDark, color: eyeAccent, fontSize: 10, weight: '700', tier: 'primary' });
    }
    if (!cy.onLand && cy.sstSufficient) {
      drawVectorArrow(ctx, midX - eyeGap - 18, seaTopY - 4, midX - eyeGap - 18, cloudBaseY + 2, '#ea580c', 2.0, 6);
      drawVectorArrow(ctx, midX + eyeGap + 18, seaTopY - 4, midX + eyeGap + 18, cloudBaseY + 2, '#ea580c', 2.0, 6);
    }
    ctx.restore();

    const stripInk = (!cy.onLand && !cy.sstSufficient && !isDark) ? '#0f172a' : '#f8fafc';
    const stripHalo = (!cy.onLand && !cy.sstSufficient && !isDark) ? 'rgba(248,250,252,0.88)' : 'rgba(6,11,25,0.82)';
    drawCleanLabel(
      ctx,
      cy.onLand ? 'พายุขึ้นฝั่ง (ขาดไอน้ำ)' : `SST ${cy.sstC}°C ${cy.sstSufficient ? '(≥ 26.5°C)' : '(< 26.5°C)'}`,
      midX,
      seaTopY + (contentTop + contentH - seaTopY) * 0.55,
      stageRect,
      { isDark, color: stripInk, haloColor: stripHalo, fontSize: 10, weight: '600', tier: 'primary' }
    );
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.32)' : 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(rx, contentTop, rw, contentH);
  }

  // --- Bottom TMD D / TS / TY Scale Bar (0..130 kt matches physics max) ---
  const barY = contentTop + contentH + 16;
  const barX = x + (narrow ? 18 : 34);
  const barW = w - (narrow ? 36 : 68);
  const wD = (34 / 130) * barW;
  const wTS = (30 / 130) * barW;
  const wTY = barW - wD - wTS;
  ctx.fillStyle = '#059669'; ctx.fillRect(barX, barY, wD, 14);
  ctx.fillStyle = '#d97706'; ctx.fillRect(barX + wD, barY, wTS, 14);
  ctx.fillStyle = '#dc2626'; ctx.fillRect(barX + wD + wTS, barY, wTY, 14);
  const mx = barX + Math.min(1, cy.maxWindKt / 130) * barW;
  ctx.strokeStyle = isDark ? '#f8fafc' : '#0f172a';
  ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(mx, barY - 5); ctx.lineTo(mx, barY + 19); ctx.stroke();

  const queue = [
    { text: `${cy.code}: ${cy.nameTh} • ${cy.maxWindKt} kt (${cy.kmh} km/h) • ~${cy.centralPressureHpa} hPa`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } },
    { text: 'D (<34 kt)', sx: barX + wD * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } },
    { text: 'TS (34–63 kt)', sx: barX + wD + wTS * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } },
    { text: 'TY (≥64 kt)', sx: barX + wD + wTS + wTY * 0.5, sy: barY + 25, priority: 1, opts: { fontSize: narrow ? 8.8 : 9.8, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: narrow || state.layers?.showSecondaryLabels === false });
  return { cyclone: cy, droppedLabels: 0, pillRects: 0 };
}

export function renderMode4SynopticMap(ctx, stageRect, state, timeSec = 0, opts = {}) {
  if (state.mode4SubView === '4B') {
    return render4BCycloneLab(ctx, stageRect, state, timeSec, opts);
  }
  return render4ASynopticMap(ctx, stageRect, state, opts);
}