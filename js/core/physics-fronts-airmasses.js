/**
 * Pure Physics Module — Mode 3: Air Masses (5 Types) & Weather Fronts (4 Types)
 * IPST ว30162 บทที่ 10 • Zero DOM / Canvas imports. Safe for Node.js unit tests.
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

/**
 * 5 Primary Air Masses (WMO / IPST Ch. 10) with normalized regional map coords
 * inside Eurasia–SE Asia–Indo-Pacific box ([0..1] x [0..1]).
 * Thailand sits roughly around (0.48, 0.67).
 */
export const AIR_MASSES = [
  {
    id: 'cA', code: 'cA',
    nameTh: 'อาร์กติกภาคพื้นทวีป',
    originTh: 'แถบขั้วโลกเหนือ',
    tempTh: 'หนาวจัดมาก', moistureTh: 'แห้งมาก', stabilityTh: 'เสถียรสูง',
    tempBaseC: -28, rhBasePct: 28,
    color: '#38bdf8',
    thaiRelevance: 'low',
    thaiNoteTh: 'ไม่แผ่ถึงประเทศไทยโดยตรง อ่อนกำลังและปรับตัวก่อนถึงละติจูดต่ำ',
    mapX: 0.44, mapY: 0.11, rx: 0.24, ry: 0.08,
    waypoints: [[0.44, 0.11], [0.49, 0.25], [0.51, 0.40]]
  },
  {
    id: 'cP', code: 'cP',
    nameTh: 'ขั้วโลกภาคพื้นทวีป',
    originTh: 'ไซบีเรีย / จีนตอนใน',
    tempTh: 'หนาวเย็น', moistureTh: 'แห้ง', stabilityTh: 'เสถียร',
    tempBaseC: -4, rhBasePct: 38,
    color: '#2563eb',
    thaiRelevance: 'high',
    thaiNoteTh: 'แผ่ลงมาช่วงฤดูหนาว (ต.ค.–ก.พ.) นำอากาศหนาวเย็นและแห้งสู่ไทยตอนบน',
    mapX: 0.56, mapY: 0.26, rx: 0.19, ry: 0.11,
    waypoints: [[0.56, 0.26], [0.55, 0.42], [0.52, 0.55], [0.49, 0.64]]
  },
  {
    id: 'mP', code: 'mP',
    nameTh: 'ขั้วโลกมหาสมุทร',
    originTh: 'มหาสมุทรแปซิฟิกเหนือ',
    tempTh: 'เย็น', moistureTh: 'ชื้น', stabilityTh: 'เสถียรปานกลาง',
    tempBaseC: 7, rhBasePct: 78,
    color: '#0d9488',
    thaiRelevance: 'low',
    thaiNoteTh: 'พบแถบญี่ปุ่นและมหาสมุทรละติจูดสูง ไม่พัดเข้าประเทศไทยโดยตรง',
    mapX: 0.85, mapY: 0.30, rx: 0.13, ry: 0.13,
    waypoints: [[0.85, 0.30], [0.76, 0.39], [0.71, 0.48]]
  },
  {
    id: 'mT', code: 'mT',
    nameTh: 'เขตร้อนมหาสมุทร',
    originTh: 'มหาสมุทรอินเดีย / ทะเลจีนใต้',
    tempTh: 'อุ่น–ร้อน', moistureTh: 'ชื้นมาก', stabilityTh: 'ไม่เสถียร',
    tempBaseC: 29, rhBasePct: 86,
    color: '#ea580c',
    thaiRelevance: 'high',
    thaiNoteTh: 'แหล่งไอน้ำหลักของฤดูฝนและพายุฝนฟ้าคะนองในประเทศไทย',
    mapX: 0.34, mapY: 0.84, rx: 0.20, ry: 0.11,
    waypoints: [[0.34, 0.84], [0.40, 0.77], [0.46, 0.70], [0.50, 0.64]]
  },
  {
    id: 'cT', code: 'cT',
    nameTh: 'เขตร้อนภาคพื้นทวีป',
    originTh: 'ทะเลทรายตะวันตก / อินเดียตะวันตกเฉียงเหนือ',
    tempTh: 'ร้อนจัด', moistureTh: 'แห้งมาก', stabilityTh: 'ไม่เสถียรใกล้ผิวพื้น',
    tempBaseC: 38, rhBasePct: 20,
    color: '#d97706',
    thaiRelevance: 'low',
    thaiNoteTh: 'อากาศร้อนแห้งแล้งแถบทะเลทรายและแผ่นดินตอนในละติจูดต่ำ',
    mapX: 0.14, mapY: 0.50, rx: 0.12, ry: 0.14,
    waypoints: [[0.14, 0.50], [0.24, 0.55], [0.33, 0.58]]
  }
];

export const TERRAIN_PATHS = {
  land: {
    id: 'land',
    labelTh: 'ผ่านแผ่นดิน (จีน/แผ่นดินใหญ่)',
    stabilityShiftTh: 'ลดลงเล็กน้อยตามละติจูด',
    weatherNoteTh: 'อุณหภูมิค่อยๆ อุ่นขึ้นเมื่อลงสู่ละติจูดต่ำ แต่ยังค่อนข้างแห้ง (อากาศเย็นสบายฟ้าใส)'
  },
  sea: {
    id: 'sea',
    labelTh: 'ผ่านทะเล (ทะเลจีนใต้ / อันดามัน)',
    stabilityShiftTh: 'ไม่เสถียรเพิ่มขึ้น (ดูดความร้อนแฝง)',
    weatherNoteTh: 'รับความชื้นและไอน้ำจากผิวน้ำอุ่น ก่อเมฆคิวมูลัสและฝนได้มากขึ้น (เช่น ภาคใต้ฝั่งตะวันออกช่วงหน้าหนาว)'
  },
  mountain: {
    id: 'mountain',
    labelTh: 'ข้ามเทือกเขา (ฝนภูเขา / เงาฝน)',
    stabilityShiftTh: 'เสถียรขึ้นฝั่งหลังเขา (อากาศแห้งอุ่น)',
    weatherNoteTh: 'ฝั่งรับลมยกตัวกลั่นเป็นฝนหนัก ฝั่งหลังเขาลมจมตัวร้อนและแห้งลง (ปรากฏการณ์เงาฝน)'
  }
};

const AIR_MASS_MOD_TABLE = {
  cA: { land: [-12, 24], sea: [-6, 58], mountain: [-10, 18] },
  cP: { land: [14, 42], sea: [19, 76], mountain: [16, 32] },
  mP: { land: [16, 62], sea: [16, 86], mountain: [19, 52] },
  mT: { land: [28, 76], sea: [30, 92], mountain: [31, 60] },
  cT: { land: [39, 22], sea: [32, 64], mountain: [40, 16] }
};

/**
 * Computes air mass modification along a chosen surface path toward Thailand.
 */
export function computeAirMassModification(airMassId = 'cP', terrainPath = 'land') {
  const am = AIR_MASSES.find((x) => x.id === airMassId) || AIR_MASSES[1];
  const pathInfo = TERRAIN_PATHS[terrainPath] || TERRAIN_PATHS.land;
  const pair = (AIR_MASS_MOD_TABLE[am.id] && AIR_MASS_MOD_TABLE[am.id][pathInfo.id]) || [am.tempBaseC, am.rhBasePct];
  const modTempC = round1(clamp(pair[0], -35, 44));
  const modRhPct = Math.round(clamp(pair[1], 10, 96));

  let rainRiskTh = 'ต่ำ (ท้องฟ้าโปร่ง–เมฆบาง)';
  if (modRhPct >= 75) rainRiskTh = 'สูง (มีโอกาสเกิดเมฆฝน/ฝนฟ้าคะนอง)';
  else if (modRhPct >= 55) rainRiskTh = 'ปานกลาง (มีเมฆบางส่วน)';

  return {
    airMass: am,
    terrain: pathInfo,
    initialTempC: am.tempBaseC,
    initialRhPct: am.rhBasePct,
    modifiedTempC: modTempC,
    modifiedRhPct: modRhPct,
    tempChangeC: round1(modTempC - am.tempBaseC),
    rhChangePct: modRhPct - am.rhBasePct,
    stabilityTh: pathInfo.stabilityShiftTh,
    rainRiskTh,
    summaryTh: `${am.code} (${am.originTh}) ${pathInfo.labelTh}: ${pathInfo.weatherNoteTh}`
  };
}

export const FRONT_TYPES = {
  cold: {
    id: 'cold',
    nameTh: 'แนวปะทะอากาศเย็น',
    color: '#2563eb',
    slopeLabelTh: 'ชันมาก (~1:50)',
    slopeRatio: 50,
    cloudSeqTh: 'Cb / Cu ยอดสูง',
    weatherTh: 'อากาศเย็นรุกเบียดอุ่นยกตัวเร็ว ก่อฝนฟ้าคะนองรุนแรงช่วงสั้น หลังผ่านฟ้าใส อุณหภูมิลดฮวบ ความกดดีดขึ้น'
  },
  warm: {
    id: 'warm',
    nameTh: 'แนวปะทะอากาศอุ่น',
    color: '#dc2626',
    slopeLabelTh: 'ลาดเอียงน้อย (~1:200)',
    slopeRatio: 200,
    cloudSeqTh: 'Ci → Cs → As → Ns',
    weatherTh: 'อากาศอุ่นไหลทับลาดเย็นช้าๆ เกิดเมฆเรียงชั้นและฝนปรอยต่อเนื่องเป็นบริเวณกว้าง'
  },
  stationary: {
    id: 'stationary',
    nameTh: 'แนวปะทะอากาศคงที่',
    color: '#7c3aed',
    slopeLabelTh: 'แทบไม่เคลื่อนที่',
    slopeRatio: 120,
    cloudSeqTh: 'As / Ns / Cb ค้างแนว',
    weatherTh: 'มวลอากาศเย็นและอุ่นแรงพอๆ กัน เกิดเมฆครึ้มและฝนตกแช่นานหลายวัน'
  },
  occluded: {
    id: 'occluded',
    nameTh: 'แนวปะทะอากาศรวม',
    color: '#9333ea',
    slopeLabelTh: 'เย็นไล่ทันอุ่นยกลอย',
    slopeRatio: 80,
    cloudSeqTh: 'Ns + Cb ผสม',
    weatherTh: 'แนวปะทะเย็นเคลื่อนเร็วกว่าไล่ทันแนวปะทะอุ่น ยกมวลอากาศอุ่นพ้นพื้นดินทั้งหมด เกิดฝนหนักก่อนพายุสลายตัว'
  }
};

/**
 * Generates a 24-hour station meteogram (-12h .. +12h around front passage at t=0)
 */
export function computeFrontPassageSeries(frontType = 'cold') {
  const f = FRONT_TYPES[frontType] ? frontType : 'cold';
  const out = [];
  for (let h = -12; h <= 12; h += 2) {
    let pressureHpa = 1012;
    let tempC = 28;
    let dewPointC = 22;
    if (f === 'cold') {
      pressureHpa = 1014 - 8 * Math.exp(-(h * h) / 18) + (h > 0 ? 5.5 * (1 - Math.exp(-h / 4)) : 0);
      tempC = h < 0 ? 30 - 0.1 * (h + 12) : 21 + 1.2 * Math.exp(-h / 1.5);
      dewPointC = h < 0 ? 23 : 14 + 2 * Math.exp(-h / 2);
    } else if (f === 'warm') {
      pressureHpa = h < 0 ? 1018 - 0.55 * (h + 12) : 1011.4 + 0.05 * h;
      tempC = h < 0 ? 17 + 0.25 * (h + 12) : 27 + 0.15 * h;
      dewPointC = h < 0 ? 13 + 0.35 * (h + 12) : 22;
    } else if (f === 'stationary') {
      pressureHpa = 1010 + 0.8 * Math.sin(h / 4);
      tempC = 24 + 0.6 * Math.cos(h / 5);
      dewPointC = 21 + 0.5 * Math.cos(h / 5);
    } else {
      pressureHpa = 1010 - 11 * Math.exp(-(h * h) / 22) + (h > 0 ? 4 : 0);
      tempC = 21 - 2.5 * Math.exp(-(h * h) / 30);
      dewPointC = 17 - 1.5 * Math.abs(h) / 12;
    }
    out.push({
      hourOffset: h,
      pressureHpa: round1(pressureHpa),
      tempC: round1(tempC),
      dewPointC: round1(dewPointC)
    });
  }
  return out;
}

/**
 * Evaluates live weather at a fixed ground station (x = 0.55) as frontPosNorm slides 0..1.
 * For stationary front, the boundary oscillates subtly around 0.52.
 */
export function computeFrontCrossSectionState(frontType = 'cold', rawPosNorm = 0.5) {
  const f = FRONT_TYPES[frontType] || FRONT_TYPES.cold;
  const frontPosNorm = clamp(Number(rawPosNorm ?? 0.5), 0.08, 0.92);
  const stationX = 0.58;
  // Relative hour offset: when frontPosNorm === stationX -> h = 0 (passing right overhead!)
  const hourOffset = f.id === 'stationary'
    ? round1((frontPosNorm - 0.58) * 8)
    : round1((frontPosNorm - stationX) * 28);

  const h = clamp(hourOffset, -12, 12);
  let pressureHpa = 1012;
  let tempC = 26;
  let dewPointC = 20;
  let rainIntensity = 0; // 0..1
  let stageTh = 'ก่อนแนวปะทะ';
  let weatherNowTh = 'เมฆบางส่วน';
  let windShiftTh = 'ลมทิศตะวันตกเฉียงใต้';
  let cloudNowTh = 'Cu บาง';

  if (f.id === 'cold') {
    pressureHpa = 1014 - 8 * Math.exp(-(h * h) / 18) + (h > 0 ? 5.5 * (1 - Math.exp(-h / 4)) : 0);
    tempC = h < 0 ? 30 - 0.1 * (h + 12) : 21 + 1.2 * Math.exp(-h / 1.5);
    dewPointC = h < 0 ? 23 : 14 + 2 * Math.exp(-h / 2);
    rainIntensity = Math.exp(-Math.pow((h + 0.6) / 2.2, 2));
    if (h < -2.2) {
      stageTh = 'ก่อนแนวเย็นเข้าถึง';
      weatherNowTh = 'อากาศร้อนชื้น ลมกระโชกเริ่มเพิ่ม';
      windShiftTh = 'ลมตะวันตกเฉียงใต้ (SW)';
      cloudNowTh = 'Cu ขยายตัวสูง';
    } else if (h <= 2.0) {
      stageTh = 'แนวปะทะเย็นผ่านสถานี';
      weatherNowTh = 'ฝนฟ้าคะนองหนัก ลมกรรโชกแรง';
      windShiftTh = 'ลมเปลี่ยนทิศฉับพลัน SW → NW';
      cloudNowTh = 'คิวมูโลนิมบัส (Cb) ยอดทั่ง';
    } else {
      stageTh = 'หลังแนวเย็นผ่านไปแล้ว';
      weatherNowTh = 'อากาศเย็นแห้ง ท้องฟ้าแจ่มใสขึ้น';
      windShiftTh = 'ลมตะวันตกเฉียงเหนือ (NW)';
      cloudNowTh = 'ท้องฟ้าโปร่ง–Cu บาง';
    }
  } else if (f.id === 'warm') {
    pressureHpa = h < 0 ? 1018 - 0.55 * (h + 12) : 1011.4 + 0.05 * h;
    tempC = h < 0 ? 17 + 0.25 * (h + 12) : 27 + 0.15 * h;
    dewPointC = h < 0 ? 13 + 0.35 * (h + 12) : 22;
    rainIntensity = h < 0.8 ? 0.58 * Math.exp(-Math.pow((h + 2.8) / 5.2, 2)) : 0.05;
    if (h < -6) {
      stageTh = 'เมฆชั้นสูงนำหน้า';
      weatherNowTh = 'เห็นริ้วเมฆเซอร์รัส (Ci) ฟ้าครึ้มบางๆ';
      windShiftTh = 'ลมตะวันออกเฉียงใต้ (SE)';
      cloudNowTh = 'Ci / Cs';
    } else if (h <= 1.2) {
      stageTh = 'ฝนปรอยต่อเนื่องก่อนแนวอุ่น';
      weatherNowTh = 'ฝนตกปรอยๆ นานเป็นบริเวณกว้าง';
      windShiftTh = 'ลมค่อยๆ หมุน SE → S';
      cloudNowTh = 'As / Ns ทึบ';
    } else {
      stageTh = 'หลังแนวอุ่นผ่านสถานี';
      weatherNowTh = 'อากาศอุ่นชื้น ฝนหยุด ท้องฟ้าเปิดบางส่วน';
      windShiftTh = 'ลมตะวันตกเฉียงใต้ (SW)';
      cloudNowTh = 'St / Cu บาง';
    }
  } else if (f.id === 'stationary') {
    pressureHpa = 1010 + 0.8 * Math.sin(h / 4);
    tempC = 24 + 0.6 * Math.cos(h / 5);
    dewPointC = 21 + 0.5 * Math.cos(h / 5);
    rainIntensity = 0.65;
    stageTh = 'แนวปะทะค้างเหนือบริเวณเดิม';
    weatherNowTh = 'เมฆครึ้มและฝนตกแช่นานหลายวัน';
    windShiftTh = 'ลมสวนทางกันแทบไม่เคลื่อนแนว';
    cloudNowTh = 'As / Ns / Cb ค้างแนว';
  } else {
    pressureHpa = 1010 - 11 * Math.exp(-(h * h) / 22) + (h > 0 ? 4 : 0);
    tempC = 21 - 2.5 * Math.exp(-(h * h) / 30);
    dewPointC = 17 - 1.5 * Math.abs(h) / 12;
    rainIntensity = 0.9 * Math.exp(-Math.pow(h / 3.8, 2));
    if (h < -2.5) {
      stageTh = 'ก่อนแนวปะทะรวม';
      weatherNowTh = 'เมฆหนาขึ้นต่อเนื่อง ความกดลดลงเร็ว';
      windShiftTh = 'ลม SE → E';
      cloudNowTh = 'As / Ns';
    } else if (h <= 2.5) {
      stageTh = 'แนวปะทะรวมผ่านสถานี';
      weatherNowTh = 'ฝนหนักผสมฟ้าคะนอง อากาศอุ่นถูกยกลอยพ้นพื้น';
      windShiftTh = 'ลมหมุนแรง E → NW';
      cloudNowTh = 'Ns + Cb ผสม';
    } else {
      stageTh = 'หลังแนวปะทะรวม';
      weatherNowTh = 'อากาศเย็นขึ้น ฝนค่อยๆ ลดลง';
      windShiftTh = 'ลมตะวันตกเฉียงเหนือ (NW)';
      cloudNowTh = 'Sc / Cu กระจาย';
    }
  }

  return {
    front: f,
    frontPosNorm,
    stationX,
    hourOffset: h,
    pressureHpa: round1(pressureHpa),
    tempC: round1(tempC),
    dewPointC: round1(dewPointC),
    rainIntensity: round1(clamp(rainIntensity, 0, 1)),
    stageTh,
    weatherNowTh,
    windShiftTh,
    cloudNowTh
  };
}