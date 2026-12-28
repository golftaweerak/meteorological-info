/**
 * Pure Physics Module — Mode 1: Weather Radar (dBZ / Doppler) & Satellite Channels (VIS / IR / WV)
 * Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

/**
 * Marshall-Palmer Z-R relation: Z = 200 * R^1.6, where Z = 10^(dBZ / 10).
 */
export function dbzToRainRate(rawDbz) {
  const dbz = clamp(Number(rawDbz ?? 0), 0, 75);
  let rainRateMmHr = 0;
  if (dbz >= 10) {
    const Z = Math.pow(10, dbz / 10);
    rainRateMmHr = Math.pow(Z / 200, 1 / 1.6);
  }
  let severityKey = 'none';
  let severityTh = 'ไร้ฝน / เมฆบาง';
  let color = '#64748b';
  if (dbz >= 55) {
    severityKey = 'hail';
    severityTh = 'ฝนหนักมาก / เสี่ยงลูกเห็บ';
    color = '#a855f7';
  } else if (dbz >= 45) {
    severityKey = 'heavy';
    severityTh = 'ฝนหนัก / พายุฝนฟ้าคะนอง';
    color = '#dc2626';
  } else if (dbz >= 30) {
    severityKey = 'moderate';
    severityTh = 'ฝนปานกลาง';
    color = '#d97706';
  } else if (dbz >= 15) {
    severityKey = 'light';
    severityTh = 'ฝนปรอย–เล็กน้อย';
    color = '#059669';
  }

  return {
    dbz: round1(dbz),
    rainRateMmHr: round1(rainRateMmHr),
    severityKey,
    severityTh,
    color
  };
}

/**
 * Normalized radar storm cells on [-1, 1]^2 (center = station radar).
 * Optional opts: { radarTimeSec, stormSpeedMs, stormDirDeg } to advect cells smoothly along stormDirDeg.
 */
export function getRadarStormCells(stormIntensityDbz = 52, opts = {}) {
  const peak = clamp(Number(stormIntensityDbz ?? 52), 15, 68);
  const base = [
    { id: 'main-cb', cx: -0.22, cy: -0.18, rOuter: 0.42, peakDbz: peak },
    { id: 'east-mod', cx: 0.36, cy: 0.14, rOuter: 0.30, peakDbz: Math.max(18, peak * 0.72) },
    { id: 'south-light', cx: -0.06, cy: 0.46, rOuter: 0.28, peakDbz: Math.max(15, peak * 0.50) }
  ];
  const radarTimeSec = Number(opts?.radarTimeSec || 0);
  if (!radarTimeSec) return base;

  const stormSpeedMs = clamp(Number(opts?.stormSpeedMs ?? 12), 0, 35);
  const stormDirDeg = ((Number(opts?.stormDirDeg ?? 45) % 360) + 360) % 360;
  const windRad = ((stormDirDeg - 90) * Math.PI) / 180;
  const speedNorm = stormSpeedMs * 0.0085;
  const dx = Math.cos(windRad) * speedNorm * radarTimeSec;
  const dy = Math.sin(windRad) * speedNorm * radarTimeSec;
  const wrap = (v) => ((((v + 1.25) % 2.5) + 2.5) % 2.5) - 1.25;
  return base.map((c) => ({
    ...c,
    cx: wrap(c.cx + dx),
    cy: wrap(c.cy + dy)
  }));
}

export function computeRadarProbe(raw = {}) {
  const probeX = clamp(Number(raw.probeX ?? -0.22), -0.95, 0.95);
  const probeY = clamp(Number(raw.probeY ?? -0.18), -0.95, 0.95);
  const stormIntensityDbz = clamp(Number(raw.stormIntensityDbz ?? 52), 15, 68);
  const stormDirDeg = ((Number(raw.stormDirDeg ?? 45) % 360) + 360) % 360;
  const stormSpeedMs = clamp(Number(raw.stormSpeedMs ?? 12), 0, 35);
  const dopplerMode = Boolean(raw.dopplerMode);
  const radarTimeSec = Number(raw.radarTimeSec || 0);

  const cells = getRadarStormCells(stormIntensityDbz, { radarTimeSec, stormSpeedMs, stormDirDeg });
  let dbz = 4;
  for (const c of cells) {
    const dist = Math.hypot(probeX - c.cx, probeY - c.cy);
    if (dist < c.rOuter) {
      const f = 1 - dist / c.rOuter;
      const cellDbz = c.peakDbz * Math.pow(f, 0.55);
      if (cellDbz > dbz) dbz = cellDbz;
    }
  }
  const info = dbzToRainRate(dbz);

  // Doppler radial velocity: positive = moving away from radar (warm red/amber), negative = toward radar (cool green/cyan)
  const radToProbe = Math.atan2(probeY, probeX);
  const windRad = ((stormDirDeg - 90) * Math.PI) / 180;
  const radialDot = Math.cos(windRad - radToProbe);
  const distNorm = Math.hypot(probeX, probeY);
  const dopplerMs = distNorm < 0.04 || dbz < 12 ? 0 : round1(stormSpeedMs * radialDot);
  const dopplerDirTh = Math.abs(dopplerMs) < 0.8
    ? 'ตั้งฉากกับแนวเรดาร์ (~0)'
    : (dopplerMs < 0 ? 'เคลื่อนเข้าหาสถานีเรดาร์' : 'เคลื่อนออกจากสถานีเรดาร์');

  return {
    probeX,
    probeY,
    distanceKm: Math.round(distNorm * 240),
    ...info,
    dopplerMode,
    dopplerMs,
    dopplerDirTh
  };
}

export const SATELLITE_OBJECTS = [
  { id: 'cb', labelTh: 'คิวมูโลนิมบัส (Cb)', shortTh: 'Cb หนา/สูง', altKm: 13.0, topTempC: -62, opticalDepth: 0.98, upperMoisture: 0.95 },
  { id: 'stratus', labelTh: 'สตราตัส/หมอกต่ำ', shortTh: 'St/หมอกต่ำ', altKm: 1.2, topTempC: 18, opticalDepth: 0.86, upperMoisture: 0.25 },
  { id: 'cirrus', labelTh: 'เซอร์รัส (Ci บาง)', shortTh: 'Ci บาง/สูง', altKm: 10.5, topTempC: -45, opticalDepth: 0.28, upperMoisture: 0.68 },
  { id: 'surface', labelTh: 'พื้นดิน/ทะเลปลอดเมฆ', shortTh: 'พื้นผิวโล่ง', altKm: 0.0, topTempC: 30, opticalDepth: 0.0, upperMoisture: 0.20 }
];

/**
 * Computes satellite grayscale brightness (0 = black, 100 = bright white) across VIS, IR, WV channels.
 */
export function computeSatelliteChannel(raw = {}) {
  const channel = ['vis', 'ir', 'wv'].includes(raw.channel) ? raw.channel : 'ir';
  const isDaytime = raw.isDaytime !== false;
  const upperMoisturePct = clamp(Number(raw.upperMoisturePct ?? 45), 0, 100);
  const moistBoost = (upperMoisturePct - 45) * 0.48;

  const objects = SATELLITE_OBJECTS.map((obj) => {
    let brightness = 0;
    let noteTh = '';
    if (channel === 'vis') {
      if (!isDaytime) {
        brightness = 0;
        noteTh = 'มืดสนิท (ไม่มีแสงอาทิตย์)';
      } else if (obj.id === 'cb') {
        brightness = 94; noteTh = 'ขาวสว่างจัด (เมฆหนาสะท้อนสูง)';
      } else if (obj.id === 'stratus') {
        brightness = 78; noteTh = 'ขาวสว่าง (เมฆ/หมอกทึบ)';
      } else if (obj.id === 'cirrus') {
        brightness = 28; noteTh = 'เทาจาง (ผลึกน้ำแข็งบาง)';
      } else {
        brightness = 12; noteTh = 'คล้ำ (อัลบีโดพื้นผิวต่ำ)';
      }
    } else if (channel === 'ir') {
      // Brightness inversely proportional to cloud-top temperature (-65°C -> ~96, +32°C -> ~8)
      brightness = clamp(((34 - obj.topTempC) / 100) * 96, 8, 96);
      if (obj.id === 'cb') noteTh = 'ขาวสว่างจัด (ยอดสูงเย็นจัด)';
      else if (obj.id === 'cirrus') noteTh = 'เทาอ่อน–ขาว (ยอดสูงเย็น)';
      else if (obj.id === 'stratus') noteTh = 'เทาเข้ม (ยอดต่ำอุ่น)';
      else noteTh = 'ดำ/เทาเข้มมาก (พื้นร้อน)';
    } else {
      // WV (6.7 μm): senses upper/mid tropospheric water vapor (day & night)
      if (obj.id === 'cb') brightness = 94;
      else if (obj.id === 'cirrus') brightness = clamp(62 + moistBoost * 0.45, 38, 86);
      else if (obj.id === 'stratus') brightness = clamp(24 + moistBoost * 0.85, 8, 76);
      else brightness = clamp(18 + moistBoost * 0.90, 5, 78);
      noteTh = brightness >= 60 ? 'ชื้นมาก (สว่าง)' : (brightness >= 32 ? 'ชื้นปานกลาง' : 'อากาศแห้งชั้นบน (มืด)');
    }
    return {
      ...obj,
      brightness: Math.round(brightness),
      noteTh
    };
  });

  const channelMeta = {
    vis: {
      nameTh: 'แสงที่มองเห็น (VIS)',
      summaryTh: isDaytime
        ? 'อาศัยการสะท้อนแสงอาทิตย์ เมฆหนา (Cb, St) สว่างขาวชัดทั้งคู่'
        : 'เวลากลางคืนไม่มีแสงอาทิตย์ ภาพ VIS มืดสนิท ต้องสลับไปใช้ IR หรือ WV'
    },
    ir: {
      nameTh: 'อินฟราเรด (IR)',
      summaryTh: 'วัดอุณหภูมิยอดเมฆ ใช้ได้ทั้งกลางวัน–กลางคืน ยอดเมฆสูงเย็นจัด (Cb) จะขาวสว่าง'
    },
    wv: {
      nameTh: 'ไอน้ำ (WV 6.7 μm)',
      summaryTh: 'ตรวจวัดความชื้นโทรโพสเฟียร์ชั้นกลาง–บน (แม้ยังไม่ก่อตัวเป็นเมฆหนา)'
    }
  }[channel];

  return {
    channel,
    isDaytime,
    upperMoisturePct: Math.round(upperMoisturePct),
    ...channelMeta,
    objects
  };
}
