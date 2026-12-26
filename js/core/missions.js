/**
 * 8 Auto-Graded IPST Ch. 10 Missions (Modes 1–4, 2 per mode)
 * Pure ES Module (zero DOM/Canvas imports).
 */

import { computeRadarProbe, computeSatelliteChannel } from './physics-remote-sensing.js?v=4';
import { computeStationModel } from './physics-station-model.js?v=4';
import { computeAirMassModification, computeFrontCrossSectionState } from './physics-fronts-airmasses.js?v=4';
import { computeCycloneTrackState } from './physics-synoptic-map.js?v=4';

export const LAB_MISSIONS = [
  {
    id: 'm1_radar_severe',
    titleTh: '1. ค้นหาแกนพายุฝนหนักบนจอเรดาร์',
    goalTh: 'ปรับหรือชี้จุดตรวจสอบไปยังกลุ่มเมฆฝนที่มีค่าการสะท้อน ≥ 50 dBZ',
    hintTh: 'เปิด “เรดาร์ dBZ” แล้วเลื่อนความแรงกลุ่มพายุ ≥ 52 dBZ พร้อมแตะตรงกลางกลุ่มฝนสีแดง–ม่วง',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1A', stormIntensityDbz: 58, probeX: -0.22, probeY: -0.18 },
    checks: (s) => {
      const r = computeRadarProbe(s);
      return [
        { label: 'อยู่ในมุมมองเรดาร์ตรวจอากาศ', pass: s.activeMode === 'mode1' && s.mode1SubView === '1A' },
        { label: 'ค่าการสะท้อนเรดาร์ ≥ 50 dBZ', pass: r.dbz >= 50 },
        { label: 'อัตราฝน ≥ 45 mm/hr', pass: r.rainRateMmHr >= 45 }
      ];
    }
  },
  {
    id: 'm2_sat_night_ir',
    titleTh: '2. ตรวจเมฆ Cb เวลากลางคืนด้วยดาวเทียม IR',
    goalTh: 'สลับเป็นเวลากลางคืนและเลือกช่วงคลื่น IR เพื่อมองเห็นยอดเมฆคิวมูโลนิมบัสเย็นจัด',
    hintTh: 'เข้ามุมมอง “ดาวเทียม VIS/IR/WV” ปิดสวิตช์กลางวัน แล้วเลือกช่องอินฟราเรด (IR)',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1B', isDaytime: false, satChannel: 'ir' },
    checks: (s) => {
      const visNight = computeSatelliteChannel({ channel: 'vis', isDaytime: false });
      const cur = computeSatelliteChannel({ channel: s.satChannel, isDaytime: s.isDaytime });
      const cbObj = cur.objects.find((o) => o.id === 'cb');
      return [
        { label: 'ตั้งค่าเป็นเวลากลางคืน (VIS มืด = 0)', pass: !s.isDaytime && visNight.objects[0].brightness === 0 },
        { label: 'เลือกช่วงคลื่นอินฟราเรด (IR)', pass: s.satChannel === 'ir' },
        { label: 'ยอดเมฆ Cb สว่างเด่น (≥ 85%)', pass: Boolean(cbObj && cbObj.brightness >= 85) }
      ];
    }
  },
  {
    id: 'm3_station_code',
    titleTh: '3. เข้ารหัสสถานีพายุ (986 / 65 kt / 8 ส่วน)',
    goalTh: 'ตั้งความกด 998.6 hPa (รหัส 986), ความเร็วลม 65 kt และปริมาณเมฆเต็มท้องฟ้า 8/8',
    hintTh: 'เข้าแท็บ “สถานีตรวจอากาศ” แล้วปรับความกด 998.6 hPa, ลม 65 kt (1 ธง + 1 ยาว + 1 สั้น), เมฆ 8/8',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', pressureHpa: 998.6, windKt: 65, oktas: 8 },
    checks: (s) => {
      const st = computeStationModel(s);
      return [
        { label: 'รหัสความกดอากาศ PPP = "986"', pass: st.pppCode === '986' },
        { label: 'ลม 65 kt (ธง 1, ขีดยาว 1, ขีดสั้น 1)', pass: st.wind.pennants === 1 && st.wind.longBarbs === 1 && st.wind.shortBarbs === 1 },
        { label: 'ปริมาณเมฆปกคลุม 8/8 ส่วน', pass: st.oktas === 8 }
      ];
    }
  },
  {
    id: 'm4_isobar_hl',
    titleTh: '4. ลากเส้นความกดอากาศเท่าหา H และ L',
    goalTh: 'เปิดเครือข่ายสถานีแล้วเปิดเส้นไอโซบาร์เพื่อวิเคราะห์ตำแหน่ง H/L บนแผนที่',
    hintTh: 'เข้าแท็บ “สถานีตรวจอากาศ” → “เครือข่าย & ไอโซบาร์” แล้วเปิดสวิตช์เส้นความกดอากาศเท่า',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2B', showIsobars: true, isobarInterval: 4 },
    checks: (s) => [
      { label: 'อยู่ในมุมมองเครือข่ายสถานี', pass: s.activeMode === 'mode2' && s.mode2SubView === '2B' },
      { label: 'เปิดการลากเส้นความกดอากาศเท่า (Isobars)', pass: Boolean(s.showIsobars) }
    ]
  },
  {
    id: 'm5_airmass_cp',
    titleTh: '5. วิเคราะห์มวลอากาศ cP ผ่านทะเล',
    goalTh: 'เลือกมวลอากาศ cP และเส้นทาง “ผ่านทะเล” เพื่อสังเกตความชื้นที่เพิ่มสูงขึ้นสู่ภาคใต้',
    hintTh: 'เข้าแท็บ “แนวปะทะอากาศ” → “มวลอากาศ” เลือก cP แล้วเลือกเส้นทาง “ผ่านทะเล”',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3A', selectedAirMass: 'cP', airMassTerrain: 'sea' },
    checks: (s) => {
      const mod = computeAirMassModification(s.selectedAirMass, s.airMassTerrain);
      return [
        { label: 'อยู่ในมุมมองมวลอากาศ', pass: s.activeMode === 'mode3' && s.mode3SubView === '3A' },
        { label: 'เลือกมวลอากาศ cP จากจีน/ไซบีเรีย', pass: s.selectedAirMass === 'cP' },
        { label: 'ปรับเส้นทางผ่านทะเล (ความชื้นเพิ่ม ≥ +20%)', pass: mod.rhChangePct >= 20 }
      ];
    }
  },
  {
    id: 'm6_cold_front_cb',
    titleTh: '6. สังเกตฝนฟ้าคะนองขณะแนวปะทะเย็นผ่าน',
    goalTh: 'เลือกแนวปะทะอากาศเย็นและเลื่อนตำแหน่งแนวปะทะมาตรงสถานีตรวจอากาศ',
    hintTh: 'เข้าแท็บ “แนวปะทะอากาศ” → “แนวปะทะอากาศ” เลือกแนวปะทะอากาศเย็นแล้วเลื่อนใกล้ 58%',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3B', frontType: 'cold', frontPosNorm: 0.58 },
    checks: (s) => {
      const fs = computeFrontCrossSectionState(s.frontType, s.frontPosNorm);
      return [
        { label: 'เลือกแนวปะทะอากาศเย็น', pass: s.activeMode === 'mode3' && s.mode3SubView === '3B' && s.frontType === 'cold' },
        { label: 'แนวปะทะผ่านใกล้สถานี (|t| ≤ 2 ชม.)', pass: Math.abs(fs.hourOffset) <= 2 },
        { label: 'มีฝนฟ้าคะนองหนัก (ความเข้ม ≥ 0.6)', pass: fs.rainIntensity >= 0.6 }
      ];
    }
  },
  {
    id: 'm7_summer_storm',
    titleTh: '7. วิเคราะห์แผนที่อากาศพายุฤดูร้อน',
    goalTh: 'สลับแผนที่อากาศผิวพื้นเป็นฤดูพายุฤดูร้อน (มี.ค.–เม.ย.) และเปิดเส้นไอโซบาร์',
    hintTh: 'เข้าแท็บ “แผนที่อากาศ” → “แผนที่อากาศไทย” แล้วเลือก “พายุฤดูร้อน (มี.ค.–เม.ย.)”',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4A', synopticSeason: 'summer-storm', showIsobars: true },
    checks: (s) => [
      { label: 'อยู่ในมุมมองแผนที่อากาศไทย', pass: s.activeMode === 'mode4' && s.mode4SubView === '4A' },
      { label: 'เลือกฤดูพายุฤดูร้อน (มี.ค.–เม.ย.)', pass: s.synopticSeason === 'summer-storm' },
      { label: 'เปิดเส้นความกดอากาศเท่า', pass: Boolean(s.showIsobars) }
    ]
  },
  {
    id: 'm8_typhoon_sst',
    titleTh: '8. การทวีกำลังเป็นพายุไต้ฝุ่นในทะเลอุ่น (SST ≥ 26.5°C)',
    goalTh: 'ปรับอุณหภูมิน้ำทะเล ≥ 28°C และให้พายุอยู่ในทะเลจนมีความเร็วลม ≥ 64 kt (TY)',
    hintTh: 'เข้าแท็บ “แผนที่อากาศ” → “พายุหมุนเขตร้อน” ตั้ง SST ≥ 28.5°C, ขึ้นฝั่ง 0%, ลมตั้งต้น ≥ 60 kt',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4B', cycloneSstC: 29.5, cycloneWindKt: 68, cycloneLandfallPct: 0 },
    checks: (s) => {
      const cy = computeCycloneTrackState({ sstC: s.cycloneSstC, baseWindKt: s.cycloneWindKt, landfallPct: s.cycloneLandfallPct });
      return [
        { label: 'อยู่ในมุมมองพายุหมุนเขตร้อน', pass: s.activeMode === 'mode4' && s.mode4SubView === '4B' },
        { label: 'อุณหภูมิน้ำทะเลอุ่น ≥ 26.5°C', pass: cy.sstSufficient },
        { label: 'ทวีกำลังถึงระดับไต้ฝุ่น (TY ≥ 64 kt)', pass: cy.code === 'TY' && cy.maxWindKt >= 64 }
      ];
    }
  }
];

export function evaluateMission(missionId, state) {
  const m = LAB_MISSIONS.find((x) => x.id === missionId);
  if (!m) return null;
  const results = m.checks(state);
  const passedCount = results.filter((r) => r.pass).length;
  return {
    mission: m,
    results,
    passedCount,
    totalCount: results.length,
    completed: passedCount === results.length
  };
}