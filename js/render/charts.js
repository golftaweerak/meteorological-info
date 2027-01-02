/**
 * Live Analytical Charts Renderer — procedural-science-illustration Section B Compliant:
 * - Explicit Thai variable name & unit in parentheses on every axis
 * - 0-based bars, >= 10% headroom on line charts (Radar Z-R maxR >= 250 mm/hr)
 * - Colorblind-safe palette (#2563eb / #d97706 / #059669 / #6366f1)
 * - Redundant encoding: solid active curve vs dashed baseline + marker dot
 */

import { dbzToRainRate, computeRadarProbe, computeSatelliteChannel } from '../core/physics-remote-sensing.js?v=50';
import { computeFrontPassageSeries, computeFrontCrossSectionState } from '../core/physics-fronts-airmasses.js?v=50';
import { computeCycloneCurve, computeCycloneTrackState } from '../core/physics-synoptic-map.js?v=50';

function prepCanvas(canvas, isDark) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, Math.round(rect.width || 420));
  const h = Math.max(200, Math.round(rect.height || 235));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = isDark ? 'rgba(9, 17, 30, 0.94)' : 'rgba(248, 250, 252, 0.98)';
  ctx.fillRect(0, 0, w, h);
  return {
    ctx, w, h,
    ink: isDark ? '#e2e8f0' : '#1e293b',
    muted: isDark ? '#94a3b8' : '#475569',
    grid: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.12)'
  };
}

function drawRadarChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const probe = computeRadarProbe(state);
  const pad = { l: 50, r: 16, t: 22, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  // >= 22% headroom above 60 dBZ (~205.0 mm/hr); expand dynamically if slider exceeds 60 dBZ
  const maxD = Math.max(60, Math.ceil(probe.dbz / 5) * 5);
  const maxR = Math.max(250, Math.ceil((Math.max(205, probe.rainRateMmHr) * 1.15) / 50) * 50);

  ctx.strokeStyle = grid;
  ctx.font = '500 10px Sarabun, sans-serif';
  const rStep = maxR > 350 ? 100 : 50;
  for (let rv = 0; rv <= maxR; rv += rStep) {
    const gy = pad.t + ph - (rv / maxR) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${rv}`, pad.l - 6, gy + 3);
  }
  ctx.fillStyle = muted; ctx.textAlign = 'center';
  ctx.fillText('ค่าการสะท้อนเรดาร์ (dBZ)', pad.l + pw / 2, h - 8);
  for (let d = 10; d <= maxD; d += 10) {
    const gx = pad.l + ((d - 10) / (maxD - 10)) * pw;
    ctx.fillText(`${d}`, gx, h - 22);
  }

  // Z-R solid curve
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let d = 10; d <= maxD; d += 1) {
    const r = Math.min(maxR, dbzToRainRate(d).rainRateMmHr);
    const gx = pad.l + ((d - 10) / (maxD - 10)) * pw;
    const gy = pad.t + ph - (r / maxR) * ph;
    if (d === 10) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
  }
  ctx.stroke();

  // Dashed 45 dBZ heavy rain threshold
  const x45 = pad.l + ((45 - 10) / (maxD - 10)) * pw;
  ctx.save(); ctx.strokeStyle = '#d97706'; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x45, pad.t); ctx.lineTo(x45, pad.t + ph); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#d97706'; ctx.textAlign = 'center'; ctx.fillText('45 dBZ', x45, pad.t - 6);

  // Live probe marker dot
  const pd = Math.max(10, Math.min(maxD, probe.dbz));
  const px = pad.l + ((pd - 10) / (maxD - 10)) * pw;
  const py = pad.t + ph - (Math.min(maxR, probe.rainRateMmHr) / maxR) * ph;
  ctx.fillStyle = '#059669';
  ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText('อัตราฝน (mm/hr)', pad.l + 4, pad.t + 11);
}

function drawSatChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const sat = computeSatelliteChannel({ channel: state.satChannel, isDaytime: state.isDaytime, upperMoisturePct: state.upperMoisturePct });
  const pad = { l: 46, r: 16, t: 22, b: 38 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  // 0-based percentage bars with >= 14% top headroom above 100%
  const satMax = 115;
  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.strokeStyle = grid;
  for (let v = 0; v <= 100; v += 25) {
    const gy = pad.t + ph - (v / satMax) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${v}%`, pad.l - 6, gy + 3);
  }
  const slotW = pw / sat.objects.length;
  const barColors = ['#2563eb', '#059669', '#6366f1', '#d97706'];
  const compactNames = { cb: 'Cb', stratus: 'St', cirrus: 'Ci', surface: 'พื้นดิน' };
  sat.objects.forEach((o, i) => {
    const bx = pad.l + i * slotW + slotW * 0.2;
    const bw = slotW * 0.6;
    const bh = (o.brightness / satMax) * ph;
    ctx.fillStyle = barColors[i];
    ctx.fillRect(bx, pad.t + ph - bh, bw, bh);
    ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.fillText(`${o.brightness}%`, bx + bw / 2, pad.t + ph - bh - 4);
    ctx.fillStyle = muted;
    ctx.fillText(w < 400 ? (compactNames[o.id] || o.id) : o.shortTh, bx + bw / 2, h - 19);
  });
  ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText('ความสว่าง (%)', pad.l + 4, pad.t - 6);
  ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.fillText('ชนิดเมฆและพื้นผิว', pad.l + pw / 2, h - 4);
}

function drawFrontChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const series = computeFrontPassageSeries(state.frontType);
  const live = computeFrontCrossSectionState(state.frontType, state.frontPosNorm ?? 0.58);
  const pad = { l: 48, r: 16, t: 22, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const pVals = series.map((s) => s.pressureHpa);
  const rawSpan = Math.max(4, Math.max(...pVals) - Math.min(...pVals));
  const pMin = Math.min(...pVals) - rawSpan * 0.16;
  const pMax = Math.max(...pVals) + rawSpan * 0.20;
  const span = pMax - pMin;

  ctx.strokeStyle = grid; ctx.font = '500 10px Sarabun, sans-serif';
  for (let i = 0; i <= 4; i += 1) {
    const v = pMin + (i / 4) * span;
    const gy = pad.t + ph - (i / 4) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right';
    ctx.fillText(span < 8 ? v.toFixed(1) : `${Math.round(v)}`, pad.l - 6, gy + 3);
  }
  ctx.fillStyle = muted; ctx.textAlign = 'center';
  for (const hr of [-12, -6, 0, 6, 12]) {
    const gx = pad.l + ((hr + 12) / 24) * pw;
    ctx.fillText(hr > 0 ? `+${hr}` : `${hr}`, gx, h - 22);
  }

  // Dashed t=0 front passage line
  const x0 = pad.l + pw * 0.5;
  ctx.save(); ctx.strokeStyle = '#d97706'; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x0, pad.t); ctx.lineTo(x0, pad.t + ph); ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#d97706'; ctx.textAlign = 'center'; ctx.fillText('t = 0', x0, pad.t - 6);

  ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  series.forEach((pt, i) => {
    const gx = pad.l + ((pt.hourOffset + 12) / 24) * pw;
    const gy = pad.t + ph - ((pt.pressureHpa - pMin) / span) * ph;
    if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
  });
  ctx.stroke();

  // Live station dot synced to frontPosNorm
  const lx = pad.l + ((live.hourOffset + 12) / 24) * pw;
  const ly = pad.t + ph - ((live.pressureHpa - pMin) / span) * ph;
  ctx.fillStyle = '#059669';
  ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = ink; ctx.textAlign = 'center';
  ctx.fillText('เวลาก่อน–หลังแนวปะทะอากาศผ่าน (ชั่วโมง)', pad.l + pw / 2, h - 8);
  ctx.textAlign = 'left'; ctx.fillText('ความกดอากาศ (hPa)', pad.l + 4, pad.t - 6);
}

function drawCycloneChart(canvas, state, isDark) {
  const c = prepCanvas(canvas, isDark);
  if (!c) return;
  const { ctx, w, h, ink, muted, grid } = c;
  const curve = computeCycloneCurve();
  const cur = computeCycloneTrackState({
    sstC: state.cycloneSstC ?? 29.0,
    baseWindKt: state.cycloneWindKt ?? 60,
    landfallPct: state.cycloneLandfallPct ?? 0
  });
  const pad = { l: 48, r: 16, t: 22, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const minP = 880; const maxP = 1036;
  const minKt = 15; const maxKt = 130;

  ctx.strokeStyle = grid; ctx.font = '500 10px Sarabun, sans-serif';
  for (let p = 900; p <= 1020; p += 40) {
    const gy = pad.t + ph - ((p - minP) / (maxP - minP)) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
    ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(`${p}`, pad.l - 6, gy + 3);
  }
  ctx.fillStyle = muted; ctx.textAlign = 'center';
  for (const kt of [20, 40, 60, 80, 100, 120]) {
    const gx = pad.l + ((kt - minKt) / (maxKt - minKt)) * pw;
    ctx.fillText(`${kt}`, gx, h - 22);
  }

  // Dashed TS (34 kt) & TY (64 kt) lines
  [[34, '#d97706', 'TS'], [64, '#dc2626', 'TY']].forEach(([kt, col, lab]) => {
    const gx = pad.l + ((kt - minKt) / (maxKt - minKt)) * pw;
    ctx.save(); ctx.strokeStyle = col; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(gx, pad.t); ctx.lineTo(gx, pad.t + ph); ctx.stroke(); ctx.restore();
    ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(lab, gx, pad.t - 6);
  });

  ctx.strokeStyle = '#6366f1'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  curve.forEach((pt, i) => {
    const gx = pad.l + ((pt.maxWindKt - minKt) / (maxKt - minKt)) * pw;
    const gy = pad.t + ph - ((pt.centralPressureHpa - minP) / (maxP - minP)) * ph;
    if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
  });
  ctx.stroke();

  const lx = pad.l + ((Math.max(minKt, Math.min(maxKt, cur.maxWindKt)) - minKt) / (maxKt - minKt)) * pw;
  const ly = pad.t + ph - ((cur.centralPressureHpa - minP) / (maxP - minP)) * ph;
  ctx.fillStyle = '#059669';
  ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ink; ctx.textAlign = 'right'; ctx.fillText('ความกด (hPa)', pad.l + pw - 4, pad.t - 6);
  ctx.textAlign = 'center'; ctx.fillText('ความเร็วลมใกล้ศูนย์กลาง (kt)', pad.l + pw / 2, h - 8);
}

export function renderLiveCharts(state, isDark = true) {
  drawRadarChart(document.getElementById('miChartRadar'), state, isDark);
  drawSatChart(document.getElementById('miChartSat'), state, isDark);
  drawFrontChart(document.getElementById('miChartFront'), state, isDark);
  drawCycloneChart(document.getElementById('miChartCyclone'), state, isDark);
}