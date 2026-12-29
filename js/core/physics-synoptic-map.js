/**
 * Pure Physics Module — Mode 4: Thai Synoptic Surface Weather Map & Tropical Cyclone Scale (เกณฑ์กรมอุตุฯ)
 * IPST ว30162 บทที่ 10 • Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

import { encodePressurePPP } from './physics-station-model.js??v=28';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

export const SYNOPTIC_SEASONS = {
  'winter-high': {
    id: 'winter-high',
    nameTh: 'ฤดูหนาว (H กำลังแรงจากจีน)',
    shortTh: 'ฤดูหนาว (H)',
    summaryTh: 'ความกดอากาศสูง (H) จากจีนแผ่ลิ่มลงมา เส้นไอโซบาร์ชิด ลมตะวันออกเฉียงเหนือแรง อากาศเย็นและแห้งทางไทยตอนบน',
    centers: [
      { type: 'H', x: 0.62, y: 0.16, p: 1028, rx: 0.44, ry: 0.36 },
      { type: 'L', x: 0.34, y: 0.88, p: 1006, rx: 0.40, ry: 0.32 }
    ],
    itcz: null,
    front: { type: 'cold', side: 1, pts: [[0.32, 0.34], [0.46, 0.39], [0.64, 0.36], [0.80, 0.30]] },
    windBiasDeg: 45,
    tempBase: 17,
    tempLatGrad: 13
  },
  'summer-storm': {
    id: 'summer-storm',
    nameTh: 'พายุฤดูร้อน (มี.ค.–เม.ย.)',
    shortTh: 'พายุฤดูร้อน',
    summaryTh: 'มวลอากาศเย็น (H) ระลอกท้ายแผ่ลงมาปะทะอากาศร้อนชื้น (L / mT) เหนือไทยตอนบน ก่อพายุฝนฟ้าคะนอง ลมกระโชก และลูกเห็บ',
    centers: [
      { type: 'H', x: 0.72, y: 0.18, p: 1020, rx: 0.36, ry: 0.32 },
      { type: 'L', x: 0.42, y: 0.50, p: 1003, rx: 0.28, ry: 0.25 }
    ],
    itcz: null,
    front: { type: 'cold', side: 1, pts: [[0.34, 0.38], [0.48, 0.44], [0.64, 0.46], [0.78, 0.42]] },
    windBiasDeg: 135,
    tempBase: 32,
    tempLatGrad: 3
  },
  'monsoon-trough': {
    id: 'monsoon-trough',
    nameTh: 'ฤดูฝน (ร่องมรสุม ITCZ)',
    shortTh: 'ร่องมรสุม (ITCZ)',
    summaryTh: 'ร่องความกดอากาศต่ำ (ITCZ) พาดผ่านไทยตอนบนคู่กับมรสุมตะวันตกเฉียงใต้ พัดไอน้ำจากทะเลอันดามันก่อฝนตกชุก',
    centers: [
      { type: 'L', x: 0.24, y: 0.44, p: 1001, rx: 0.32, ry: 0.22 },
      { type: 'L', x: 0.68, y: 0.48, p: 1002, rx: 0.34, ry: 0.22 },
      { type: 'H', x: 0.28, y: 0.90, p: 1018, rx: 0.48, ry: 0.30 }
    ],
    itcz: [[0.14, 0.45], [0.34, 0.49], [0.54, 0.48], [0.74, 0.49], [0.90, 0.46]],
    front: null,
    windBiasDeg: 225,
    tempBase: 28,
    tempLatGrad: 2
  },
  'late-rain-south': {
    id: 'late-rain-south',
    nameTh: 'ปลายฝน–ต้นหนาว (ร่องพาดภาคใต้)',
    shortTh: 'ฝนภาคใต้ (ปลายปี)',
    summaryTh: 'ร่องมรสุมเลื่อนลงพาดภาคใต้ตอนล่างคู่กับลมตะวันออกเฉียงเหนือจากอ่าวไทย ทำให้ภาคใต้ฝั่งตะวันออกมีฝนตกหนักต่อเนื่อง',
    centers: [
      { type: 'H', x: 0.66, y: 0.16, p: 1022, rx: 0.40, ry: 0.34 },
      { type: 'L', x: 0.46, y: 0.80, p: 1002, rx: 0.34, ry: 0.22 }
    ],
    itcz: [[0.18, 0.78], [0.38, 0.81], [0.56, 0.80], [0.78, 0.77]],
    front: null,
    windBiasDeg: 55,
    tempBase: 22,
    tempLatGrad: 7
  },
  // Backward-compatible alias for existing v1 callers
  'typhoon-approach': {
    id: 'typhoon-approach',
    nameTh: 'พายุหมุนเขตร้อนเคลื่อนเข้าทะเลจีนใต้',
    shortTh: 'พายุหมุนเขตร้อน',
    summaryTh: 'วงไอโซบาร์กลมแน่นรอบศูนย์กลางหย่อม L ลึก ความเร็วลมใกล้ศูนย์กลางเพิ่มตามระดับ D → TS → TY',
    centers: [
      { type: 'L', x: 0.68, y: 0.50, p: 984, rx: 0.18, ry: 0.18 },
      { type: 'H', x: 0.32, y: 0.16, p: 1018, rx: 0.40, ry: 0.34 }
    ],
    itcz: null,
    front: null,
    windBiasDeg: 40,
    tempBase: 26,
    tempLatGrad: 3
  }
};

const SYNOPTIC_STATIONS = [
  { id: 'CMI', nameTh: 'เชียงใหม่', x: 0.34, y: 0.44 },
  { id: 'KKN', nameTh: 'ขอนแก่น', x: 0.47, y: 0.49 },
  { id: 'UBN', nameTh: 'อุบลฯ', x: 0.54, y: 0.54 },
  { id: 'BKK', nameTh: 'กรุงเทพฯ', x: 0.42, y: 0.62 },
  { id: 'PKT', nameTh: 'ภูเก็ต', x: 0.36, y: 0.79 },
  { id: 'SKA', nameTh: 'สงขลา', x: 0.42, y: 0.84 }
];

export function evaluateSynopticPressureField(xNorm, yNorm, seasonId = 'winter-high') {
  const season = SYNOPTIC_SEASONS[seasonId] || SYNOPTIC_SEASONS['winter-high'];
  let p = 1012;
  for (const c of season.centers) {
    const dx = (xNorm - c.x) / c.rx;
    const dy = (yNorm - c.y) / c.ry;
    p += (c.p - 1012) * Math.exp(-(dx * dx + dy * dy));
  }
  return round1(p);
}

export function computeSynopticStationAtNorm(xNorm, yNorm, seasonId = 'winter-high', meta = {}) {
  const season = SYNOPTIC_SEASONS[seasonId] || SYNOPTIC_SEASONS['winter-high'];
  const eps = 0.03;
  const x = clamp(Number(xNorm ?? 0.5), 0, 1);
  const y = clamp(Number(yNorm ?? 0.5), 0, 1);
  const p = evaluateSynopticPressureField(x, y, season.id);
  const dpdx = (evaluateSynopticPressureField(x + eps, y, season.id) - evaluateSynopticPressureField(x - eps, y, season.id)) / (2 * eps);
  const dpdy = (evaluateSynopticPressureField(x, y + eps, season.id) - evaluateSynopticPressureField(x, y - eps, season.id)) / (2 * eps);
  const pgfX = -dpdx;
  const pgfY = -dpdy;
  const mag = Math.hypot(pgfX, pgfY) || 1;
  const defl = (55 * Math.PI) / 180;
  const wx = (pgfX * Math.cos(defl) - pgfY * Math.sin(defl)) / mag;
  const wy = (pgfX * Math.sin(defl) + pgfY * Math.cos(defl)) / mag;
  const windDirDeg = Math.round(((Math.atan2(-wx, wy) * 180) / Math.PI + 360) % 360);
  const windKt = clamp(Math.round(mag * 0.62), 5, season.id === 'typhoon-approach' ? 65 : 30);
  const tempC = Math.round(season.tempBase + (y - 0.42) * season.tempLatGrad * 2.2);
  let oktas = p < 1007 ? 7 : (p > 1017 ? 2 : 5);
  let weatherCode = p < 1006 ? 'rain' : 'clear';
  if (season.id === 'summer-storm' && y < 0.56) {
    oktas = 8;
    weatherCode = 'thunderstorm';
  } else if (season.id === 'late-rain-south' && y > 0.72) {
    oktas = 8;
    weatherCode = 'rain';
  } else if (season.id === 'winter-high' && y < 0.56) {
    oktas = 1;
    weatherCode = 'clear';
  }
  return {
    ...meta,
    x,
    y,
    pressureHpa: p,
    pppCode: encodePressurePPP(p),
    windDirDeg,
    windKt,
    tempC,
    oktas,
    weatherCode
  };
}

export function getSynopticMapFeatures(seasonId = 'winter-high') {
  const season = SYNOPTIC_SEASONS[seasonId] || SYNOPTIC_SEASONS['winter-high'];
  const stations = SYNOPTIC_STATIONS.map((s) => computeSynopticStationAtNorm(s.x, s.y, season.id, s));

  return {
    season,
    centers: season.centers,
    itcz: season.itcz,
    front: season.front,
    stations
  };
}

/**
 * Thai Meteorological Department (เกณฑ์กรมอุตุฯ) Tropical Cyclone classification by sustained wind speed (knots):
 * - < 34 kt (< 63 km/h) -> D (Depression)
 * - 34–63 kt (63–117 km/h) -> TS (Tropical Storm)
 * - >= 64 kt (>= 118 km/h) -> TY (Typhoon)
 */
export function classifyTropicalCyclone(rawKt) {
  const maxWindKt = clamp(Number(rawKt ?? 25), 10, 140);
  const kmh = Math.round(maxWindKt * 1.852);
  const ms = Math.round(maxWindKt * 0.514444 * 10) / 10;

  let code = 'D';
  let nameTh = 'พายุดีเปรสชัน';
  let color = '#059669';
  if (maxWindKt >= 64) {
    code = 'TY';
    nameTh = 'พายุไต้ฝุ่น';
    color = '#dc2626';
  } else if (maxWindKt >= 34) {
    code = 'TS';
    nameTh = 'พายุโซนร้อน';
    color = '#d97706';
  }

  // Empirical wind-pressure relationship (approximate Atkinson-Holliday style curve)
  const centralPressureHpa = Math.round(clamp(1010 - Math.pow(maxWindKt / 6.3, 1.56), 885, 1008));

  return {
    maxWindKt: Math.round(maxWindKt),
    kmh,
    ms,
    code,
    nameTh,
    color,
    centralPressureHpa
  };
}

/**
 * Models tropical cyclone intensity evolution using:
 * - Sea Surface Temperature (SST) threshold >= 26.5°C (latent heat supply)
 * - Overland decay (surface friction & cutoff from ocean moisture)
 */
export function computeCycloneTrackState({ sstC = 29.0, baseWindKt = 60, landfallPct = 0 } = {}) {
  const sst = clamp(Number(sstC ?? 29.0), 22.0, 32.0);
  const base = clamp(Number(baseWindKt ?? 60), 15, 115);
  const land = clamp(Number(landfallPct ?? 0), 0, 100);

  // SST energy factor: sharply reduced below 26.5°C threshold
  const sstFactor = sst >= 26.5
    ? 1 + (sst - 26.5) * 0.085
    : Math.max(0.42, 1 - (26.5 - sst) * 0.14);

  // Overland weakening factor: starts decaying rapidly after crossing coastline (> 20%)
  const overLandNorm = clamp((land - 18) / 82, 0, 1);
  const landFactor = 1 - overLandNorm * 0.62;

  const effectiveWindKt = clamp(Math.round(base * sstFactor * landFactor), 15, 130);
  const info = classifyTropicalCyclone(effectiveWindKt);
  const energySupplyPct = Math.round(clamp(((sst - 23.0) / 8.5) * 100 * (1 - overLandNorm * 0.85), 5, 100));
  const eyeVisible = info.maxWindKt >= 55 && overLandNorm < 0.45;
  const rainBandIntensity = round1(clamp(info.maxWindKt / 95, 0.22, 1.0));

  let statusTh = 'กำลังก่อตัวหรือเคลื่อนตัวในทะเลอุ่น';
  if (land >= 55) {
    statusTh = 'ขึ้นฝั่งแล้ว: ขาดไอน้ำทะเลและเสียดทานสูง → อ่อนกำลังลง';
  } else if (land >= 20) {
    statusTh = 'กำลังเคลื่อนขึ้นชายฝั่ง: เริ่มอ่อนกำลังลง';
  } else if (sst < 26.5) {
    statusTh = 'อุณหภูมิน้ำทะเล < 26.5°C: พลังงานไม่พอ → อ่อนกำลัง';
  } else if (info.code === 'TY') {
    statusTh = 'น้ำทะเลอุ่น ≥ 26.5°C: ทวีกำลังเป็นพายุไต้ฝุ่นมีตาพายุชัดเจน';
  } else if (info.code === 'TS') {
    statusTh = 'น้ำทะเลอุ่น ≥ 26.5°C: ทวีกำลังเป็นพายุโซนร้อน';
  }

  return {
    ...info,
    sstC: round1(sst),
    baseWindKt: Math.round(base),
    landfallPct: Math.round(land),
    sstSufficient: sst >= 26.5,
    onLand: land >= 20,
    energySupplyPct,
    eyeVisible,
    rainBandIntensity,
    statusTh
  };
}

export function computeCycloneCurve() {
  const out = [];
  for (let kt = 15; kt <= 125; kt += 5) {
    out.push(classifyTropicalCyclone(kt));
  }
  return out;
}