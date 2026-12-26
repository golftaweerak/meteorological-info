/**
 * Mode 3 Renderer — Full Interactive Air Masses (3A) & 4-Front Cross-Section (3B)
 * procedural-science-illustration Compliant:
 * - Flat-bottomed Bezier cumulus, anvil Cb, wispy cirrus ribbons
 * - Multi-ridge curved distant mountains, grounded station hut (< 0.5px footing)
 * - Halton Float32Array rain pool + paused directional wind arrows
 * - Strictly ZERO ctx.roundRect calls & ZERO Emoji characters!
 */

import {
  AIR_MASSES,
  computeAirMassModification,
  computeFrontCrossSectionState
} from '../core/physics-fronts-airmasses.js?v=4';
import {
  halton,
  getCleanLabelColors,
  flushCleanLabels,
  drawCleanLabel,
  EURASIA_SE_ASIA_POLYS,
  EURASIA_THAILAND_POLY,
  drawPolyList,
  drawVectorArrow,
  drawWmoFrontLine,
  drawAnvilCbCloud,
  drawLowBezierCloud,
  drawCirrusBezier
} from './backdrop.js?v=4';
import { drawAsiaThailandBasemap } from '../../share/realworld/cartography-engine.js?v=10';
import { StreamlineField2D } from '../../share/realworld/flow-streamlines.js?v=10';
import { renderFrontDiorama3D } from '../../share/realworld/weather-diorama-engine.js?v=10';

const airMassFlowField = new StreamlineField2D(820, 5);
const AIR_MASS_GEO = {
  cA: { c: [95, 60], wp: [[95, 60], [100, 48], [103, 36]] },
  cP: { c: [106, 48], wp: [[106, 48], [108, 36], [104, 24], [101, 14.5]] },
  mP: { c: [140, 42], wp: [[140, 42], [128, 35], [120, 26]] },
  mT: { c: [90, 4], wp: [[90, 4], [94, 8], [98, 12], [101, 14.5]] },
  cT: { c: [68, 28], wp: [[68, 28], [78, 24], [88, 21]] }
};

const RAIN_N = 48;
const rainSeed = new Float32Array(RAIN_N * 2);
for (let i = 0; i < RAIN_N; i += 1) {
  rainSeed[i * 2] = halton(i + 1, 2);
  rainSeed[i * 2 + 1] = halton(i + 1, 3);
}

let lastAirMassRegions = [];
export function getLastAirMassRegions() {
  return lastAirMassRegions;
}

function drawGroundedStationHut(ctx, cx, groundY, scale = 1, isDark = true) {
  const w = 22 * scale;
  const h = 15 * scale;
  const roofH = 9 * scale;
  ctx.save();
  // Support pole flush with ground (0px gap)
  ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
  ctx.fillRect(cx - w * 0.32, groundY - h, w * 0.64, h);
  // Roof
  ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.52, groundY - h);
  ctx.lineTo(cx, groundY - h - roofH);
  ctx.lineTo(cx + w * 0.52, groundY - h);
  ctx.closePath();
  ctx.fill();
  // Stevenson screen window slats
  ctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
  ctx.fillRect(cx - w * 0.16, groundY - h + 4 * scale, w * 0.32, 6 * scale);
  // Anemometer mast directly attached to roof ridge
  const mastX = cx + w * 0.54;
  ctx.strokeStyle = isDark ? '#f8fafc' : '#1e293b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(mastX, groundY);
  ctx.lineTo(mastX, groundY - h - roofH - 8 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mastX - 6 * scale, groundY - h - roofH - 8 * scale);
  ctx.lineTo(mastX + 6 * scale, groundY - h - roofH - 8 * scale);
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.arc(mastX - 6 * scale, groundY - h - roofH - 8 * scale, 2.2 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mastX + 6 * scale, groundY - h - roofH - 8 * scale, 2.2 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function render3AAirMasses(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const mod = computeAirMassModification(state.selectedAirMass || 'cP', state.airMassTerrain || 'land');
  const selectedId = mod.airMass.id;
  const anim = state.playing ? (timeSec % 4) / 4 : 0.65;

  const mapPadTop = 26;
  const mapPadBot = narrow ? 52 : 44;
  const availH = Math.max(120, h - mapPadTop - mapPadBot);
  const mapW = Math.min(w - 28, availH * 1.48);
  const mapH = Math.min(availH, mapW / 1.48);
  const mapX = x + (w - mapW) * 0.5;
  const mapY = y + mapPadTop;
  const mapRect = { x: mapX, y: mapY, w: mapW, h: mapH };

  // Real Natural Earth Eurasia–SE Asia–Indo-Pacific basemap (fallback in Node)
  const bm = drawAsiaThailandBasemap(ctx, mapRect, {
    bounds: [56.0, -8.0, 148.0, 66.0],
    isDark,
    dpr: opts.dpr || 1,
    highlightThailand: true
  });
  if (!bm.ready) {
    const ocean = ctx.createLinearGradient(0, mapY, 0, mapY + mapH);
    ocean.addColorStop(0, isDark ? 'rgba(9, 28, 48, 0.85)' : 'rgba(186, 230, 253, 0.65)');
    ocean.addColorStop(1, isDark ? 'rgba(6, 40, 56, 0.88)' : 'rgba(125, 211, 252, 0.52)');
    ctx.fillStyle = ocean;
    ctx.fillRect(mapX, mapY, mapW, mapH);

    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(30, 58, 138, 0.10)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const gx = mapX + (i / 6) * mapW;
      ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
    }
    for (let j = 1; j < 4; j += 1) {
      const gy = mapY + (j / 4) * mapH;
      ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
    }
    ctx.restore();

    drawPolyList(
      ctx,
      EURASIA_SE_ASIA_POLYS,
      mapX, mapY, mapW, mapH,
      isDark ? 'rgba(30, 41, 59, 0.86)' : 'rgba(226, 232, 240, 0.92)',
      isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.45)',
      1.1
    );
    drawPolyList(
      ctx,
      [EURASIA_THAILAND_POLY],
      mapX, mapY, mapW, mapH,
      isDark ? 'rgba(16, 185, 129, 0.36)' : 'rgba(16, 185, 129, 0.32)',
      isDark ? '#34d399' : '#059669',
      1.5
    );
  }

  // Subtle regional streamlines converging along active air mass heading
  if (bm.ready) {
    const dirMap = {
      cA: [0.02, 0.06], cP: [-0.02, 0.075], mP: [-0.065, 0.045],
      mT: [0.06, -0.055], cT: [0.065, 0.02]
    };
    const [bx, by] = dirMap[selectedId] || [-0.02, 0.07];
    ctx.save();
    ctx.beginPath(); ctx.rect(mapX, mapY, mapW, mapH); ctx.clip();
    airMassFlowField.render(
      ctx,
      mapRect,
      (u, v) => ({ vx: bx + Math.sin(v * 9) * 0.012, vy: by + Math.cos(u * 8) * 0.010, speed: 0.72 }),
      opts.dtSec || 0,
      {
        cacheKey: `m3a:${selectedId}:${Math.round(mapW)}x${Math.round(mapH)}`,
        preSteps: 7,
        lineWidth: 1.05,
        alpha: isDark ? 0.34 : 0.28,
        arrowStride: 52,
        colorFn: (_s, _sp, a) => isDark ? `rgba(186, 230, 253, ${a.toFixed(3)})` : `rgba(30, 64, 175, ${a.toFixed(3)})`
      }
    );
    ctx.restore();
  }

  // Subtle map frame
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.32)' : 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // Draw all 5 air mass source regions + save hit targets
  lastAirMassRegions = [];
  const queue = [
    { text: 'แหล่งกำเนิดมวลอากาศ 5 ชนิด & เส้นทางสู่ไทย (แตะเลือกบนแผนที่ได้)', sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } }
  ];

  for (const am of AIR_MASSES) {
    const geo = AIR_MASS_GEO[am.id];
    const gp = (bm.ready && geo) ? bm.geoProj.project(geo.c[0], geo.c[1]) : null;
    const cx = (gp && gp.valid) ? gp.x : mapX + am.mapX * mapW;
    const cy = (gp && gp.valid) ? gp.y : mapY + am.mapY * mapH;
    const rx = am.rx * mapW * 0.70;
    const ry = am.ry * mapH * 0.80;
    const isSel = am.id === selectedId;
    lastAirMassRegions.push({ id: am.id, cx, cy, rx: Math.max(24, rx), ry: Math.max(20, ry) });

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = am.color;
    ctx.globalAlpha = isSel ? 0.38 : (am.thaiRelevance === 'high' ? 0.20 : 0.12);
    ctx.fill();
    ctx.globalAlpha = isSel ? 0.95 : 0.55;
    ctx.strokeStyle = am.color;
    ctx.lineWidth = isSel ? 2.6 : 1.4;
    if (!isSel && am.thaiRelevance !== 'high') ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.restore();

    queue.push({
      text: isSel ? `${am.code} (${am.tempTh})` : am.code,
      sx: cx,
      sy: cy,
      priority: isSel ? 1 : 2,
      opts: { fontSize: isSel ? (narrow ? 11 : 12.5) : (narrow ? 9.5 : 11), weight: '700', color: isSel ? (isDark ? '#f8fafc' : '#0f172a') : undefined, tier: isSel ? 'primary' : 'secondary' }
    });
  }

  // Draw active trajectory toward Thailand
  const amGeo = AIR_MASS_GEO[mod.airMass.id];
  const wps = (bm.ready && amGeo)
    ? amGeo.wp.map(([lon, lat]) => {
        const p = bm.geoProj.project(lon, lat);
        return [p.x, p.y];
      })
    : mod.airMass.waypoints.map(([nx, ny]) => [mapX + nx * mapW, mapY + ny * mapH]);
  if (bm.ready && mod.terrain.id === 'sea' && mod.airMass.id === 'cP' && wps.length >= 4) {
    const p2 = bm.geoProj.project(116, 20);
    const p3 = bm.geoProj.project(100.5, 9.5);
    wps[2] = [p2.x, p2.y]; wps[3] = [p3.x, p3.y];
  } else if (bm.ready && mod.terrain.id === 'mountain' && mod.airMass.id === 'mT' && wps.length >= 4) {
    const p2 = bm.geoProj.project(96, 13.5);
    const p3 = bm.geoProj.project(101.2, 14.5);
    wps[2] = [p2.x, p2.y]; wps[3] = [p3.x, p3.y];
  } else if (!bm.ready && mod.terrain.id === 'sea' && mod.airMass.id === 'cP' && wps.length >= 4) {
    wps[2] = [mapX + 0.65 * mapW, mapY + 0.56 * mapH];
    wps[3] = [mapX + 0.50 * mapW, mapY + 0.72 * mapH];
  } else if (!bm.ready && mod.terrain.id === 'mountain' && mod.airMass.id === 'mT' && wps.length >= 4) {
    wps[2] = [mapX + 0.39 * mapW, mapY + 0.68 * mapH];
    wps[3] = [mapX + 0.48 * mapW, mapY + 0.66 * mapH];
  }

  if (wps.length >= 2) {
    ctx.save();
    ctx.strokeStyle = mod.airMass.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(wps[0][0], wps[0][1]);
    for (let i = 1; i < wps.length - 1; i += 1) {
      const mx = (wps[i][0] + wps[i + 1][0]) * 0.5;
      const my = (wps[i][1] + wps[i + 1][1]) * 0.5;
      ctx.quadraticCurveTo(wps[i][0], wps[i][1], mx, my);
    }
    ctx.lineTo(wps[wps.length - 1][0], wps[wps.length - 1][1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Moving parcel dot + arrowhead
    const segIdx = Math.min(wps.length - 2, Math.floor(anim * (wps.length - 1)));
    const localT = (anim * (wps.length - 1)) - segIdx;
    const p1 = wps[segIdx];
    const p2 = wps[segIdx + 1];
    const px = p1[0] + (p2[0] - p1[0]) * localT;
    const py = p1[1] + (p2[1] - p1[1]) * localT;
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.4; ctx.stroke();

    const last = wps[wps.length - 1];
    const prev = wps[wps.length - 2];
    drawVectorArrow(ctx, prev[0], prev[1], last[0], last[1], mod.airMass.color, 3, 10);
    ctx.restore();
  }

  // Highlight Thailand label
  const thP = bm.ready ? bm.geoProj.project(101.0, 14.5) : null;
  drawCleanLabel(ctx, 'ไทย', (thP && thP.valid) ? thP.x : mapX + 0.47 * mapW, (thP && thP.valid) ? thP.y : mapY + 0.65 * mapH, stageRect, {
    isDark, color: isDark ? '#6ee7b7' : '#065f46', fontSize: narrow ? 9.5 : 10.5, weight: '700', tier: 'primary'
  });

  // Bottom readout (zero pill-badge, frameless halo text)
  const signT = mod.tempChangeC >= 0 ? '+' : '';
  const signRh = mod.rhChangePct >= 0 ? '+' : '';
  queue.push({
    text: `${mod.airMass.code}: ${mod.initialTempC}°C → ${mod.modifiedTempC}°C (${signT}${mod.tempChangeC}°C) • ความชื้น ${mod.initialRhPct}% → ${mod.modifiedRhPct}% (${signRh}${mod.rhChangePct}%)`,
    sx: x + w * 0.5,
    sy: mapY + mapH + 16,
    priority: 1,
    opts: { fontSize: narrow ? 9.5 : 11, tier: 'primary' }
  });
  queue.push({
    text: `${mod.terrain.labelTh} • โอกาสฝน: ${mod.rainRiskTh}`,
    sx: x + w * 0.5,
    sy: mapY + mapH + (narrow ? 32 : 33),
    priority: 1,
    opts: { fontSize: narrow ? 9 : 10.5, tier: 'secondary' }
  });

  const showSec = state.layers?.showSecondaryLabels !== false;
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 5, dropSecondary: narrow || !showSec });
  return { airMass: mod, droppedLabels: 0, pillRects: 0 };
}

function render3BFrontCrossSection(ctx, stageRect, state, timeSec, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 640;
  const fs = computeFrontCrossSectionState(state.frontType || 'cold', state.frontPosNorm ?? 0.52);
  const anim = state.playing ? timeSec : 0.15;

  const compact = h < 270;
  const dioH = Math.max(96, h - (compact ? 62 : 74));
  const dioRect = { x, y: y + 18, w, h: dioH };
  const dio = renderFrontDiorama3D(ctx, dioRect, fs, opts.camera3d || {}, anim, { isDark, dpr: opts.dpr || 1 });
  if (dio.rendered) {
    const padX = 16;
    const drawW = w - padX * 2;
    const stripY = dioRect.y + dioRect.h + 6;
    const stripPts = [];
    for (let i = 0; i <= 4; i += 1) {
      stripPts.push([x + padX + 24 + (i / 4) * (drawW - 48), stripY]);
    }
    drawWmoFrontLine(ctx, stripPts, fs.front.id, -1, narrow ? 36 : 44, narrow ? 6.5 : 8);

    const a = dio.anchors;
    const queue = [
      { text: `${fs.front.nameTh} (${fs.front.slopeLabelTh}) • ลำดับเมฆ: ${fs.front.cloudSeqTh} (ลากหมุน 3 มิติได้)`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.2 : 11, tier: 'primary' } },
      { text: `${fs.stageTh} • ${fs.pressureHpa} hPa • ${fs.tempC}°C • Td ${fs.dewPointC}°C`, sx: x + w * 0.5, sy: stripY + 18, priority: 1, opts: { fontSize: narrow ? 9.0 : 10.8, tier: 'primary' } },
      { text: `${fs.weatherNowTh} • ${fs.windShiftTh}`, sx: x + w * 0.5, sy: stripY + 34, priority: 1, opts: { fontSize: narrow ? 8.8 : 10.0, tier: 'secondary' } }
    ];
    if (a.coldAir.visible) {
      queue.push({ text: 'อากาศเย็น', sx: a.coldAir.sx, sy: a.coldAir.sy, priority: 2, opts: { color: isDark ? '#93c5fd' : '#1d4ed8', fontSize: 10, weight: '600', tier: 'primary' } });
    }
    if (a.warmAir.visible) {
      queue.push({ text: 'อากาศอุ่น', sx: a.warmAir.sx, sy: a.warmAir.sy, priority: 2, opts: { color: isDark ? '#fdba74' : '#c2410c', fontSize: 10, weight: '600', tier: 'primary' } });
    }
    if (!compact && a.station.visible && state.layers?.showSecondaryLabels !== false) {
      queue.push({ text: 'สถานีวัด', sx: a.station.sx, sy: a.station.sy - 6, priority: 2, opts: { fontSize: 9.5, tier: 'secondary' } });
    }
    flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: narrow || state.layers?.showSecondaryLabels === false });
    return { frontState: fs, droppedLabels: 0, pillRects: 0 };
  }

  const groundY = y + h * (compact ? 0.65 : 0.70);
  const skyTop = y + 24;
  const skyH = Math.max(80, groundY - skyTop);
  const padX = 16;
  const drawW = w - padX * 2;
  const frontX = x + padX + fs.frontPosNorm * drawW;
  const stationX = x + padX + fs.stationX * drawW;

  // Sky backdrop gradient
  const sky = ctx.createLinearGradient(0, skyTop, 0, groundY);
  if (isDark) {
    sky.addColorStop(0, '#061124');
    sky.addColorStop(0.65, '#0b1e34');
    sky.addColorStop(1, '#102c3d');
  } else {
    sky.addColorStop(0, '#bae6fd');
    sky.addColorStop(0.65, '#e0f2fe');
    sky.addColorStop(1, '#f0f9ff');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(x + padX, skyTop, drawW, skyH);

  // Subtle multi-ridge distant hills behind station (never triangles!)
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(15, 45, 46, 0.75)' : 'rgba(167, 243, 208, 0.65)';
  ctx.beginPath();
  ctx.moveTo(x + padX, groundY);
  ctx.quadraticCurveTo(x + padX + drawW * 0.18, groundY - 26, x + padX + drawW * 0.34, groundY - 12);
  ctx.quadraticCurveTo(x + padX + drawW * 0.58, groundY - 32, x + padX + drawW * 0.78, groundY - 10);
  ctx.quadraticCurveTo(x + padX + drawW * 0.90, groundY - 20, x + padX + drawW, groundY - 4);
  ctx.lineTo(x + padX + drawW, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Clip air-mass wedges strictly inside sky frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + padX, skyTop, drawW, skyH);
  ctx.clip();

  const coldFill = 'rgba(37, 99, 235, 0.34)';
  const warmFill = 'rgba(234, 88, 12, 0.24)';
  let rainCx = frontX;
  let rainHalfW = 48;

  if (fs.front.id === 'cold') {
    // Warm air ahead (right side)
    ctx.fillStyle = warmFill;
    ctx.fillRect(x + padX, skyTop, drawW, skyH);
    // Steep advancing cold wedge (left side) ~1:50 slope
    const topLeftX = frontX - Math.min(drawW * 0.26, skyH * 0.72);
    ctx.fillStyle = coldFill;
    ctx.beginPath();
    ctx.moveTo(x + padX, groundY);
    ctx.lineTo(frontX, groundY);
    ctx.quadraticCurveTo(frontX - Math.min(drawW * 0.10, 48), skyTop + skyH * 0.42, topLeftX, skyTop);
    ctx.lineTo(x + padX, skyTop);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(frontX, groundY);
    ctx.quadraticCurveTo(frontX - Math.min(drawW * 0.10, 48), skyTop + skyH * 0.42, topLeftX, skyTop);
    ctx.stroke();

    // Updraft arrow & advancing cold arrow
    drawVectorArrow(ctx, Math.max(x + padX + 18, frontX - 64), groundY - 22, frontX - 10, groundY - 22, '#60a5fa', 2.4, 8);
    drawVectorArrow(ctx, frontX + 10, groundY - 26, frontX + 26, skyTop + skyH * 0.24, '#fb923c', 2.4, 8);

    // Anvil Cb strictly >= 22px above ground
    const cbBase = groundY - (compact ? 30 : 42);
    const cbH = Math.max(46, skyH * 0.62);
    drawAnvilCbCloud(ctx, frontX + 16, cbBase, Math.min(180, drawW * 0.30), cbH, isDark);
    rainCx = frontX + 10;
    rainHalfW = Math.min(54, drawW * 0.10);
    if (state.layers?.showSecondaryLabels !== false) {
      drawCleanLabel(ctx, 'อากาศเย็น', Math.max(x + padX + 46, frontX - 58), groundY - 46, stageRect, { isDark, color: isDark ? '#93c5fd' : '#1d4ed8', fontSize: 10, tier: 'secondary' });
      drawCleanLabel(ctx, 'อากาศอุ่น', Math.min(x + padX + drawW - 46, frontX + 78), groundY - 62, stageRect, { isDark, color: isDark ? '#fdba74' : '#c2410c', fontSize: 10, tier: 'secondary' });
    }
  } else if (fs.front.id === 'warm') {
    // Gentle warm ramp riding over retreating cold wedge (~1:200 slope)
    ctx.fillStyle = warmFill;
    ctx.fillRect(x + padX, skyTop, drawW, skyH);
    const wedgeTopRightX = frontX + Math.min(drawW * 0.56, skyH * 2.2);
    ctx.fillStyle = coldFill;
    ctx.beginPath();
    ctx.moveTo(frontX, groundY);
    ctx.lineTo(x + padX + drawW, groundY);
    ctx.lineTo(x + padX + drawW, skyTop + skyH * 0.22);
    ctx.lineTo(wedgeTopRightX, skyTop + skyH * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(frontX, groundY);
    ctx.lineTo(Math.min(x + padX + drawW, wedgeTopRightX), skyTop + skyH * 0.22);
    ctx.stroke();

    // Gentle warm glide arrow over cold dome
    drawVectorArrow(ctx, frontX - 58, groundY - 24, frontX + 46, groundY - 62, '#fb923c', 2.4, 8);
    drawVectorArrow(ctx, frontX + 36, groundY - 18, frontX + 94, groundY - 18, '#60a5fa', 2.0, 7);

    // Textbook layered clouds: Ns -> As -> Cs -> Ci
    drawLowBezierCloud(ctx, frontX + 42, groundY - 34, 118, 34, isDark);
    drawLowBezierCloud(ctx, frontX + 115, groundY - 56, 128, 30, isDark);
    drawCirrusBezier(ctx, frontX + 178, skyTop + skyH * 0.30, 124, 22, isDark);
    drawCirrusBezier(ctx, frontX + 235, skyTop + skyH * 0.16, 110, 18, isDark);
    rainCx = frontX + 68;
    rainHalfW = Math.min(72, drawW * 0.15);
  } else if (fs.front.id === 'stationary') {
    // Opposing cold & warm masses meeting nearly vertically near center
    const midX = x + padX + drawW * (0.48 + (fs.frontPosNorm - 0.5) * 0.12);
    ctx.fillStyle = coldFill;
    ctx.fillRect(x + padX, skyTop, midX - (x + padX), skyH);
    ctx.fillStyle = warmFill;
    ctx.fillRect(midX, skyTop, (x + padX + drawW) - midX, skyH);
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(midX, groundY); ctx.lineTo(midX - 28, skyTop); ctx.stroke();

    drawVectorArrow(ctx, midX - 66, groundY - 22, midX - 14, groundY - 22, '#60a5fa', 2.2, 8);
    drawVectorArrow(ctx, midX + 66, groundY - 22, midX + 14, groundY - 22, '#fb923c', 2.2, 8);
    drawLowBezierCloud(ctx, midX, groundY - 36, Math.min(180, drawW * 0.32), 40, isDark);
    drawAnvilCbCloud(ctx, midX + 18, groundY - 40, Math.min(140, drawW * 0.24), Math.max(52, skyH * 0.56), isDark);
    rainCx = midX;
    rainHalfW = Math.min(64, drawW * 0.14);
  } else {
    // Occluded: cool air right, colder air left lifting warm air completely aloft
    ctx.fillStyle = 'rgba(37, 99, 235, 0.24)';
    ctx.fillRect(frontX, skyTop, (x + padX + drawW) - frontX, skyH);
    ctx.fillStyle = 'rgba(29, 78, 216, 0.42)';
    ctx.fillRect(x + padX, skyTop, frontX - (x + padX), skyH);
    // Elevated warm pocket aloft
    ctx.fillStyle = 'rgba(234, 88, 12, 0.34)';
    ctx.beginPath();
    ctx.moveTo(frontX - 68, skyTop);
    ctx.lineTo(frontX + 94, skyTop);
    ctx.lineTo(frontX + 10, groundY - 54);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9333ea';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(frontX, groundY);
    ctx.lineTo(frontX + 10, groundY - 54);
    ctx.lineTo(frontX - 68, skyTop);
    ctx.moveTo(frontX + 10, groundY - 54);
    ctx.lineTo(frontX + 94, skyTop);
    ctx.stroke();

    drawVectorArrow(ctx, frontX - 52, groundY - 22, frontX - 6, groundY - 22, '#60a5fa', 2.4, 8);
    drawVectorArrow(ctx, frontX + 10, groundY - 52, frontX + 10, skyTop + 26, '#fb923c', 2.2, 8);
    drawAnvilCbCloud(ctx, frontX + 6, groundY - 40, Math.min(185, drawW * 0.34), Math.max(58, skyH * 0.68), isDark);
    drawLowBezierCloud(ctx, frontX + 68, groundY - 36, 98, 28, isDark);
    rainCx = frontX + 18;
    rainHalfW = Math.min(70, drawW * 0.14);
  }

  // Halton Float32Array rain streaks (paused still slanted rain, falling when playing)
  const dropCount = Math.round(fs.rainIntensity * RAIN_N);
  if (dropCount > 0) {
    ctx.strokeStyle = isDark ? 'rgba(125, 211, 252, 0.78)' : 'rgba(2, 132, 199, 0.72)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < dropCount; i += 1) {
      const rx = rainCx - rainHalfW + rainSeed[i * 2] * (rainHalfW * 2);
      const t = (rainSeed[i * 2 + 1] + anim * 1.4) % 1;
      const ry = groundY - 38 + t * 34;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 2.5, ry + 8);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Solid ground band flush beneath station hut
  const gg = ctx.createLinearGradient(0, groundY, 0, groundY + 18);
  gg.addColorStop(0, isDark ? '#065f46' : '#059669');
  gg.addColorStop(1, isDark ? '#0b221a' : '#047857');
  ctx.fillStyle = gg;
  ctx.fillRect(x + padX, groundY, drawW, 14);

  // Grounded weather station hut (exact 0px gap!)
  drawGroundedStationHut(ctx, stationX, groundY, narrow ? 0.85 : 1.0, isDark);

  // WMO Front Symbol Strip directly below ground band (with crisp clearance from status lines)
  const stripY = groundY + (compact ? 22 : 26);
  const stripPts = [];
  for (let i = 0; i <= 4; i += 1) {
    stripPts.push([x + padX + 24 + (i / 4) * (drawW - 48), stripY]);
  }
  drawWmoFrontLine(ctx, stripPts, fs.front.id, -1, narrow ? 36 : 44, narrow ? 6.5 : 8);

  const queue = [
    { text: `${fs.front.nameTh} (${fs.front.slopeLabelTh}) • ลำดับเมฆ: ${fs.front.cloudSeqTh}`, sx: x + w * 0.5, sy: y + 12, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } },
    { text: `${fs.stageTh} • ${fs.pressureHpa} hPa • ${fs.tempC}°C • Td ${fs.dewPointC}°C`, sx: x + w * 0.5, sy: stripY + (compact ? 20 : 22), priority: 1, opts: { fontSize: narrow ? 9.2 : 11, tier: 'primary' } },
    { text: `${fs.weatherNowTh} • ${fs.windShiftTh}`, sx: x + w * 0.5, sy: stripY + (compact ? 35 : 38), priority: 1, opts: { fontSize: narrow ? 9 : 10.2, tier: 'secondary' } }
  ];
  if (!compact && state.layers?.showSecondaryLabels !== false) {
    queue.push({ text: 'สถานีวัด', sx: stationX + 26, sy: groundY - 12, priority: 2, opts: { fontSize: 9.5, tier: 'secondary', align: 'left' } });
  }
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 4, dropSecondary: narrow || state.layers?.showSecondaryLabels === false });
  return { frontState: fs, droppedLabels: 0, pillRects: 0 };
}

export function renderMode3FrontsAndAirMasses(ctx, stageRect, state, timeSec = 0, opts = {}) {
  if (state.mode3SubView === '3B') {
    return render3BFrontCrossSection(ctx, stageRect, state, timeSec, opts);
  }
  return render3AAirMasses(ctx, stageRect, state, timeSec, opts);
}