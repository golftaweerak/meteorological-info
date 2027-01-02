/**
 * 12 Quick Study Scenarios & Dynamic Mechanism Summary — Meteorological Information (Ch. 10)
 * Pure ES Module (zero DOM/Canvas imports). Covers 1A..4B.
 */

import { computeRadarProbe, computeSatelliteChannel } from './physics-remote-sensing.js?v=48';
import { computeStationModel, STATION_NETWORK_PRESETS } from './physics-station-model.js?v=48';
import { computeAirMassModification, computeFrontCrossSectionState } from './physics-fronts-airmasses.js?v=48';
import { SYNOPTIC_SEASONS, computeCycloneTrackState } from './physics-synoptic-map.js?v=48';

export const GLOSSARY_TERMS = {
  dBZ: {
    term: 'dBZ',
    titleTh: 'หน่วยค่าการสะท้อนเรดาร์',
    descTh: 'เดซิเบลของปัจจัยการสะท้อนเรดาร์ (Z) ค่าสูงหมายถึงหยดฝนใหญ่หรือหนาแน่น เช่น 45–50 dBZ คือฝนหนัก และ > 55 dBZ มีโอกาสเกิดลูกเห็บ',
    formulaLatex: 'Z = 200\\,R^{1.6},\\quad \\mathrm{dBZ} = 10\\log_{10}Z'
  },
  Isobar: {
    term: 'Isobar (hPa)',
    titleTh: 'เส้นความกดอากาศเท่า',
    descTh: 'เส้นที่ลากเชื่อมจุดที่มีความกดอากาศระดับน้ำทะเลเท่ากัน มักเว้นช่วงทุก 2 หรือ 4 hPa เส้นชิดกันหมายถึงลมแรง',
    formulaLatex: '\\vec{F}_{\\mathrm{PGF}} = -\\frac{1}{\\rho}\\nabla P,\\quad \\Delta P = 4\\ \\mathrm{hPa}'
  },
  StationModel: {
    term: 'Station Model',
    titleTh: 'สัญลักษณ์สถานีตรวจอากาศ',
    descTh: 'แผนภาพมาตรฐานรอบวงกลมสถานี แสดงปริมาณเมฆ ทิศและกำลังลม (kt) อุณหภูมิ จุดน้ำค้าง สภาพอากาศ และรหัสความกด 3 หลัก (PPP)',
    formulaLatex: 'P = \\begin{cases}1000 + \\mathrm{PPP}/10 & (\\mathrm{PPP} < 500)\\\\ 900 + \\mathrm{PPP}/10 & (\\mathrm{PPP} \\ge 500)\\end{cases}'
  },
  DewPoint: {
    term: 'Dew Point (Td)',
    titleTh: 'อุณหภูมิจุดน้ำค้าง',
    descTh: 'อุณหภูมิที่อากาศต้องเย็นตัวลง (ที่ความดันคงที่) จนอิ่มตัวด้วยไอน้ำ (RH 100%) และเริ่มควบแน่นเป็นน้ำค้างหรือเมฆ',
    formulaLatex: 'e(T) = e_s(T_d),\\quad \\mathrm{RH} = 100\\frac{e}{e_s(T)}\\%'
  },
  ColdFront: {
    term: 'Cold Front',
    titleTh: 'แนวปะทะอากาศเย็น',
    descTh: 'ขอบหน้าของมวลอากาศเย็นที่เคลื่อนเข้าเบียดอากาศอุ่นขึ้นอย่างชันและรวดเร็ว มักก่อเมฆ Cb ฝนฟ้าคะนอง และทำให้อุณหภูมิลดฮวบ',
    formulaLatex: '\\mathrm{slope} \\approx \\frac{1}{50}\\text{–}\\frac{1}{100}\\quad (\\mathrm{Cb,\\ }T\\downarrow)'
  },
  WarmFront: {
    term: 'Warm Front',
    titleTh: 'แนวปะทะอากาศอุ่น',
    descTh: 'ขอบหน้าของมวลอากาศอุ่นที่เลื่อนไต่ขึ้นเหนืออากาศเย็นด้วยความชันน้อย เกิดลำดับเมฆเรียงชั้น (Ci → Cs → As → Ns) และฝนตกต่อเนื่อง',
    formulaLatex: '\\mathrm{slope} \\approx \\frac{1}{150}\\text{–}\\frac{1}{300}\\quad (\\mathrm{Ci}\\to\\mathrm{Cs}\\to\\mathrm{As}\\to\\mathrm{Ns})'
  },
  WVSatellite: {
    term: 'WV Satellite',
    titleTh: 'ภาพดาวเทียมช่วงไอน้ำ',
    descTh: 'ช่วงคลื่นอินฟราเรดดูดกลืนไอน้ำ (~6.7 µm) ใช้ติดตามความชื้นและกระแสลมชั้นกลาง–บนแม้ยังไม่มีเมฆฝนก่อตัว',
    formulaLatex: '\\lambda_{\\mathrm{WV}} \\approx 6.7\\ \\mu\\mathrm{m}\\quad (\\mathrm{IR\\ 24\\ hr})'
  },
  WindDirection: {
    term: 'ทิศทางลม vs ทิศเคลื่อนที่',
    titleTh: 'ความต่างมาตรฐานทิศทางลมและทิศเคลื่อนที่พายุ',
    descTh: 'สถานีตรวจอากาศ (Station Model) ระบุ “ทิศที่ลมพัดมาจาก” เช่น ลม NE คือพัดมาจากทิศตะวันออกเฉียงเหนือ ส่วนเรดาร์/เส้นทางพายุระบุ “ทิศทางการเคลื่อนที่มุ่งไป”',
    formulaLatex: '\\theta_{\\mathrm{station}} = \\text{ทิศที่มา},\\quad \\theta_{\\mathrm{track}} = \\text{ทิศที่ไป}'
  },
  AirMassCode: {
    term: 'รหัสมวลอากาศ',
    titleTh: 'ความหมายรหัสมวลอากาศ (c/m + A/P/T)',
    descTh: 'ตัวเล็กบอกความชื้นแหล่งกำเนิด: c = ภาคพื้นทวีป (แห้ง), m = ภาคพื้นสมุทร (ชื้น) • ตัวใหญ่บอกละติจูด/อุณหภูมิ: A = อาร์กติก (หนาวจัด), P = ขั้วโลก (เย็น), T = เขตร้อน (อุ่น/ร้อน)',
    formulaLatex: '\\{\\mathrm{c,\\ m}\\} \\times \\{\\mathrm{A,\\ P,\\ T}\\}'
  }
};

export const QUICK_SCENARIOS = [
  {
    id: 'radar-hail', mode: 'mode1', subView: '1A',
    titleTh: 'เรดาร์ตรวจพบแกนพายุลูกเห็บ (58 dBZ)',
    descTh: 'ชี้จุดตรวจสอบกลางกลุ่มฝนสีม่วงแดง อัตราฝนเกิน 100 mm/hr',
    patch: { activeMode: 'mode1', mode1SubView: '1A', stormIntensityDbz: 58, probeX: -0.22, probeY: -0.18, dopplerMode: false }
  },
  {
    id: 'sat-night-ir', mode: 'mode1', subView: '1B',
    titleTh: 'กลางคืน: เทียบ VIS มืด vs IR สว่าง',
    descTh: 'พิสูจน์ว่าภาพ VIS มืดสนิทตอนกลางคืน แต่ IR ยังเห็นยอดเมฆ Cb เย็นจัด',
    patch: { activeMode: 'mode1', mode1SubView: '1B', satChannel: 'ir', isDaytime: false }
  },
  {
    id: 'sat-wv-moist', mode: 'mode1', subView: '1B',
    titleTh: 'ช่องไอน้ำ (WV) อากาศชั้นบนชื้นมาก',
    descTh: 'มองเห็นแถบความชื้นโทรโพสเฟียร์ชั้นกลาง–บนชัดเจนแม้ยังไม่เป็นฝน',
    patch: { activeMode: 'mode1', mode1SubView: '1B', satChannel: 'wv', isDaytime: true, upperMoisturePct: 88 }
  },
  {
    id: 'station-typhoon', mode: 'mode2', subView: '2A',
    titleTh: 'สถานีใกล้ศูนย์กลางพายุ (986 / 65 kt)',
    descTh: '998.6 hPa → รหัส 986 • ลม 65 kt (ธง 1 + ยาว 1 + สั้น 1) • เมฆ 8/8',
    patch: { activeMode: 'mode2', mode2SubView: '2A', oktas: 8, windKt: 65, windDirDeg: 135, pressureHpa: 998.6, pressureTendency: 'falling', weatherCode: 'thunderstorm', tempC: 26, dewPointC: 25 }
  },
  {
    id: 'station-calm', mode: 'mode2', subView: '2A',
    titleTh: 'เช้าฤดูหนาวลมสงบ (0 kt, 1020.4 hPa)',
    descTh: 'วงกลมสองชั้นแทนลมสงบ ฟ้าโปร่ง 0/8 • 1020.4 hPa → รหัส 204',
    patch: { activeMode: 'mode2', mode2SubView: '2A', oktas: 0, windKt: 0, pressureHpa: 1020.4, pressureTendency: 'rising', weatherCode: 'clear', tempC: 17, dewPointC: 13 }
  },
  {
    id: 'isobar-winter', mode: 'mode2', subView: '2B',
    titleTh: 'ลากเส้นไอโซบาร์ 4 hPa หาบริเวณ H',
    descTh: 'เปิดเส้นความกดอากาศเท่าเห็นลิ่ม H จากจีนแผ่ปกคลุมไทยตอนบน',
    patch: { activeMode: 'mode2', mode2SubView: '2B', networkPreset: 'winter-high', showIsobars: true, isobarInterval: 4 }
  },
  {
    id: 'airmass-cp-sea', mode: 'mode3', subView: '3A',
    titleTh: 'มวลอากาศ cP ผ่านทะเลจีนใต้สู่ภาคใต้',
    descTh: 'มวลอากาศเย็นแห้งรับไอน้ำจากทะเลอุ่น เพิ่มโอกาสเกิดเมฆและฝนชายฝั่ง',
    patch: { activeMode: 'mode3', mode3SubView: '3A', selectedAirMass: 'cP', airMassTerrain: 'sea' }
  },
  {
    id: 'airmass-mt', mode: 'mode3', subView: '3A',
    titleTh: 'มวลอากาศ mT จากมหาสมุทรอินเดีย',
    descTh: 'มวลอากาศร้อนชื้นไม่เสถียร แหล่งไอน้ำหลักของฤดูฝนประเทศไทย',
    patch: { activeMode: 'mode3', mode3SubView: '3A', selectedAirMass: 'mT', airMassTerrain: 'sea' }
  },
  {
    id: 'front-cold-pass', mode: 'mode3', subView: '3B',
    titleTh: 'แนวปะทะอากาศเย็นผ่านสถานี (Cb)',
    descTh: 'อากาศเย็นชันมากเบียดอุ่นยกตัวเร็ว ก่อฝนฟ้าคะนองและลมกระโชก',
    patch: { activeMode: 'mode3', mode3SubView: '3B', frontType: 'cold', frontPosNorm: 0.58 }
  },
  {
    id: 'front-warm-seq', mode: 'mode3', subView: '3B',
    titleTh: 'ลำดับเมฆแนวปะทะอากาศอุ่น (Ci → Ns)',
    descTh: 'ความชันน้อย ก่อเมฆเรียงชั้นและฝนปรอยต่อเนื่องกว้างขวาง',
    patch: { activeMode: 'mode3', mode3SubView: '3B', frontType: 'warm', frontPosNorm: 0.44 }
  },
  {
    id: 'synoptic-summer', mode: 'mode4', subView: '4A',
    titleTh: 'แผนที่อากาศพายุฤดูร้อนไทยตอนบน',
    descTh: 'มวลเย็น H ระลอกท้ายปะทะอากาศร้อนชื้น L เหนือภาคเหนือ–อีสาน',
    patch: { activeMode: 'mode4', mode4SubView: '4A', synopticSeason: 'summer-storm', showIsobars: true, isobarInterval: 4 }
  },
  {
    id: 'cyclone-landfall', mode: 'mode4', subView: '4B',
    titleTh: 'ไต้ฝุ่นขึ้นฝั่งและอ่อนกำลังลง',
    descTh: 'เปรียบเทียบพายุในทะเลอุ่น (29.5°C) กับเมื่อขึ้นฝั่ง (65%)',
    patch: { activeMode: 'mode4', mode4SubView: '4B', cycloneSstC: 29.5, cycloneWindKt: 78, cycloneLandfallPct: 65 }
  }
];

export function getActiveParamSubview(state) {
  if (state.activeMode === 'mode1') return state.mode1SubView || '1A';
  if (state.activeMode === 'mode2') return state.mode2SubView || '2A';
  if (state.activeMode === 'mode3') return state.mode3SubView || '3A';
  if (state.activeMode === 'mode4') return state.mode4SubView || '4A';
  return 'charts';
}

export function computeDynamicMechanismSummary(state) {
  if (state.activeMode === 'mode1') {
    if (state.mode1SubView === '1B') {
      const sat = computeSatelliteChannel({ channel: state.satChannel, isDaytime: state.isDaytime, upperMoisturePct: state.upperMoisturePct });
      return {
        titleTh: `${sat.nameTh} • ${sat.isDaytime ? 'กลางวัน' : 'กลางคืน'}`,
        bodyTh: sat.summaryTh
      };
    }
    const r = computeRadarProbe(state);
    return {
      titleTh: `เรดาร์ตรวจอากาศ • ${r.dbz} dBZ (${r.severityTh})`,
      bodyTh: state.dopplerMode
        ? `ความเร็วตามแนวลำคลื่น ${r.dopplerMs} m/s (${r.dopplerDirTh}) • ระยะ ${r.distanceKm} km`
        : `อัตราฝนประมาณ ${r.rainRateMmHr} mm/hr • ระยะจากสถานีเรดาร์ ${r.distanceKm} km`
    };
  }

  if (state.activeMode === 'mode2') {
    if (state.mode2SubView === '2B') {
      const pr = STATION_NETWORK_PRESETS[state.networkPreset] || STATION_NETWORK_PRESETS['winter-high'];
      return {
        titleTh: `เครือข่ายสถานี • ${state.showIsobars ? `ไอโซบาร์ทุก ${state.isobarInterval} hPa` : 'ยังไม่ลากไอโซบาร์'}`,
        bodyTh: pr.titleTh
      };
    }
    const st = computeStationModel(state);
    return {
      titleTh: `สถานี WMO • รหัส ${st.pppCode} (${st.decodedHpa} hPa)`,
      bodyTh: `${st.oktasDescTh} • ลม ${st.wind.roundedKt} kt (${st.compass.nameTh}) • RH ≈ ${st.rhPct}%`
    };
  }

  if (state.activeMode === 'mode3') {
    if (state.mode3SubView === '3A') {
      const mod = computeAirMassModification(state.selectedAirMass, state.airMassTerrain);
      return {
        titleTh: `มวลอากาศ ${mod.airMass.code} (${mod.initialTempC}°C → ${mod.modifiedTempC}°C)`,
        bodyTh: `ความชื้น ${mod.initialRhPct}% → ${mod.modifiedRhPct}% • ${mod.rainRiskTh}`
      };
    }
    const fs = computeFrontCrossSectionState(state.frontType, state.frontPosNorm);
    return {
      titleTh: `${fs.front.nameTh} • t = ${fs.hourOffset >= 0 ? '+' : ''}${fs.hourOffset} ชม.`,
      bodyTh: `${fs.stageTh} • ${fs.pressureHpa} hPa, ${fs.tempC}°C • ${fs.cloudNowTh}`
    };
  }

  if (state.mode4SubView === '4B') {
    const cy = computeCycloneTrackState({
      sstC: state.cycloneSstC,
      baseWindKt: state.cycloneWindKt,
      landfallPct: state.cycloneLandfallPct
    });
    return {
      titleTh: `${cy.code}: ${cy.nameTh} (${cy.maxWindKt} kt • ~${cy.centralPressureHpa} hPa)`,
      bodyTh: `SST ${cy.sstC}°C • ${cy.onLand ? 'ขึ้นฝั่ง' : 'เข้าใกล้ฝั่ง'} ${cy.landfallPct}% • ${cy.statusTh}`
    };
  }

  const s = SYNOPTIC_SEASONS[state.synopticSeason] || SYNOPTIC_SEASONS['winter-high'];
  return {
    titleTh: `แผนที่อากาศไทย • ${s.shortTh}`,
    bodyTh: s.summaryTh
  };
}