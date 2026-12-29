/**
 * Pure Physics & WMO Encoding Module — Mode 2: Station Model & Isobar Network
 * Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

/**
 * Encodes sea-level pressure (hPa) to WMO 3-digit PPP code (last 3 digits of tenths).
 * Examples: 1013.2 -> "132", 998.6 -> "986", 1000.0 -> "000", 1049.9 -> "499", 950.0 -> "500".
 */
export function encodePressurePPP(rawHpa) {
  const hpa = clamp(Number(rawHpa ?? 1013.2), 950.0, 1049.9);
  const tenths = Math.round(hpa * 10);
  const mod = ((tenths % 1000) + 1000) % 1000;
  return String(mod).padStart(3, '0');
}

/**
 * Decodes WMO 3-digit PPP code back to sea-level pressure (hPa):
 * - Leading digit 0..4 -> prefix "10" (1000.0..1049.9 hPa)
 * - Leading digit 5..9 -> prefix "9"  (950.0..999.9 hPa)
 */
export function decodePressurePPP(rawCode) {
  const clean = String(rawCode ?? '132').replace(/\D/g, '').padStart(3, '0').slice(-3);
  const first = Number(clean[0]);
  const num = Number(clean);
  if (first >= 5) {
    return round1((9000 + num) / 10);
  }
  return round1((10000 + num) / 10);
}

/**
 * Decomposes wind speed (knots) into standard WMO wind barbs:
 * - 0 kt -> calm (double concentric circle)
 * - rounded to nearest 5 kt
 * - pennants (solid triangle) = 50 kt
 * - longBarbs = 10 kt
 * - shortBarbs = 5 kt
 * - singleShortOffset = true ONLY when roundedKt === 5 (inset slightly from staff tip)
 */
export function decomposeWindBarbs(rawKt) {
  const kt = clamp(Number(rawKt ?? 0), 0, 150);
  const roundedKt = Math.round(kt / 5) * 5;
  const kmh = round1(kt * 1.852);
  const ms = round1(kt * 0.514444);

  if (roundedKt === 0) {
    return { calm: true, kt: round1(kt), roundedKt: 0, pennants: 0, longBarbs: 0, shortBarbs: 0, singleShortOffset: false, kmh, ms };
  }
  let rem = roundedKt;
  const pennants = Math.floor(rem / 50);
  rem -= pennants * 50;
  const longBarbs = Math.floor(rem / 10);
  rem -= longBarbs * 10;
  const shortBarbs = rem >= 5 ? 1 : 0;

  return {
    calm: false,
    kt: round1(kt),
    roundedKt,
    pennants,
    longBarbs,
    shortBarbs,
    singleShortOffset: roundedKt === 5,
    kmh,
    ms
  };
}

export function windDirToCompassTh(deg) {
  const d = ((Number(deg ?? 0) % 360) + 360) % 360;
  const dirs = [
    ['N', 'เหนือ'], ['NE', 'ตะวันออกเฉียงเหนือ'], ['E', 'ตะวันออก'], ['SE', 'ตะวันออกเฉียงใต้'],
    ['S', 'ใต้'], ['SW', 'ตะวันตกเฉียงใต้'], ['W', 'ตะวันตก'], ['NW', 'ตะวันตกเฉียงเหนือ']
  ];
  const idx = Math.round(d / 45) % 8;
  return { code: dirs[idx][0], nameTh: dirs[idx][1], labelTh: `พัดมาจากทิศ${dirs[idx][1]} (${Math.round(d)}°)` };
}

export const WEATHER_SYMBOLS = [
  { id: 'clear', labelTh: 'ท้องฟ้าปลอดโปร่ง' },
  { id: 'haze', labelTh: 'ฟ้าหลัว' },
  { id: 'fog', labelTh: 'หมอก' },
  { id: 'drizzle', labelTh: 'ฝนปรอย' },
  { id: 'rain', labelTh: 'ฝนปานกลาง' },
  { id: 'thunderstorm', labelTh: 'พายุฝนฟ้าคะนอง' }
];

export const TENDENCY_CODES = [
  { id: 'rising', code: '+1.4', labelTh: 'สูงขึ้น (+)' },
  { id: 'steady', code: '0.0', labelTh: 'คงที่ (0)' },
  { id: 'falling', code: '-1.8', labelTh: 'ลดลง (−)' }
];

export function computeStationModel(raw = {}) {
  const oktas = clamp(Math.round(Number(raw.oktas ?? 4)), 0, 9);
  const windDirDeg = ((Number(raw.windDirDeg ?? 45) % 360) + 360) % 360;
  const windKt = clamp(Number(raw.windKt ?? 15), 0, 120);
  const pressureHpa = round1(clamp(Number(raw.pressureHpa ?? 1013.2), 950.0, 1049.9));
  const pressureTendency = raw.pressureTendency || 'steady';
  const tempC = round1(clamp(Number(raw.tempC ?? 30), -10, 46));
  const dewPointC = round1(clamp(Number(raw.dewPointC ?? 24), -15, tempC));
  const weatherCode = WEATHER_SYMBOLS.some((w) => w.id === raw.weatherCode) ? raw.weatherCode : 'clear';

  // Approximate relative humidity via Magnus formula
  const esT = Math.exp((17.625 * tempC) / (243.04 + tempC));
  const esTd = Math.exp((17.625 * dewPointC) / (243.04 + dewPointC));
  const rhPct = clamp(Math.round((esTd / esT) * 100), 1, 100);

  const pppCode = encodePressurePPP(pressureHpa);
  const decodedHpa = decodePressurePPP(pppCode);
  const wind = decomposeWindBarbs(windKt);
  const compass = windDirToCompassTh(windDirDeg);
  const spread = round1(tempC - dewPointC);
  const fogRainRiskTh = spread <= 2
    ? 'เสี่ยงสูง (อากาศใกล้จุดอิ่มตัว)'
    : (spread <= 5 ? 'ปานกลาง (ชื้นสูง)' : 'ต่ำ (อากาศค่อนข้างแห้ง)');

  const oktasDescTh = oktas === 9
    ? 'ท้องฟ้ามืดมัว/บดบัง'
    : (oktas === 0 ? 'ท้องฟ้าแจ่มใส (0/8)' : (oktas === 8 ? 'เมฆเต็มท้องฟ้า (8/8)' : `เมฆ ${oktas}/8 ส่วน`));

  return {
    oktas,
    oktasDescTh,
    windDirDeg,
    wind,
    compass,
    pressureHpa,
    pppCode,
    decodedHpa,
    pressureTendency,
    tempC,
    dewPointC,
    dewSpreadC: spread,
    rhPct,
    fogRainRiskTh,
    weatherCode
  };
}

export const STATION_NETWORK_PRESETS = {
  'winter-high': {
    id: 'winter-high',
    titleTh: 'ลิ่มความกดอากาศสูง H แผ่ปกคลุมไทยตอนบน',
    centers: [
      { type: 'H', x: 0.72, y: 0.14, p: 1026, rx: 0.48, ry: 0.42 },
      { type: 'L', x: 0.25, y: 0.84, p: 1006, rx: 0.42, ry: 0.36 }
    ]
  },
  'monsoon-low': {
    id: 'monsoon-low',
    titleTh: 'หย่อมความกดอากาศต่ำ L ปกคลุมอ่าวไทยตอนบน',
    centers: [
      { type: 'L', x: 0.48, y: 0.56, p: 998, rx: 0.32, ry: 0.30 },
      { type: 'H', x: 0.82, y: 0.18, p: 1018, rx: 0.44, ry: 0.38 }
    ]
  }
};

export function evaluatePressureField(xNorm, yNorm, presetId = 'winter-high') {
  const preset = STATION_NETWORK_PRESETS[presetId] || STATION_NETWORK_PRESETS['winter-high'];
  let p = 1012;
  for (const c of preset.centers) {
    const dx = (xNorm - c.x) / c.rx;
    const dy = (yNorm - c.y) / c.ry;
    const g = Math.exp(-(dx * dx + dy * dy));
    p += (c.p - 1012) * g;
  }
  return round1(p);
}

const BASE_STATIONS = [
  { id: 'CMI', name: 'เชียงใหม่', x: 0.27, y: 0.24 },
  { id: 'CRI', name: 'เชียงราย', x: 0.35, y: 0.14 },
  { id: 'KKN', name: 'ขอนแก่น', x: 0.56, y: 0.31 },
  { id: 'UBN', name: 'อุบลฯ', x: 0.72, y: 0.41 },
  { id: 'BKK', name: 'กรุงเทพฯ', x: 0.44, y: 0.55 },
  { id: 'TRD', name: 'ตราด', x: 0.57, y: 0.63 },
  { id: 'PKT', name: 'ภูเก็ต', x: 0.29, y: 0.82 },
  { id: 'NST', name: 'นครศรีฯ', x: 0.42, y: 0.84 },
  { id: 'VTE', name: 'เวียงจันทน์', x: 0.55, y: 0.21 },
  { id: 'HGN', name: 'ฮานอย', x: 0.77, y: 0.20 }
];

export function computeStationAtNorm(xNorm, yNorm, presetId = 'winter-high') {
  const eps = 0.03;
  const p = evaluatePressureField(xNorm, yNorm, presetId);
  const dpdx = (evaluatePressureField(xNorm + eps, yNorm, presetId) - evaluatePressureField(xNorm - eps, yNorm, presetId)) / (2 * eps);
  const dpdy = (evaluatePressureField(xNorm, yNorm + eps, presetId) - evaluatePressureField(xNorm, yNorm - eps, presetId)) / (2 * eps);
  // Surface wind in NH blows ~30–35° inward across isobars toward L (~55° right of PGF vector)
  const pgfX = -dpdx;
  const pgfY = -dpdy;
  const mag = Math.hypot(pgfX, pgfY) || 1;
  const defl = (55 * Math.PI) / 180;
  const wx = (pgfX * Math.cos(defl) - pgfY * Math.sin(defl)) / mag;
  const wy = (pgfX * Math.sin(defl) + pgfY * Math.cos(defl)) / mag;
  // Wind dir is direction FROM which wind blows
  const fromDeg = ((Math.atan2(-wx, wy) * 180) / Math.PI + 360) % 360;
  const windKt = clamp(Math.round(mag * 0.62), 5, 30);
  const tempC = presetId === 'winter-high' ? Math.round(18 + yNorm * 13) : Math.round(27 + (1 - yNorm) * 5);
  return {
    pressureHpa: p,
    pppCode: encodePressurePPP(p),
    windDirDeg: Math.round(fromDeg),
    windKt,
    tempC,
    oktas: p < 1006 ? 7 : (p > 1018 ? 2 : 5)
  };
}

export function getStationNetwork(presetId = 'winter-high') {
  return BASE_STATIONS.map((s) => ({
    ...s,
    ...computeStationAtNorm(s.x, s.y, presetId)
  }));
}
