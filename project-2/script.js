"use strict";
/* 우주 탐사대 대작전 (Star Expedition) — 1단계: 게임 형태 갖추기
   메인 메뉴·레벨 선택·플레이 방법·일시정지, 레벨별 별점/최고 점수 저장(localStorage),
   10개 레벨, 탐사 장비 4종 특수 능력, 파괴 가능한 외계 기지, 반물질 폭발, 파티클, 효과음(WebAudio) */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
/* 고해상도 렌더링: 캔버스 내부 해상도를 표시 크기 x 기기 픽셀 비율(DPR)로 올려
   큰 화면/레티나에서 흐릿하게 확대되지 않게 한다. 게임 좌표계는 960x540 그대로이고
   draw() 시작에서 RENDER_SCALE만큼 스케일하므로 입력 좌표 변환(toGame)도 그대로다. */
let RENDER_SCALE = 2;
function fitCanvas() {
  try {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = rect.width > 0 ? (rect.width / W) * dpr : 2;
    RENDER_SCALE = Math.max(1, Math.min(3, scale));
    const pw = Math.round(W * RENDER_SCALE), ph = Math.round(H * RENDER_SCALE);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  } catch (e) { /* 크기 측정 불가 환경에서는 기본 2배 유지 */ }
}
window.addEventListener("resize", fitCanvas);
window.addEventListener("orientationchange", fitCanvas);
const W = 960, H = 540, GROUND = 500;
/* 비행 속도감 조정: 발사 속도를 TIME_SCALE배로 낮추고 중력을 그 제곱배로 낮추면
   궤적 모양과 착지 위치(사거리)는 그대로인 채 비행 시간만 1/TIME_SCALE배로 길어진다.
   0.88이면 속도는 12% 느려지고 비행 시간은 약 14% 길어진다.
   속도 기반 충돌 피해는 1/TIME_SCALE배로 보정해 파괴력이 약해지지 않게 한다. */
const TIME_SCALE = 0.88;
const GRAV = 0.45 * TIME_SCALE * TIME_SCALE; /* 0.45 -> 약 0.348 */
const LAUNCH = 0.19 * TIME_SCALE; /* 당김 거리→발사 속도 배율. 0.19 -> 약 0.167 (사거리는 동일) */
const SLING = { x: 190, y: 430 }; /* 최대한 당겨도 화면 왼쪽 밖으로 나가지 않게 앞쪽에 배치 */

/* 탐사 장비 4종 (내부 키는 기존 저장·레벨 데이터 호환을 위해 유지)
   strongVs: 상성 재질. 그 재질을 맞히면 피해 1.5배, 그 외에는 패널티 없이 기본 피해.
   탐사 로켓(red)은 만능형이라 상성이 없다. */
const BIRDS = {
  red:    { color: "#e8eef7", accent: "#e53935", r: 17, power: 1.0, name: "탐사 로켓", icon: "🚀", strongVs: null },
  blue:   { color: "#37c8d9", accent: "#1565c0", r: 13, power: 0.8, name: "삼중 탐사선", icon: "🛸", strongVs: "glass" },
  yellow: { color: "#ffb300", accent: "#e65100", r: 15, power: 0.9, name: "부스터 로켓", icon: "⚡", strongVs: "wood" },
  black:  { color: "#4527a0", accent: "#e040fb", r: 19, power: 1.5, name: "반물질 위성", icon: "🛰️", strongVs: "stone" },
};
/* 재질 3단계 통일: 1단계 약함(얼음 결정) / 2단계 중간(우주 합금) / 3단계 강함(암석).
   반물질 폭탄은 단계가 없는 특수 재질(연쇄 폭발)로 분리한다.
   점수: 외계인 1,000 / 얼음 결정 100 / 우주 합금 150 / 암석 250 / 반물질 폭탄 500 / 남은 장비 보너스 2,000
   (재료 내부 키는 기존 레벨 데이터 호환을 위해 유지) */
const MATERIALS = {
  glass: { hp: 25,  tier: 1, tierName: "약함", color: "#b8ecff", edge: "#62b6d6", score: 100, name: "얼음 결정" },
  wood:  { hp: 60,  tier: 2, tierName: "중간", color: "#5b7fa6", edge: "#2f4356", score: 150, name: "우주 합금" },
  stone: { hp: 140, tier: 3, tierName: "강함", color: "#77675c", edge: "#33291f", score: 250, name: "암석" },
  tnt:   { hp: 10,  tier: 0, tierName: "특수", color: "#6a1b9a", edge: "#e040fb", score: 500, name: "반물질 폭탄" },
};
/* 상성 피해 배율: 상성 재질이면 1.5배, 아니면 1배(패널티 없음 → 기존 밸런스 유지) */
const AFFINITY_BONUS = 1.5;
function damageMultiplier(craftType, materialKey) {
  const spec = BIRDS[craftType];
  return spec && spec.strongVs === materialKey ? AFFINITY_BONUS : 1;
}
const PIG_SCORE = 1000, BIRD_BONUS = 2000;

/* 블록: [x, y, w, h, 재질]  (x,y = 중심) / 외계인: [x, y, 반지름] */
const LEVELS = [
  { name: "착륙 지점", birds: ["red", "red", "blue"],
    blocks: [
      [700,470,16,60,"wood"],[760,470,16,60,"wood"],[730,432,110,14,"wood"],
      [730,402,16,46,"glass"],[730,372,80,12,"wood"],
      [850,470,16,60,"wood"],[850,432,70,14,"glass"],
    ],
    pigs: [[730,478,20],[730,345,17],[850,478,18]] },
  { name: "쌍둥이 안테나 탑", birds: ["blue", "yellow", "red", "black"],
    blocks: [
      [640,470,16,60,"glass"],[700,470,16,60,"glass"],[670,432,110,14,"wood"],
      [670,400,16,50,"wood"],[670,368,90,12,"glass"],
      [790,462,18,76,"wood"],[850,462,18,76,"wood"],[820,416,110,14,"stone"],
      [820,386,44,44,"tnt"],[820,350,90,12,"wood"],
    ],
    pigs: [[670,478,20],[670,342,16],[820,478,21],[820,322,15]] },
  { name: "암석 기지", birds: ["yellow", "black", "blue", "red", "black"],
    blocks: [
      [600,455,18,90,"stone"],[660,455,18,90,"stone"],[630,402,110,14,"stone"],
      [630,368,50,50,"tnt"],[630,334,100,12,"wood"],
      [760,470,16,60,"wood"],[820,470,16,60,"wood"],[790,432,110,14,"glass"],
      [790,402,16,46,"glass"],[790,372,80,12,"wood"],
      [900,455,18,90,"stone"],[900,402,70,14,"stone"],[900,368,44,44,"tnt"],
    ],
    pigs: [[630,476,22],[630,308,16],[790,478,19],[790,345,15],[900,476,20]] },
  { name: "궤도 다리", birds: ["yellow", "red", "blue", "black", "red"],
    blocks: [
      [600,455,22,90,"stone"],[840,455,22,90,"stone"],[720,403,300,14,"wood"],
      [660,470,16,60,"glass"],[780,470,16,60,"glass"],
      [630,374,44,44,"tnt"],[810,374,44,44,"tnt"],[720,345,240,14,"wood"],
    ],
    pigs: [[700,481,19],[750,481,19],[720,380,16],[720,321,17]] },
  { name: "피라미드 기지", birds: ["blue", "black", "yellow", "red", "black", "blue"],
    blocks: [
      [610,482,70,36,"stone"],[690,482,70,36,"wood"],[770,482,70,36,"wood"],[850,482,70,36,"stone"],
      [650,446,70,36,"glass"],[730,446,44,44,"tnt"],[810,446,70,36,"glass"],
      [690,410,70,36,"wood"],[770,410,70,36,"wood"],
      [730,374,70,36,"glass"],
    ],
    pigs: [[530,481,19],[625,412,16],[835,412,16],[730,340,16],[915,482,18]] },
  { name: "삼중 관측탑", birds: ["black", "yellow", "blue", "red", "black", "red"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"wood"],
      [555,364,44,44,"tnt"],[590,360,16,52,"glass"],[590,327,90,14,"wood"],
      [698,450,18,100,"wood"],[762,450,18,100,"wood"],[730,393,110,14,"stone"],
      [695,364,44,44,"tnt"],[730,360,16,52,"glass"],[730,327,90,14,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"wood"],
      [835,364,44,44,"tnt"],[870,360,16,52,"glass"],[870,327,90,14,"wood"],
    ],
    pigs: [[590,481,19],[730,481,19],[870,481,19],[590,303,17],[730,303,17],[870,303,17]] },
  { name: "계단 기지", birds: ["yellow", "blue", "red", "black", "red", "yellow"],
    blocks: [
      [600,482,70,36,"stone"],[680,482,70,36,"wood"],[760,482,70,36,"wood"],[840,482,70,36,"stone"],
      [680,446,70,36,"glass"],[760,446,44,44,"tnt"],[840,446,70,36,"glass"],
      [760,410,70,36,"wood"],[840,410,70,36,"wood"],
      [840,374,70,36,"glass"],
    ],
    pigs: [[530,481,19],[600,448,16],[700,412,16],[840,340,16],[915,482,18]] },
  { name: "얼음 결정 돔", birds: ["blue", "blue", "yellow", "red", "black"],
    blocks: [
      [610,470,16,60,"glass"],[670,470,16,60,"glass"],[640,432,110,14,"wood"],
      [640,402,16,46,"glass"],[640,372,80,12,"glass"],
      [770,462,18,76,"glass"],[850,462,18,76,"glass"],[810,416,110,14,"wood"],
      [810,386,44,44,"tnt"],[810,358,90,12,"glass"],
    ],
    pigs: [[640,478,20],[640,351,15],[725,482,18],[810,478,21],[810,337,15]] },
  { name: "사령관의 다리", birds: ["yellow", "black", "blue", "red", "black", "red"],
    blocks: [
      [580,455,22,90,"stone"],[880,455,22,90,"stone"],[730,403,340,14,"wood"],
      [660,470,16,60,"glass"],[800,470,16,60,"glass"],
      [640,374,44,44,"tnt"],[820,374,44,44,"tnt"],[730,345,260,14,"wood"],
    ],
    pigs: [[700,481,19],[760,481,19],[730,380,16],[730,321,17],[925,482,18]] },
  { name: "외계 사령부", birds: ["black", "yellow", "blue", "red", "black", "yellow", "black"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"wood"],
      [555,364,44,44,"tnt"],[590,360,16,52,"glass"],[590,327,90,14,"wood"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [695,364,44,44,"tnt"],[730,360,16,52,"glass"],[730,327,90,14,"stone"],
      [730,294,16,52,"stone"],[730,261,90,14,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"wood"],
      [835,364,44,44,"tnt"],[870,360,16,52,"glass"],[870,327,90,14,"wood"],
    ],
    pigs: [[590,481,19],[660,482,18],[730,481,19],[870,481,19],[590,303,17],[870,303,17],[730,238,16]] },
];

/* 레벨마다 다른 행성 배경 테마 (레벨 순서와 1:1 대응).
   하늘·성운·별 밀도·먼 행성·달·산 능선·지표면 색을 바꿔 레벨이 바뀔 때마다
   다른 행성에 온 느낌을 준다. 하늘은 어둡게 유지해 구조물·캐릭터 시인성을 지킨다. */
const THEMES = [
  { name: "푸른 행성", sky: ["#070b24", "#141b45", "#2a2356"], nebula: ["rgba(106,27,154,.20)", "rgba(21,101,192,.18)", "rgba(0,137,123,.12)"],
    stars: 130, planet: { x: 862, y: 78, r: 42, colors: ["#b39ddb", "#7e57c2", "#4527a0"], ring: "rgba(209,196,233,.8)" },
    moon: { x: 84, y: 66, r: 24, color: "#cfd8dc" }, mountain: "rgba(38,32,84,.85)",
    ground: "#4a4368", groundTop: "#5d5484", crater: "rgba(20,16,45,.45)" },
  { name: "붉은 사막 행성", sky: ["#1a0710", "#3d1020", "#6d2430"], nebula: ["rgba(183,28,28,.20)", "rgba(230,81,0,.14)", "rgba(106,27,154,.10)"],
    stars: 70, planet: { x: 120, y: 84, r: 34, colors: ["#ffccbc", "#e64a19", "#7f1d1d"], ring: null },
    moon: { x: 880, y: 60, r: 17, color: "#e8c39e" }, mountain: "rgba(74,26,32,.9)",
    ground: "#6d3b2e", groundTop: "#8a5240", crater: "rgba(40,14,10,.5)" },
  { name: "얼음 행성", sky: ["#04121f", "#0a2a44", "#16425f"], nebula: ["rgba(0,172,193,.18)", "rgba(41,182,246,.14)", "rgba(124,77,255,.10)"],
    stars: 110, planet: { x: 850, y: 92, r: 38, colors: ["#e1f5fe", "#4fc3f7", "#1565c0"], ring: "rgba(179,229,252,.75)" },
    moon: { x: 96, y: 58, r: 20, color: "#eceff1" }, mountain: "rgba(18,52,80,.88)",
    ground: "#3d5a74", groundTop: "#7fa8c4", crater: "rgba(10,32,52,.5)" },
  { name: "보라 성운", sky: ["#12042b", "#2a0a52", "#451b7a"], nebula: ["rgba(224,64,251,.22)", "rgba(124,77,255,.20)", "rgba(255,64,129,.12)"],
    stars: 160, planet: { x: 868, y: 70, r: 30, colors: ["#f3e5f5", "#ba68c8", "#6a1b9a"], ring: "rgba(255,128,255,.7)" },
    moon: { x: 76, y: 88, r: 15, color: "#d1c4e9" }, mountain: "rgba(46,16,92,.9)",
    ground: "#3d2a63", groundTop: "#5b4391", crater: "rgba(24,8,52,.5)" },
  { name: "황혼 행성", sky: ["#160a2e", "#3c1750", "#7a2e4f"], nebula: ["rgba(255,112,67,.18)", "rgba(171,71,188,.16)", "rgba(255,193,7,.08)"],
    stars: 60, planet: { x: 858, y: 96, r: 48, colors: ["#ffe0b2", "#fb8c00", "#bf360c"], ring: null },
    moon: { x: 92, y: 62, r: 19, color: "#f3e5d8" }, mountain: "rgba(64,28,66,.9)",
    ground: "#503a52", groundTop: "#70536e", crater: "rgba(34,16,38,.5)" },
  { name: "에메랄드 행성", sky: ["#03170f", "#07301f", "#0d4d33"], nebula: ["rgba(0,200,140,.16)", "rgba(0,137,123,.18)", "rgba(104,255,190,.08)"],
    stars: 90, planet: { x: 128, y: 76, r: 36, colors: ["#ccffec", "#26a69a", "#00695c"], ring: "rgba(167,255,235,.65)" },
    moon: { x: 872, y: 64, r: 21, color: "#d7f0e4" }, mountain: "rgba(10,54,40,.9)",
    ground: "#2e4f42", groundTop: "#48755f", crater: "rgba(6,30,22,.5)" },
  { name: "장미 행성", sky: ["#1d0520", "#3d0a3a", "#64184f"], nebula: ["rgba(255,64,129,.20)", "rgba(240,98,146,.14)", "rgba(124,77,255,.12)"],
    stars: 120, planet: { x: 864, y: 82, r: 40, colors: ["#fce4ec", "#ec407a", "#880e4f"], ring: "rgba(248,187,217,.75)" },
    moon: { x: 88, y: 70, r: 17, color: "#f8e1ee" }, mountain: "rgba(72,20,66,.9)",
    ground: "#54304e", groundTop: "#75506c", crater: "rgba(40,12,38,.5)" },
  { name: "황금 행성", sky: ["#171003", "#33200a", "#573a14"], nebula: ["rgba(255,179,0,.16)", "rgba(230,81,0,.12)", "rgba(255,213,79,.08)"],
    stars: 55, planet: { x: 116, y: 88, r: 32, colors: ["#fff8e1", "#ffb300", "#e65100"], ring: null },
    moon: { x: 878, y: 58, r: 16, color: "#f5e6c8" }, mountain: "rgba(74,50,20,.9)",
    ground: "#5c4a2c", groundTop: "#7d663f", crater: "rgba(42,30,12,.5)" },
  { name: "심해 행성", sky: ["#01081c", "#041c3a", "#073763"], nebula: ["rgba(0,176,255,.16)", "rgba(0,229,255,.10)", "rgba(41,98,255,.14)"],
    stars: 145, planet: { x: 856, y: 74, r: 44, colors: ["#b3e5fc", "#039be5", "#01579b"], ring: "rgba(129,212,250,.7)" },
    moon: { x: 82, y: 60, r: 23, color: "#cfe8f5" }, mountain: "rgba(6,36,70,.9)",
    ground: "#274b66", groundTop: "#3f6d8c", crater: "rgba(4,22,42,.5)" },
  { name: "용암 행성", sky: ["#12030a", "#2b0714", "#4d0d1c"], nebula: ["rgba(255,61,0,.20)", "rgba(213,0,0,.14)", "rgba(255,145,0,.10)"],
    stars: 80, planet: { x: 866, y: 80, r: 46, colors: ["#ffccbc", "#d84315", "#4e0e0e"], ring: "rgba(255,138,101,.65)" },
    moon: { x: 90, y: 64, r: 18, color: "#e6cfc4" }, mountain: "rgba(52,14,24,.92)",
    ground: "#47262b", groundTop: "#6b3a3a", crater: "rgba(255,87,34,.35)" },
];
function currentTheme() { return THEMES[levelIdx % THEMES.length]; }

let levelIdx = 0, score = 0, levelStartScore = 0, queue = [], blocks = [], pigs = [],
    projectiles = [], particles = [], floaters = [],
    aiming = null, flying = null, state = "aim", settleTimer = 0,
    shake = 0, starField = [], camX = 0, banner = null;
/* 화면 상태: "menu" | "levels" | "how" | "game". 게임 화면에서만 물리가 돈다. */
let screen = "menu", paused = false;
/* 실패 연출(외계인 비웃기): 말풍선 상태. 게임 진행은 막지 않는다. */
let taunt = null; /* { pig, text, until } */
const TAUNT_PHRASES = ["히히!", "빗나갔다!", "그걸로 되겠어?", "아슬아슬~", "다음엔 맞혀 봐!", "기지 튼튼하지?"];

/* ---------- 진행 저장 (레벨별 별·최고 점수, 전체 최고, 소리 설정) ----------
   기존 키 "slingshot-siege-best"(전체 최고 점수)는 읽어서 마이그레이션하고,
   신규 키 "slingshot-siege-progress-v1"에 통합 저장한다. 기존 키도 함께 갱신해
   옛 버전으로 돌아가도 최고 점수가 유지된다. */
const PROGRESS_KEY = "slingshot-siege-progress-v1";
const LEGACY_BEST_KEY = "slingshot-siege-best";
function loadProgress() {
  const empty = { levels: {}, bestTotal: 0, soundOn: true };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      return { levels: data.levels || {}, bestTotal: Number(data.bestTotal) || 0,
               soundOn: data.soundOn !== false };
    }
    const legacy = Number(localStorage.getItem(LEGACY_BEST_KEY)) || 0;
    if (legacy) empty.bestTotal = legacy;
  } catch (e) { /* 저장 불가 환경에서는 이번 세션만 유지 */ }
  return empty;
}
let progress = loadProgress();
let bestScore = progress.bestTotal;
let soundOn = progress.soundOn;
function saveProgress() {
  progress.bestTotal = Math.max(progress.bestTotal, bestScore);
  progress.soundOn = soundOn;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    localStorage.setItem(LEGACY_BEST_KEY, String(progress.bestTotal));
  } catch (e) { /* 저장 불가 환경에서는 이번 세션만 유지 */ }
}
function levelRecord(idx) { return progress.levels[idx] || { best: 0, stars: 0, cleared: false }; }
function totalStars() {
  return LEVELS.reduce((sum, _lv, i) => sum + (levelRecord(i).stars || 0), 0);
}
function isUnlocked(idx) {
  if (idx === 0) return true;
  return !!levelRecord(idx - 1).cleared || !!levelRecord(idx).cleared;
}
/* 이어하기 지점: 열려 있는 가장 높은 미클리어 레벨 (전부 클리어면 마지막 레벨) */
function continueLevel() {
  for (let i = LEVELS.length - 1; i >= 0; i--)
    if (isUnlocked(i) && !levelRecord(i).cleared) return i;
  return LEVELS.length - 1;
}
/* 레벨 시작 점수 = 앞 레벨들의 최고 점수 합 (누적 점수가 의미를 갖게) */
function scoreBeforeLevel(idx) {
  let sum = 0;
  for (let i = 0; i < idx; i++) sum += levelRecord(i).best || 0;
  return sum;
}
/* 별 기준: 클리어=1개, 외계인 점수+1,500=2개, 외계인 점수+3,500=3개.
   예) 레벨 1(외계인 3명): 4,500점 2개, 6,500점 3개.
   장비를 아낄수록 보너스(개당 2,000)가 커서 별이 오른다. */
function starThresholds(idx) {
  const pigScore = LEVELS[idx].pigs.length * PIG_SCORE;
  return { two: pigScore + 1500, three: pigScore + 3500 };
}
function starsForScore(idx, levelScore) {
  const t = starThresholds(idx);
  return levelScore >= t.three ? 3 : levelScore >= t.two ? 2 : 1;
}

/* 배경 별: 위치는 고정 시드처럼 흩뿌리고, 반짝임 위상만 다르게.
   테마의 별 밀도(stars)만큼만 그려 레벨마다 밀도가 달라진다. */
for (let i = 0; i < 160; i++)
  starField.push({ x: Math.random() * W, y: Math.random() * (GROUND - 60),
                   r: 0.6 + Math.random() * 1.7, phase: Math.random() * Math.PI * 2 });

/* ---------- 효과음 ---------- */
let audioCtx = null;
function ensureAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
function beep(freq, dur, type = "sine", vol = 0.15, slide = 0) {
  if (!soundOn) return;
  try {
    if (!ensureAudio()) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* 소리 없이 진행 */ }
}

/* ---------- 배경 음악: 잔잔한 외계 행성 앰비언트 (WebAudio 생성, 외부 음원 없음) ----------
   느리게 겹치는 패드 코드(Am9-Fmaj7-Cmaj7-Gadd9) 위에 맑은 벨 아르페지오가
   가끔 울린다. 볼륨은 효과음보다 훨씬 낮게 유지한다.
   브라우저 정책상 첫 사용자 입력(클릭/터치/키) 후에만 시작하고,
   소리 켜기/끄기 토글과 저장 설정을 그대로 따른다. 메뉴와 게임 모두에서 흐른다. */
const MUSIC_CHORDS = [
  [110.00, 164.81, 261.63, 493.88], /* Am9 */
  [87.31, 174.61, 220.00, 329.63],  /* Fmaj7 */
  [130.81, 196.00, 246.94, 392.00], /* Cmaj7 */
  [98.00, 146.83, 293.66, 440.00],  /* Gadd9 */
];
const MUSIC_NOTES = [440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50]; /* A 단조 펜타토닉 */
let musicPlaying = false, musicWanted = false, musicChordIdx = 0;
let musicMaster = null, musicFilter = null, musicEcho = null;
let padTimer = null, bellTimer = null;
function buildMusicNodes() {
  if (musicMaster) return;
  musicMaster = audioCtx.createGain();
  musicMaster.gain.value = 0;
  musicMaster.connect(audioCtx.destination);
  musicFilter = audioCtx.createBiquadFilter(); /* 패드를 부드럽게 */
  musicFilter.type = "lowpass"; musicFilter.frequency.value = 850; musicFilter.Q.value = 0.4;
  musicFilter.connect(musicMaster);
  const delay = audioCtx.createDelay(1.5); /* 우주 공간감 에코 */
  delay.delayTime.value = 0.42;
  const feedback = audioCtx.createGain(); feedback.gain.value = 0.28;
  const echoOut = audioCtx.createGain(); echoOut.gain.value = 0.35;
  delay.connect(feedback); feedback.connect(delay);
  delay.connect(echoOut); echoOut.connect(musicMaster);
  musicEcho = delay;
}
function schedulePad() {
  if (!musicPlaying) return;
  const chord = MUSIC_CHORDS[musicChordIdx++ % MUSIC_CHORDS.length];
  const t = audioCtx.currentTime, dur = 9; /* 코드 하나 9초, 다음 코드와 겹쳐 크로스페이드 */
  for (const freq of chord) {
    for (const detune of [-4, 4]) { /* 살짝 어긋난 두 음으로 풍성하게 */
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "triangle"; o.frequency.value = freq; o.detune.value = detune;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.011, t + 3.2);
      g.gain.setValueAtTime(0.011, t + dur - 1.2);
      g.gain.linearRampToValueAtTime(0, t + dur + 1.6);
      o.connect(g).connect(musicFilter);
      o.start(t); o.stop(t + dur + 1.8);
    }
  }
  padTimer = setTimeout(schedulePad, (dur - 1.6) * 1000);
}
function playBell(freq, vol) {
  const t = audioCtx.currentTime;
  for (const [mult, ratio] of [[1, 1], [2, 0.32], [3.01, 0.1]]) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * ratio, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    o.connect(g); g.connect(musicMaster); g.connect(musicEcho);
    o.start(t); o.stop(t + 3);
  }
}
function scheduleBell() {
  if (!musicPlaying) return;
  if (Math.random() < 0.88) {
    const idx = Math.floor(Math.pow(Math.random(), 1.4) * MUSIC_NOTES.length);
    playBell(MUSIC_NOTES[idx], 0.034);
    if (Math.random() < 0.22) /* 가끔 화음으로 한 음 더 */
      setTimeout(() => { if (musicPlaying) playBell(MUSIC_NOTES[Math.min(idx + 2, MUSIC_NOTES.length - 1)], 0.02); }, 340);
  }
  bellTimer = setTimeout(scheduleBell, 1500 + Math.random() * 2300);
}
function startMusic() {
  if (!soundOn) return; /* 저장된 소리 설정 존중 */
  musicWanted = true;
  if (musicPlaying) return;
  if (!ensureAudio()) return;
  buildMusicNodes();
  musicPlaying = true;
  const t = audioCtx.currentTime;
  musicMaster.gain.cancelScheduledValues(t);
  musicMaster.gain.setValueAtTime(musicMaster.gain.value, t);
  musicMaster.gain.linearRampToValueAtTime(1, t + 1.6); /* 서서히 페이드 인 */
  schedulePad();
  bellTimer = setTimeout(scheduleBell, 900);
}
function stopMusic() {
  musicPlaying = false;
  if (padTimer) { clearTimeout(padTimer); padTimer = null; }
  if (bellTimer) { clearTimeout(bellTimer); bellTimer = null; }
  if (musicMaster && audioCtx) {
    const t = audioCtx.currentTime;
    musicMaster.gain.cancelScheduledValues(t);
    musicMaster.gain.setValueAtTime(musicMaster.gain.value, t);
    musicMaster.gain.linearRampToValueAtTime(0, t + 0.6); /* 부드럽게 페이드 아웃 */
  }
}
/* 첫 사용자 입력 후 음악 시작 (브라우저 자동재생 정책) */
document.addEventListener("pointerdown", startMusic);
document.addEventListener("keydown", startMusic);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopMusic();
  else if (musicWanted) startMusic();
});

/* ---------- 레벨 ---------- */
function loadLevel(idx) {
  const lv = LEVELS[idx];
  queue = [...lv.birds];
  blocks = lv.blocks.map(([x, y, w, h, m]) => ({ x, y, w, h, m, hp: MATERIALS[m].hp, vy: 0, vx: 0, angle: 0, av: 0, dead: false }));
  pigs = lv.pigs.map(([x, y, r]) => ({ x, y, r, hp: 40, vy: 0, vx: 0, angle: 0, av: 0, dead: false, blink: Math.random() * 200, hop: 0 }));
  projectiles = []; particles = []; floaters = []; taunt = null;
  flying = null; aiming = null; state = "aim"; settleTimer = 0;
  document.getElementById("overlay").classList.add("hidden");
  camX = 0;
  banner = { text: "레벨 " + (idx + 1) + (lv.name ? " · " + lv.name : ""),
             sub: "🪐 " + THEMES[idx % THEMES.length].name, life: 110 };
  updateHud();
}
function updateHud() {
  document.getElementById("levelLabel").textContent = (levelIdx + 1) + " / " + LEVELS.length;
  document.getElementById("scoreLabel").textContent = score.toLocaleString();
  document.getElementById("bestLabel").textContent = Math.max(bestScore, score).toLocaleString();
  document.getElementById("birdsLabel").textContent = queue.map(b => BIRDS[b].icon).join("") || "—";
}
function addScore(n, x, y) {
  score += n;
  floaters.push({ x, y, text: "+" + n, life: 50 });
  updateHud();
}

/* ---------- 폭발·파괴 ---------- */
function burst(x, y, color, n = 16, speed = 4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5,
                     life: 30 + Math.random() * 30, color, r: 2 + Math.random() * 4 });
  }
}
/* 구조물 연쇄 붕괴 연출: 먼지(느리게 퍼지며 커짐)와 파편(회전하는 조각) */
function dustBurst(x, y, n = 10) {
  for (let i = 0; i < n; i++) {
    particles.push({ kind: "dust", x: x + (Math.random() - 0.5) * 36, y: y - Math.random() * 6,
                     vx: (Math.random() - 0.5) * 1.6, vy: -0.4 - Math.random() * 0.9,
                     life: 34 + Math.random() * 26, color: "rgba(196,188,220,.5)", r: 5 + Math.random() * 7 });
  }
}
function debrisBurst(x, y, color, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3.6;
    particles.push({ kind: "debris", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2,
                     life: 36 + Math.random() * 26, color, r: 3 + Math.random() * 5,
                     angle: Math.random() * Math.PI, av: (Math.random() - 0.5) * 0.35 });
  }
}
let rings = []; /* 폭발 충격파 링 */
function shockRing(x, y, maxR, color = "rgba(255,180,90,.8)") {
  rings.push({ x, y, r: 8, maxR, life: 22, color });
}
function explode(x, y, radius, dmg) {
  shake = Math.max(shake, 10);
  shockRing(x, y, radius);
  burst(x, y, "#ff9800", 42, 7); burst(x, y, "#f44336", 26, 5); burst(x, y, "#9e9e9e", 20, 3);
  dustBurst(x, Math.min(y + 30, GROUND - 4), 14);
  beep(90, 0.5, "sawtooth", 0.25, -60);
  for (const b of blocks) {
    if (b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < radius) { damageBlock(b, dmg * (1 - d / radius) + 20);
      b.vx += (b.x - x) / (d + 20) * 7 * TIME_SCALE; b.vy -= 3.5 * TIME_SCALE; b.av += (Math.random() - 0.5) * 0.22 * TIME_SCALE; }
  }
  for (const p of pigs) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < radius) { damagePig(p, dmg * (1 - d / radius) + 25);
      p.vx += (p.x - x) / (d + 20) * 8 * TIME_SCALE; p.vy -= 4 * TIME_SCALE; p.av += (Math.random() - 0.5) * 0.3 * TIME_SCALE; }
  }
}
function damageBlock(b, dmg) {
  if (b.dead) return;
  b.hp -= dmg;
  if (b.hp <= 0) {
    b.dead = true;
    addScore(MATERIALS[b.m].score, b.x, b.y - 14);
    burst(b.x, b.y, MATERIALS[b.m].color, 14, 4);
    debrisBurst(b.x, b.y, MATERIALS[b.m].color, 9);
    dustBurst(b.x, Math.min(b.y + b.h / 2, GROUND - 4), 7);
    beep(180, 0.15, "square", 0.08, -80);
    if (b.m === "tnt") setTimeout(() => explode(b.x, b.y, 130, 160), 60);
  }
}
function damagePig(p, dmg) {
  if (p.dead) return;
  p.hp -= dmg;
  if (p.hp <= 0) {
    p.dead = true;
    addScore(PIG_SCORE, p.x, p.y - 24);
    burst(p.x, p.y, "#b388ff", 24, 4.5);
    beep(700, 0.25, "sine", 0.15, 500);
  }
}

/* ---------- 발사 ---------- */
function launch(dx, dy) {
  const type = queue.shift();
  const spec = BIRDS[type];
  const p = { type, x: SLING.x, y: SLING.y, vx: dx, vy: dy, r: spec.r,
              abilityUsed: false, rest: 0, trail: [] };
  projectiles.push(p);
  flying = p; state = "fly"; settleTimer = 0;
  beep(500, 0.3, "sine", 0.12, 600);
  updateHud();
}
function useAbility() {
  const p = flying;
  if (!p || p.abilityUsed || state !== "fly") return;
  p.abilityUsed = true;
  if (p.type === "blue") {
    for (const off of [-2.2 * TIME_SCALE, 2.2 * TIME_SCALE]) {
      projectiles.push({ ...p, vy: p.vy + off, abilityUsed: true, trail: [] });
    }
    beep(900, 0.2, "sine", 0.12, 400);
  } else if (p.type === "yellow") {
    const s = Math.hypot(p.vx, p.vy) || 1;
    p.vx += (p.vx / s) * 9 * TIME_SCALE; p.vy += (p.vy / s) * 9 * TIME_SCALE;
    burst(p.x, p.y, "#fdd835", 14, 3);
    beep(400, 0.25, "sawtooth", 0.1, 800);
  } else if (p.type === "black") {
    explode(p.x, p.y, 125, 170);
    p.rest = 999;
  }
}

/* ---------- 물리 ---------- */
function circleRectHit(c, b) {
  const nx = Math.max(b.x - b.w / 2, Math.min(c.x, b.x + b.w / 2));
  const ny = Math.max(b.y - b.h / 2, Math.min(c.y, b.y + b.h / 2));
  return Math.hypot(c.x - nx, c.y - ny) < c.r;
}
function stepProjectile(p) {
  p.vy += GRAV;
  p.x += p.vx; p.y += p.vy;
  p.trail.push({ x: p.x, y: p.y });
  if (p.trail.length > 43) p.trail.shift(); /* 속도가 느려진 만큼 잔상 개수를 늘려 궤도 길이 유지 */
  const speed = Math.hypot(p.vx, p.vy);
  const spec = BIRDS[p.type];

  for (const b of blocks) {
    if (b.dead || !circleRectHit(p, b)) continue;
    const mult = damageMultiplier(p.type, b.m); /* 상성 재질이면 1.5배, 아니면 기본 */
    if (mult > 1 && speed > 3 * TIME_SCALE)
      floaters.push({ x: b.x, y: b.y - b.h / 2 - 10, text: "상성!", life: 42 });
    damageBlock(b, speed / TIME_SCALE * 9 * spec.power * mult); /* 속도 저하분 보정 */
    b.av += ((p.y - b.y) * p.vx - (p.x - b.x) * p.vy) * 0.00045 * spec.power;
    b.vx += p.vx * 0.16 * spec.power;
    if (b.dead) { p.vx *= 0.72; p.vy *= 0.72; }
    else { p.vx *= -0.25; p.vy *= 0.4; p.x += p.vx * 2; }
    if (p.type === "black" && !p.abilityUsed) { p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999; }
  }
  for (const pig of pigs) {
    if (pig.dead) continue;
    if (Math.hypot(p.x - pig.x, p.y - pig.y) < p.r + pig.r) {
      damagePig(pig, speed / TIME_SCALE * 10 * spec.power + 15);
      pig.vx += p.vx * 0.35; pig.av += p.vx * 0.012;
      p.vx *= 0.55; p.vy *= 0.55;
      if (p.type === "black" && !p.abilityUsed) { p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999; }
    }
  }
  if (p.y + p.r > GROUND) {
    p.y = GROUND - p.r;
    p.vy *= -0.35; p.vx *= 0.65;
    if (Math.abs(p.vy) < 1.2 * TIME_SCALE) p.vy = 0;
    if (p.type === "black" && !p.abilityUsed && speed > 6 * TIME_SCALE) {
      p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999;
    }
  }
  if (speed < 0.9 * TIME_SCALE && p.y + p.r >= GROUND - 1) p.rest++; else if (p.rest < 900) p.rest = 0;
  if (p.x > W + 60 || p.x < -60) p.rest = 999;
}
/* 받침이 사라진 블록·외계인은 떨어지고, 착지 충격으로 피해 */
function stepFalling(obj, halfH, onLand) {
  const bottom = obj.y + halfH;
  let support = GROUND;
  for (const b of blocks) {
    if (b.dead || b === obj) continue;
    const overlapX = Math.abs(b.x - obj.x) < (b.w / 2 + (obj.w ? obj.w / 2 : obj.r) - 4);
    const top = b.y - b.h / 2;
    if (overlapX && top >= bottom - 6 && top < support) support = top;
  }
  obj.x += obj.vx || 0;
  obj.vx = (obj.vx || 0) * Math.pow(0.92, TIME_SCALE);
  obj.angle = (obj.angle || 0) + (obj.av || 0);
  obj.av = (obj.av || 0) * Math.pow(0.94, TIME_SCALE);
  if (bottom < support - 1) {
    obj.vy += GRAV; obj.y += obj.vy;
    if (obj.y + halfH >= support) {
      obj.y = support - halfH;
      if (obj.vy > 5 * TIME_SCALE) onLand((obj.vy / TIME_SCALE - 4) * 14); /* 낙하 속도 저하분 보정 */
      if (Math.abs(obj.av) > 0.02 * TIME_SCALE) obj.av *= -0.35; else obj.av = 0;
      obj.vy = 0;
    }
  } else {
    obj.vy = 0;
    /* 착지 후 가까운 직각으로 서서히 정렬 */
    const target = Math.round(obj.angle / (Math.PI / 2)) * (Math.PI / 2);
    obj.angle += (target - obj.angle) * (1 - Math.pow(1 - 0.08, TIME_SCALE));
  }
}
function step() {
  if (shake > 0) shake *= 0.85;
  /* 화면 고정: 카메라가 발사체를 따라 좌우로 움직이지 않는다 (camX는 항상 0) */
  if (banner && --banner.life <= 0) banner = null;

  projectiles = projectiles.filter(p => p.rest < Math.round(70 * TIME_SCALE));
  for (const p of projectiles) stepProjectile(p);
  /* 착지 충격 시 먼지가 피어올라 연쇄 붕괴가 눈에 보이게 */
  for (const b of blocks) if (!b.dead) stepFalling(b, b.h / 2, d => {
    damageBlock(b, d); dustBurst(b.x, Math.min(b.y + b.h / 2, GROUND - 4), 8);
  });
  for (const pig of pigs) if (!pig.dead) stepFalling(pig, pig.r, d => {
    damagePig(pig, d); dustBurst(pig.x, Math.min(pig.y + pig.r, GROUND - 4), 6);
  });
  for (const pig of pigs) if (pig.hop > 0) pig.hop--;

  particles = particles.filter(pt => --pt.life > 0);
  for (const pt of particles) {
    pt.x += pt.vx; pt.y += pt.vy;
    if (pt.kind === "dust") { pt.vy -= 0.012; pt.vx *= 0.96; pt.r += 0.22; }
    else { pt.vy += 0.18; if (pt.kind === "debris") pt.angle += pt.av; }
  }
  rings = rings.filter(rg => --rg.life > 0);
  for (const rg of rings) rg.r += (rg.maxR - rg.r) * 0.22;
  floaters = floaters.filter(f => --f.life > 0);
  for (const f of floaters) f.y -= 0.8;

  if (state === "fly") {
    const busy = projectiles.length > 0 || blocks.some(b => !b.dead && b.vy > 0.5 * TIME_SCALE);
    if (!busy) {
      if (++settleTimer > Math.round(45 * TIME_SCALE)) endTurn();
    } else settleTimer = 0;
  }
}
/* 실패 연출: 살아남은 외계인이 통통 튀며 비웃는다. 약 1.1초, 다음 조준은 바로 가능 */
function triggerTaunt(allHop = false) {
  const alive = pigs.filter(p => !p.dead);
  if (!alive.length) return;
  const pig = alive[Math.floor(Math.random() * alive.length)];
  taunt = { pig, text: TAUNT_PHRASES[Math.floor(Math.random() * TAUNT_PHRASES.length)],
            until: performance.now() + 1100 };
  if (allHop) alive.forEach(p => p.hop = 58);
  else pig.hop = 58;
  beep(880, 0.09, "sine", 0.06, 220); /* 가벼운 웃음소리 */
  setTimeout(() => beep(990, 0.09, "sine", 0.06, 220), 130);
}
function endTurn() {
  flying = null;
  if (pigs.every(p => p.dead)) return win();
  if (queue.length === 0) return lose();
  state = "aim";
  triggerTaunt(); /* 빗나간 한 발 뒤 외계인 반응 */
}
function win() {
  state = "done";
  const bonus = queue.length * BIRD_BONUS;
  if (bonus) addScore(bonus, SLING.x + 60, SLING.y - 90);
  const levelScore = score - levelStartScore;
  const stars = starsForScore(levelIdx, levelScore);
  const prev = levelRecord(levelIdx);
  const newLevelBest = levelScore > (prev.best || 0);
  progress.levels[levelIdx] = {
    best: Math.max(prev.best || 0, levelScore),
    stars: Math.max(prev.stars || 0, stars),
    cleared: true,
  };
  const newRecord = score > bestScore;
  if (newRecord) bestScore = score;
  saveProgress();
  updateHud();
  showOverlay(levelIdx === LEVELS.length - 1 ? "🏆 전체 클리어!" : "🎉 레벨 클리어!", "★".repeat(stars) + "☆".repeat(3 - stars),
    `레벨 점수 ${levelScore.toLocaleString()}점` + (bonus ? ` (남은 장비 보너스 +${bonus.toLocaleString()})` : "") +
    (newLevelBest ? " · 🏆 레벨 최고 경신!" : ` · 레벨 최고 ${progress.levels[levelIdx].best.toLocaleString()}점`) +
    ` · 누적 ${score.toLocaleString()}점`);
  beep(660, 0.2); setTimeout(() => beep(880, 0.2), 160); setTimeout(() => beep(1100, 0.35), 320);
}
function lose() {
  state = "done";
  triggerTaunt(true); /* 외계인 전원 승리 반응을 먼저 보여주고 결과창을 띄운다 */
  beep(300, 0.4, "sine", 0.12, -150);
  setTimeout(() => {
    if (state === "done") /* 그 사이 다시 하기를 눌렀으면 띄우지 않음 */
      showOverlay("😢 탐사 실패…", "", "외계인이 아직 남아 있어요. 각도와 능력을 바꿔 다시 도전해 보세요.");
  }, 950);
}
function showOverlay(title, stars, text) {
  document.getElementById("overlayTitle").textContent = title;
  document.getElementById("stars").textContent = stars;
  document.getElementById("overlayText").textContent = text;
  document.getElementById("nextBtn").style.display =
    (state === "done" && pigs.every(p => p.dead) && levelIdx < LEVELS.length - 1) ? "" : "none";
  document.getElementById("overlay").classList.remove("hidden");
}

/* ---------- 그리기 ---------- */
/* 탐사 장비 그리기: 코가 +x(진행 방향)를 향한다. angle은 비행 방향 각도 */
function drawFlame(x, y, len, width) {
  const flicker = 0.8 + Math.sin(performance.now() / 45) * 0.25;
  ctx.fillStyle = "rgba(255,145,0,.9)";
  ctx.beginPath();
  ctx.moveTo(x, y - width / 2);
  ctx.lineTo(x - len * flicker, y);
  ctx.lineTo(x, y + width / 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,235,59,.95)";
  ctx.beginPath();
  ctx.moveTo(x, y - width / 4);
  ctx.lineTo(x - len * 0.55 * flicker, y);
  ctx.lineTo(x, y + width / 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.95)"; /* 흰 코어 */
  ctx.beginPath();
  ctx.moveTo(x, y - width / 7);
  ctx.lineTo(x - len * 0.3 * flicker, y);
  ctx.lineTo(x, y + width / 7);
  ctx.closePath(); ctx.fill();
}
function drawCraft(x, y, type, angle = 0) {
  const s = BIRDS[type], r = s.r;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  if (type === "blue") {
    /* 삼중 탐사선: 돔 + 원반 + 점멸등 */
    drawFlame(-r * 1.05, r * 0.25, r * 0.9, r * 0.5);
    ctx.fillStyle = s.accent;
    ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 1.25, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(6,30,60,.75)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.ellipse(0, r * 0.12, r * 1.25, r * 0.45, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(6,60,80,.65)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.6; /* 원반 윗면 하이라이트 */
    ctx.beginPath(); ctx.ellipse(0, r * 0.1, r * 1.05, r * 0.36, 0, Math.PI * 1.15, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = "rgba(200,245,255,.9)";
    ctx.beginPath(); ctx.ellipse(r * 0.1, -r * 0.42, r * 0.62, r * 0.55, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(10,40,70,.85)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.85)"; /* 돔 반짝임 */
    ctx.beginPath(); ctx.ellipse(-r * 0.18, -r * 0.66, r * 0.2, r * 0.11, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#10243e";
    ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.5, r * 0.16, 0, Math.PI * 2); ctx.fill();
    const lit = Math.floor(performance.now() / 280) % 3;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === lit ? "#fff59d" : "#4dd0e1";
      ctx.beginPath(); ctx.arc((i - 1) * r * 0.62, r * 0.3, r * 0.14, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === "black") {
    /* 반물질 위성: 태양광 패널 + 보라 코어 */
    ctx.fillStyle = "#283593";
    ctx.strokeStyle = "#aab6ff"; ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(0, side * r * 0.95); ctx.rotate(side * 0.18);
      ctx.beginPath(); ctx.roundRect(-r * 0.55, -r * 0.42, r * 1.1, r * 0.84, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(180,200,255,.7)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.42); ctx.lineTo(0, r * 0.42);
      ctx.moveTo(-r * 0.55, 0); ctx.lineTo(r * 0.55, 0); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.fillRect(-r * 0.55, -r * 0.42, r * 1.1, r * 0.18);
      ctx.restore();
    }
    ctx.strokeStyle = "#90a4ae"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(0, r * 0.6); ctx.stroke();
    const core = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.15, 0, 0, r * 0.95);
    core.addColorStop(0, "#f3e5f5"); core.addColorStop(0.45, "#8e24aa"); core.addColorStop(1, s.color);
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(30,0,60,.8)"; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = s.accent; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(224,64,251,.75)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.38, -0.35, 0, Math.PI * 2); ctx.stroke();
    const pulse = 0.55 + Math.sin(performance.now() / 160) * 0.3;
    ctx.fillStyle = `rgba(255,128,255,${pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#cfd8dc"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.55); ctx.lineTo(r * 1.05, -r * 1.05); ctx.stroke();
    ctx.fillStyle = "#ff5252";
    ctx.beginPath(); ctx.arc(r * 1.08, -r * 1.08, r * 0.13, 0, Math.PI * 2); ctx.fill();
  } else {
    /* 탐사 로켓(red) / 부스터 로켓(yellow): 몸통·창문·핀·화염 */
    const booster = type === "yellow";
    drawFlame(-r * 1.05, 0, r * (booster ? 1.7 : 1.15), r * (booster ? 0.85 : 0.65));
    ctx.fillStyle = s.accent; /* 핀 */
    ctx.strokeStyle = "rgba(40,10,10,.65)"; ctx.lineWidth = 1.8; ctx.lineJoin = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, side * r * 0.42);
      ctx.lineTo(-r * 1.15, side * r * (booster ? 1.05 : 0.9));
      ctx.lineTo(-r * 1.05, side * r * 0.3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const body = ctx.createLinearGradient(0, -r * 0.65, 0, r * 0.65);
    body.addColorStop(0, "#ffffff"); body.addColorStop(0.5, s.color); body.addColorStop(1, booster ? "#ef6c00" : "#b0bec5");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(r * 1.45, 0);
    ctx.quadraticCurveTo(r * 0.75, -r * 0.68, -r * 0.55, -r * 0.58);
    ctx.lineTo(-r * 1.05, -r * 0.42);
    ctx.lineTo(-r * 1.05, r * 0.42);
    ctx.lineTo(-r * 0.55, r * 0.58);
    ctx.quadraticCurveTo(r * 0.75, r * 0.68, r * 1.45, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(10,22,45,.8)"; ctx.lineWidth = 2.2; ctx.stroke();
    /* 몸통 패널 라인과 리벳: 선명한 디테일 */
    ctx.strokeStyle = "rgba(15,30,55,.4)"; ctx.lineWidth = 1.4;
    for (const px of [-r * 0.55, r * 0.05]) {
      ctx.beginPath(); ctx.moveTo(px, -r * 0.56); ctx.quadraticCurveTo(px + r * 0.08, 0, px, r * 0.56); ctx.stroke();
    }
    ctx.fillStyle = "rgba(15,30,55,.55)";
    for (const [rx, ry] of [[-0.82, -0.3], [-0.82, 0.3], [-0.25, -0.48], [-0.25, 0.48]]) {
      ctx.beginPath(); ctx.arc(rx * r, ry * r, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 2; /* 윗면 하이라이트 */
    ctx.beginPath();
    ctx.moveTo(r * 1.18, -r * 0.22);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.6, -r * 0.7, -r * 0.5);
    ctx.stroke();
    ctx.fillStyle = s.accent; /* 코 끝 */
    ctx.beginPath();
    ctx.moveTo(r * 1.45, 0);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.5, r * 0.72, -r * 0.52);
    ctx.lineTo(r * 0.72, r * 0.52);
    ctx.quadraticCurveTo(r * 0.95, r * 0.5, r * 1.45, 0);
    ctx.closePath(); ctx.fill();
    if (booster) { /* 번개 줄무늬 */
      ctx.fillStyle = "#fff59d";
      ctx.beginPath();
      ctx.moveTo(r * 0.25, -r * 0.55); ctx.lineTo(-r * 0.28, r * 0.12); ctx.lineTo(r * 0.02, r * 0.12);
      ctx.lineTo(-r * 0.35, r * 0.58); ctx.lineTo(r * 0.42, -r * 0.05); ctx.lineTo(r * 0.08, -r * 0.05);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#90a4ae"; /* 창문 링 */
    ctx.beginPath(); ctx.arc(r * 0.38, -r * 0.08, r * 0.37, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(10,22,45,.8)"; ctx.lineWidth = 1.8; ctx.stroke();
    const win = ctx.createRadialGradient(r * 0.28, -r * 0.2, r * 0.05, r * 0.38, -r * 0.08, r * 0.32);
    win.addColorStop(0, "#e1f5fe"); win.addColorStop(1, "#29b6f6");
    ctx.fillStyle = win; /* 창문 유리 */
    ctx.beginPath(); ctx.arc(r * 0.38, -r * 0.08, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#263238"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.2, r * 0.11, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
/* 외계인 = 시선 유도 담당: 눈동자가 조준·비행 중인 장비를 따라가고,
   안테나 팁과 배 코어 빛이 맥동해 시선이 모인다. 비웃을 때는 통통 튄다. */
function lookTarget() {
  if (state === "fly" && flying) return { x: flying.x, y: flying.y };
  if (aiming) return { x: aiming.x, y: aiming.y };
  return { x: SLING.x, y: SLING.y };
}
function drawAlien(p) {
  const r = p.r;
  const hopY = p.hop > 0 ? -Math.abs(Math.sin((1 - p.hop / 58) * Math.PI * 3)) * 9 : 0;
  ctx.save(); ctx.translate(p.x, p.y + hopY); ctx.rotate(p.angle || 0);
  const now = performance.now();
  const pulse = 0.5 + 0.5 * Math.sin(now / 320 + p.blink);
  ctx.strokeStyle = "#7e57c2"; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = "round";
  for (const side of [-1, 1]) { /* 안테나 + 맥동하는 팁 빛 */
    ctx.beginPath();
    ctx.moveTo(side * r * 0.35, -r * 0.82);
    ctx.quadraticCurveTo(side * r * 0.55, -r * 1.25, side * r * 0.78, -r * 1.32);
    ctx.stroke();
    ctx.fillStyle = `rgba(105,240,174,${0.25 + pulse * 0.35})`;
    ctx.beginPath(); ctx.arc(side * r * 0.8, -r * 1.34, r * (0.24 + pulse * 0.1), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#69f0ae";
    ctx.beginPath(); ctx.arc(side * r * 0.8, -r * 1.34, r * 0.15, 0, Math.PI * 2); ctx.fill();
  }
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.2, 0, 0, r * 1.2);
  body.addColorStop(0, "#d1c4e9"); body.addColorStop(0.45, "#9575cd"); body.addColorStop(1, "#5e35b1");
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92, r * 1.02, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(28,8,64,.85)"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2; /* 머리 하이라이트 */
  ctx.beginPath(); ctx.ellipse(0, -r * 0.12, r * 0.78, r * 0.86, 0, Math.PI * 1.15, Math.PI * 1.62); ctx.stroke();
  ctx.fillStyle = "rgba(105,240,174,.35)"; /* 반점 */
  for (const [sx, sy, sr] of [[-0.62, 0.45, 0.16], [0.66, 0.3, 0.13], [0.4, 0.72, 0.11]]) {
    ctx.beginPath(); ctx.arc(sx * r, sy * r, sr * r, 0, Math.PI * 2); ctx.fill();
  }
  /* 배 코어 빛: 은은하게 맥동 */
  ctx.fillStyle = `rgba(128,255,210,${0.35 + pulse * 0.45})`;
  ctx.beginPath(); ctx.arc(0, r * 0.68, r * (0.13 + pulse * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(105,240,174,.6)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, r * 0.68, r * 0.22, 0, Math.PI * 2); ctx.stroke();
  /* 눈동자 시선 추적: 조준·비행 중인 장비를 바라본다 */
  const target = lookTarget();
  const gazeA = Math.atan2(target.y - p.y, target.x - p.x);
  const gazeX = Math.cos(gazeA) * r * 0.11, gazeY = Math.sin(gazeA) * r * 0.11;
  const blink = (now / 16 + p.blink) % 220 < 8;
  for (const side of [-1, 1]) { /* 큰 눈 */
    ctx.fillStyle = "#e0f7fa";
    ctx.beginPath();
    ctx.ellipse(side * r * 0.38, -r * 0.28, r * 0.27, blink ? 1.5 : r * 0.36, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(28,8,64,.7)"; ctx.lineWidth = 1.8; ctx.stroke();
    if (!blink) {
      ctx.fillStyle = "#12002e";
      ctx.beginPath(); ctx.ellipse(side * r * 0.38 + gazeX, -r * 0.28 + gazeY, r * 0.13, r * 0.22, side * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(side * r * 0.34 + gazeX, -r * 0.42 + gazeY, r * 0.06, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = "rgba(255,138,171,.45)"; /* 볼터치 */
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * r * 0.62, r * 0.22, r * 0.17, r * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (p.hop > 0) { /* 비웃는 입: 크게 벌리고 웃기 */
    ctx.fillStyle = "#311b92";
    ctx.beginPath(); ctx.ellipse(0, r * 0.42, r * 0.3, r * 0.22, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#ff8aab";
    ctx.beginPath(); ctx.ellipse(0, r * 0.52, r * 0.17, r * 0.09, 0, 0, Math.PI); ctx.fill();
  } else {
    ctx.strokeStyle = "#311b92"; ctx.lineWidth = 2; /* 입 */
    ctx.beginPath(); ctx.arc(0, r * 0.38, r * 0.26, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  }
  if (p.hp < 40) { /* 다친 표시 */
    ctx.strokeStyle = "rgba(20,0,40,.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.6); ctx.lineTo(r * 0.6, r * 0.7); ctx.stroke();
  }
  ctx.restore();
}
function drawBlock(b) {
  const m = MATERIALS[b.m];
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle || 0);
  /* 재질 단계가 한눈에 보이게: 약함=얇은 청록 테두리, 중간=중간 테두리,
     강함=두꺼운 어두운 테두리+안쪽 밝은 선, 특수=보라/분홍.
     그라데이션과 베벨로 입체감 있게, 테두리는 또렷하게 그린다 */
  const grad = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  grad.addColorStop(0, m.color); grad.addColorStop(0.45, m.color); grad.addColorStop(1, m.edge);
  ctx.fillStyle = grad;
  ctx.strokeStyle = m.edge;
  ctx.lineWidth = m.tier === 3 ? 4 : m.tier === 2 ? 2.8 : m.tier === 1 ? 2 : 3;
  ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 3); ctx.fill(); ctx.stroke();
  ctx.save(); /* 베벨: 윗변 하이라이트 + 아랫변 그림자 (블록 안쪽으로 클립) */
  ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 3); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.38)";
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, Math.min(4, b.h * 0.18));
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(-b.w / 2, b.h / 2 - Math.min(4, b.h * 0.18), b.w, Math.min(4, b.h * 0.18));
  ctx.fillStyle = "rgba(255,255,255,.16)";
  ctx.fillRect(-b.w / 2, -b.h / 2, Math.min(3, b.w * 0.14), b.h);
  ctx.restore();
  if (m.tier === 3 && b.w > 18 && b.h > 18) {
    ctx.strokeStyle = "rgba(255,238,220,.4)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-b.w / 2 + 4, -b.h / 2 + 4, b.w - 8, b.h - 8, 2); ctx.stroke();
  }
  if (m.tier === 1) { /* 얼음 결정은 반투명하게 빛나 약해 보이게 */
    ctx.fillStyle = "rgba(255,255,255,.28)";
    ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h / 2, 3); ctx.fill();
  }
  if (b.m === "tnt") { /* 반물질 폭탄 */
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(40,0,60,.85)"; ctx.lineWidth = 3;
    ctx.strokeText("반물질", 0, 1);
    ctx.fillStyle = "#f8bbd0";
    ctx.fillText("반물질", 0, 1);
    ctx.strokeStyle = "rgba(255,128,255,.85)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 0, Math.min(b.w, b.h) * 0.42, Math.min(b.w, b.h) * 0.18, -0.5, 0, Math.PI * 2); ctx.stroke();
  } else if (b.m === "wood") { /* 우주 합금 패널: 이음선 + 리벳 */
    ctx.strokeStyle = "rgba(20,35,55,.55)"; ctx.lineWidth = 1.4;
    const horiz = b.w >= b.h;
    ctx.beginPath();
    if (horiz) { ctx.moveTo(-b.w/2 + 3, 0); ctx.lineTo(b.w/2 - 3, 0); }
    else { ctx.moveTo(0, -b.h/2 + 3); ctx.lineTo(0, b.h/2 - 3); }
    ctx.stroke();
    for (const [rx, ry] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
      if (b.w < 22 && rx !== -1) continue;
      if (b.h < 22 && ry !== -1) continue;
      ctx.fillStyle = "rgba(12,24,42,.85)";
      ctx.beginPath(); ctx.arc(rx * (b.w/2 - 5), ry * (b.h/2 - 5), 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(230,242,255,.95)";
      ctx.beginPath(); ctx.arc(rx * (b.w/2 - 5) - 0.6, ry * (b.h/2 - 5) - 0.6, 1.3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (b.m === "stone") { /* 암석: 얼룩 */
    ctx.fillStyle = "rgba(255,240,220,.2)";
    ctx.beginPath(); ctx.ellipse(-b.w/5, -b.h/5, Math.min(9, b.w/4), Math.min(5, b.h/4), -0.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.22)";
    ctx.beginPath(); ctx.ellipse(b.w/5, b.h/5, Math.min(8, b.w/4), Math.min(4, b.h/4), -0.5, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(b.w/6, -b.h/4, Math.min(5, b.w/6), Math.min(3, b.h/6), 0.4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "rgba(255,224,178,.9)"; /* 광물 반짝임 */
    for (const [mx, my] of [[-0.3, 0.18], [0.08, -0.3], [0.32, 0.24]]) {
      if (b.w < 26 || b.h < 26) break;
      ctx.beginPath(); ctx.arc(mx * b.w, my * b.h, 1.7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (b.m === "glass") { /* 얼음 결정: 결정면 반짝임 */
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-b.w / 2 + 4, b.h / 2 - 4); ctx.lineTo(b.w / 2 - 4, -b.h / 2 + 4); ctx.stroke();
    ctx.strokeStyle = "rgba(90,180,220,.6)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-b.w / 2 + 4, -b.h / 2 + 4); ctx.lineTo(b.w / 2 - 4, b.h / 2 - 4); ctx.stroke();
    if (b.w > 30 && b.h > 20) { /* 결정 반짝이 */
      const sx = b.w / 4, sy = -b.h / 5, sr = 4.5;
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx - sr, sy); ctx.lineTo(sx + sr, sy);
      ctx.moveTo(sx, sy - sr); ctx.lineTo(sx, sy + sr);
      ctx.stroke();
    }
  }
  const ratio = b.hp / MATERIALS[b.m].hp;
  if (ratio < 0.65) { /* 금 간 표시 */
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-b.w / 4, -b.h / 2); ctx.lineTo(0, 0); ctx.lineTo(-b.w / 5, b.h / 2);
    if (ratio < 0.35) { ctx.moveTo(b.w / 3, -b.h / 2); ctx.lineTo(b.w / 6, b.h / 4); }
    ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
  ctx.save();
  /* 폭발 때도 화면이 흔들리지 않게 고정 */
  /* 우주 배경: 레벨마다 다른 행성 테마. 구조물·캐릭터보다 뒤에서 연하게 */
  const theme = currentTheme();
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, theme.sky[0]); sky.addColorStop(0.55, theme.sky[1]); sky.addColorStop(1, theme.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(-12, -12, W + 24, H + 24);
  const nebulaSpots = [[240, 110, 190], [700, 80, 220], [520, 230, 170]];
  theme.nebula.forEach((nc, i) => {
    const [nx, ny, nr] = nebulaSpots[i];
    const neb = ctx.createRadialGradient(nx, ny, 10, nx, ny, nr);
    neb.addColorStop(0, nc); neb.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = neb; ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
  });
  const now = performance.now();
  for (const st of starField.slice(0, theme.stars)) {
    ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(now / 900 + st.phase));
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  /* 먼 행성(테마마다 위치·크기·색·고리 유무가 다름) */
  const pl = theme.planet;
  ctx.save(); ctx.translate(pl.x, pl.y);
  if (pl.ring) {
    ctx.strokeStyle = pl.ring; ctx.lineWidth = 6; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.ellipse(0, pl.r * 0.14, pl.r * 1.48, pl.r * 0.38, -0.28, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const planet = ctx.createRadialGradient(-pl.r * 0.33, -pl.r * 0.38, pl.r * 0.2, 0, 0, pl.r * 1.1);
  planet.addColorStop(0, pl.colors[0]); planet.addColorStop(0.6, pl.colors[1]); planet.addColorStop(1, pl.colors[2]);
  ctx.fillStyle = planet;
  ctx.beginPath(); ctx.arc(0, 0, pl.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath(); ctx.ellipse(-pl.r * 0.14, -pl.r * 0.28, pl.r * 0.8, pl.r * 0.19, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(pl.r * 0.19, pl.r * 0.33, pl.r * 0.71, pl.r * 0.17, -0.25, 0, Math.PI * 2); ctx.fill();
  if (pl.ring) {
    ctx.strokeStyle = pl.ring; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(0, pl.r * 0.14, pl.r * 1.48, pl.r * 0.38, -0.28, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }
  ctx.restore();
  /* 작은 달 */
  const mn = theme.moon;
  ctx.fillStyle = mn.color;
  ctx.beginPath(); ctx.arc(mn.x, mn.y, mn.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(90,100,115,.45)";
  for (const [mx, my, mr] of [[-0.33, -0.33, 0.25], [0.42, 0.42, 0.19], [0.17, -0.58, 0.15]]) {
    ctx.beginPath(); ctx.arc(mn.x + mx * mn.r, mn.y + my * mn.r, mr * mn.r, 0, Math.PI * 2); ctx.fill();
  }
  /* 먼 산 능선: 낮고 어둡게 깔아 기지 하부와 겹쳐 보이지 않게 */
  ctx.fillStyle = theme.mountain;
  ctx.beginPath();
  ctx.moveTo(-12, GROUND);
  for (const [mx, my] of [[90, GROUND - 52], [210, GROUND - 18], [330, GROUND - 64], [470, GROUND - 24], [610, GROUND - 56], [750, GROUND - 20], [880, GROUND - 48], [972, GROUND - 16]])
    ctx.lineTo(mx, my);
  ctx.lineTo(W + 12, GROUND); ctx.closePath(); ctx.fill();
  /* 행성 지표면 + 크레이터 */
  ctx.fillStyle = theme.ground; ctx.fillRect(-12, GROUND, W + 24, H - GROUND + 12);
  ctx.fillStyle = theme.groundTop; ctx.fillRect(-12, GROUND, W + 24, 7);
  ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillRect(-12, GROUND, W + 24, 2);
  for (const [cx, cy, cr] of [[90, GROUND + 24, 30], [330, GROUND + 30, 42], [560, GROUND + 22, 26], [790, GROUND + 30, 48], [920, GROUND + 20, 24]]) {
    ctx.fillStyle = theme.crater;
    ctx.beginPath(); ctx.ellipse(cx, cy, cr, cr * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(230,225,245,.25)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy - 1, cr, cr * 0.28, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  }
  ctx.save(); ctx.translate(-camX, 0);

  /* 발사 거치대: 금속 베이스 + 트러스 + 양쪽 암(에너지 밴드가 걸리는 자리) */
  ctx.fillStyle = "#37474f";
  ctx.beginPath();
  ctx.moveTo(SLING.x - 46, GROUND); ctx.lineTo(SLING.x - 30, GROUND - 16);
  ctx.lineTo(SLING.x + 30, GROUND - 16); ctx.lineTo(SLING.x + 46, GROUND);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#546e7a"; ctx.fillRect(SLING.x - 34, GROUND - 20, 68, 6);
  ctx.strokeStyle = "#78909c"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(SLING.x - 24, GROUND - 16); ctx.lineTo(SLING.x, SLING.y + 22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SLING.x + 24, GROUND - 16); ctx.lineTo(SLING.x, SLING.y + 22); ctx.stroke();
  ctx.strokeStyle = "#90a4ae"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(SLING.x, SLING.y + 24); ctx.lineTo(SLING.x - 17, SLING.y - 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SLING.x, SLING.y + 24); ctx.lineTo(SLING.x + 17, SLING.y - 14); ctx.stroke();
  ctx.fillStyle = "#ffd54a";
  ctx.beginPath(); ctx.arc(SLING.x, SLING.y + 22, 6, 0, Math.PI * 2); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#263238";
    ctx.beginPath(); ctx.arc(SLING.x + side * 17, SLING.y - 14, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#4dd0e1";
    ctx.beginPath(); ctx.arc(SLING.x + side * 17, SLING.y - 14, 2.4, 0, Math.PI * 2); ctx.fill();
  }

  const current = state === "aim" ? queue[0] : null;
  let aimEnd = null; /* 궤적 최종 목적지 (구조물 위에 그리기 위해 보관) */
  if (current) {
    const bx = aiming ? aiming.x : SLING.x, by = aiming ? aiming.y : SLING.y;
    if (aiming) {
      ctx.strokeStyle = "rgba(77,208,225,.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(SLING.x - 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(SLING.x + 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      /* 궤적 미리보기: 실제 발사 물리와 같은 식으로, 땅·블록·외계인에
         처음 닿는 지점까지 끝까지 시뮬레이션한다. 점은 전부 같은 크기의 하얀 점 */
      const r = BIRDS[current].r;
      let px = SLING.x, py = SLING.y, vx = (SLING.x - bx) * LAUNCH, vy = (SLING.y - by) * LAUNCH;
      let endX = null, endY = null;
      for (let i = 0; i < 400; i++) {
        vy += GRAV; px += vx; py += vy;
        if (py + r > GROUND) { endX = px; endY = GROUND - r; break; }
        const probe = { x: px, y: py, r };
        if (blocks.some(b => !b.dead && circleRectHit(probe, b)) ||
            pigs.some(p => !p.dead && Math.hypot(px - p.x, py - p.y) < r + p.r)) {
          endX = px; endY = py; break;
        }
        if (i % 2 === 0) {
          ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
          ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1; ctx.stroke();
        }
      }
      if (endX !== null) aimEnd = { x: endX, y: endY, r };
    }
    drawCraft(bx, by, current, aiming ? Math.atan2(SLING.y - by, SLING.x - bx) : 0);
    /* 대기 중인 탐사 장비 */
    queue.slice(1).forEach((t, i) => drawCraft(40 + i * 46, GROUND - BIRDS[t].r - 2, t, -0.35));
  }

  ctx.fillStyle = "rgba(5,3,25,.4)";
  for (const b of blocks) if (!b.dead) {
    ctx.beginPath(); ctx.ellipse(b.x, GROUND + 7, b.w * 0.55, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of pigs) if (!p.dead) {
    ctx.beginPath(); ctx.ellipse(p.x, GROUND + 7, p.r * 0.9, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of blocks) if (!b.dead) drawBlock(b);
  for (const p of pigs) if (!p.dead) drawAlien(p);

  if (aimEnd) {
    /* 최종 목적지: 중간 궤적 점과 똑같은 하얀 점 하나 (구조물 위에 보이게 마지막에 그림) */
    const { x: endX, y: endY, r } = aimEnd;
    if (endX >= 0 && endX <= W) {
      ctx.beginPath(); ctx.arc(endX, endY, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1; ctx.stroke();
    } else {
      /* 목적지가 화면 밖이면 가장자리에 작은 방향 화살표로 표시 */
      const edgeX = endX > W ? W - 12 : 12, dir = endX > W ? 1 : -1;
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(edgeX + dir * 8, GROUND - r);
      ctx.lineTo(edgeX - dir * 5, GROUND - r - 7);
      ctx.lineTo(edgeX - dir * 5, GROUND - r + 7);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  /* 발사체 = 궤도 담당: 장비 색 궤도 잔상 + 회전하는 궤도 링으로 궤도가 잘 보이게 */
  for (const p of projectiles) {
    const accent = BIRDS[p.type].accent;
    if (p.trail.length > 1) {
      ctx.strokeStyle = accent; ctx.lineCap = "round";
      for (let i = 1; i < p.trail.length; i++) {
        const t = i / p.trail.length;
        ctx.globalAlpha = t * 0.55;
        ctx.lineWidth = 1 + t * 4.5;
        ctx.beginPath();
        ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    p.trail.forEach((t, i) => {
      ctx.globalAlpha = (i / Math.max(1, p.trail.length)) * 0.7;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(t.x, t.y, 1.2 + i * 0.09, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    /* 궤도 링: 장비 둘레를 도는 작은 위성 점 */
    const ringA = now / 240;
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.45, p.r * 0.55, -0.4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(ringA) * p.r * 1.45, p.y + Math.sin(ringA) * p.r * 0.55 - Math.cos(ringA) * p.r * 0.2, 3, 0, Math.PI * 2);
    ctx.fill();
    drawCraft(p.x, p.y, p.type, Math.atan2(p.vy, p.vx));
  }
  for (const rg of rings) { /* 폭발 충격파 */
    ctx.globalAlpha = Math.max(0, rg.life / 22) * 0.8;
    ctx.strokeStyle = rg.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const pt of particles) {
    ctx.globalAlpha = Math.min(1, pt.life / 30);
    ctx.fillStyle = pt.color;
    if (pt.kind === "debris") {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.angle);
      ctx.fillRect(-pt.r / 2, -pt.r / 3, pt.r, pt.r * 0.66);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  /* 실패 연출 말풍선 */
  if (taunt && performance.now() < taunt.until && !taunt.pig.dead) {
    const pig = taunt.pig;
    const hopY = pig.hop > 0 ? -Math.abs(Math.sin((1 - pig.hop / 58) * Math.PI * 3)) * 9 : 0;
    ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(taunt.text).width + 26;
    const bx = Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, pig.x));
    const by = Math.max(34, pig.y + hopY - pig.r - 52);
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.strokeStyle = "rgba(60,30,110,.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(bx - tw / 2, by - 17, tw, 34, 12); ctx.fill(); ctx.stroke();
    ctx.beginPath(); /* 말풍선 꼬리 */
    ctx.moveTo(pig.x - 7, by + 15); ctx.lineTo(pig.x + 7, by + 15);
    ctx.lineTo(pig.x, pig.y + hopY - pig.r - 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#311b92";
    ctx.fillText(taunt.text, bx, by + 1);
    ctx.textBaseline = "alphabetic";
  }
  ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center";
  for (const f of floaters) {
    ctx.globalAlpha = Math.min(1, f.life / 30);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(0,0,0,.4)";
    ctx.strokeText(f.text, f.x, f.y); ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore(); /* 카메라 */
  if (banner) {
    ctx.globalAlpha = Math.min(1, banner.life / 30);
    ctx.font = "bold 52px sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(20,40,80,.65)"; ctx.lineWidth = 8;
    ctx.strokeText(banner.text, W / 2, 150); ctx.fillText(banner.text, W / 2, 150);
    if (banner.sub) {
      ctx.font = "bold 24px sans-serif"; ctx.lineWidth = 5;
      ctx.strokeText(banner.sub, W / 2, 190); ctx.fillText(banner.sub, W / 2, 190);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function loop() {
  if (screen === "game" && !paused) step();
  draw();
  requestAnimationFrame(loop);
}

/* ---------- 입력 (마우스 + 모바일 터치) ---------- */
let aimPointerId = null;  /* 조준 중인 포인터 하나만 인정 (다른 손가락 무시) */
let touchGrab = null;     /* 터치 상대 드래그 시작점 */
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
function clampAim(pos) {
  const dx = pos.x - SLING.x, dy = pos.y - SLING.y;
  const d = Math.hypot(dx, dy), max = 115;
  const a = d > max ? { x: SLING.x + dx / d * max, y: SLING.y + dy / d * max } : { ...pos };
  /* 장비가 땅까지 끌려가 대기 중인 장비와 겹치지 않게 당김 범위를 제한 */
  a.y = Math.min(a.y, SLING.y + 58);
  a.x = Math.min(a.x, SLING.x + 42);
  return a;
}
canvas.addEventListener("pointerdown", e => {
  e.preventDefault();
  if (screen !== "game" || paused) return;
  if (aimPointerId !== null) return; /* 이미 조준 중이면 다른 손가락은 무시 */
  const pos = toGame(e);
  if (state === "fly") { useAbility(); return; }
  if (state !== "aim" || !queue.length) return;
  /* 터치는 손가락이 굵으니 잡을 수 있는 범위를 넓게 */
  const grabR = e.pointerType === "touch" ? 140 : 90;
  if (Math.hypot(pos.x - SLING.x, pos.y - SLING.y) < grabR) {
    aimPointerId = e.pointerId;
    touchGrab = e.pointerType === "touch" ? pos : null;
    aiming = { x: SLING.x, y: SLING.y };
    /* 포인터가 캔버스 밖으로 나가도 당기기와 놓기가 끊기지 않게 붙잡아 둔다 */
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  }
});
canvas.addEventListener("pointermove", e => {
  if (!aiming || e.pointerId !== aimPointerId) return;
  e.preventDefault();
  const pos = toGame(e);
  if (touchGrab) {
    /* 터치: 누른 지점 기준 상대 드래그. 당길수록 장비가 손가락 위로 떠서
       손가락에 가려지지 않고 궤적과 목적지 표시가 보인다 */
    const dx = pos.x - touchGrab.x, dy = pos.y - touchGrab.y;
    const lift = Math.min(45, Math.hypot(dx, dy) * 0.35);
    aiming = clampAim({ x: SLING.x + dx * 1.25, y: SLING.y + dy * 1.25 - lift });
  } else {
    aiming = clampAim(pos);
  }
});
function release(e) {
  if (!aiming || (e && e.pointerId !== aimPointerId)) return;
  const dx = (SLING.x - aiming.x) * LAUNCH, dy = (SLING.y - aiming.y) * LAUNCH;
  aiming = null; aimPointerId = null; touchGrab = null;
  /* 살짝만 당겼다 놓으면 발사 취소 (조준을 되돌릴 수 있다) */
  if (Math.hypot(dx, dy) > 2.2 * TIME_SCALE) launch(dx, dy);
}
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", e => {
  if (e.pointerId !== aimPointerId) return;
  aiming = null; aimPointerId = null; touchGrab = null;
});
canvas.addEventListener("contextmenu", e => e.preventDefault()); /* 길게 눌러도 메뉴 안 뜨게 */

/* ---------- 화면 전환 (메뉴·레벨 선택·플레이 방법·일시정지) ---------- */
const $ = id => document.getElementById(id);
function showScreen(name) {
  screen = name;
  paused = false;
  $("menuScreen").classList.toggle("hidden", name !== "menu");
  $("levelScreen").classList.toggle("hidden", name !== "levels");
  $("howScreen").classList.toggle("hidden", name !== "how");
  $("pauseScreen").classList.add("hidden");
  if (name !== "game") $("overlay").classList.add("hidden");
  if (name === "menu") refreshMenu();
  if (name === "levels") refreshLevelGrid();
}
function refreshMenu() {
  $("menuStars").textContent = `⭐ ${totalStars()} / ${LEVELS.length * 3}`;
  $("menuBest").textContent = `🏆 최고 ${Math.max(bestScore, progress.bestTotal).toLocaleString()}점`;
  const cont = continueLevel();
  const anyCleared = LEVELS.some((_lv, i) => levelRecord(i).cleared);
  $("startBtn").textContent = anyCleared
    ? `▶ 이어하기 (레벨 ${cont + 1} · ${LEVELS[cont].name})`
    : "▶ 게임 시작";
  refreshSoundButtons();
}
function refreshLevelGrid() {
  $("levelScreenStars").textContent = `⭐ ${totalStars()} / ${LEVELS.length * 3}`;
  const grid = $("levelGrid");
  grid.innerHTML = "";
  LEVELS.forEach((lv, i) => {
    const rec = levelRecord(i);
    const unlocked = isUnlocked(i);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "levelCard";
    btn.disabled = !unlocked;
    const theme = THEMES[i % THEMES.length];
    btn.style.background = `linear-gradient(180deg, ${theme.sky[1]}, ${theme.sky[2]} 62%, ${theme.ground})`;
    btn.innerHTML =
      `<span class="lvNum">${unlocked ? i + 1 : "🔒"}</span>` +
      `<span class="lvName">${lv.name}</span>` +
      `<span class="lvTheme">🪐 ${theme.name}</span>` +
      `<span class="lvStars">${"★".repeat(rec.stars || 0)}${"☆".repeat(3 - (rec.stars || 0))}</span>` +
      `<span class="lvBest">${rec.best ? "최고 " + rec.best.toLocaleString() + "점" : unlocked ? "미클리어" : "이전 레벨 클리어 시 열림"}</span>`;
    btn.addEventListener("click", () => startLevel(i));
    grid.appendChild(btn);
  });
}
function startLevel(idx) {
  levelIdx = idx;
  levelStartScore = scoreBeforeLevel(idx);
  score = levelStartScore;
  loadLevel(idx);
  showScreen("game");
}
function refreshSoundButtons() {
  $("soundBtn").textContent = soundOn ? "🔊" : "🔇";
  $("menuSoundBtn").textContent = soundOn ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
}
function toggleSound() {
  soundOn = !soundOn;
  saveProgress();
  refreshSoundButtons();
  if (soundOn) { beep(660, 0.12); startMusic(); }
  else { musicWanted = false; stopMusic(); }
}
function setPaused(on) {
  if (screen !== "game") return;
  paused = on;
  $("pauseScreen").classList.toggle("hidden", !on);
  if (on) { aiming = null; aimPointerId = null; touchGrab = null; }
}
function retryLevel() { score = levelStartScore; loadLevel(levelIdx); }

$("startBtn").addEventListener("click", () => startLevel(continueLevel()));
$("levelSelectBtn").addEventListener("click", () => showScreen("levels"));
$("howBtn").addEventListener("click", () => showScreen("how"));
$("menuSoundBtn").addEventListener("click", toggleSound);
$("levelBackBtn").addEventListener("click", () => showScreen("menu"));
$("howBackBtn").addEventListener("click", () => showScreen("menu"));
$("pauseBtn").addEventListener("click", () => setPaused(true));
$("resumeBtn").addEventListener("click", () => setPaused(false));
$("pauseRetryBtn").addEventListener("click", () => { setPaused(false); retryLevel(); });
$("pauseLevelBtn").addEventListener("click", () => showScreen("levels"));
$("pauseMenuBtn").addEventListener("click", () => showScreen("menu"));
$("restartBtn").addEventListener("click", retryLevel);
$("retryBtn").addEventListener("click", retryLevel);
$("resultLevelBtn").addEventListener("click", () => showScreen("levels"));
$("resultMenuBtn").addEventListener("click", () => showScreen("menu"));
$("nextBtn").addEventListener("click", () => {
  if (levelIdx < LEVELS.length - 1) { levelStartScore = score; loadLevel(++levelIdx); }
});
$("soundBtn").addEventListener("click", toggleSound);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" || e.key === "p" || e.key === "P") {
    if (screen === "game") setPaused(!paused);
  }
});

/* 메뉴 뒤 배경으로 레벨 1 장면을 깔아 두고, 메뉴부터 보여준다 */
levelIdx = continueLevel();
score = levelStartScore = scoreBeforeLevel(levelIdx);
loadLevel(levelIdx);
banner = null; /* 메뉴 배경 장면에는 레벨 배너를 띄우지 않는다 */
showScreen("menu");
fitCanvas(); /* 첫 프레임부터 고해상도로 */
loop();
