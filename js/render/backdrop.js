/**
 * Offscreen Canvas Static Backdrop Cache + Re-export of shared Zero Pill-Badge label helpers
 * + Halton low-discrepancy generator for GPU-safe Float32Array particles
 * + Procedural Bezier clouds, vector arrows, WMO front line renderer & regional coastlines.
 * Relative path to share/ from js/render/ is ../../share/
 */

export {
  getCleanLabelColors,
  measureCleanLabel,
  labelCollisionGuard,
  drawCleanLabel,
  flushCleanLabels
} from '../../share/canvas-labels.js?v=10';

export function halton(index, base = 2) {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

export function getDefaultLayerVisibility(viewportW = 1280, viewportH = 800) {
  const isPortraitMobile = viewportW <= 640 && viewportH > viewportW;
  return {
    showSecondaryLabels: !isPortraitMobile,
    showValues: true,
    showRangeRings: true
  };
}

let cachedBackdrop = null;
let cachedKey = '';

export function drawStaticBackdrop(ctx, width, height, isDark = true, dpr = 1) {
  const key = `${width}x${height}@${dpr}:${isDark ? 'd' : 'l'}`;
  if (!cachedBackdrop || cachedKey !== key) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width * dpr));
    off.height = Math.max(1, Math.round(height * dpr));
    const octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = octx.createLinearGradient(0, 0, 0, height);
    if (isDark) {
      bg.addColorStop(0, '#040a14');
      bg.addColorStop(0.55, '#071422');
      bg.addColorStop(1, '#081a1a');
    } else {
      bg.addColorStop(0, '#edf5fb');
      bg.addColorStop(0.6, '#f6fafc');
      bg.addColorStop(1, '#ecf7f4');
    }
    octx.fillStyle = bg;
    octx.fillRect(0, 0, width, height);

    // Subtle scientific dot grid
    octx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.05)';
    for (let x = 24; x < width; x += 48) {
      for (let y = 24; y < height; y += 48) {
        octx.fillRect(x, y, 1.4, 1.4);
      }
    }

    const g1 = octx.createRadialGradient(width * 0.20, height * 0.18, 10, width * 0.20, height * 0.18, Math.max(width, height) * 0.42);
    g1.addColorStop(0, isDark ? 'rgba(5, 150, 105, 0.10)' : 'rgba(5, 150, 105, 0.05)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g1;
    octx.fillRect(0, 0, width, height);

    cachedBackdrop = off;
    cachedKey = key;
  }
  ctx.drawImage(cachedBackdrop, 0, 0, width, height);
}

/**
 * Recognizable simplified Thailand coastline normalized inside [0..1] x [0..1]
 */
export const THAILAND_OUTLINE = [
  [0.24, 0.10], [0.35, 0.06], [0.43, 0.13], [0.48, 0.19], [0.60, 0.20],
  [0.72, 0.25], [0.76, 0.38], [0.68, 0.47], [0.58, 0.50], [0.56, 0.62],
  [0.49, 0.56], [0.41, 0.53], [0.37, 0.64], [0.34, 0.74], [0.43, 0.85],
  [0.47, 0.94], [0.39, 0.94], [0.31, 0.83], [0.28, 0.72], [0.30, 0.56],
  [0.24, 0.45], [0.19, 0.31], [0.22, 0.18]
];

export function drawThailandOutline(ctx, x, y, w, h, fill, stroke, lineWidth = 1.4) {
  ctx.save();
  ctx.beginPath();
  THAILAND_OUTLINE.forEach(([nx, ny], i) => {
    const px = x + nx * w;
    const py = y + ny * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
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

/**
 * Simplified Eurasia – SE Asia – Indo-Pacific landmass polygons for Mode 3A ([0..1] x [0..1]).
 */
export const EURASIA_SE_ASIA_POLYS = [
  // Main Eurasia + China + Siberia + India + Indochina + Malay Peninsula
  [
    [0.02, 0.04], [0.92, 0.04], [0.89, 0.16], [0.77, 0.22], [0.72, 0.30],
    [0.68, 0.38], [0.68, 0.46], [0.60, 0.52], [0.55, 0.58], [0.57, 0.67],
    [0.54, 0.74], [0.49, 0.73], [0.46, 0.77], [0.49, 0.85], [0.46, 0.86],
    [0.43, 0.76], [0.40, 0.68], [0.35, 0.62], [0.28, 0.66], [0.22, 0.74],
    [0.16, 0.65], [0.11, 0.57], [0.04, 0.53], [0.02, 0.35]
  ],
  // Japan arc
  [[0.77, 0.35], [0.82, 0.31], [0.84, 0.36], [0.79, 0.43], [0.76, 0.41]],
  // Taiwan
  [[0.66, 0.54], [0.68, 0.53], [0.67, 0.59], [0.65, 0.58]],
  // Philippines
  [[0.69, 0.61], [0.74, 0.62], [0.76, 0.72], [0.72, 0.75], [0.69, 0.69]],
  // Sumatra
  [[0.38, 0.81], [0.44, 0.86], [0.47, 0.92], [0.43, 0.94], [0.36, 0.85]],
  // Borneo
  [[0.55, 0.81], [0.63, 0.78], [0.66, 0.85], [0.61, 0.91], [0.55, 0.88]]
];

// Highlighted Thailand silhouette inside EURASIA_SE_ASIA_POLYS coords
export const EURASIA_THAILAND_POLY = [
  [0.45, 0.58], [0.50, 0.57], [0.52, 0.63], [0.55, 0.65], [0.53, 0.69],
  [0.49, 0.69], [0.47, 0.73], [0.46, 0.80], [0.44, 0.79], [0.44, 0.71],
  [0.43, 0.64]
];

/**
 * Simplified South China / Indochina / Thailand / Andaman / South China Sea polygons for Mode 4A & 4B.
 */
export const SE_ASIA_SYNOPTIC_POLYS = [
  // Mainland South China + Myanmar + Indochina + Malay Peninsula
  [
    [0.02, 0.02], [0.96, 0.02], [0.92, 0.14], [0.80, 0.24], [0.70, 0.29],
    [0.57, 0.34], [0.56, 0.42], [0.62, 0.50], [0.63, 0.60], [0.56, 0.69],
    [0.49, 0.67], [0.45, 0.62], [0.38, 0.64], [0.38, 0.74], [0.44, 0.84],
    [0.48, 0.95], [0.41, 0.96], [0.35, 0.84], [0.32, 0.70], [0.27, 0.55],
    [0.20, 0.48], [0.12, 0.46], [0.02, 0.38]
  ],
  // Hainan Island
  [[0.61, 0.36], [0.66, 0.35], [0.65, 0.41], [0.60, 0.40]],
  // Luzon / Philippines edge
  [[0.86, 0.38], [0.95, 0.39], [0.97, 0.58], [0.89, 0.60], [0.85, 0.49]],
  // Borneo NW tip
  [[0.69, 0.84], [0.86, 0.80], [0.93, 0.96], [0.68, 0.98]],
  // Sumatra N edge
  [[0.22, 0.88], [0.34, 0.98], [0.18, 0.98]]
];

export const SYNOPTIC_THAILAND_POLY = [
  [0.32, 0.38], [0.41, 0.36], [0.44, 0.43], [0.53, 0.45], [0.56, 0.53],
  [0.50, 0.58], [0.45, 0.61], [0.42, 0.68], [0.38, 0.65], [0.37, 0.72],
  [0.41, 0.81], [0.44, 0.88], [0.39, 0.88], [0.35, 0.79], [0.35, 0.67],
  [0.32, 0.56], [0.29, 0.46]
];

export function drawPolyList(ctx, polys, x, y, w, h, fill, stroke, lineWidth = 1.2) {
  ctx.save();
  for (const poly of polys) {
    ctx.beginPath();
    poly.forEach(([nx, ny], i) => {
      const px = x + nx * w;
      const py = y + ny * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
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
  ctx.restore();
}

/**
 * Pure Canvas vector arrow (never relies on emoji/arrow glyphs).
 */
export function drawVectorArrow(ctx, x1, y1, x2, y2, color, lineWidth = 2, headLen = 8) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(ang - 0.48), y2 - headLen * Math.sin(ang - 0.48));
  ctx.lineTo(x2 - headLen * Math.cos(ang + 0.48), y2 - headLen * Math.sin(ang + 0.48));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a WMO weather front polyline with procedural triangles (cold) / semicircles (warm).
 * type: 'cold' | 'warm' | 'stationary' | 'occluded'
 * side: 1 or -1 controls which side the pips point toward.
 */
export function drawWmoFrontLine(ctx, pts, type = 'cold', side = 1, spacing = 34, pipSize = 8) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  const coldCol = '#2563eb';
  const warmCol = '#dc2626';
  const occCol = '#9333ea';

  // Stroke base line
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = type === 'warm' ? warmCol : (type === 'occluded' ? occCol : coldCol);
  if (type === 'stationary') {
    for (let i = 0; i < pts.length - 1; i += 1) {
      ctx.strokeStyle = i % 2 === 0 ? coldCol : warmCol;
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  }

  // Place pips along cumulative arc length
  let acc = spacing * 0.5;
  let pipIdx = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1) continue;
    const ux = dx / segLen;
    const uy = dy / segLen;
    const nx = -uy * side;
    const ny = ux * side;
    while (acc <= segLen) {
      const cx = x1 + ux * acc;
      const cy = y1 + uy * acc;
      const isColdPip = type === 'cold' || ((type === 'stationary' || type === 'occluded') && pipIdx % 2 === 0);
      const pipSide = type === 'stationary' ? (isColdPip ? side : -side) : side;
      const pnx = -uy * pipSide;
      const pny = ux * pipSide;
      if (isColdPip) {
        ctx.fillStyle = type === 'occluded' ? occCol : coldCol;
        ctx.beginPath();
        ctx.moveTo(cx - ux * (pipSize * 0.65), cy - uy * (pipSize * 0.65));
        ctx.lineTo(cx + pnx * (pipSize * 1.15), cy + pny * (pipSize * 1.15));
        ctx.lineTo(cx + ux * (pipSize * 0.65), cy + uy * (pipSize * 0.65));
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = type === 'occluded' ? occCol : warmCol;
        const startA = Math.atan2(-uy, -ux);
        const endA = Math.atan2(uy, ux);
        ctx.beginPath();
        ctx.arc(cx, cy, pipSize * 0.68, startA, endA, pipSide > 0);
        ctx.closePath();
        ctx.fill();
      }
      acc += spacing;
      pipIdx += 1;
    }
    acc -= segLen;
  }
  ctx.restore();
}

/**
 * Flat-bottomed Bezier Anvil Cumulonimbus (Cb) — Anti-AI-Slop procedural cloud
 */
export function drawAnvilCbCloud(ctx, cx, baseY, w, h, isDark = true) {
  const topY = baseY - h;
  // Widen anvil top proportionally so tall storms keep a classic spreading textbook anvil silhouette
  const anvilHalf = Math.max(w * 0.56, Math.min(w * 0.92, h * 0.72));
  const trunkHalf = Math.max(w * 0.24, Math.min(w * 0.42, anvilHalf * 0.58));
  ctx.save();
  const g = ctx.createLinearGradient(0, topY, 0, baseY);
  if (isDark) {
    g.addColorStop(0, '#f1f5f9');
    g.addColorStop(0.28, '#cbd5e1');
    g.addColorStop(0.62, '#94a3b8');
    g.addColorStop(1, '#475569');
  } else {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, '#e2e8f0');
    g.addColorStop(0.68, '#cbd5e1');
    g.addColorStop(1, '#64748b');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - trunkHalf, baseY);
  ctx.bezierCurveTo(cx - trunkHalf * 1.18, baseY - h * 0.34, cx - trunkHalf * 1.05, topY + h * 0.32, cx - anvilHalf * 0.92, topY + h * 0.20);
  ctx.bezierCurveTo(cx - anvilHalf * 1.06, topY + h * 0.04, cx - anvilHalf * 0.45, topY - h * 0.02, cx + anvilHalf * 0.10, topY);
  ctx.bezierCurveTo(cx + anvilHalf * 0.68, topY - h * 0.01, cx + anvilHalf * 1.16, topY + h * 0.04, cx + anvilHalf * 1.04, topY + h * 0.21);
  ctx.bezierCurveTo(cx + trunkHalf * 1.15, topY + h * 0.28, cx + trunkHalf * 1.08, baseY - h * 0.38, cx + trunkHalf, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(51,65,85,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Flat-bottomed Bezier Stratus/Cumulus low cloud
 */
export function drawLowBezierCloud(ctx, cx, baseY, w, h, isDark = true) {
  const topY = baseY - h;
  ctx.save();
  const g = ctx.createLinearGradient(0, topY, 0, baseY);
  g.addColorStop(0, isDark ? '#e2e8f0' : '#f8fafc');
  g.addColorStop(1, isDark ? '#64748b' : '#94a3b8');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.44, baseY);
  ctx.bezierCurveTo(cx - w * 0.52, baseY, cx - w * 0.48, topY + h * 0.32, cx - w * 0.26, topY + h * 0.28);
  ctx.bezierCurveTo(cx - w * 0.18, topY - h * 0.05, cx + w * 0.12, topY - h * 0.04, cx + w * 0.20, topY + h * 0.22);
  ctx.bezierCurveTo(cx + w * 0.42, topY + h * 0.14, cx + w * 0.54, topY + h * 0.45, cx + w * 0.46, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Wispy high-altitude Cirrus Bezier ribbon
 */
export function drawCirrusBezier(ctx, cx, cy, w, h, isDark = true) {
  ctx.save();
  const c = isDark ? '224, 242, 254' : '100, 116, 139';
  const g = ctx.createLinearGradient(cx - w / 2, cy, cx + w / 2, cy);
  g.addColorStop(0, `rgba(${c}, 0.08)`);
  g.addColorStop(0.35, `rgba(${c}, 0.72)`);
  g.addColorStop(0.75, `rgba(${c}, 0.46)`);
  g.addColorStop(1, `rgba(${c}, 0.06)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.48, cy + h * 0.25);
  ctx.bezierCurveTo(cx - w * 0.18, cy - h * 0.45, cx + w * 0.18, cy - h * 0.55, cx + w * 0.50, cy - h * 0.12);
  ctx.bezierCurveTo(cx + w * 0.22, cy + h * 0.20, cx - w * 0.14, cy + h * 0.06, cx - w * 0.36, cy + h * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}