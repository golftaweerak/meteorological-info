/**
 * Mode 2 Renderer — 2A: Textbook WMO Station Model Builder/Decoder
 *                   2B: Thailand Station Network -> Isobars (2 / 4 hPa)
 * Strictly ZERO ctx.roundRect calls (Zero Pill-Badge Rule).
 */

import {
  computeStationModel,
  computeStationAtNorm,
  decomposeWindBarbs,
  getStationNetwork,
  evaluatePressureField,
  STATION_NETWORK_PRESETS
} from '../core/physics-station-model.js??v=27';
import { getCleanLabelColors, flushCleanLabels, drawCleanLabel, drawThailandOutline } from './backdrop.js??v=27';
import { drawAsiaThailandBasemap } from '../../share/realworld/cartography-engine.js?v=10';
import { StreamlineField2D } from '../../share/realworld/flow-streamlines.js?v=10';

const netFlowField = new StreamlineField2D(900, 5);
const STATION_LONLAT = {
  CMI: [98.98, 18.79], CRI: [99.83, 19.91], KKN: [102.82, 16.43], UBN: [104.86, 15.24],
  BKK: [100.50, 13.75], TRD: [102.51, 12.24], PKT: [98.39, 7.88], NST: [99.96, 8.43],
  VTE: [102.63, 17.97], HGN: [105.85, 21.03]
};

/**
 * Draws an exact WMO oktas sky cover circle (0..8 + 9 obscured).
 */
export function drawOktasCircle(ctx, cx, cy, r, oktas, strokeColor, fillColor) {
  ctx.save();
  ctx.lineWidth = Math.max(1.5, r * 0.10);
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = fillColor;

  // Base white/clear interior
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  if (oktas === 9) {
    ctx.beginPath();
    const d = r * 0.72;
    ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d);
    ctx.stroke();
  } else if (oktas === 1) {
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.9); ctx.lineTo(cx, cy + r * 0.9); ctx.stroke();
  } else if (oktas === 2) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
  } else if (oktas === 3) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + r); ctx.stroke();
  } else if (oktas === 4) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill();
  } else if (oktas === 5) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - r, cy); ctx.stroke();
  } else if (oktas === 6) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI); ctx.closePath(); ctx.fill();
  } else if (oktas === 7) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = strokeColor === '#f8fafc' || strokeColor === '#e2e8f0' ? '#071422' : '#f8fafc';
    ctx.lineWidth = Math.max(1.8, r * 0.14);
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.9); ctx.lineTo(cx, cy + r * 0.9); ctx.stroke();
  } else if (oktas === 8) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws standard WMO wind staff & barbs pointing FROM the wind direction.
 */
export function drawWindBarb(ctx, cx, cy, circleR, dirDeg, windInfo, color, staffLen = 78) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.6, staffLen * 0.032);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (windInfo.calm) {
    ctx.beginPath();
    ctx.arc(cx, cy, circleR * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Meteorological angle: 0° = North (up), 90° = East (right)
  const rad = ((dirDeg - 90) * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  // Perpendicular to the RIGHT side in NH (pointing toward low pressure in standard plotting)
  const px = -uy;
  const py = ux;
  const barbAngleX = px * 0.94 + ux * 0.34;
  const barbAngleY = py * 0.94 + uy * 0.34;

  const startX = cx + ux * circleR;
  const startY = cy + uy * circleR;
  const endX = cx + ux * (circleR + staffLen);
  const endY = cy + uy * (circleR + staffLen);

  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  const step = Math.max(6, staffLen * 0.14);
  const longLen = Math.max(10, staffLen * 0.28);
  const shortLen = longLen * 0.54;
  let pos = circleR + staffLen;

  // 50-kt solid pennants (triangles)
  for (let i = 0; i < windInfo.pennants; i += 1) {
    const x1 = cx + ux * pos;
    const y1 = cy + uy * pos;
    const x2 = cx + ux * (pos - step * 1.15);
    const y2 = cy + uy * (pos - step * 1.15);
    const tipX = (x1 + x2) * 0.5 + px * longLen;
    const tipY = (y1 + y2) * 0.5 + py * longLen;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fill();
    pos -= step * 1.45;
  }

  // 10-kt long barbs
  for (let i = 0; i < windInfo.longBarbs; i += 1) {
    const bx = cx + ux * pos;
    const by = cy + uy * pos;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + barbAngleX * longLen, by + barbAngleY * longLen);
    ctx.stroke();
    pos -= step;
  }

  // 5-kt short barb (inset slightly when standalone 5 kt per WMO standard!)
  if (windInfo.shortBarbs > 0) {
    const offsetPos = windInfo.singleShortOffset ? pos - step * 0.9 : pos;
    const bx = cx + ux * offsetPos;
    const by = cy + uy * offsetPos;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + barbAngleX * shortLen, by + barbAngleY * shortLen);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWeatherSymbol(ctx, code, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (code === 'drizzle') {
    ctx.beginPath(); ctx.arc(x - size * 0.25, y, size * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + size * 0.25, y, size * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (code === 'rain') {
    ctx.beginPath(); ctx.arc(x - size * 0.28, y - size * 0.2, size * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + size * 0.28, y - size * 0.2, size * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + size * 0.26, size * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (code === 'thunderstorm') {
    ctx.beginPath();
    ctx.moveTo(x - size * 0.4, y - size * 0.35);
    ctx.lineTo(x + size * 0.3, y - size * 0.35);
    ctx.lineTo(x - size * 0.2, y + size * 0.08);
    ctx.lineTo(x + size * 0.38, y + size * 0.42);
    ctx.moveTo(x - size * 0.4, y - size * 0.35);
    ctx.lineTo(x - size * 0.4, y + size * 0.42);
    ctx.stroke();
  } else if (code === 'fog') {
    [-0.3, 0, 0.3].forEach((f) => {
      ctx.beginPath(); ctx.moveTo(x - size * 0.5, y + f * size); ctx.lineTo(x + size * 0.5, y + f * size); ctx.stroke();
    });
  } else if (code === 'haze') {
    ctx.beginPath();
    ctx.arc(x - size * 0.24, y, size * 0.24, 0, Math.PI * 2);
    ctx.arc(x + size * 0.24, y, size * 0.24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function render2AStationModel(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const st = computeStationModel(state);
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const cx = x + w * 0.5;
  const cy = y + h * 0.48;
  const compact = h < 270;
  const r = narrow ? 20 : (compact ? 18 : 28);
  const staffLen = narrow ? 56 : (compact ? 42 : 88);
  const ink = isDark ? '#f8fafc' : '#0f172a';
  const accent = isDark ? '#34d399' : '#059669';

  // Core station circle + wind barb
  drawOktasCircle(ctx, cx, cy, r, st.oktas, ink, ink);
  drawWindBarb(ctx, cx, cy, r, st.windDirDeg, st.wind, ink, staffLen);

  // Weather symbol left of circle
  if (st.weatherCode !== 'clear') {
    drawWeatherSymbol(ctx, st.weatherCode, cx - r - (narrow ? 28 : 40), cy, narrow ? 16 : 22, accent);
  }

  // Standard WMO plotted values around circle
  const valFont = narrow ? 14 : 18;
  drawCleanLabel(ctx, `${Math.round(st.tempC)}`, cx - r - (narrow ? 26 : 36), cy - r - 12, stageRect, { isDark, color: '#ef4444', fontSize: valFont, tier: 'primary', align: 'right' });
  drawCleanLabel(ctx, `${Math.round(st.dewPointC)}`, cx - r - (narrow ? 26 : 36), cy + r + 12, stageRect, { isDark, color: '#059669', fontSize: valFont, tier: 'primary', align: 'right' });
  drawCleanLabel(ctx, st.pppCode, cx + r + (narrow ? 22 : 30), cy - r - 12, stageRect, { isDark, color: isDark ? '#38bdf8' : '#2563eb', fontSize: valFont, tier: 'primary', align: 'left' });

  const tendArrow = st.pressureTendency === 'rising' ? '↑' : (st.pressureTendency === 'falling' ? '↓' : '—');
  const tendVal = st.pressureTendency === 'rising' ? '+14' : (st.pressureTendency === 'falling' ? '-18' : '00');
  drawCleanLabel(ctx, `${tendVal} ${tendArrow}`, cx + r + (narrow ? 22 : 30), cy + 4, stageRect, { isDark, color: isDark ? '#fbbf24' : '#d97706', fontSize: narrow ? 12 : 14, tier: 'primary', align: 'left' });

  const queue = [
    { text: `สัญลักษณ์สถานีตรวจอากาศ (WMO) • ${st.compass.labelTh}`, sx: cx, sy: y + 14, priority: 1, opts: { fontSize: narrow ? 10 : 12, tier: 'primary' } },
    { text: `รหัสความกด "${st.pppCode}" = ${st.decodedHpa} hPa • ลม ${st.wind.roundedKt} kt (${st.wind.kmh} km/h)`, sx: cx, sy: y + h - 38, priority: 1, opts: { fontSize: narrow ? 10 : 11.5, tier: 'primary' } },
    { text: `ธง(50kt): ${st.wind.pennants} • ขีดยาว(10kt): ${st.wind.longBarbs} • ขีดสั้น(5kt): ${st.wind.shortBarbs} • RH ≈ ${st.rhPct}%`, sx: cx, sy: y + h - 20, priority: 1, opts: { fontSize: narrow ? 9.5 : 10.5, tier: 'primary' } }
  ];
  if (state.layers?.showSecondaryLabels !== false && !narrow) {
    queue.push({ text: 'อุณหภูมิ (°C)', sx: cx - r - 92, sy: cy - r - 12, priority: 2, opts: { fontSize: 10.5, tier: 'secondary', align: 'right' } });
    queue.push({ text: 'จุดน้ำค้าง (°C)', sx: cx - r - 92, sy: cy + r + 12, priority: 2, opts: { fontSize: 10.5, tier: 'secondary', align: 'right' } });
    queue.push({ text: 'รหัสความกด 3 หลัก', sx: cx + r + 96, sy: cy - r - 12, priority: 2, opts: { fontSize: 10.5, tier: 'secondary', align: 'left' } });
  }
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 6, dropSecondary: narrow });
  return { st, droppedLabels: 0, pillRects: 0 };
}

function render2BNetwork(ctx, stageRect, state, opts) {
  const isDark = opts.isDark !== false;
  const pal = getCleanLabelColors(isDark);
  const { x, y, w, h } = stageRect;
  const narrow = w < 600;
  const presetId = state.networkPreset || 'winter-high';
  const preset = STATION_NETWORK_PRESETS[presetId] || STATION_NETWORK_PRESETS['winter-high'];
  const stations = getStationNetwork(presetId);

  const mapW = Math.min(w - 28, (h - 52) * 1.15);
  const mapH = Math.min(h - 52, mapW / 1.15);
  const mapX = x + (w - mapW) / 2;
  const mapY = y + 28;
  const mapRect = { x: mapX, y: mapY, w: mapW, h: mapH };

  // Real Natural Earth 50m Thailand basemap (fallback to outline in Node)
  const bm = drawAsiaThailandBasemap(ctx, mapRect, {
    bounds: [95.5, 5.0, 108.5, 22.0],
    isDark,
    dpr: opts.dpr || 1,
    highlightThailand: true
  });
  if (!bm.ready) {
    ctx.fillStyle = isDark ? 'rgba(8, 25, 38, 0.72)' : 'rgba(219, 234, 254, 0.58)';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    drawThailandOutline(ctx, mapX, mapY, mapW, mapH, isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.26)', isDark ? 'rgba(52, 211, 153, 0.55)' : 'rgba(5, 150, 105, 0.58)', 1.5);
  }

  // Live StreamlineField2D wind flow driven by pressure gradient + 55 deg NH deflection
  if (bm.ready) {
    const eps = 0.03;
    const defl = (55 * Math.PI) / 180;
    const sampleNetWind = (u, v) => {
      const dpdx = (evaluatePressureField(u + eps, v, presetId) - evaluatePressureField(u - eps, v, presetId)) / (2 * eps);
      const dpdy = (evaluatePressureField(u, v + eps, presetId) - evaluatePressureField(u, v - eps, presetId)) / (2 * eps);
      const pgfX = -dpdx;
      const pgfY = -dpdy;
      const mag = Math.hypot(pgfX, pgfY);
      if (mag < 0.8) return { vx: 0, vy: 0, skip: true };
      const spd = Math.min(1, mag / 26);
      const wx = (pgfX * Math.cos(defl) - pgfY * Math.sin(defl)) / mag;
      const wy = (pgfX * Math.sin(defl) + pgfY * Math.cos(defl)) / mag;
      return { vx: wx * 0.075 * (0.4 + spd), vy: wy * 0.075 * (0.4 + spd), speed: spd };
    };
    ctx.save();
    ctx.beginPath(); ctx.rect(mapX, mapY, mapW, mapH); ctx.clip();
    netFlowField.render(ctx, mapRect, sampleNetWind, opts.dtSec || 0, {
      cacheKey: `m2b:${presetId}:${Math.round(mapW)}x${Math.round(mapH)}`,
      preSteps: 8,
      lineWidth: 1.1,
      alpha: isDark ? 0.52 : 0.44,
      arrowStride: 46,
      colorFn: (_smp, spd, a) => isDark
        ? `rgba(110, 231, 183, ${(a * (0.45 + spd * 0.55)).toFixed(3)})`
        : `rgba(4, 120, 87, ${(a * (0.45 + spd * 0.55)).toFixed(3)})`
    });
    ctx.restore();
  }

  // Smooth analytic Isobars via marching grid segments
  if (state.showIsobars) {
    const step = Number(state.isobarInterval || 4);
    const cols = 34;
    const rows = 30;
    const cw = mapW / cols;
    const ch = mapH / rows;
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.55)' : 'rgba(30, 58, 138, 0.52)';
    ctx.lineWidth = 1.4;
    for (let lv = 996; lv <= 1028; lv += step) {
      ctx.beginPath();
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const p00 = evaluatePressureField(i / cols, j / rows, presetId) - lv;
          const p10 = evaluatePressureField((i + 1) / cols, j / rows, presetId) - lv;
          const p01 = evaluatePressureField(i / cols, (j + 1) / rows, presetId) - lv;
          const p11 = evaluatePressureField((i + 1) / cols, (j + 1) / rows, presetId) - lv;
          const pts = [];
          if (p00 * p10 < 0) pts.push([mapX + (i + p00 / (p00 - p10)) * cw, mapY + j * ch]);
          if (p10 * p11 < 0) pts.push([mapX + (i + 1) * cw, mapY + (j + p10 / (p10 - p11)) * ch]);
          if (p01 * p11 < 0) pts.push([mapX + (i + p01 / (p01 - p11)) * cw, mapY + (j + 1) * ch]);
          if (p00 * p01 < 0) pts.push([mapX + i * cw, mapY + (j + p00 / (p00 - p01)) * ch]);
          if (pts.length >= 2) {
            ctx.moveTo(pts[0][0], pts[0][1]);
            ctx.lineTo(pts[1][0], pts[1][1]);
          }
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    // H / L markers (frameless textbook symbols)
    for (const c of preset.centers) {
      const hx = mapX + c.x * mapW;
      const hy = mapY + c.y * mapH;
      drawCleanLabel(ctx, c.type, hx, hy, stageRect, {
        isDark,
        color: c.type === 'H' ? '#2563eb' : '#dc2626',
        haloColor: isDark ? '#060b19f0' : '#f8fafcf0',
        fontSize: 22,
        weight: '700',
        tier: 'primary'
      });
      drawCleanLabel(ctx, `${c.p} hPa`, hx, hy + 18, stageRect, { isDark, fontSize: 10, tier: 'primary' });
    }
  }

  // Plot miniature station models at exact geographic lon/lat when TopoJSON ready
  const ink = isDark ? '#e2e8f0' : '#0f172a';
  for (const s of stations) {
    const ll = STATION_LONLAT[s.id];
    const gp = (bm.ready && ll) ? bm.geoProj.project(ll[0], ll[1]) : null;
    const sx = (gp && gp.valid) ? gp.x : mapX + s.x * mapW;
    const sy = (gp && gp.valid) ? gp.y : mapY + s.y * mapH;
    const uPlot = (sx - mapX) / mapW;
    const vPlot = (sy - mapY) / mapH;
    const stLive = computeStationAtNorm(uPlot, vPlot, presetId);
    drawOktasCircle(ctx, sx, sy, 5.2, stLive.oktas, ink, ink);
    drawWindBarb(ctx, sx, sy, 5.2, stLive.windDirDeg, decomposeWindBarbs(stLive.windKt), ink, h < 270 ? 17 : 22);
    if (!narrow && h >= 270 && state.layers?.showSecondaryLabels !== false) {
      drawCleanLabel(ctx, stLive.pppCode, sx + 10, sy - 9, stageRect, { isDark, color: isDark ? '#7dd3fc' : '#1d4ed8', fontSize: 9.5, tier: 'secondary', align: 'left' });
    }
  }

  const queue = [
    { text: `${preset.titleTh} ${state.showIsobars ? `(ไอโซบาร์ทุก ${state.isobarInterval} hPa)` : '(ปิดไอโซบาร์)'}`, sx: x + w * 0.5, sy: y + 14, priority: 1, opts: { fontSize: narrow ? 9.5 : 11.5, tier: 'primary' } }
  ];
  flushCleanLabels(ctx, queue, { minX: x + 8, maxX: x + w - 8, minY: y + 2, maxY: y + h - 2 }, { isDark, palette: pal, minGap: 5, dropSecondary: false });
  return { stations, droppedLabels: 0, pillRects: 0 };
}

export function renderMode2StationModel(ctx, stageRect, state, opts = {}) {
  if (state.mode2SubView === '2B') {
    return render2BNetwork(ctx, stageRect, state, opts);
  }
  return render2AStationModel(ctx, stageRect, state, opts);
}
