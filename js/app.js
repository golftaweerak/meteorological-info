/**
 * Meteorological Information & Synoptic Weather Maps — Main App Controller (v2, Full 4 Modes)
 * Zero-Idle-GPU on-demand rAF, Dynamic topSafe, Contextual Sidebar (1A..4B),
 * Mission HUD hiding Mechanism Bar, Hardened Split 50:50 & Offline PWA.
 */

import { QUICK_SCENARIOS, GLOSSARY_TERMS, getActiveParamSubview, computeDynamicMechanismSummary } from './core/scenarios.js?v=46';
import { LAB_MISSIONS, evaluateMission, canUnlockMissionSolve } from './core/missions.js?v=46';
import { drawStaticBackdrop, getDefaultLayerVisibility } from './render/backdrop.js?v=46';
import { renderMode1RemoteSensing, getLastRadarDisc } from './render/mode1-remote-sensing.js?v=46';
import { renderMode2StationModel } from './render/mode2-station-model.js?v=46';
import { renderMode3FrontsAndAirMasses, getLastAirMassRegions } from './render/mode3-fronts-airmasses.js?v=46';
import { renderMode4SynopticMap } from './render/mode4-synoptic-map.js?v=46';
import { renderLiveCharts } from './render/charts.js?v=46';
import { syncRangeSliderFills } from '../share/aurora-sidebar.js?v=13';
import { renderOfflineStaticMath, renderOfflineMixedHtml, renderOfflineTexToHtml } from '../share/math-core.js?v=13';
import { loadGeoData } from '../share/realworld/cartography-engine.js?v=13';
import { disposeGlobeEngine } from '../share/realworld/globe-engine.js?v=13';
import { disposeWeatherDioramaEngine } from '../share/realworld/weather-diorama-engine.js?v=13';
import { onWebGLContextChange, registerDprSettleCallback } from '../share/realworld/diorama-core.js?v=13';
import {
  registerLabMissions,
  recordMissionComplete,
  markMissionAssisted,
  clearMissionAssisted,
  isMissionAssisted,
  recordSimInteract,
  bindSimInteractListeners
} from '../share/sim-gamification.js?v=13';

import { resetCanvasOverlayRects, measureStageHudAvoidRects } from '../share/canvas-labels.js?v=13';
import {
  parseSimBridgeParams,
  buildQuizEmbedUrl,
  stripEmbedParam,
  copyTextToClipboard,
  initBridgeMessenger
} from '../share/sim-bridge.js?v=13';

const LAB_KEY = 'meteorological-info';
const MI_BRIDGE_SCHEMA = {
  validModes: ['mode1', 'mode2', 'mode3', 'mode4', 'charts'],
  subMap: {
    '1A': { mode: 'mode1', subKey: 'mode1SubView' }, '1B': { mode: 'mode1', subKey: 'mode1SubView' },
    '2A': { mode: 'mode2', subKey: 'mode2SubView' }, '2B': { mode: 'mode2', subKey: 'mode2SubView' },
    '3A': { mode: 'mode3', subKey: 'mode3SubView' }, '3B': { mode: 'mode3', subKey: 'mode3SubView' },
    '4A': { mode: 'mode4', subKey: 'mode4SubView' }, '4B': { mode: 'mode4', subKey: 'mode4SubView' }
  },
  fields: [
    { key: 'stormIntensityDbz', stateKey: 'stormIntensityDbz', type: 'number', min: 10, max: 70 },
    { key: 'dopplerMode', stateKey: 'dopplerMode', type: 'bool' },
    { key: 'satChannel', stateKey: 'satChannel', type: 'enum', allowed: ['vis', 'ir', 'wv'] },
    { key: 'isDaytime', stateKey: 'isDaytime', type: 'bool' },
    { key: 'oktas', stateKey: 'oktas', type: 'number', min: 0, max: 8 },
    { key: 'windDirDeg', stateKey: 'windDirDeg', type: 'number', min: 0, max: 360 },
    { key: 'windKt', stateKey: 'windKt', type: 'number', min: 0, max: 100 },
    { key: 'pressureHpa', stateKey: 'pressureHpa', type: 'number', min: 950, max: 1050 },
    { key: 'tempC', stateKey: 'tempC', type: 'number', min: -20, max: 50 },
    { key: 'dewPointC', stateKey: 'dewPointC', type: 'number', min: -25, max: 40 },
    { key: 'showIsobars', stateKey: 'showIsobars', type: 'bool' },
    { key: 'selectedAirMass', stateKey: 'selectedAirMass', type: 'enum', allowed: ['cP', 'mP', 'cT', 'mT', 'mE'] },
    { key: 'frontType', stateKey: 'frontType', type: 'enum', allowed: ['cold', 'warm', 'stationary', 'occluded'] },
    { key: 'synopticSeason', stateKey: 'synopticSeason', type: 'enum', allowed: ['winter-high', 'summer-low', 'sw-monsoon', 'typhoon'] },
    { key: 'cycloneWindKt', stateKey: 'cycloneWindKt', type: 'number', min: 20, max: 160 }
  ]
};

const TIP_KEY = 'mi_tip_dismissed_v3';
const MISSIONS_DONE_KEY = 'mi_missions_done_v3';
const SHOW_ALL_PARAMS_KEY = 'mi_show_all_params_v1';
const SPEEDS = [0.5, 1, 2];

const ADVANCED_KEYS_BY_SUBVIEW = {
  '1A': ['stormSpeedMs', 'stormDirDeg'],
  '1B': ['upperMoisturePct'],
  '2A': ['windDirDeg', 'pressureTendency', 'weatherCode', 'tempC', 'dewPointC'],
  '2B': ['isobarInterval'],
  '4A': ['isobarInterval'],
  '4B': ['cycloneWindKt']
};

const SUB_VIEWS = {
  mode1: [
    { key: '1A', label: 'เรดาร์ dBZ' },
    { key: '1B', label: 'ดาวเทียม VIS/IR/WV' }
  ],
  mode2: [
    { key: '2A', label: 'สถานี WMO' },
    { key: '2B', label: 'เครือข่าย & ไอโซบาร์' }
  ],
  mode3: [
    { key: '3A', label: 'มวลอากาศ' },
    { key: '3B', label: 'แนวปะทะอากาศ' }
  ],
  mode4: [
    { key: '4A', label: 'แผนที่อากาศไทย' },
    { key: '4B', label: 'พายุหมุนเขตร้อน' }
  ]
};

const DEFAULT_STATE = {
  activeMode: 'mode1',
  mode1SubView: '1A',
  mode2SubView: '2A',
  mode3SubView: '3A',
  mode4SubView: '4A',
  stormIntensityDbz: 52,
  probeX: 0.28, probeY: 0.24,
  dopplerMode: false,
  stormSpeedMs: 12,
  stormDirDeg: 45,
  radarTimeSec: 0,
  satChannel: 'ir',
  isDaytime: true,
  upperMoisturePct: 45,
  oktas: 4,
  windDirDeg: 45,
  windKt: 15,
  pressureHpa: 1013.2,
  pressureTendency: 'steady',
  weatherCode: 'clear',
  tempC: 30,
  dewPointC: 24,
  networkPreset: 'winter-high',
  showIsobars: true,
  isobarInterval: 4,
  selectedAirMass: 'cP',
  airMassTerrain: 'land',
  frontType: 'cold',
  frontPosNorm: 0.52,
  synopticSeason: 'winter-high',
  cycloneWindKt: 60,
  cycloneSstC: 29.0,
  cycloneLandfallPct: 0,
  playing: false,
  speedIdx: 1,
  splitActive: false,
  layers: {
    showSecondaryLabels: true,
    showRangeRings: true
  }
};

function isDarkMode() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
}

function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkMode() ? '#060b19' : '#f8fafc');
}

export function initMeteoInfoApp({ initAuroraSidebar, toggleColorMode }) {
  if (document.documentElement.getAttribute('data-theme') === 'night-vision') {
    document.documentElement.removeAttribute('data-theme');
  }

  const state = structuredClone(DEFAULT_STATE);
  Object.assign(state.layers, getDefaultLayerVisibility(window.innerWidth, window.innerHeight));
  const camera3d = {
    frontYawDeg: -14,
    frontPitchDeg: 18,
    frontZoom: 1.0,
    cycYawDeg: -18,
    cycPitchDeg: 28,
    cycZoom: 1.0
  };
  let lastDtSec = 0;

  let activeMissionId = null;
  let missionAttemptCount = 0;
  let missionHintViewed = false;
  let missionSolveRevealed = false;
  let showAllParams = false;
  try { showAllParams = localStorage.getItem(SHOW_ALL_PARAMS_KEY) === '1'; } catch { /* ignore */ }
  const assistedDoneMissions = new Set();
  let completedMissions = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(MISSIONS_DONE_KEY) || '[]');
    if (Array.isArray(raw)) completedMissions = new Set(raw);
  } catch { /* ignore */ }
  const saveMissions = () => {
    try { localStorage.setItem(MISSIONS_DONE_KEY, JSON.stringify([...completedMissions])); } catch { /* ignore */ }
  };

  initAuroraSidebar?.({
    sidebarId: 'controlSidebar',
    toggleBtnId: 'ggSidebarToggleBtn',
    closeBtnId: 'ggSidebarCloseBtn',
    defaultOpenDesktop: true,
    currentLab: 'meteorological-info'
  });
  registerLabMissions(LAB_KEY, LAB_MISSIONS.length);
  bindSimInteractListeners(LAB_KEY);
  syncThemeColorMeta();

  const collapseSidebarOnMobile = () => {
    if (window.innerWidth < 1100) {
      document.getElementById('ggSidebarCloseBtn')?.click();
    }
  };

  document.getElementById('ggColorModeBtn')?.addEventListener('click', () => {
    toggleColorMode?.();
    syncThemeColorMeta();
    invalidateMetrics();
    drawCurrent();
  });

  const guideDialog = document.getElementById('guideDialog');
  document.getElementById('openGuideBtn')?.addEventListener('click', () => guideDialog?.showModal?.());
  guideDialog?.addEventListener('click', (e) => {
    if (e.target === guideDialog) guideDialog.close?.();
  });

  const tipEl = document.getElementById('miFirstTimeTip');
  try {
    if (tipEl && !localStorage.getItem(TIP_KEY)) tipEl.hidden = false;
  } catch {
    if (tipEl) tipEl.hidden = false;
  }
  const dismissTip = () => {
    if (!tipEl || tipEl.hidden) return;
    tipEl.hidden = true;
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
  };
  document.getElementById('miTipCloseBtn')?.addEventListener('click', dismissTip);

  const canvas = document.getElementById('miCanvas');
  const ctx = canvas?.getContext('2d');
  const canvasWrap = document.getElementById('miCanvasWrap');
  const mechBar = document.getElementById('miMechanismBar');
  const missionHud = document.getElementById('miMissionHud');
  const splitBtn = document.getElementById('miSplitBtn');
  const quickWrap = document.getElementById('miQuickWrap');
  const quickBar = document.getElementById('miQuickBar');
  const quickToggleBtn = document.getElementById('miQuickToggleBtn');
  let quickBarOpen = false;

  let cachedMetrics = null;
  let animRafId = 0;
  let lastTs = 0;
  let lastDrawTs = 0;
  let lastHudTs = 0;
  let simTimeSec = 0;

  function invalidateMetrics() {
    cachedMetrics = null;
  }

  function getCachedMetrics() {
    const rect = canvasWrap?.getBoundingClientRect() || canvas?.getBoundingClientRect();
    const curW = rect && rect.width ? Math.round(rect.width) : 0;
    if (cachedMetrics && curW > 0 && Math.abs(curW - cachedMetrics.width) >= 2) cachedMetrics = null;
    if (cachedMetrics) return cachedMetrics;
    const width = Math.max(240, Math.round((rect && rect.width) || window.innerWidth));
    const height = Math.max(220, Math.round((rect && rect.height) || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const isShort = window.innerHeight <= 540 && window.innerWidth >= 560;
    const topBarEl = document.querySelector('.mi-stage-top');
    const measuredTop = topBarEl ? Math.ceil(topBarEl.getBoundingClientRect().height) + 14 : 60;
    const topSafe = Math.max(isShort ? 48 : 58, measuredTop);
    const mechVisible = Boolean(mechBar && !mechBar.hidden && window.innerWidth >= 1100);
    const tipVisible = Boolean(tipEl && !tipEl.hidden && window.innerWidth < 1100 && !isShort);
    const quickVisible = Boolean(quickBarOpen && window.innerWidth < 1100 && !isShort && state.activeMode !== 'charts');
    let bottomSafe = isShort ? 56 : (window.innerWidth < 1100 ? (quickVisible ? 236 : (tipVisible ? 168 : 136)) : (mechVisible ? 174 : 114));
    if (missionHud && !missionHud.hidden && !isShort) {
      const mRect = missionHud.getBoundingClientRect();
      const stageBot = rect ? rect.bottom : window.innerHeight;
      const mClear = mRect.height > 0 ? Math.ceil(stageBot - mRect.top) + 12 : 178;
      bottomSafe = Math.max(bottomSafe, Math.min(Math.round(height * 0.42), mClear));
    }
    cachedMetrics = { width, height, dpr, topSafe, bottomSafe, isDark: isDarkMode() };
    return cachedMetrics;
  }

  function drawFrame(extraOpts = {}) {
    if (!canvas || !ctx || state.activeMode === 'charts') return;
    const isOrbit = (state.activeMode === 'mode3' && state.mode3SubView === '3B') || (state.activeMode === 'mode4' && state.mode4SubView === '4B');
    canvas.classList.toggle('is-grabbable', isOrbit);
    const m = getCachedMetrics();
    const tw = Math.round(m.width * m.dpr);
    const th = Math.round(m.height * m.dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const printWhite = Boolean(extraOpts.printWhite);
    drawStaticBackdrop(ctx, m.width, m.height, printWhite ? false : m.isDark, m.dpr);

    const stageRect = { x: 0, y: m.topSafe, w: m.width, h: Math.max(150, m.height - m.topSafe - m.bottomSafe) };
    resetCanvasOverlayRects();
    const urlViewMi = (new URLSearchParams(window.location.search || '').get('view') || '').toLowerCase();
    const preferDiagram2D = document.documentElement.classList.contains('gg-embed-mode') && urlViewMi !== '3d';
    const hudAvoidRects = measureStageHudAvoidRects(canvas);
    const opts = { isDark: printWhite ? false : m.isDark, dpr: m.dpr, dtSec: state.playing ? lastDtSec : 0, camera3d, preferDiagram2D, avoidRects: hudAvoidRects, printWhite };

    let res = { droppedLabels: 0, pillRects: 0 };
    if (state.activeMode === 'mode1') res = renderMode1RemoteSensing(ctx, stageRect, state, simTimeSec, opts) || res;
    else if (state.activeMode === 'mode2') res = renderMode2StationModel(ctx, stageRect, state, opts) || res;
    else if (state.activeMode === 'mode3') res = renderMode3FrontsAndAirMasses(ctx, stageRect, state, simTimeSec, opts) || res;
    else if (state.activeMode === 'mode4') res = renderMode4SynopticMap(ctx, stageRect, state, simTimeSec, opts) || res;
    lastDtSec = 0;

    window.__ggTelemetry = {
      droppedLabels: res.droppedLabels || 0,
      pillRects: res.pillRects || 0,
      allowedCardRects: 0
    };
  }

  function updateMechanismSummary() {
    const sum = computeDynamicMechanismSummary(state);
    const t = document.getElementById('miMechTitle');
    const b = document.getElementById('miMechBody');
    if (t) t.textContent = sum.titleTh;
    if (b) b.textContent = sum.bodyTh;
  }

  function syncShowAllParams(persist = false) {
    const chk = document.getElementById('chkShowAllParams');
    if (chk) chk.checked = showAllParams;
    if (persist) {
      try { localStorage.setItem(SHOW_ALL_PARAMS_KEY, showAllParams ? '1' : '0'); } catch { /* ignore */ }
    }
    document.querySelectorAll('.mi-advanced-details').forEach((det) => { if (showAllParams) det.open = true; });
  }

  function syncAdvancedIndicators() {
    document.querySelectorAll('.mi-advanced-details[data-adv-subview]').forEach((det) => {
      const sv = det.getAttribute('data-adv-subview');
      const keys = ADVANCED_KEYS_BY_SUBVIEW[sv] || [];
      let modified = 0;
      for (const k of keys) if (state[k] !== DEFAULT_STATE[k]) modified += 1;
      const badge = det.querySelector('.mi-adv-badge');
      if (badge) {
        if (modified > 0) { badge.hidden = false; badge.textContent = `ปรับแล้ว ${modified}`; }
        else { badge.hidden = true; badge.textContent = ''; }
      }
    });
  }

  function autoExpandAdvancedForPatch(subview, patch) {
    if (!patch) return;
    document.querySelectorAll('.mi-advanced-details[data-adv-subview]').forEach((det) => {
      const raw = det.getAttribute('data-adv-subview') || '';
      if (subview && !raw.split(',').includes(subview)) return;
      const keys = ADVANCED_KEYS_BY_SUBVIEW[raw] || [];
      if (keys.some((k) => Object.prototype.hasOwnProperty.call(patch, k))) det.open = true;
    });
  }

  function recordMissionAttempt() {
    if (!activeMissionId) return;
    missionAttemptCount += 1;
    syncMissionSolveButton();
  }

  function syncMissionSolveButton() {
    const btn = document.getElementById('miMissionSolveBtn');
    if (!btn) return;
    const unlocked = canUnlockMissionSolve({ attempts: missionAttemptCount, hintViewed: missionHintViewed });
    btn.disabled = !unlocked;
    btn.title = unlocked ? 'ตั้งค่าเฉลยพร้อมคำอธิบาย' : 'ลองปรับตัวแปรอย่างน้อย 1 ครั้ง หรือกดดูคำใบ้ก่อน';
  }

  function updateMissionHud() {
    if (!missionHud) return;
    if (!activeMissionId) {
      const wasVisible = !missionHud.hidden;
      missionHud.hidden = true;
      if (mechBar) mechBar.hidden = state.activeMode === 'charts';
      if (wasVisible) invalidateMetrics();
      return;
    }
    if (state.activeMode === 'charts') {
      missionHud.hidden = true;
      if (mechBar) mechBar.hidden = true;
      return;
    }
    const wasHidden = missionHud.hidden;
    if (mechBar) mechBar.hidden = true;
    missionHud.hidden = false;
    if (wasHidden) invalidateMetrics();
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    document.getElementById('miMissionHudTitle').textContent = ev.mission.titleTh;
    document.getElementById('miMissionHudGoal').textContent = ev.mission.goalTh;
    document.getElementById('miMissionHudBadge').textContent = `ขั้นตอนย่อย ${ev.passedCount}/${ev.totalCount}`;
    document.getElementById('miMissionHudChecks').innerHTML = ev.results.map((r) => `<li class="${r.pass ? 'is-pass' : ''}">${r.pass ? 'ผ่าน:' : 'รอ:'} ${r.label}</li>`).join('');
    const explainEl = document.getElementById('miMissionHudExplain');
    if (explainEl) {
      if (missionSolveRevealed && ev.mission.solveExplanationTh) { explainEl.textContent = ev.mission.solveExplanationTh; explainEl.hidden = false; }
      else explainEl.hidden = true;
    }
    syncMissionSolveButton();
    if (ev.completed) {
      const solvedBySelf = !isMissionAssisted(LAB_KEY, activeMissionId);
      if (!completedMissions.has(activeMissionId) || (solvedBySelf && assistedDoneMissions.has(activeMissionId))) {
        if (solvedBySelf) assistedDoneMissions.delete(activeMissionId);
        else assistedDoneMissions.add(activeMissionId);
        completedMissions.add(activeMissionId);
        saveMissions();
        renderDiscoverLists();
        recordMissionComplete(LAB_KEY, activeMissionId, { solvedBySelf });
      }
    }
  }

  function drawCurrent() {
    updateMechanismSummary();
    updateMissionHud();
    if (state.activeMode === 'charts' || state.splitActive) {
      renderLiveCharts(state, isDarkMode());
    }
    if (state.activeMode !== 'charts') drawFrame();
  }

  // Zero-Idle-GPU on-demand rAF loop
  function stopAnim() {
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = 0;
    }
    lastTs = 0;
  }

  function tick(ts) {
    if (!state.playing || document.hidden || state.activeMode === 'charts') {
      stopAnim();
      return;
    }
    if (lastDrawTs && ts - lastDrawTs < 15.5) {
      animRafId = requestAnimationFrame(tick);
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    lastDrawTs = ts;
    lastDtSec = dt * SPEEDS[state.speedIdx];
    simTimeSec += lastDtSec;
    if (state.activeMode === 'mode1' && state.mode1SubView === '1A') {
      state.radarTimeSec = (state.radarTimeSec || 0) + lastDtSec;
      if (!lastHudTs || ts - lastHudTs >= 140) {
        lastHudTs = ts;
        updateMechanismSummary();
        updateMissionHud();
      }
    }
    drawFrame();
    animRafId = requestAnimationFrame(tick);
  }

  function setPlaying(next) {
    state.playing = Boolean(next);
    const playBtn = document.getElementById('miPlayBtn');
    const statusEl = document.getElementById('miDockStatus');
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    if (statusEl) statusEl.textContent = state.playing ? `กำลังเล่น (${SPEEDS[state.speedIdx]}×)` : 'หยุดนิ่ง';
    if (state.playing && state.activeMode !== 'charts' && !document.hidden) {
      if (!animRafId) animRafId = requestAnimationFrame(tick);
    } else {
      stopAnim();
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAnim();
    else if (state.playing && state.activeMode !== 'charts' && !animRafId) animRafId = requestAnimationFrame(tick);
  });

  function currentSubViewKey() {
    if (state.activeMode === 'mode1') return state.mode1SubView;
    if (state.activeMode === 'mode2') return state.mode2SubView;
    if (state.activeMode === 'mode3') return state.mode3SubView;
    if (state.activeMode === 'mode4') return state.mode4SubView;
    return null;
  }

  function renderSubViewBar() {
    const bar = document.getElementById('miSubViewBar');
    if (!bar) return;
    const views = SUB_VIEWS[state.activeMode] || [];
    const cur = currentSubViewKey();
    bar.innerHTML = views.map((v) => {
      const act = cur === v.key;
      return `<button type="button" class="mi-chip-btn${act ? ' is-active' : ''}" data-subview="${v.key}" aria-pressed="${act}">${v.label}</button>`;
    }).join('');
    bar.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-subview');
        if (state.activeMode === 'mode1') state.mode1SubView = key;
        else if (state.activeMode === 'mode2') state.mode2SubView = key;
        else if (state.activeMode === 'mode3') state.mode3SubView = key;
        else if (state.activeMode === 'mode4') state.mode4SubView = key;
        renderSubViewBar();
        syncContextualSidebar();
        renderQuickControls();
        invalidateMetrics();
        drawCurrent();
      });
    });
  }

  function syncTipForCurrentSubview() {
    if (!tipEl) return;
    let dismissed = false;
    try { dismissed = Boolean(localStorage.getItem(TIP_KEY)); } catch { dismissed = false; }
    if (dismissed || state.splitActive || state.activeMode === 'charts') {
      tipEl.hidden = true;
      return;
    }
    const sv = currentSubViewKey();
    const span = tipEl.querySelector('span');
    if (sv === '1A') {
      if (span) span.textContent = 'แตะบนจอเรดาร์ตรวจค่า dBZ • กดเล่นดูกลุ่มฝนเคลื่อนตามลมและลำเรดาร์กวาด';
      tipEl.hidden = false;
    } else if (sv === '3A') {
      if (span) span.textContent = 'แตะมวลอากาศบนแผนที่เพื่อดูเส้นทางและการปรับตัว';
      tipEl.hidden = false;
    } else {
      tipEl.hidden = true;
    }
  }

  function syncContextualSidebar() {
    const activeKey = getActiveParamSubview(state);
    document.querySelectorAll('.mi-subview-group').forEach((el) => {
      const keys = (el.getAttribute('data-param-subview') || '').split(',');
      el.hidden = activeKey === 'charts' ? false : !keys.includes(activeKey);
    });
    document.querySelectorAll('[data-layer-subview]').forEach((el) => {
      el.hidden = el.getAttribute('data-layer-subview') !== activeKey;
    });
    syncTipForCurrentSubview();
  }

  function syncDependentStates() {
    const dis = (id, off) => { const el = document.getElementById(id); if (el) el.disabled = Boolean(off); };
    dis('slStormSpeed', false);
    dis('slStormDir', false);
    dis('slUpperMoist', state.satChannel !== 'wv');
    document.querySelectorAll('[data-iso-step]').forEach((el) => {
      el.disabled = !state.showIsobars;
    });
  }

  function renderQuickControls() {
    if (!quickWrap || !quickBar) return;
    const isMobile3Zone = window.innerWidth < 1100 && window.innerHeight > 540;
    const allow = (isMobile3Zone || quickBarOpen) && window.innerWidth < 1100 && window.innerHeight > 540 && state.activeMode !== 'charts';
    quickWrap.hidden = !allow;
    if (quickToggleBtn) {
      const expanded = isMobile3Zone
        ? Boolean(document.getElementById('controlSidebar')?.classList.contains('is-open'))
        : Boolean(allow);
      quickToggleBtn.setAttribute('aria-expanded', String(expanded));
      quickToggleBtn.classList.toggle('is-active', expanded);
    }
    if (!allow) return;
    const sv = currentSubViewKey();
    const chip = (attr, val, active, label) => `<button type="button" class="mi-quick-btn${active ? ' is-active' : ''}" ${attr}="${val}" aria-pressed="${Boolean(active)}">${label}</button>`;
    const sld = (key, label, min, max, step, val, txt) => `<div class="mi-quick-slider"><label for="mqq_${key}">${label}</label><input type="range" id="mqq_${key}" data-mqq-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}"><span class="mi-quick-val" id="mqqv_${key}">${txt}</span></div>`;
    let html = '';
    if (sv === '1A') {
      html = sld('stormIntensityDbz', 'ความแรงฝน', 15, 68, 1, state.stormIntensityDbz, `${state.stormIntensityDbz} dBZ`)
        + sld('stormDirDeg', 'ทิศเคลื่อน', 0, 355, 5, state.stormDirDeg, `${state.stormDirDeg}°`)
        + `<div class="mi-quick-row">${chip('data-mqq-doppler', '1', state.dopplerMode, 'โหมดดอปเพลอร์')}</div>`;
    } else if (sv === '1B') {
      html = `<div class="mi-quick-row">${chip('data-mqq-sat', 'vis', state.satChannel === 'vis', 'VIS แสง')}${chip('data-mqq-sat', 'ir', state.satChannel === 'ir', 'IR อินฟราเรด')}${chip('data-mqq-sat', 'wv', state.satChannel === 'wv', 'WV ไอน้ำ')}</div>`
        + `<div class="mi-quick-row">${chip('data-mqq-day', '1', state.isDaytime, state.isDaytime ? 'กลางวัน' : 'กลางคืน')}${chip('data-mqq-storm2am', '1', !state.isDaytime && state.satChannel === 'vis', 'พายุเข้า 02:00 น.')}</div>`;
    } else if (sv === '2A') {
      html = sld('pressureHpa', 'ความกด', 980, 1030, 0.5, state.pressureHpa, `${Number(state.pressureHpa).toFixed(1)} hPa`)
        + sld('windKt', 'ความเร็วลม', 0, 75, 5, state.windKt, `${state.windKt} kt`)
        + sld('tempC', 'อุณหภูมิ', 10, 42, 1, state.tempC, `${state.tempC}°C`);
    } else if (sv === '2B') {
      html = `<div class="mi-quick-row">${chip('data-mqq-net', 'winter-high', state.networkPreset === 'winter-high', 'ฤดูหนาว (H)')}${chip('data-mqq-net', 'monsoon-low', state.networkPreset === 'monsoon-low', 'มรสุม (L)')}${chip('data-mqq-iso', '1', state.showIsobars, 'ไอโซบาร์')}</div>`;
    } else if (sv === '3A') {
      const amLbl = { cA: 'cA อาร์กติก', cP: 'cP หนาวแห้ง', mP: 'mP เย็นชื้น', mT: 'mT อุ่นชื้น', cT: 'cT ร้อนแห้ง' };
      html = `<div class="mi-quick-row">${['cA', 'cP', 'mP', 'mT', 'cT'].map((k) => chip('data-mqq-am', k, state.selectedAirMass === k, amLbl[k])).join('')}</div>`
        + `<div class="mi-quick-row">${chip('data-mqq-terr', 'land', state.airMassTerrain === 'land', 'ผ่านแผ่นดิน')}${chip('data-mqq-terr', 'sea', state.airMassTerrain === 'sea', 'ผ่านทะเล')}${chip('data-mqq-terr', 'mountain', state.airMassTerrain === 'mountain', 'ข้ามเทือกเขา')}</div>`;
    } else if (sv === '3B') {
      html = `<div class="mi-quick-row">${chip('data-mqq-front', 'cold', state.frontType === 'cold', 'เย็น')}${chip('data-mqq-front', 'warm', state.frontType === 'warm', 'อุ่น')}${chip('data-mqq-front', 'stationary', state.frontType === 'stationary', 'คงที่')}${chip('data-mqq-front', 'occluded', state.frontType === 'occluded', 'รวม')}</div>`
        + sld('frontPosNorm', 'ตำแหน่งแนว', 8, 92, 1, Math.round(state.frontPosNorm * 100), `${Math.round(state.frontPosNorm * 100)}%`);
    } else if (sv === '4A') {
      html = `<div class="mi-quick-row">${chip('data-mqq-season', 'winter-high', state.synopticSeason === 'winter-high', 'ฤดูหนาว')}${chip('data-mqq-season', 'summer-storm', state.synopticSeason === 'summer-storm', 'ฤดูร้อน')}${chip('data-mqq-season', 'monsoon-trough', state.synopticSeason === 'monsoon-trough', 'ฤดูฝน')}${chip('data-mqq-season', 'late-rain-south', state.synopticSeason === 'late-rain-south', 'ฝนใต้')}</div>`;
    } else if (sv === '4B') {
      html = sld('cycloneSstC', 'SST น้ำทะเล', 24, 32, 0.5, state.cycloneSstC, `${Number(state.cycloneSstC).toFixed(1)}°C`)
        + sld('cycloneLandfallPct', 'ระยะเข้าใกล้ฝั่ง', 0, 100, 5, state.cycloneLandfallPct, `${state.cycloneLandfallPct}%`)
        + sld('cycloneWindKt', 'ลมตั้งต้น', 20, 110, 5, state.cycloneWindKt, `${state.cycloneWindKt} kt`);
    }
    quickBar.innerHTML = html;
    syncRangeSliderFills(quickBar);
    quickBar.querySelectorAll('input[data-mqq-key]').forEach((inp) => {
      const k = inp.getAttribute('data-mqq-key');
      inp.addEventListener('input', () => {
        const raw = Number(inp.value);
        state[k] = k === 'frontPosNorm' ? raw / 100 : raw;
        if (k === 'tempC' && state.dewPointC > state.tempC) state.dewPointC = state.tempC;
        const vEl = document.getElementById(`mqqv_${k}`);
        if (vEl) {
          if (k === 'stormIntensityDbz') vEl.textContent = `${raw} dBZ`;
          else if (k === 'stormDirDeg') vEl.textContent = `${raw}°`;
          else if (k === 'pressureHpa') vEl.textContent = `${raw.toFixed(1)} hPa`;
          else if (k === 'windKt' || k === 'cycloneWindKt') vEl.textContent = `${raw} kt`;
          else if (k === 'tempC') vEl.textContent = `${raw}°C`;
          else if (k === 'frontPosNorm' || k === 'cycloneLandfallPct') vEl.textContent = `${raw}%`;
          else if (k === 'cycloneSstC') vEl.textContent = `${raw.toFixed(1)}°C`;
        }
        syncControlsFromState({ skipQuick: true });
        drawCurrent();
      });
    });
    const bindBtn = (sel, fn) => quickBar.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => { fn(b); syncControlsFromState(); drawCurrent(); }));
    bindBtn('[data-mqq-doppler]', () => { state.dopplerMode = !state.dopplerMode; });
    bindBtn('[data-mqq-sat]', (b) => { state.satChannel = b.getAttribute('data-mqq-sat'); });
    bindBtn('[data-mqq-day]', () => { state.isDaytime = !state.isDaytime; });
    bindBtn('[data-mqq-storm2am]', () => { state.satChannel = 'vis'; state.isDaytime = false; state.satNightStormHint = true; });
    bindBtn('[data-mqq-net]', (b) => { state.networkPreset = b.getAttribute('data-mqq-net'); });
    bindBtn('[data-mqq-iso]', () => { state.showIsobars = !state.showIsobars; });
    bindBtn('[data-mqq-am]', (b) => { state.selectedAirMass = b.getAttribute('data-mqq-am'); });
    bindBtn('[data-mqq-terr]', (b) => { state.airMassTerrain = b.getAttribute('data-mqq-terr'); });
    bindBtn('[data-mqq-front]', (b) => { state.frontType = b.getAttribute('data-mqq-front'); });
    bindBtn('[data-mqq-season]', (b) => { state.synopticSeason = b.getAttribute('data-mqq-season'); });
  }

  const openBottomSheetForParams = () => {
    const sb = document.getElementById('controlSidebar');
    if (!sb) return;
    if (!sb.classList.contains('is-open')) document.getElementById('ggSidebarToggleBtn')?.click();
    document.querySelector('.mi-sb-tab[data-sb-tab="params"]')?.click();
    quickToggleBtn?.setAttribute('aria-expanded', 'true');
    quickToggleBtn?.classList.add('is-active');
  };

  quickToggleBtn?.addEventListener('click', () => {
    if (window.innerWidth < 1100 && window.innerHeight > 540) {
      const sb = document.getElementById('controlSidebar');
      if (sb?.classList.contains('is-open')) {
        document.getElementById('ggSidebarCloseBtn')?.click();
        quickToggleBtn.setAttribute('aria-expanded', 'false');
        quickToggleBtn.classList.remove('is-active');
      } else {
        openBottomSheetForParams();
      }
      return;
    }
    quickBarOpen = !quickBarOpen;
    dismissTip();
    renderQuickControls();
    invalidateMetrics();
    drawCurrent();
  });
  document.getElementById('miChartsSheetBtn')?.addEventListener('click', openBottomSheetForParams);
  document.getElementById('ggSidebarCloseBtn')?.addEventListener('click', () => {
    quickToggleBtn?.setAttribute('aria-expanded', 'false');
    quickToggleBtn?.classList.remove('is-active');
  });
  document.getElementById('chkShowAllParams')?.addEventListener('change', (e) => {
    showAllParams = e.target.checked;
    syncShowAllParams(true);
  });

  function syncControlsFromState(opts = {}) {
    const setVal = (id, v, tid, txt) => {
      const el = document.getElementById(id);
      if (el) el.value = String(v);
      const t = document.getElementById(tid);
      if (t) t.textContent = txt;
    };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

    setVal('slStormDbz', state.stormIntensityDbz, 'slStormDbzVal', `${state.stormIntensityDbz} dBZ`);
    setChk('chkDoppler', state.dopplerMode);
    setVal('slStormSpeed', state.stormSpeedMs, 'slStormSpeedVal', `${state.stormSpeedMs} m/s`);
    setVal('slStormDir', state.stormDirDeg, 'slStormDirVal', `${state.stormDirDeg}°`);

    document.querySelectorAll('[data-sat-ch]').forEach((b) => {
      const act = b.getAttribute('data-sat-ch') === state.satChannel;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const storm2amBtn = document.getElementById('btnSatStorm2am');
    if (storm2amBtn) {
      const s2Act = !state.isDaytime && state.satChannel === 'vis' && Boolean(state.satNightStormHint);
      storm2amBtn.classList.toggle('is-active', s2Act);
      storm2amBtn.setAttribute('aria-pressed', String(s2Act));
    }
    setChk('chkDaytime', state.isDaytime);
    setVal('slUpperMoist', state.upperMoisturePct, 'slUpperMoistVal', `${state.upperMoisturePct}%`);

    setVal('slOktas', state.oktas, 'slOktasVal', state.oktas === 9 ? 'บดบัง (9)' : `${state.oktas}/8`);
    setVal('slWindDir', state.windDirDeg, 'slWindDirVal', `${state.windDirDeg}°`);
    setVal('slWindKt', state.windKt, 'slWindKtVal', `${state.windKt} kt`);
    setVal('slPressure', state.pressureHpa, 'slPressureVal', `${Number(state.pressureHpa).toFixed(1)} hPa`);
    setVal('slTempC', state.tempC, 'slTempCVal', `${state.tempC}°C`);
    const dewEl = document.getElementById('slDewC');
    if (dewEl) dewEl.max = String(state.tempC);
    setVal('slDewC', state.dewPointC, 'slDewCVal', `${state.dewPointC}°C`);
    const selTend = document.getElementById('selTendency'); if (selTend) selTend.value = state.pressureTendency;
    const selWx = document.getElementById('selWeather'); if (selWx) selWx.value = state.weatherCode;

    document.querySelectorAll('[data-net-preset]').forEach((b) => {
      const act = b.getAttribute('data-net-preset') === state.networkPreset;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    setChk('chkShowIsobars', state.showIsobars);
    setChk('chkShowIsobars4', state.showIsobars);
    document.querySelectorAll('[data-iso-step]').forEach((b) => {
      const act = Number(b.getAttribute('data-iso-step')) === state.isobarInterval;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    document.querySelectorAll('[data-airmass]').forEach((b) => {
      const act = b.getAttribute('data-airmass') === state.selectedAirMass;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const selTerr = document.getElementById('selTerrainPath'); if (selTerr) selTerr.value = state.airMassTerrain;
    const selFront = document.getElementById('selFront'); if (selFront) selFront.value = state.frontType;
    setVal('slFrontPos', Math.round(state.frontPosNorm * 100), 'slFrontPosVal', `${Math.round(state.frontPosNorm * 100)}%`);

    const selSeason = document.getElementById('selSeason'); if (selSeason) selSeason.value = state.synopticSeason;
    setVal('slCycloneKt', state.cycloneWindKt, 'slCycloneKtVal', `${state.cycloneWindKt} kt`);
    setVal('slCycloneSst', state.cycloneSstC, 'slCycloneSstVal', `${Number(state.cycloneSstC).toFixed(1)}°C`);
    setVal('slLandfall', state.cycloneLandfallPct, 'slLandfallVal', `${state.cycloneLandfallPct}%`);

    document.querySelectorAll('[data-layer-sync]').forEach((el) => { el.checked = Boolean(state.layers[el.getAttribute('data-layer-sync')]); });
    syncDependentStates();
    syncAdvancedIndicators();
    syncRangeSliderFills(document);
    if (!opts.skipQuick && (quickBarOpen || (window.innerWidth < 1100 && window.innerHeight > 540)) && !quickBar?.contains(document.activeElement)) {
      renderQuickControls();
    }
  }

  function setMode(mode) {
    state.activeMode = mode;
    document.body.classList.toggle('mi-stage-view', mode !== 'charts');
    document.querySelectorAll('[role="tab"][data-mode]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.getAttribute('data-mode') === mode));
    });
    const stagePanel = document.getElementById('panelStage');
    const chartsPanel = document.getElementById('panelCharts');
    if (mode === 'charts') {
      stopAnim();
      if (state.splitActive) {
        state.splitActive = false;
        document.body.classList.remove('mi-split-active');
        splitBtn?.setAttribute('aria-pressed', 'false');
      }
      stagePanel.hidden = true;
      chartsPanel.hidden = false;
      if (quickBarOpen) { quickBarOpen = false; renderQuickControls(); }
    } else {
      stagePanel.hidden = false;
      chartsPanel.hidden = !state.splitActive;
      renderSubViewBar();
      syncContextualSidebar();
      renderQuickControls();
      if (state.playing && !document.hidden && !animRafId) animRafId = requestAnimationFrame(tick);
    }
    invalidateMetrics();
    drawCurrent();
  }

  function renderDiscoverLists() {
    document.getElementById('miMissionProgress').textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;
    const mList = document.getElementById('miMissionList');
    mList.innerHTML = LAB_MISSIONS.map((m) => `
      <button type="button" class="mi-mission-btn${completedMissions.has(m.id) ? ' is-done' : ''}" data-mission="${m.id}">
        <strong>${completedMissions.has(m.id) ? '[ผ่าน] ' : ''}${m.titleTh}</strong>
        <small>${m.goalTh}</small>
      </button>`).join('');
    mList.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMissionId = btn.getAttribute('data-mission');
        missionAttemptCount = 0;
        missionHintViewed = false;
        missionSolveRevealed = false;
        clearMissionAssisted(LAB_KEY, activeMissionId);
        const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
        document.getElementById('miMissionHudHint').hidden = true;
        const exEl = document.getElementById('miMissionHudExplain');
        if (exEl) exEl.hidden = true;
        if (m?.solvePatch) {
          const navKeys = ['mode1SubView', 'mode2SubView', 'mode3SubView', 'mode4SubView'];
          for (const nk of navKeys) {
            if (nk in m.solvePatch && m.solvePatch[nk]) state[nk] = m.solvePatch[nk];
          }
          autoExpandAdvancedForPatch(m.solvePatch.mode1SubView || m.solvePatch.mode2SubView || m.solvePatch.mode3SubView || m.solvePatch.mode4SubView, m.solvePatch);
          if ('probeX' in m.solvePatch || m.solvePatch.mode1SubView === '1A') state.radarTimeSec = 0;
          setMode(m.solvePatch.activeMode || state.activeMode);
        } else {
          invalidateMetrics();
          updateMissionHud();
          drawCurrent();
        }
        collapseSidebarOnMobile();
      });
    });

    const pList = document.getElementById('miPresetList');
    pList.innerHTML = QUICK_SCENARIOS.map((s) => `
      <button type="button" class="mi-preset-btn" data-preset="${s.id}">
        <strong>${s.titleTh}</strong>
        <small>${s.descTh}</small>
      </button>`).join('');
    pList.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = QUICK_SCENARIOS.find((x) => x.id === btn.getAttribute('data-preset'));
        if (!p) return;
        recordMissionAttempt();
        state.radarTimeSec = 0;
        Object.assign(state, p.patch);
        autoExpandAdvancedForPatch(p.subView, p.patch);
        syncControlsFromState();
        setMode(p.mode);
        collapseSidebarOnMobile();
      });
    });
  }

  // Bind topbar mode tabs & sidebar tabs
  document.querySelectorAll('[role="tab"][data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
  });
  document.querySelectorAll('.mi-sb-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-sb-tab');
      document.querySelectorAll('.mi-sb-tab').forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.mi-sb-pane').forEach((p) => { p.hidden = p.getAttribute('data-sb-pane') !== target; });
    });
  });

  const onRange = (id, key, fmt, extra, transform) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      recordMissionAttempt();
      const raw = Number(el.value);
      state[key] = transform ? transform(raw) : raw;
      if (extra) extra(state[key]);
      const t = document.getElementById(`${id}Val`);
      if (t) t.textContent = fmt(raw);
      syncAdvancedIndicators();
      drawCurrent();
    });
  };
  const onChk = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[key] = e.target.checked;
      syncControlsFromState();
      drawCurrent();
    });
  };

  onRange('slStormDbz', 'stormIntensityDbz', (v) => `${v} dBZ`);
  onChk('chkDoppler', 'dopplerMode');
  onRange('slStormSpeed', 'stormSpeedMs', (v) => `${v} m/s`);
  onRange('slStormDir', 'stormDirDeg', (v) => `${v}°`);
  onChk('chkDaytime', 'isDaytime');
  document.getElementById('btnSatStorm2am')?.addEventListener('click', () => {
    state.satChannel = 'vis';
    state.isDaytime = false;
    state.satNightStormHint = true;
    syncControlsFromState();
    drawCurrent();
  });
  onRange('slUpperMoist', 'upperMoisturePct', (v) => `${v}%`);
  document.querySelectorAll('[data-sat-ch]').forEach((b) => {
    b.addEventListener('click', () => {
      state.satChannel = b.getAttribute('data-sat-ch');
      syncControlsFromState();
      drawCurrent();
    });
  });

  onRange('slOktas', 'oktas', (v) => (v === 9 ? 'บดบัง (9)' : `${v}/8`));
  onRange('slWindDir', 'windDirDeg', (v) => `${v}°`);
  onRange('slWindKt', 'windKt', (v) => `${v} kt`);
  onRange('slPressure', 'pressureHpa', (v) => `${Number(v).toFixed(1)} hPa`);
  onRange('slTempC', 'tempC', (v) => `${v}°C`, (v) => {
    const d = document.getElementById('slDewC');
    const dv = document.getElementById('slDewCVal');
    if (d) d.max = String(v);
    if (state.dewPointC > v) {
      state.dewPointC = v;
      if (d) d.value = String(v);
      if (dv) dv.textContent = `${v}°C`;
    }
  });
  onRange('slDewC', 'dewPointC', (v) => `${Math.min(v, state.tempC)}°C`, (v) => {
    if (v > state.tempC) {
      state.dewPointC = state.tempC;
      const d = document.getElementById('slDewC');
      const dv = document.getElementById('slDewCVal');
      if (d) d.value = String(state.tempC);
      if (dv) dv.textContent = `${state.tempC}°C`;
    }
  });
  document.getElementById('selTendency')?.addEventListener('change', (e) => { state.pressureTendency = e.target.value; drawCurrent(); });
  document.getElementById('selWeather')?.addEventListener('change', (e) => { state.weatherCode = e.target.value; drawCurrent(); });

  document.querySelectorAll('[data-net-preset]').forEach((b) => {
    b.addEventListener('click', () => { state.networkPreset = b.getAttribute('data-net-preset'); syncControlsFromState(); drawCurrent(); });
  });
  onChk('chkShowIsobars', 'showIsobars');
  onChk('chkShowIsobars4', 'showIsobars');
  document.querySelectorAll('[data-iso-step]').forEach((b) => {
    b.addEventListener('click', () => { state.isobarInterval = Number(b.getAttribute('data-iso-step')); syncControlsFromState(); drawCurrent(); });
  });

  document.querySelectorAll('[data-airmass]').forEach((b) => {
    b.addEventListener('click', () => { state.selectedAirMass = b.getAttribute('data-airmass'); syncControlsFromState(); drawCurrent(); });
  });
  document.getElementById('selTerrainPath')?.addEventListener('change', (e) => { state.airMassTerrain = e.target.value; drawCurrent(); });
  document.getElementById('selFront')?.addEventListener('change', (e) => { state.frontType = e.target.value; drawCurrent(); });
  onRange('slFrontPos', 'frontPosNorm', (v) => `${v}%`, null, (raw) => raw / 100);

  document.getElementById('selSeason')?.addEventListener('change', (e) => { state.synopticSeason = e.target.value; drawCurrent(); });
  onRange('slCycloneKt', 'cycloneWindKt', (v) => `${v} kt`);
  onRange('slCycloneSst', 'cycloneSstC', (v) => `${Number(v).toFixed(1)}°C`);
  onRange('slLandfall', 'cycloneLandfallPct', (v) => `${v}%`);

  // Interactive radar probe tap/drag (1A) & air mass selection tap (3A)
  const updateProbeFromEvent = (e) => {
    const disc = getLastRadarDisc();
    if (!disc || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left - disc.cx) / disc.r;
    const ny = (e.clientY - rect.top - disc.cy) / disc.r;
    const dist = Math.hypot(nx, ny);
    if (dist <= 1.05) {
      const clampScale = dist > 0.94 ? 0.94 / dist : 1;
      state.probeX = nx * clampScale;
      state.probeY = ny * clampScale;
      dismissTip();
      drawCurrent();
    }
  };
  const trySelectAirMassFromEvent = (e) => {
    const regions = getLastAirMassRegions();
    if (!regions.length || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    for (const r of regions) {
      const norm = ((px - r.cx) / r.rx) ** 2 + ((py - r.cy) / r.ry) ** 2;
      if (norm <= 1.05) {
        state.selectedAirMass = r.id;
        syncControlsFromState();
        drawCurrent();
        return;
      }
    }
  };
  let draggingRadar = false;
  let orbitDrag = null;
  canvas?.addEventListener('pointerdown', (e) => {
    if (state.activeMode === 'mode1' && state.mode1SubView === '1A') {
      draggingRadar = true;
      updateProbeFromEvent(e);
    } else if (state.activeMode === 'mode3' && state.mode3SubView === '3A') {
      trySelectAirMassFromEvent(e);
    } else if (state.activeMode === 'mode3' && state.mode3SubView === '3B') {
      orbitDrag = { kind: 'front', x: e.clientX, y: e.clientY, yaw: camera3d.frontYawDeg, pitch: camera3d.frontPitchDeg };
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.activeMode === 'mode4' && state.mode4SubView === '4B') {
      orbitDrag = { kind: 'cyc', x: e.clientX, y: e.clientY, yaw: camera3d.cycYawDeg, pitch: camera3d.cycPitchDeg };
      canvas.setPointerCapture?.(e.pointerId);
    }
  });
  canvas?.addEventListener('pointermove', (e) => {
    if (draggingRadar && state.activeMode === 'mode1' && state.mode1SubView === '1A') {
      updateProbeFromEvent(e);
    } else if (orbitDrag) {
      const dx = (e.clientX - orbitDrag.x) * 0.45;
      const dy = (e.clientY - orbitDrag.y) * 0.35;
      if (orbitDrag.kind === 'front') {
        camera3d.frontYawDeg = Math.max(-75, Math.min(75, orbitDrag.yaw - dx));
        camera3d.frontPitchDeg = Math.max(4, Math.min(72, orbitDrag.pitch + dy));
      } else {
        camera3d.cycYawDeg = Math.max(-85, Math.min(85, orbitDrag.yaw - dx));
        camera3d.cycPitchDeg = Math.max(8, Math.min(76, orbitDrag.pitch + dy));
      }
      drawFrame();
    }
  });
  const endRadarDrag = () => { draggingRadar = false; orbitDrag = null; };
  canvas?.addEventListener('pointerup', endRadarDrag);
  canvas?.addEventListener('pointercancel', endRadarDrag);
  canvas?.addEventListener('wheel', (e) => {
    const isFront = state.activeMode === 'mode3' && state.mode3SubView === '3B';
    const isCyc = state.activeMode === 'mode4' && state.mode4SubView === '4B';
    if (!isFront && !isCyc) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    if (isFront) camera3d.frontZoom = Math.max(0.68, Math.min(1.85, camera3d.frontZoom * factor));
    else camera3d.cycZoom = Math.max(0.68, Math.min(1.85, camera3d.cycZoom * factor));
    drawFrame();
  }, { passive: false });

  // Bidirectional layer sync
  document.querySelectorAll('[data-layer-sync]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.getAttribute('data-layer-sync');
      state.layers[k] = el.checked;
      document.querySelectorAll(`[data-layer-sync="${k}"]`).forEach((o) => { o.checked = el.checked; });
      drawFrame();
    });
  });

  // Display popover (anchored, click-outside & Esc dismiss)
  const dispBtn = document.getElementById('miDisplayBtn');
  const dispPop = document.getElementById('miDisplayPopover');
  const closePop = () => { if (dispPop) dispPop.hidden = true; dispBtn?.setAttribute('aria-expanded', 'false'); };
  dispBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dispPop.hidden;
    dispPop.hidden = !open;
    dispBtn.setAttribute('aria-expanded', String(open));
    if (open && dispPop) {
      const r = dispBtn.getBoundingClientRect();
      dispPop.style.top = `${Math.min(window.innerHeight - 150, Math.round(r.bottom + 8))}px`;
      dispPop.style.right = `${Math.max(12, Math.round(window.innerWidth - r.right))}px`;
    }
  });
  document.getElementById('miDisplayCloseBtn')?.addEventListener('click', closePop);
  document.addEventListener('click', (e) => {
    if (dispPop && !dispPop.hidden && !dispPop.contains(e.target) && e.target !== dispBtn && !dispBtn?.contains(e.target)) closePop();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (dispPop && !dispPop.hidden) {
      closePop();
    } else if (state.splitActive) {
      splitBtn?.click();
    }
  });

  // Split 50:50
  splitBtn?.addEventListener('click', () => {
    const next = !state.splitActive;
    state.splitActive = next;
    if (next && document.body.classList.contains('gg-sidebar-open')) {
      document.getElementById('ggSidebarCloseBtn')?.click();
    }
    document.body.classList.toggle('mi-split-active', next);
    splitBtn.setAttribute('aria-pressed', String(next));
    document.getElementById('panelCharts').hidden = !next && state.activeMode !== 'charts';
    invalidateMetrics();
    drawCurrent();
  });

  // Mechanism collapse (strict 2-way mutual exclusion with Mission HUD) & Mission HUD actions
  document.getElementById('miMechToggleBtn')?.addEventListener('click', (e) => {
    const body = document.getElementById('miMechBody');
    const hide = !body.hidden;
    if (!hide && activeMissionId) {
      activeMissionId = null;
      if (missionHud) missionHud.hidden = true;
      invalidateMetrics();
    }
    body.hidden = hide;
    e.currentTarget.textContent = hide ? 'ขยาย' : 'ย่อ';
    e.currentTarget.setAttribute('aria-expanded', String(!hide));
  });
  document.getElementById('miMissionHudCloseBtn')?.addEventListener('click', () => { activeMissionId = null; updateMissionHud(); invalidateMetrics(); drawCurrent(); });
  document.getElementById('miMissionHintBtn')?.addEventListener('click', () => {
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    missionHintViewed = true;
    const h = document.getElementById('miMissionHudHint');
    h.textContent = ev.mission.hintTh;
    h.hidden = false;
    syncMissionSolveButton();
    invalidateMetrics();
    drawCurrent();
  });
  document.getElementById('miMissionSolveBtn')?.addEventListener('click', () => {
    if (!canUnlockMissionSolve({ attempts: missionAttemptCount, hintViewed: missionHintViewed })) return;
    const ev = evaluateMission(activeMissionId, state);
    if (!ev) return;
    if (!ev.completed) markMissionAssisted(LAB_KEY, activeMissionId);
    missionSolveRevealed = true;
    state.radarTimeSec = 0;
    Object.assign(state, ev.mission.solvePatch);
    autoExpandAdvancedForPatch(ev.mission.solvePatch.mode1SubView || ev.mission.solvePatch.mode2SubView || ev.mission.solvePatch.mode3SubView || ev.mission.solvePatch.mode4SubView, ev.mission.solvePatch);
    syncControlsFromState();
    setMode(ev.mission.solvePatch.activeMode || state.activeMode);
  });

  // Transport dock
  document.getElementById('miPlayBtn')?.addEventListener('click', () => {
    const willPlay = !state.playing;
    setPlaying(willPlay);
    if (willPlay) recordSimInteract(LAB_KEY, 'run');
  });
  document.getElementById('miSpeedBtn')?.addEventListener('click', (e) => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    e.currentTarget.textContent = `${SPEEDS[state.speedIdx]}×`;
    if (state.playing) document.getElementById('miDockStatus').textContent = `กำลังเล่น (${SPEEDS[state.speedIdx]}×)`;
  });
  document.getElementById('miResetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    clearMissionAssisted(LAB_KEY);
    simTimeSec = 0;
    camera3d.frontYawDeg = -14; camera3d.frontPitchDeg = 18; camera3d.frontZoom = 1.0;
    camera3d.cycYawDeg = -18; camera3d.cycPitchDeg = 28; camera3d.cycZoom = 1.0;
    Object.assign(state, structuredClone(DEFAULT_STATE), {
      activeMode: state.activeMode,
      mode1SubView: state.mode1SubView,
      mode2SubView: state.mode2SubView,
      mode3SubView: state.mode3SubView,
      mode4SubView: state.mode4SubView
    });
    Object.assign(state.layers, getDefaultLayerVisibility(window.innerWidth, window.innerHeight));
    renderSubViewBar();
    syncContextualSidebar();
    syncControlsFromState();
    drawCurrent();
  });

  onWebGLContextChange((ev) => {
  if (ev === 'restored') drawCurrent();
});
registerDprSettleCallback(() => drawCurrent());
window.addEventListener('pagehide', () => {
    disposeWeatherDioramaEngine();
    disposeGlobeEngine();
  });

  const narrowSplitMq = window.matchMedia?.('(max-width: 1099px)');
  const enforceSplitViewportGuard = () => {
    if ((narrowSplitMq ? narrowSplitMq.matches : window.innerWidth < 1100) && state.splitActive) {
      state.splitActive = false;
      document.body.classList.remove('mi-split-active');
      splitBtn?.setAttribute('aria-pressed', 'false');
      const cp = document.getElementById('panelCharts');
      if (cp) cp.hidden = state.activeMode !== 'charts';
    }
  };
  narrowSplitMq?.addEventListener?.('change', () => {
    enforceSplitViewportGuard();
    invalidateMetrics();
    drawCurrent();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth < 1100) {
      document.body.classList.remove('gg-sidebar-collapsed');
    }
    enforceSplitViewportGuard();
    renderQuickControls();
    invalidateMetrics();
    drawCurrent();
  });
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => { invalidateMetrics(); drawCurrent(); });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Offline Glossary Popover (hover + click pin + keyboard focus/Escape + viewport clamp)
  const termPop = document.getElementById('miTermPopover');
  let activeTermBtn = null;
  let termOpenedByHover = false;
  const closeTermPop = () => {
    if (!termPop || termPop.hidden) return;
    termPop.hidden = true;
    activeTermBtn?.setAttribute('aria-expanded', 'false');
    activeTermBtn = null;
    termOpenedByHover = false;
  };
  const showTermPop = (trigger, fromHover = false) => {
    if (!termPop || !trigger) return;
    const entry = GLOSSARY_TERMS[trigger.getAttribute('data-term')];
    if (!entry) return;
    if (activeTermBtn && activeTermBtn !== trigger) activeTermBtn.setAttribute('aria-expanded', 'false');
    activeTermBtn = trigger;
    termOpenedByHover = fromHover;
    trigger.setAttribute('aria-expanded', 'true');
    const formulaHtml = entry.formulaLatex
      ? `<div class="mi-term-formula">${renderOfflineTexToHtml(entry.formulaLatex, false)}</div>`
      : '';
    termPop.innerHTML = `<strong>${entry.term} — ${entry.titleTh}</strong><p>${renderOfflineMixedHtml(entry.descTh)}</p>${formulaHtml}`;
    termPop.hidden = false;
    const tr = trigger.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 640;
    const popW = Math.min(286, Math.max(200, vw - 24));
    termPop.style.width = `${popW}px`;
    const popH = Math.max(72, termPop.getBoundingClientRect().height || 96);
    const left = Math.max(12, Math.min(vw - popW - 12, tr.left + tr.width * 0.5 - popW * 0.5));
    let top = tr.bottom + 8;
    if (top + popH > vh - 12) top = Math.max(12, tr.top - popH - 8);
    termPop.style.left = `${Math.round(left)}px`;
    termPop.style.top = `${Math.round(top)}px`;
  };
  document.querySelectorAll('[data-term]').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showTermPop(btn, true); });
    btn.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && termOpenedByHover) closeTermPop(); });
    btn.addEventListener('focus', () => showTermPop(btn, true));
    btn.addEventListener('blur', () => { if (termOpenedByHover) closeTermPop(); });
    btn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (activeTermBtn === btn && termPop && !termPop.hidden && !termOpenedByHover) closeTermPop();
      else showTermPop(btn, false);
    });
  });
  document.addEventListener('pointerdown', (e) => {
    if (termPop && !termPop.hidden && !termPop.contains(e.target) && !e.target?.closest?.('[data-term]')) closeTermPop();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTermPop(); });
  window.addEventListener('scroll', () => { if (termOpenedByHover) closeTermPop(); }, true);
  window.addEventListener('resize', closeTermPop);

  // Mobile bottom-sheet swipe-down-to-close gesture
  (function initSheetSwipe() {
    const sb = document.getElementById('controlSidebar');
    if (!sb) return;
    const surface = sb.querySelector('.gg-aurora-surface');
    const bodyEl = sb.querySelector('.gg-sidebar-body');
    const mql = window.matchMedia?.('(max-width: 1099px) and (min-height: 541px)');
    let tracking = false, dragging = false, sy = 0, sx = 0, st = 0, dyVal = 0;
    const resetVis = () => { sb.classList.remove('is-dragging-sheet'); sb.style.removeProperty('--sheet-drag-y'); };
    sb.addEventListener('touchstart', (e) => {
      if (!mql?.matches || !sb.classList.contains('is-open') || e.touches.length !== 1) return;
      const t = e.touches[0], tgt = e.target;
      const inHead = tgt instanceof Element && !tgt.closest('button,a,input,select') && (tgt.closest('.gg-sidebar-header') || (surface && t.clientY <= surface.getBoundingClientRect().top + 28));
      const inBodyTop = tgt instanceof Element && bodyEl?.contains(tgt) && bodyEl.scrollTop <= 0 && !tgt.closest('button,a,input,select,summary');
      if (!inHead && !inBodyTop) return;
      tracking = true; dragging = false; sx = t.clientX; sy = t.clientY; st = performance.now(); dyVal = 0;
    }, { passive: true });
    sb.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (!dragging) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (dy > 6 && dy > Math.abs(dx) * 1.15) { dragging = true; sb.classList.add('is-dragging-sheet'); }
        else { tracking = false; return; }
      }
      dyVal = Math.max(0, dy);
      sb.style.setProperty('--sheet-drag-y', `${dyVal.toFixed(1)}px`);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    sb.addEventListener('touchend', () => {
      if (!tracking) return;
      const vy = dyVal / Math.max(16, performance.now() - st);
      const shouldClose = dragging && (dyVal >= Math.min(84, (surface?.getBoundingClientRect().height || 360) * 0.24) || (dyVal >= 36 && vy >= 0.45));
      tracking = false; dragging = false; dyVal = 0; resetVis();
      if (shouldClose) document.getElementById('ggSidebarCloseBtn')?.click();
    }, { passive: true });
    sb.addEventListener('touchcancel', () => { tracking = false; dragging = false; dyVal = 0; resetVis(); }, { passive: true });
  }());

  const miBridgeParsed = parseSimBridgeParams(window.location.search || '', MI_BRIDGE_SCHEMA);
  if (miBridgeParsed.isEmbed) document.documentElement.classList.add('gg-embed-mode');
  if (miBridgeParsed.patch.activeMode) state.activeMode = miBridgeParsed.patch.activeMode;
  for (const [k, v] of Object.entries(miBridgeParsed.patch)) {
    if (k !== 'viewMode' && k !== 'g' && k !== 'activeMode' && k in state) state[k] = v;
  }

  function bindCopyQuizLinkButton(btnId, buildUrlFn) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const url = buildUrlFn();
      const ok = await copyTextToClipboard(url);
      const span = btn.querySelector('span');
      const prev = span ? span.textContent : '';
      if (span) span.textContent = ok ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกไม่สำเร็จ';
      btn.setAttribute('data-copied', ok ? '1' : '0');
      window.setTimeout(() => {
        if (span) span.textContent = prev || 'คัดลอกลิงก์ฝังข้อสอบ';
        btn.removeAttribute('data-copied');
      }, 1800);
    });
  }
  function updateEmbedOpenFullHref(btnId) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const isEmbed = document.documentElement.classList.contains('gg-embed-mode');
    btn.hidden = !isEmbed;
    if (isEmbed) btn.href = stripEmbedParam(window.location.href);
  }

  bindCopyQuizLinkButton('miCopyQuizLinkBtn', () => buildQuizEmbedUrl(window.location.href, { mode: state.activeMode, sub: state[`${state.activeMode}SubView`] || '', frontType: state.frontType, oktas: state.oktas, showIsobars: state.showIsobars ? 1 : 0 }));
  updateEmbedOpenFullHref('miEmbedOpenFullBtn');
  const miBridge = initBridgeMessenger({
    labSlug: LAB_KEY,
    onTheme({ colorMode }) {
      if (colorMode === 'light' || colorMode === 'dark') {
        document.documentElement.setAttribute('data-color-mode', colorMode);
        document.documentElement.classList.toggle('dark', colorMode === 'dark');
        cachedMetrics = null;
        drawCurrent();
      }
    }
  });
  miBridge.notifyReady(state.activeMode);
  renderOfflineStaticMath(document);
  document.body.classList.toggle('mi-stage-view', state.activeMode !== 'charts');
  syncShowAllParams(false);
  renderSubViewBar();
  syncContextualSidebar();
  syncControlsFromState();
  renderDiscoverLists();
  drawCurrent();
  loadGeoData().then(() => drawCurrent()).catch(() => {});
  document.fonts?.ready?.then(() => {
    invalidateMetrics();
    drawCurrent();
  });
  window.__miExportDiagramPng = () => {
    drawFrame({ printWhite: true });
    const url = canvas ? canvas.toDataURL('image/png') : '';
    drawFrame({ printWhite: false });
    return url;
  };
}