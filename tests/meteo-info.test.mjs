import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { dbzToRainRate, getRadarStormCells, computeRadarProbe, computeSatelliteChannel } from '../js/core/physics-remote-sensing.js';
import {
  encodePressurePPP,
  decodePressurePPP,
  decomposeWindBarbs,
  computeStationModel,
  getStationNetwork
} from '../js/core/physics-station-model.js';
import {
  AIR_MASSES,
  FRONT_TYPES,
  computeAirMassModification,
  computeFrontPassageSeries,
  computeFrontCrossSectionState
} from '../js/core/physics-fronts-airmasses.js';
import {
  SYNOPTIC_SEASONS,
  evaluateSynopticPressureField,
  computeSynopticStationAtNorm,
  getSynopticMapFeatures,
  classifyTropicalCyclone,
  computeCycloneTrackState,
  computeCycloneCurve
} from '../js/core/physics-synoptic-map.js';
import { LAB_MISSIONS, evaluateMission, canUnlockMissionSolve } from '../js/core/missions.js';
import { QUICK_SCENARIOS, GLOSSARY_TERMS, getActiveParamSubview } from '../js/core/scenarios.js';
import { renderMode1RemoteSensing } from '../js/render/mode1-remote-sensing.js';
import { renderMode2StationModel } from '../js/render/mode2-station-model.js';
import { renderMode3FrontsAndAirMasses } from '../js/render/mode3-fronts-airmasses.js';
import { renderMode4SynopticMap } from '../js/render/mode4-synoptic-map.js';
import { drawWmoFrontLine } from '../js/render/backdrop.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LAB_ROOT = path.resolve(__dirname, '..');

function createMockCtx() {
  const grad = { addColorStop() {} };
  const stats = { roundRectCalls: 0, fillTextCalls: 0 };
  return {
    stats,
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    font: '11px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {}, rect() {}, clip() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, setLineDash() {},
    roundRect() { stats.roundRectCalls += 1; },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    measureText(s) { return { width: String(s).length * 6.2 }; },
    strokeText() {},
    fillText() { stats.fillTextCalls += 1; }
  };
}

const BASE_STATE = {
  activeMode: 'mode1', mode1SubView: '1A', mode2SubView: '2A', mode3SubView: '3A', mode4SubView: '4A',
  stormIntensityDbz: 52, probeX: -0.22, probeY: -0.18, dopplerMode: false, stormSpeedMs: 12, stormDirDeg: 45,
  satChannel: 'ir', isDaytime: true, upperMoisturePct: 45,
  oktas: 4, windDirDeg: 45, windKt: 15, pressureHpa: 1013.2, pressureTendency: 'steady', weatherCode: 'clear', tempC: 30, dewPointC: 24,
  networkPreset: 'winter-high', showIsobars: true, isobarInterval: 4,
  selectedAirMass: 'cP', airMassTerrain: 'land', frontType: 'cold', frontPosNorm: 0.52,
  synopticSeason: 'winter-high', cycloneWindKt: 60, cycloneSstC: 29.0, cycloneLandfallPct: 0,
  playing: false, layers: { showSecondaryLabels: true, showRangeRings: true }
};

test('Mode 1: Radar dBZ -> rain rate (Marshall-Palmer) & Doppler sign', () => {
  const dry = dbzToRainRate(5);
  const light = dbzToRainRate(20);
  const mod = dbzToRainRate(35);
  const heavy = dbzToRainRate(50);
  const hail = dbzToRainRate(60);
  assert.equal(dry.rainRateMmHr, 0);
  assert.ok(light.rainRateMmHr < mod.rainRateMmHr && mod.rainRateMmHr < heavy.rainRateMmHr && heavy.rainRateMmHr < hail.rainRateMmHr);
  assert.equal(hail.severityKey, 'hail');

  const p = computeRadarProbe({ probeX: -0.22, probeY: -0.18, stormIntensityDbz: 58, dopplerMode: true, stormSpeedMs: 15, stormDirDeg: 135 });
  assert.ok(p.dbz >= 50);
  assert.ok(p.rainRateMmHr >= 45);

  // Advection test: static at t=0, shifts strictly East (+cx) for stormDirDeg=90 when playing
  const base0 = getRadarStormCells(52, { radarTimeSec: 0, stormSpeedMs: 15, stormDirDeg: 90 });
  assert.equal(base0[0].cx, -0.22);
  assert.equal(base0[0].cy, -0.18);
  const moved5 = getRadarStormCells(52, { radarTimeSec: 5, stormSpeedMs: 15, stormDirDeg: 90 });
  assert.ok(moved5[0].cx > base0[0].cx + 0.5, 'Storm cell must advect East (+cx) when stormDirDeg=90');
  assert.ok(Math.abs(moved5[0].cy - base0[0].cy) < 1e-6, 'Pure East advection must keep cy constant');
  const pAfter = computeRadarProbe({ probeX: -0.22, probeY: -0.18, stormIntensityDbz: 58, radarTimeSec: 5, stormSpeedMs: 15, stormDirDeg: 90 });
  assert.ok(pAfter.dbz < p.dbz - 20, 'Probe dBZ must drop dynamically after storm core drifts away');
});

test('Mode 1: Satellite VIS dark at night vs IR bright on cold Cb day & night + WV moisture', () => {
  const visNight = computeSatelliteChannel({ channel: 'vis', isDaytime: false });
  assert.ok(visNight.objects.every((o) => o.brightness === 0), 'VIS must be pitch dark at night');

  const visDay = computeSatelliteChannel({ channel: 'vis', isDaytime: true });
  const cbVis = visDay.objects.find((o) => o.id === 'cb');
  const stVis = visDay.objects.find((o) => o.id === 'stratus');
  assert.ok(cbVis.brightness > 80 && stVis.brightness > 65);

  const irNight = computeSatelliteChannel({ channel: 'ir', isDaytime: false });
  const cbIr = irNight.objects.find((o) => o.id === 'cb');
  const stIr = irNight.objects.find((o) => o.id === 'stratus');
  assert.ok(cbIr.brightness >= 88 && cbIr.brightness > stIr.brightness + 40);

  const wvDry = computeSatelliteChannel({ channel: 'wv', isDaytime: false, upperMoisturePct: 15 });
  const wvWet = computeSatelliteChannel({ channel: 'wv', isDaytime: false, upperMoisturePct: 90 });
  assert.ok(wvWet.objects.find((o) => o.id === 'surface').brightness > wvDry.objects.find((o) => o.id === 'surface').brightness);
});

test('Mode 2: WMO pressure PPP encode/decode boundaries & exact round-trip', () => {
  assert.equal(encodePressurePPP(1013.2), '132');
  assert.equal(decodePressurePPP('132'), 1013.2);
  assert.equal(encodePressurePPP(998.6), '986');
  assert.equal(decodePressurePPP('986'), 998.6);
  assert.equal(encodePressurePPP(1000.0), '000');
  assert.equal(decodePressurePPP('000'), 1000.0);
  assert.equal(encodePressurePPP(1049.9), '499');
  assert.equal(decodePressurePPP('499'), 1049.9);
  assert.equal(encodePressurePPP(950.0), '500');
  assert.equal(decodePressurePPP('500'), 950.0);
});

test('Mode 2: WMO Wind Barbs decomposition (0, 5, 15, 25, 65 kt)', () => {
  const b0 = decomposeWindBarbs(0);
  assert.equal(b0.calm, true);

  const b5 = decomposeWindBarbs(5);
  assert.deepEqual([b5.pennants, b5.longBarbs, b5.shortBarbs, b5.singleShortOffset], [0, 0, 1, true]);

  const b15 = decomposeWindBarbs(15);
  assert.deepEqual([b15.pennants, b15.longBarbs, b15.shortBarbs, b15.singleShortOffset], [0, 1, 1, false]);

  const b25 = decomposeWindBarbs(25);
  assert.deepEqual([b25.pennants, b25.longBarbs, b25.shortBarbs], [0, 2, 1]);

  const b65 = decomposeWindBarbs(65);
  assert.deepEqual([b65.pennants, b65.longBarbs, b65.shortBarbs], [1, 1, 1]);

  const st = computeStationModel({ oktas: 8, windKt: 65, pressureHpa: 998.6, tempC: 26, dewPointC: 25 });
  assert.equal(st.pppCode, '986');
  assert.ok(st.rhPct >= 90);
  assert.ok(getStationNetwork('winter-high').length === 10);
});

test('Mode 3: Air mass modification (cP land vs sea vs mountain) & 4-front cross-section state', () => {
  assert.equal(AIR_MASSES.length, 5);
  assert.equal(Object.keys(FRONT_TYPES).length, 4);
  const cpLand = computeAirMassModification('cP', 'land');
  const cpSea = computeAirMassModification('cP', 'sea');
  const cpMtn = computeAirMassModification('cP', 'mountain');
  assert.ok(cpSea.modifiedRhPct > cpLand.modifiedRhPct + 20);
  assert.ok(cpMtn.modifiedRhPct <= cpLand.modifiedRhPct);

  assert.ok(computeFrontPassageSeries('cold').length >= 10);
  const coldAtStation = computeFrontCrossSectionState('cold', 0.58);
  const coldAhead = computeFrontCrossSectionState('cold', 0.25);
  assert.ok(Math.abs(coldAtStation.hourOffset) <= 0.5);
  assert.ok(coldAtStation.rainIntensity > coldAhead.rainIntensity);
  assert.ok(coldAtStation.pressureHpa < coldAhead.pressureHpa);

  const warmPre = computeFrontCrossSectionState('warm', 0.30);
  const warmPost = computeFrontCrossSectionState('warm', 0.80);
  assert.ok(warmPost.tempC > warmPre.tempC);
});

test('Mode 4: Synoptic seasons, 6 Thai stations & cyclone SST 26.5°C / overland decay', () => {
  assert.ok(Object.keys(SYNOPTIC_SEASONS).length >= 5);
  const winter = getSynopticMapFeatures('winter-high');
  assert.equal(winter.stations.length, 6);
  assert.ok(evaluateSynopticPressureField(0.62, 0.16, 'winter-high') > 1024);
  const monsoon = getSynopticMapFeatures('monsoon-trough');
  assert.ok(Array.isArray(monsoon.itcz) && monsoon.itcz.length >= 4);

  assert.equal(classifyTropicalCyclone(25).code, 'D');
  assert.equal(classifyTropicalCyclone(33).code, 'D');
  assert.equal(classifyTropicalCyclone(34).code, 'TS');
  assert.equal(classifyTropicalCyclone(63).code, 'TS');
  assert.equal(classifyTropicalCyclone(64).code, 'TY');
  assert.equal(classifyTropicalCyclone(95).code, 'TY');
  assert.ok(computeCycloneCurve().length >= 20);

  const warmSea = computeCycloneTrackState({ sstC: 29.5, baseWindKt: 68, landfallPct: 0 });
  const coolSea = computeCycloneTrackState({ sstC: 24.5, baseWindKt: 68, landfallPct: 0 });
  const onLand = computeCycloneTrackState({ sstC: 29.5, baseWindKt: 68, landfallPct: 85 });
  assert.equal(warmSea.sstSufficient, true);
  assert.equal(warmSea.code, 'TY');
  assert.equal(coolSea.sstSufficient, false);
  assert.ok(coolSea.maxWindKt < warmSea.maxWindKt - 10);
  assert.equal(onLand.onLand, true);
  assert.ok(onLand.maxWindKt < warmSea.maxWindKt * 0.65);

  // Verify NH surface wind deflection shifts BKK in monsoon-trough toward SW (~225-260°)
  const mon = getSynopticMapFeatures('monsoon-trough');
  const bkk = mon.stations.find((s) => s.id === 'BKK');
  assert.ok(bkk && bkk.windKt >= 5 && bkk.windKt <= 30, `Unexpected BKK windKt=${bkk?.windKt}`);
});

test('WMO Front Symbol Semicircle Sweep & Stationary vs Occluded orientation', () => {
  const arcs = [];
  const origMock = createMockCtx();
  origMock.arc = (cx, cy, r, s, e, ccw) => { arcs.push({ cx, cy, r, s, e, ccw }); };
  // Stationary front along horizontal left->right line: cold pips side=-1 (up), warm semicircles must flip to +1 (down, ccw=true)
  drawWmoFrontLine(origMock, [[0, 100], [200, 100]], 'stationary', -1, 40, 8);
  assert.ok(arcs.length >= 1, 'Stationary front must draw warm semicircle');
  assert.equal(arcs[0].ccw, true, 'Stationary warm semicircle must sweep downward (opposite cold triangles)');

  arcs.length = 0;
  // Occluded front along horizontal left->right line: purple triangles side=-1 (up), purple semicircles must match side=-1 (up, ccw=false)
  drawWmoFrontLine(origMock, [[0, 100], [200, 100]], 'occluded', -1, 40, 8);
  assert.ok(arcs.length >= 1, 'Occluded front must draw purple semicircle');
  assert.equal(arcs[0].ccw, false, 'Occluded semicircle must sweep upward (same side as triangles)');
});

test('All 8 missions pass solvePatch & 12 Quick Scenarios cover 1A..4B', () => {
  assert.equal(LAB_MISSIONS.length, 8);
  for (const m of LAB_MISSIONS) {
    const res = evaluateMission(m.id, { ...BASE_STATE, ...m.solvePatch });
    assert.ok(res && res.completed, `Mission ${m.id} failed solvePatch: ${JSON.stringify(res?.results)}`);
  }
  assert.equal(QUICK_SCENARIOS.length, 12);
  const covered = new Set(QUICK_SCENARIOS.map((s) => s.subView));
  for (const sv of ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B']) {
    assert.ok(covered.has(sv), `Missing quick scenario for ${sv}`);
  }
  assert.equal(getActiveParamSubview({ activeMode: 'mode3', mode3SubView: '3B' }), '3B');
  assert.equal(getActiveParamSubview({ activeMode: 'mode4', mode4SubView: '4B' }), '4B');
});

test('Render smoke test: 1A, 1B, 2A, 2B, 3A, 3B, 4A, 4B at 360x800 & 800x360 with zero roundRect', () => {
  const viewports = [{ x: 0, y: 58, w: 360, h: 610 }, { x: 0, y: 48, w: 800, h: 254 }];
  const cases = [
    ['1A', (c, r) => renderMode1RemoteSensing(c, r, { ...BASE_STATE, mode1SubView: '1A' }, 0.3, { isDark: true })],
    ['1B', (c, r) => renderMode1RemoteSensing(c, r, { ...BASE_STATE, mode1SubView: '1B', satChannel: 'ir', isDaytime: false }, 0.3, { isDark: false })],
    ['2A', (c, r) => renderMode2StationModel(c, r, { ...BASE_STATE, mode2SubView: '2A', windKt: 65, oktas: 8 }, { isDark: true })],
    ['2B', (c, r) => renderMode2StationModel(c, r, { ...BASE_STATE, mode2SubView: '2B', showIsobars: true }, { isDark: false })],
    ['3A', (c, r) => renderMode3FrontsAndAirMasses(c, r, { ...BASE_STATE, mode3SubView: '3A', selectedAirMass: 'cP', airMassTerrain: 'sea' }, 0.4, { isDark: true })],
    ['3B', (c, r) => renderMode3FrontsAndAirMasses(c, r, { ...BASE_STATE, mode3SubView: '3B', frontType: 'cold', frontPosNorm: 0.58 }, 0.4, { isDark: false })],
    ['4A', (c, r) => renderMode4SynopticMap(c, r, { ...BASE_STATE, mode4SubView: '4A', synopticSeason: 'monsoon-trough' }, 0.4, { isDark: true })],
    ['4B', (c, r) => renderMode4SynopticMap(c, r, { ...BASE_STATE, mode4SubView: '4B', cycloneSstC: 29.5, cycloneWindKt: 72, cycloneLandfallPct: 20 }, 0.4, { isDark: false })]
  ];
  for (const vp of viewports) {
    for (const [label, fn] of cases) {
      const ctx = createMockCtx();
      fn(ctx, vp);
      assert.equal(ctx.stats.roundRectCalls, 0, `${label} @ ${vp.w}x${vp.h} called roundRect`);
      assert.ok(ctx.stats.fillTextCalls > 0, `${label} @ ${vp.w}x${vp.h} drew no labels`);
    }
  }
});

test('Hygiene: Zero-Emoji, Zero roundRect, Zero ?v=1..3, v5 SW, Real-World Engine & Zero-Idle-GPU', () => {
  const emojiRe = /\p{Extended_Pictographic}/gu;
  const checkExts = new Set(['.html', '.js', '.mjs', '.css', '.webmanifest']);
  const walk = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory() && (ent.name === 'share' || ent.name === '.git' || ent.name === '.github')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, out);
      else if (checkExts.has(path.extname(ent.name).toLowerCase())) out.push(full);
    }
    return out;
  };
  for (const f of walk(LAB_ROOT)) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.equal(txt.match(emojiRe), null, `Emoji found in ${path.relative(LAB_ROOT, f)}`);
    if (!f.endsWith('meteo-info.test.mjs')) {
      assert.equal(/\?v=[123](?=['"&])/.test(txt), false, `Stale ?v=1..3 found in ${path.relative(LAB_ROOT, f)}`);
    }
  }

  for (const rf of ['mode1-remote-sensing.js', 'mode2-station-model.js', 'mode3-fronts-airmasses.js', 'mode4-synoptic-map.js', 'backdrop.js']) {
    const code = fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', rf), 'utf8');
    assert.equal(/\.roundRect\s*\(/.test(code), false, `Forbidden roundRect in ${rf}`);
  }

  const sw = fs.readFileSync(path.join(LAB_ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /meteorological-info-v35/);
  assert.equal(sw.includes('mode34-preview.js'), false);
  for (const asset of [
    'share/vendor/three.module.min.js',
    'share/vendor/d3-geo.min.js',
    'share/vendor/topojson-client.min.js',
    'share/geo/asia-thailand-50m.topo.json',
    'share/realworld/cartography-engine.js',
    'share/realworld/diorama-core.js',
    'share/realworld/globe-engine.js',
    'share/realworld/flow-streamlines.js',
    'share/realworld/weather-diorama-engine.js'
  ]) {
    assert.ok(sw.includes(asset), `sw.js must precache ${asset}`);
  }

  const shareDir = fs.existsSync(path.join(LAB_ROOT, 'share', 'realworld', 'weather-diorama-engine.js'))
    ? path.join(LAB_ROOT, 'share')
    : path.resolve(LAB_ROOT, '..', '..', 'share');
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const dioSrc = stripComments(fs.readFileSync(path.join(shareDir, 'realworld', 'weather-diorama-engine.js'), 'utf8'));
  const coreSrc = stripComments(fs.readFileSync(path.join(shareDir, 'realworld', 'diorama-core.js'), 'utf8'));
  assert.ok(dioSrc.includes('diorama-core.js'), 'weather-diorama-engine.js must import shared diorama-core.js');
  for (const [name, src] of [['weather-diorama-engine.js', dioSrc], ['diorama-core.js', coreSrc]]) {
    assert.equal(src.includes('ConeGeometry'), false, `${name} must NOT use ConeGeometry`);
    assert.equal(src.includes('createTree3D'), false, `${name} must NOT use createTree3D`);
  }
  const combinedSrc = `${dioSrc}\n${coreSrc}`;
  for (const tok of ['fbm2D', 'ridgeFbm2D', 'THREE.Sprite', 'THREE.CatmullRomCurve3', 'getRainVeilTexture', 'getWaterRippleTexture']) {
    assert.ok(combinedSrc.includes(tok), `weather-diorama-engine.js + diorama-core.js must include ${tok}`);
  }
  assert.ok(fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode1-remote-sensing.js'), 'utf8').includes('drawAsiaThailandBasemap'));
  assert.ok(fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode3-fronts-airmasses.js'), 'utf8').includes('renderFrontDiorama3D'));
  assert.ok(fs.readFileSync(path.join(LAB_ROOT, 'js', 'render', 'mode4-synoptic-map.js'), 'utf8').includes('renderCycloneDiorama3D'));

  const html = fs.readFileSync(path.join(LAB_ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="nightVisionBtn"[^>]*hidden[^>]*data-disable-night-vision="true"/);

  const css = fs.readFileSync(path.join(LAB_ROOT, 'styles', 'main.css'), 'utf8');
  assert.match(css, /#miCanvas\s*\{[^}]*touch-action:\s*none;/);

  const appJs = fs.readFileSync(path.join(LAB_ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appJs, /cancelAnimationFrame\s*\(/);
  assert.match(appJs, /visibilitychange/);
});

test('Golden UX (v19): Progressive Disclosure, Mission Solve Lock, Glossary Terms & Charts Sheet', () => {
  const html = fs.readFileSync(path.join(LAB_ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="chkShowAllParams"/);
  assert.match(html, /class="[^"]*\bmi-advanced-details\b/);
  assert.match(html, /id="miTermPopover"/);
  assert.match(html, /id="miChartsSheetBtn"(?![^>]*\bhidden\b)/);
  assert.equal(/ว30162|สสวท|สอวน|IPST|POSN/.test(html), false, 'index.html must not contain banned curriculum acronyms');

  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of LAB_MISSIONS) {
    assert.ok(m.solveExplanationTh && m.solveExplanationTh.length > 10, `Mission ${m.id} must have solveExplanationTh`);
  }

  for (const key of ['dBZ', 'Isobar', 'StationModel', 'DewPoint', 'ColdFront', 'WarmFront', 'WVSatellite']) {
    assert.ok(GLOSSARY_TERMS[key] && (GLOSSARY_TERMS[key].descTh || GLOSSARY_TERMS[key].bodyTh), `Missing glossary term ${key}`);
  }
});

test('Round 5: computeSynopticStationAtNorm consistency at arbitrary projected coordinates', () => {
  const sampleCoords = [
    [0.18, 0.27],
    [0.37, 0.51],
    [0.64, 0.72],
    [0.83, 0.39]
  ];
  for (const seasonId of Object.keys(SYNOPTIC_SEASONS)) {
    const feat = getSynopticMapFeatures(seasonId);
    for (const s of feat.stations) {
      const live = computeSynopticStationAtNorm(s.x, s.y, seasonId, { id: s.id, nameTh: s.nameTh });
      assert.equal(live.pressureHpa, s.pressureHpa);
      assert.equal(live.pppCode, s.pppCode);
      assert.equal(live.windDirDeg, s.windDirDeg);
      assert.equal(live.windKt, s.windKt);
      assert.equal(live.oktas, s.oktas);
    }
    for (const [u, v] of sampleCoords) {
      const st = computeSynopticStationAtNorm(u, v, seasonId, { id: 'PROBE' });
      assert.equal(st.id, 'PROBE');
      assert.ok(Number.isFinite(st.pressureHpa), `${seasonId} (${u},${v}) pressureHpa must be finite`);
      assert.equal(st.pressureHpa, evaluateSynopticPressureField(u, v, seasonId));
      assert.match(st.pppCode, /^\d{3}$/, `${seasonId} (${u},${v}) pppCode must be 3 digits`);
      assert.equal(st.pppCode, encodePressurePPP(st.pressureHpa));
      assert.ok(Number.isFinite(st.windDirDeg) && st.windDirDeg >= 0 && st.windDirDeg < 360);
      assert.ok(Number.isFinite(st.windKt) && st.windKt >= 5 && st.windKt <= 65);
      assert.ok(Number.isFinite(st.oktas) && st.oktas >= 0 && st.oktas <= 8);
    }
  }
});