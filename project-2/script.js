"use strict";
/* 우주 탐사대 대작전 (Star Expedition) — 2단계: Matter.js 물리 엔진 + 난이도 상향
   메인 메뉴·레벨 선택·플레이 방법·일시정지, 레벨별 별점/최고 점수 저장(localStorage),
   20개 레벨, 탐사 장비 4종 특수 능력, 파괴 가능한 외계 기지, 반물질 폭발, 파티클, 효과음(WebAudio) */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
/* 고해상도 렌더링: 캔버스 내부 해상도를 표시 크기 x 기기 픽셀 비율(DPR)로 올려
   큰 화면/레티나에서 흐릿하게 확대되지 않게 한다. 게임 좌표계는 960x540 그대로이고
   draw() 시작에서 RENDER_SCALE만큼 스케일하므로 입력 좌표 변환(toGame)도 그대로다. */
let RENDER_SCALE = 2;
function fitCanvas() {
  try {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3); /* 고해상도 폰에서도 선명하게 */
    const scale = rect.width > 0 ? (rect.width / W) * dpr : 2;
    RENDER_SCALE = Math.max(1, Math.min(3.5, scale)); /* 과도한 캔버스 크기(성능) 방지 상한 */
    const pw = Math.round(W * RENDER_SCALE), ph = Math.round(H * RENDER_SCALE);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  } catch (e) { /* 크기 측정 불가 환경에서는 기본 2배 유지 */ }
}
/* ---------- 레이아웃: 캔버스 16:9 유지 + 뷰포트 최대 크기 ----------
   헤더·푸터의 실제 높이를 빼고 남는 공간에 16:9로 가장 크게 맞춘다.
   웹 버전은 세로 화면 전용이다: 가로 폰(높이 540px 이하 가로)에서는 CSS 안내
   오버레이가 뜨고 게임은 자동 일시정지되며, 세로로 돌리면 바로 이어진다.
   데스크톱·태블릿 가로 화면은 평소처럼 플레이된다.
   (최종 핸드폰 앱에서는 가로 회전을 지원할 예정) */
function isPhoneLandscape(viewW, viewH) { return viewW > viewH && viewH <= 540; }
let rotateAutoPaused = false; /* 가로 회전으로 자동 일시정지했는지(세로 복귀 시 자동 재개용) */
function computeStageSize(availW, availH) {
  const w = Math.max(0, Math.floor(Math.min(availW, availH * 16 / 9, 1600)));
  return { w, h: Math.floor(w * 9 / 16) };
}
function fitLayout() {
  try {
    const mainEl = document.querySelector("main");
    if (!mainEl || !mainEl.style) { fitCanvas(); return; }
    const header = document.querySelector("header");
    const footer = document.querySelector("footer");
    const vv = window.visualViewport;
    const viewW = vv && vv.width ? vv.width : window.innerWidth;
    const viewH = vv && vv.height ? vv.height : window.innerHeight;
    if (!viewW || !viewH) { fitCanvas(); return; }
    /* 가로 폰이면 안내 오버레이(CSS)와 함께 플레이 중 게임을 멈춰 둔다.
       사용자가 직접 일시정지한 경우(rotateAutoPaused=false)는 건드리지 않는다 */
    try {
      if (isPhoneLandscape(viewW, viewH)) {
        if (screen === "game" && !paused) {
          paused = true; rotateAutoPaused = true;
          aiming = null; aimPointerId = null; touchGrab = null;
        }
      } else if (rotateAutoPaused) {
        rotateAutoPaused = false;
        if (screen === "game") paused = false; /* 세로 복귀 즉시 이어서 플레이 */
      }
    } catch (e) { /* 초기화 전 호출 등에서는 무시 */ }
    let padX = 20, padY = 16, gap = 12;
    if (typeof getComputedStyle === "function" && document.body) {
      const bs = getComputedStyle(document.body);
      padX = (parseFloat(bs.paddingLeft) || 0) + (parseFloat(bs.paddingRight) || 0);
      padY = (parseFloat(bs.paddingTop) || 0) + (parseFloat(bs.paddingBottom) || 0);
      gap = 0;
      if (header) gap += parseFloat(getComputedStyle(header).marginBottom) || 0;
      if (footer && footer.offsetHeight) gap += parseFloat(getComputedStyle(footer).marginTop) || 0;
    }
    let headerH = header ? header.offsetHeight || 0 : 0;
    if (header && typeof getComputedStyle === "function") {
      const pos = getComputedStyle(header).position;
      if (pos === "fixed" || pos === "absolute") headerH = 0; /* 오버레이 HUD는 공간을 차지하지 않음 */
    }
    const footerH = footer ? footer.offsetHeight || 0 : 0; /* display:none이면 0 */
    const size = computeStageSize(viewW - padX, viewH - padY - headerH - footerH - gap);
    if (size.w > 0 && size.h > 0) {
      mainEl.style.width = size.w + "px";
      mainEl.style.height = size.h + "px";
    }
  } catch (e) { /* 측정 불가 환경에서는 CSS 폴백 크기 사용 */ }
  fitCanvas(); /* 표시 크기가 바뀐 뒤 내부 해상도 재계산 */
}
let fitTimer = null;
function scheduleFitLayout() {
  fitLayout();
  /* 회전 직후에는 뷰포트 크기가 늦게 확정되는 브라우저가 있어 한 번 더 맞춘다 */
  if (fitTimer) clearTimeout(fitTimer);
  fitTimer = setTimeout(fitLayout, 120);
}
window.addEventListener("resize", scheduleFitLayout);
window.addEventListener("orientationchange", scheduleFitLayout);
try {
  if (window.visualViewport) window.visualViewport.addEventListener("resize", scheduleFitLayout);
} catch (e) { /* 무시 */ }
const W = 960, H = 540, GROUND = 500;
/* 비행 속도감 조정: 발사 속도를 TIME_SCALE배로 낮추고 중력을 그 제곱배로 낮추면
   궤적 모양과 착지 위치(사거리)는 그대로인 채 비행 시간만 1/TIME_SCALE배로 길어진다.
   0.88이면 속도는 12% 느려지고 비행 시간은 약 14% 길어진다.
   속도 기반 충돌 피해는 1/TIME_SCALE배로 보정해 파괴력이 약해지지 않게 한다. */
const TIME_SCALE = 0.80;
const GRAV = 0.45 * TIME_SCALE * TIME_SCALE; /* 0.45 -> 0.288 */
const LAUNCH = 0.19 * TIME_SCALE; /* 당김 거리→발사 속도 배율. 0.19 -> 0.152 (사거리는 동일) */
/* 충돌 피해·임계값은 TIME_SCALE 0.88 기준으로 튜닝됐으므로, 상대 속도를
   0.88/TIME_SCALE배로 환산해 파괴력과 난이도를 그대로 유지한다. */
const IMPACT_SCALE = 0.88 / TIME_SCALE;
const VEL_SCALE = TIME_SCALE / 0.88; /* 속도 임계값·충격 속도 환산용 */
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
  wood:  { hp: 65,  tier: 2, tierName: "중간", color: "#5b7fa6", edge: "#2f4356", score: 150, name: "우주 합금" },
  stone: { hp: 150, tier: 3, tierName: "강함", color: "#77675c", edge: "#33291f", score: 250, name: "암석" },
  tnt:   { hp: 10,  tier: 0, tierName: "특수", color: "#6a1b9a", edge: "#e040fb", score: 500, name: "반물질 폭탄" },
};
/* 상성 피해 배율: 상성 재질이면 1.5배, 아니면 1배(패널티 없음 → 기존 밸런스 유지) */
const AFFINITY_BONUS = 1.5;
function damageMultiplier(craftType, materialKey) {
  const spec = BIRDS[craftType];
  return spec && spec.strongVs === materialKey ? AFFINITY_BONUS : 1;
}
const PIG_SCORE = 1000, BIRD_BONUS = 1500; /* 남은 장비 보너스 축소: 별 3개는 숙련자용 */

/* 난이도 완화 조정(2026-12-21): 중간 난이도에서도 레벨 1을 못 깬다는
   플레이 의견을 반영해 한 단계 더 쉽게 했다. 레벨 1은 튜토리얼답게
   외계인 체력 38·장비 5개로 확실히 쉽게, 전체 외계인 체력은 38~69,
   재질 내구도는 25/65/150으로 낮춰 구조물이 시원하게 무너지고,
   궤적은 전 레벨 목적지까지 표시한다. 자동 솔버로 전 레벨 클리어와
   사용 장비 수를 검증했다(README 참고).
   추가 완화(2026-12-24): 다들 레벨 10을 통과하지 못한다는 의견으로
   8~10·16~20레벨만 장비 +1개, 외계인 체력 약 15% 하향했다.
   솔버 기준 장비를 2개 이상 남기고 클리어 가능하게 여유를 확보한다. */
const LEVELS = [
  { name: "착륙 지점", alienHp: 38, birds: ["red", "red", "blue", "yellow", "red"],
    blocks: [
      [700,470,16,60,"wood"],[760,470,16,60,"wood"],[730,433,110,14,"wood"],
      [705,403,16,46,"glass"],[755,403,16,46,"glass"],[730,374,95,12,"wood"],
      [822,470,16,60,"stone"],[888,470,16,60,"stone"],[855,433,95,14,"glass"],
    ],
    pigs: [[730,481,19],[730,352,16],[855,482,18]] },
  { name: "쌍둥이 안테나 탑", alienHp: 51, birds: ["blue", "yellow", "red", "black"],
    blocks: [
      [640,470,16,60,"glass"],[700,470,16,60,"glass"],[670,433,110,14,"wood"],
      [645,403,16,46,"wood"],[695,403,16,46,"wood"],[670,374,95,12,"glass"],
      [790,462,18,76,"stone"],[850,462,18,76,"stone"],[820,417,110,14,"stone"],
      [820,388,44,44,"tnt"],[820,360,90,12,"wood"],
    ],
    pigs: [[670,481,19],[670,353,15],[820,480,20],[820,339,15]] },
  { name: "암석 기지", alienHp: 54, birds: ["yellow", "blue", "red", "yellow", "black"],
    blocks: [
      [600,455,18,90,"stone"],[660,455,18,90,"stone"],[630,403,110,14,"stone"],
      [630,374,44,44,"tnt"],[630,346,100,12,"wood"],
      [750,462,18,76,"stone"],[810,462,18,76,"wood"],[780,417,110,14,"stone"],
      [755,387,16,46,"glass"],[805,387,16,46,"glass"],[780,358,95,12,"wood"],
      [868,455,18,90,"stone"],[930,455,18,90,"stone"],[899,403,95,14,"stone"],[899,374,44,44,"tnt"],
    ],
    pigs: [[630,479,21],[630,325,15],[780,481,19],[780,337,15],[899,481,19]] },
  { name: "궤도 다리", alienHp: 54, birds: ["yellow", "red", "black", "blue"],
    blocks: [
      [600,455,22,90,"stone"],[845,455,22,90,"stone"],[722,403,300,14,"stone"],
      [665,470,16,60,"glass"],[785,470,16,60,"glass"],
      [640,374,44,44,"tnt"],[810,374,44,44,"stone"],[722,346,240,12,"wood"],
      [695,317,16,46,"stone"],[750,317,16,46,"stone"],[722,288,100,12,"stone"],
    ],
    pigs: [[705,482,18],[752,482,18],[722,381,15],[722,267,15],[925,482,18]] },
  { name: "피라미드 기지", alienHp: 60, birds: ["blue", "yellow", "red", "black"],
    blocks: [
      [610,482,70,36,"stone"],[690,482,70,36,"stone"],[770,482,70,36,"stone"],[850,482,70,36,"stone"],
      [650,446,70,36,"wood"],[730,446,36,36,"tnt"],[810,446,70,36,"wood"],
      [690,410,70,36,"stone"],[770,410,70,36,"stone"],
      [730,374,70,36,"wood"],
    ],
    pigs: [[540,482,18],[620,413,15],[840,413,15],[730,341,15],[920,482,18]] },
  { name: "삼중 관측탑", alienHp: 46, birds: ["blue", "yellow", "red", "black"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"stone"],
      [562,360,16,52,"glass"],[618,360,16,52,"glass"],[590,368,36,36,"stone"],[590,328,95,12,"wood"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"tnt"],[730,328,95,12,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"stone"],
      [842,360,16,52,"glass"],[898,360,16,52,"glass"],[870,368,36,36,"stone"],[870,328,95,12,"wood"],
    ],
    pigs: [[590,482,18],[730,482,18],[870,482,18],[575,307,15],[715,307,15],[855,307,15]] },
  { name: "계단 기지", alienHp: 64, birds: ["yellow", "red", "blue", "black"],
    blocks: [
      [600,482,70,36,"stone"],[680,482,70,36,"stone"],[760,482,70,36,"stone"],[840,482,70,36,"stone"],
      [680,446,70,36,"wood"],[760,446,36,36,"tnt"],[840,446,70,36,"stone"],
      [760,410,70,36,"stone"],[840,410,70,36,"stone"],
      [840,374,70,36,"wood"],
    ],
    pigs: [[540,482,18],[600,449,15],[690,413,15],[840,341,15],[920,482,18]] },
  { name: "얼음 결정 돔", alienHp: 56, birds: ["blue", "yellow", "red", "red", "black"],
    blocks: [
      [610,462,18,76,"glass"],[675,462,18,76,"glass"],[642,417,115,14,"stone"],
      [618,387,16,46,"glass"],[666,387,16,46,"glass"],[642,358,95,12,"glass"],
      [765,455,20,90,"glass"],[855,455,20,90,"glass"],[810,403,125,14,"stone"],
      [810,374,44,44,"tnt"],[810,346,95,12,"glass"],
    ],
    pigs: [[642,481,19],[642,337,15],[720,482,18],[810,480,20],[810,325,15]] },
  { name: "사령관의 다리", alienHp: 58, birds: ["yellow", "red", "red", "black", "blue"],
    blocks: [
      [580,455,22,90,"stone"],[880,455,22,90,"stone"],[730,403,340,14,"stone"],
      [660,470,16,60,"glass"],[800,470,16,60,"glass"],
      [640,374,44,44,"tnt"],[820,374,44,44,"stone"],[730,346,260,12,"stone"],
      [702,317,16,46,"stone"],[758,317,16,46,"stone"],[730,288,100,12,"stone"],
    ],
    pigs: [[705,482,18],[760,482,18],[730,381,15],[730,267,15],[622,482,17],[925,482,18]] },
  { name: "외계 사령부", alienHp: 52, birds: ["yellow", "blue", "yellow", "red", "red", "black"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"wood"],
      [562,360,16,52,"glass"],[618,360,16,52,"glass"],[590,368,36,36,"stone"],[590,328,95,12,"stone"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"tnt"],[730,328,95,12,"stone"],
      [730,296,16,52,"stone"],[730,264,95,12,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"wood"],
      [842,360,16,52,"glass"],[898,360,16,52,"glass"],[870,368,36,36,"stone"],[870,328,95,12,"stone"],
    ],
    pigs: [[590,482,18],[660,483,17],[730,482,18],[870,482,18],[575,306,15],[855,306,15],[730,243,15]] },
  /* ---------- 11~20레벨 확장 (2026-12-22) ----------
     11~15: 구조는 복잡하게, 장비는 넉넉하게(5~6개). 새 요소는 하나씩 도입한다.
       - 보호막 외계인: pigs 항목 4번째 값 1 = 보호막 체력 35가 먼저 깎인다.
       - 레벨별 중력: gravity 배율(궤적 미리보기·Matter 중력에 동일 적용).
     16~20: 도전 구간. 2026-12-24 완화로 장비 5~6개, 솔버 기준 2개 이상
     남기고 클리어 가능하게 여유를 둔다(사람이 실제로 깰 수 있어야 한다). */
  { name: "보호막 전초기지", alienHp: 55, birds: ["red", "blue", "yellow", "red", "black"],
    blocks: [
      [620,470,16,60,"glass"],[680,470,16,60,"glass"],[650,433,110,14,"wood"],
      [625,403,16,46,"glass"],[675,403,16,46,"glass"],[650,374,95,12,"wood"],
      [800,462,18,76,"wood"],[860,462,18,76,"wood"],[830,417,110,14,"stone"],
      [830,388,44,44,"tnt"],[830,360,90,12,"wood"],
      [745,482,36,36,"stone"],
    ],
    pigs: [[650,481,19],[650,352,15,1],[830,480,20],[830,338,15],[745,449,15]] },
  { name: "저중력 관측소", alienHp: 52, gravity: 0.78, birds: ["blue", "yellow", "red", "blue", "black"],
    blocks: [
      [558,450,18,100,"wood"],[622,450,18,100,"wood"],[590,393,110,14,"glass"],
      [562,360,16,52,"glass"],[618,360,16,52,"glass"],[590,368,36,36,"tnt"],[590,328,95,12,"wood"],
      [698,450,18,100,"wood"],[762,450,18,100,"wood"],[730,393,110,14,"wood"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"stone"],[730,328,95,12,"glass"],
      [838,450,18,100,"wood"],[902,450,18,100,"wood"],[870,393,110,14,"glass"],
      [842,360,16,52,"glass"],[898,360,16,52,"glass"],[870,368,36,36,"tnt"],[870,328,95,12,"wood"],
    ],
    pigs: [[590,482,18],[730,482,18],[870,482,18],[575,306,15],[715,306,15],[855,306,15]] },
  { name: "쌍둥이 돔 요새", alienHp: 58, birds: ["blue", "yellow", "blue", "red", "black"],
    blocks: [
      [585,462,18,76,"glass"],[660,462,18,76,"glass"],[622,417,120,14,"stone"],
      [598,387,16,46,"glass"],[646,387,16,46,"glass"],[622,358,100,12,"glass"],
      [622,329,36,36,"tnt"],
      [780,455,20,90,"glass"],[865,455,20,90,"glass"],[822,403,130,14,"stone"],
      [822,374,44,44,"tnt"],[822,346,100,12,"glass"],
      [720,482,36,36,"wood"],
    ],
    pigs: [[622,481,19],[622,300,15,1],[720,449,15],[822,480,20],[822,324,15],[915,482,17]] },
  { name: "고중력 채굴장", alienHp: 60, gravity: 1.18, birds: ["yellow", "red", "yellow", "blue", "red", "black"],
    blocks: [
      [565,455,18,90,"stone"],[625,455,18,90,"stone"],[595,403,110,14,"wood"],
      [595,374,44,44,"tnt"],[595,346,100,12,"wood"],
      [715,462,18,76,"stone"],[775,462,18,76,"wood"],[745,417,110,14,"stone"],
      [720,387,16,46,"glass"],[770,387,16,46,"glass"],[745,358,95,12,"wood"],
      [855,455,18,90,"stone"],[915,455,18,90,"stone"],[885,403,110,14,"stone"],[885,374,44,44,"tnt"],
    ],
    pigs: [[595,480,19],[595,324,15],[745,481,19],[745,336,15,1],[885,480,19],[670,482,17]] },
  { name: "피라미드 요새", alienHp: 62, birds: ["blue", "yellow", "red", "yellow", "black"],
    blocks: [
      [610,482,70,36,"stone"],[690,482,70,36,"stone"],[770,482,70,36,"stone"],[850,482,70,36,"stone"],
      [650,446,70,36,"wood"],[730,446,36,36,"tnt"],[810,446,70,36,"wood"],
      [690,410,70,36,"stone"],[770,410,70,36,"stone"],
      [730,374,70,36,"wood"],
      [730,338,70,36,"glass"],
    ],
    pigs: [[480,482,17],[540,482,18],[620,413,15,1],[840,413,15],[730,305,15,1],[920,482,18]] },
  { name: "반물질 연쇄망", alienHp: 58, birds: ["yellow", "blue", "red", "red", "black"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"wood"],
      [562,360,16,52,"glass"],[618,360,16,52,"glass"],[590,368,36,36,"tnt"],[590,328,95,12,"wood"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"tnt"],[730,328,95,12,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"wood"],
      [842,360,16,52,"glass"],[898,360,16,52,"glass"],[870,368,36,36,"tnt"],[870,328,95,12,"wood"],
    ],
    pigs: [[590,482,18],[660,483,17],[730,482,18],[870,482,18],[575,306,15],[715,306,15,1],[855,306,15]] },
  { name: "보호막 사령탑", alienHp: 50, gravity: 0.85, birds: ["blue", "yellow", "red", "black", "yellow", "red"],
    blocks: [
      [560,462,18,76,"wood"],[620,462,18,76,"wood"],[590,417,110,14,"stone"],
      [590,388,44,44,"tnt"],[590,360,90,12,"wood"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"stone"],[730,328,95,12,"stone"],
      [730,296,16,52,"stone"],[730,264,95,12,"wood"],
      [845,462,18,76,"wood"],[905,462,18,76,"wood"],[875,417,110,14,"stone"],
      [875,388,44,44,"stone"],[875,360,90,12,"wood"],
    ],
    pigs: [[590,481,19],[590,338,15,1],[730,482,18],[730,242,15,1],[875,481,19],[875,338,15,1],[660,483,17]] },
  { name: "쌍둥이 다리", alienHp: 58, gravity: 1.12, birds: ["yellow", "red", "blue", "red", "black", "yellow"],
    blocks: [
      [575,455,22,90,"stone"],[730,455,22,90,"stone"],[652,403,210,14,"stone"],
      [652,374,44,44,"tnt"],[652,346,170,12,"wood"],
      [800,455,22,90,"stone"],[925,455,22,90,"stone"],[862,403,180,14,"stone"],
      [862,374,44,44,"stone"],[862,346,150,12,"wood"],
      [625,317,16,46,"stone"],[680,317,16,46,"stone"],[652,288,100,12,"stone"],
      [765,482,36,36,"wood"],
    ],
    pigs: [[620,482,18],[690,482,18],[652,266,15,1],[765,449,15],[835,482,18],[895,482,18],[862,324,15,1],[540,482,17]] },
  { name: "얼음 결정 미궁", alienHp: 62, birds: ["blue", "blue", "yellow", "red", "black"],
    blocks: [
      [555,462,18,76,"glass"],[625,462,18,76,"glass"],[590,417,120,14,"glass"],
      [565,387,16,46,"glass"],[615,387,16,46,"glass"],[590,358,100,12,"stone"],[590,329,36,36,"tnt"],
      [695,455,20,90,"glass"],[770,455,20,90,"glass"],[732,403,125,14,"stone"],
      [732,374,44,44,"tnt"],[732,346,100,12,"glass"],
      [835,462,18,76,"glass"],[905,462,18,76,"glass"],[870,417,120,14,"glass"],
      [845,387,16,46,"glass"],[895,387,16,46,"glass"],[870,358,100,12,"stone"],
    ],
    pigs: [[590,481,19],[590,300,15,1],[660,483,17],[732,480,20],[732,324,15],[870,481,19],[870,336,15,1],[925,482,17]] },
  { name: "최종 사령부", alienHp: 60, gravity: 0.92, birds: ["yellow", "blue", "red", "yellow", "red", "black"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"stone"],
      [562,360,16,52,"glass"],[618,360,16,52,"glass"],[590,368,36,36,"tnt"],[590,328,95,12,"stone"],
      [698,450,18,100,"stone"],[762,450,18,100,"stone"],[730,393,110,14,"stone"],
      [702,360,16,52,"glass"],[758,360,16,52,"glass"],[730,368,36,36,"tnt"],[730,328,95,12,"stone"],
      [730,296,16,52,"stone"],[730,264,95,12,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"stone"],
      [842,360,16,52,"glass"],[898,360,16,52,"glass"],[870,368,36,36,"stone"],[870,328,95,12,"stone"],
    ],
    pigs: [[590,482,18],[660,483,17],[730,482,18],[800,483,17],[870,482,18],[575,306,15,1],[730,242,15,1],[855,306,15,1],[925,482,17]] },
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
  { name: "민트 행성", sky: ["#02150f", "#06382a", "#0b5c46"], nebula: ["rgba(0,255,190,.14)", "rgba(0,200,160,.16)", "rgba(120,255,220,.08)"],
    stars: 95, planet: { x: 858, y: 80, r: 36, colors: ["#d9fff2", "#2ee6a8", "#047857"], ring: "rgba(167,243,208,.7)" },
    moon: { x: 88, y: 64, r: 19, color: "#d7f5e8" }, mountain: "rgba(6,48,38,.9)",
    ground: "#28584a", groundTop: "#3f7d68", crater: "rgba(4,34,28,.5)" },
  { name: "자수정 행성", sky: ["#0d0221", "#26084d", "#3d1470"], nebula: ["rgba(167,139,250,.22)", "rgba(124,58,237,.18)", "rgba(217,70,239,.10)"],
    stars: 170, planet: { x: 124, y: 82, r: 34, colors: ["#ede9fe", "#a78bfa", "#5b21b6"], ring: "rgba(221,214,254,.75)" },
    moon: { x: 876, y: 60, r: 16, color: "#e9e4fb" }, mountain: "rgba(38,14,76,.92)",
    ground: "#3a2a63", groundTop: "#57418c", crater: "rgba(22,8,48,.5)" },
  { name: "산호 행성", sky: ["#170510", "#3a0d24", "#5c1a35"], nebula: ["rgba(251,113,133,.20)", "rgba(244,114,182,.14)", "rgba(251,146,60,.08)"],
    stars: 85, planet: { x: 864, y: 88, r: 42, colors: ["#ffe4e6", "#fb7185", "#9f1239"], ring: null },
    moon: { x: 92, y: 66, r: 20, color: "#fbe3e8" }, mountain: "rgba(66,20,42,.9)",
    ground: "#5c3548", groundTop: "#7d4f63", crater: "rgba(42,14,28,.5)" },
  { name: "청동 행성", sky: ["#140b03", "#2e1c08", "#4a2f12"], nebula: ["rgba(217,119,6,.16)", "rgba(180,83,9,.14)", "rgba(252,211,77,.08)"],
    stars: 65, planet: { x: 118, y: 86, r: 38, colors: ["#fef3c7", "#d97706", "#78350f"], ring: "rgba(253,230,138,.6)" },
    moon: { x: 880, y: 62, r: 17, color: "#f3e2c2" }, mountain: "rgba(62,40,18,.92)",
    ground: "#5a4630", groundTop: "#7a6244", crater: "rgba(40,26,12,.5)" },
  { name: "백야 행성", sky: ["#0a1428", "#1d3358", "#35507e"], nebula: ["rgba(147,197,253,.18)", "rgba(191,219,254,.12)", "rgba(125,211,252,.10)"],
    stars: 45, planet: { x: 852, y: 78, r: 40, colors: ["#eff6ff", "#93c5fd", "#1d4ed8"], ring: "rgba(219,234,254,.8)" },
    moon: { x: 86, y: 58, r: 22, color: "#f1f5f9" }, mountain: "rgba(30,48,82,.88)",
    ground: "#46587a", groundTop: "#8fa8c8", crater: "rgba(20,34,58,.5)" },
  { name: "오로라 행성", sky: ["#020d18", "#06283a", "#0a4250"], nebula: ["rgba(52,255,190,.20)", "rgba(45,212,191,.16)", "rgba(167,139,250,.14)"],
    stars: 150, planet: { x: 866, y: 74, r: 34, colors: ["#ccfbf1", "#2dd4bf", "#115e59"], ring: "rgba(153,246,228,.7)" },
    moon: { x: 90, y: 70, r: 18, color: "#d9f2ec" }, mountain: "rgba(8,48,58,.9)",
    ground: "#2c4f56", groundTop: "#437078", crater: "rgba(6,32,38,.5)" },
  { name: "석류 행성", sky: ["#16030d", "#33071f", "#52102f"], nebula: ["rgba(225,29,72,.20)", "rgba(190,24,93,.16)", "rgba(249,115,22,.08)"],
    stars: 105, planet: { x: 122, y: 80, r: 40, colors: ["#ffe4e6", "#e11d48", "#500724"], ring: "rgba(253,164,175,.65)" },
    moon: { x: 874, y: 64, r: 17, color: "#f7dde4" }, mountain: "rgba(62,14,36,.92)",
    ground: "#52263c", groundTop: "#71425a", crater: "rgba(38,10,24,.5)" },
  { name: "안개 행성", sky: ["#0b1018", "#1c2836", "#2e4054"], nebula: ["rgba(148,163,184,.16)", "rgba(100,116,139,.14)", "rgba(186,230,253,.08)"],
    stars: 50, planet: { x: 858, y: 84, r: 44, colors: ["#f1f5f9", "#94a3b8", "#334155"], ring: null },
    moon: { x: 94, y: 62, r: 21, color: "#e8edf2" }, mountain: "rgba(34,48,64,.9)",
    ground: "#3e4c5e", groundTop: "#5c6e82", crater: "rgba(22,32,44,.5)" },
  { name: "코발트 행성", sky: ["#02061c", "#071743", "#0d2a6e"], nebula: ["rgba(59,130,246,.22)", "rgba(37,99,235,.16)", "rgba(34,211,238,.10)"],
    stars: 140, planet: { x: 862, y: 76, r: 38, colors: ["#dbeafe", "#3b82f6", "#172554"], ring: "rgba(147,197,253,.75)" },
    moon: { x: 84, y: 66, r: 19, color: "#dbe7f7" }, mountain: "rgba(10,28,72,.92)",
    ground: "#2c3f6e", groundTop: "#42598f", crater: "rgba(8,18,48,.5)" },
  { name: "일식 행성", sky: ["#050308", "#170a1e", "#2c1230"], nebula: ["rgba(249,115,22,.16)", "rgba(147,51,234,.18)", "rgba(239,68,68,.10)"],
    stars: 180, planet: { x: 860, y: 82, r: 48, colors: ["#fde68a", "#f97316", "#431407"], ring: "rgba(253,186,116,.8)" },
    moon: { x: 88, y: 60, r: 24, color: "#e7ddda" }, mountain: "rgba(34,16,42,.94)",
    ground: "#42304a", groundTop: "#5e4668", crater: "rgba(255,120,50,.28)" },
];
function currentTheme() { return THEMES[levelIdx % THEMES.length]; }
/* 레벨별 중력 배율: 11레벨부터 등장. Matter 중력과 궤적 미리보기가 같은 값을 쓴다. */
function levelGravity(idx = levelIdx) {
  const g = LEVELS[idx] && LEVELS[idx].gravity;
  return g > 0 ? g : 1;
}
function gravityLabel(idx = levelIdx) {
  const g = levelGravity(idx);
  return g < 0.95 ? " · 🌙 저중력" : g > 1.05 ? " · 🪐 고중력" : "";
}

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
const DEFAULT_VOLUME = 0.5; /* 저장된 볼륨이 없을 때의 기본값 50% */
const LEGACY_BEST_KEY = "slingshot-siege-best";
function loadProgress() {
  const empty = { levels: {}, bestTotal: 0, soundOn: true, volume: DEFAULT_VOLUME };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      const vol = Number(data.volume);
      return { levels: data.levels || {}, bestTotal: Number(data.bestTotal) || 0,
               soundOn: data.soundOn !== false,
               volume: Number.isFinite(vol) && data.volume != null ? Math.min(1, Math.max(0, vol)) : DEFAULT_VOLUME };
    }
    const legacy = Number(localStorage.getItem(LEGACY_BEST_KEY)) || 0;
    if (legacy) empty.bestTotal = legacy;
  } catch (e) { /* 저장 불가 환경에서는 이번 세션만 유지 */ }
  return empty;
}
let progress = loadProgress();
let bestScore = progress.bestTotal;
let soundOn = progress.soundOn;
let volume = progress.volume; /* 0~1, 기본 0.5(50%). 저장값이 있으면 그 값을 유지 */
let lastAudibleVolume = volume > 0 ? volume : DEFAULT_VOLUME;
function saveProgress() {
  progress.bestTotal = Math.max(progress.bestTotal, bestScore);
  progress.soundOn = soundOn;
  progress.volume = volume;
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
/* 별 기준(2단계 상향): 클리어=1개, 외계인 점수+2,500=2개, 외계인 점수+5,000=3개.
   예) 레벨 1(외계인 3명): 5,500점 2개, 8,000점 3개.
   장비를 아낄수록 보너스(개당 2,000)가 커서 별이 오른다. */
function starThresholds(idx) {
  const pigScore = LEVELS[idx].pigs.length * PIG_SCORE;
  return { two: pigScore + 2500, three: pigScore + 5000 };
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
/* 지면 질감: 작은 돌·모래 점(고정 배치, 매 프레임 같은 자리) */
const groundSpeckles = [];
for (let i = 0; i < 110; i++)
  groundSpeckles.push({ x: Math.random() * W, y: GROUND + 8 + Math.random() * 30,
                        r: 0.8 + Math.random() * 1.9, light: Math.random() < 0.5 });

/* ---------- 효과음 (2단계: 휴대폰 스피커에서도 확실히 들리게 대폭 증폭) ----------
   마스터 게인(2.6배) + 컴프레서로 전체를 키우되 찢어지지 않게 눌러 준다.
   1단계에서는 배경음악 패드 0.011, 효과음 0.06~0.25 수준이라 휴대폰에서 거의 안 들렸다. */
let audioCtx = null, masterGain = null;
function ensureAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 8;
      comp.attack.value = 0.003; comp.release.value = 0.24;
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 2.6 * volume; /* 마스터 증폭 x 사용자 볼륨 */
      masterGain.connect(comp); comp.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch (e) { return null; }
}
function beep(freq, dur, type = "sine", vol = 0.15, slide = 0) {
  if (!soundOn || volume <= 0) return;
  try {
    if (!ensureAudio()) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(masterGain);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* 소리 없이 진행 */ }
}
/* 노이즈 기반 효과음: 로켓 발사 whoosh, 폭발 boom, 충돌 thud */
let noiseBuffer = null;
function noiseBurst(dur, vol, filterFreq, type = "lowpass", slideTo = 0) {
  if (!soundOn || volume <= 0) return;
  try {
    if (!ensureAudio()) return;
    if (!noiseBuffer) {
      noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = audioCtx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
    const f = audioCtx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    src.connect(f).connect(g).connect(masterGain);
    src.start(); src.stop(audioCtx.currentTime + dur);
  } catch (e) { /* 소리 없이 진행 */ }
}
function sfxLaunch() { /* 로켓 발사: whoosh + 상승음 */
  noiseBurst(0.55, 0.5, 500, "bandpass", 2400);
  beep(420, 0.45, "sine", 0.32, 700);
}
function sfxExplosion() { /* 폭발: 낮은 boom + 노이즈 */
  noiseBurst(0.8, 0.9, 900, "lowpass", 90);
  beep(75, 0.7, "sawtooth", 0.55, -45);
  beep(48, 0.9, "sine", 0.6, -20);
}
function sfxImpact(strength = 1) { /* 충돌·파괴 thud */
  noiseBurst(0.16, Math.min(0.55, 0.22 * strength), 700, "lowpass", 160);
}
function sfxAbility() { beep(880, 0.22, "sine", 0.3, 500); noiseBurst(0.25, 0.25, 1200, "bandpass", 2600); }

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
/* 레벨 구간별 음악 분위기: 1~10 기존 앰비언트, 11~15 밝고 가볍게(빠른 벨),
   16~20 긴장감 있는 단조 진행(느리고 낮은 벨). 볼륨·토글 연동은 그대로다.
   구간 전환은 다음 코드/벨 예약 시점에 자동 반영된다. */
const MUSIC_ZONES = [
  { chords: MUSIC_CHORDS, notes: MUSIC_NOTES, padDur: 9, bellMin: 1500, bellVar: 2300, bellVol: 0.13 },
  { chords: [ /* Cmaj9 - Gadd9 - Am9 - Fmaj7 (밝은 탐사 느낌) */
      [130.81, 196.00, 329.63, 587.33], [98.00, 196.00, 293.66, 440.00],
      [110.00, 220.00, 329.63, 493.88], [87.31, 174.61, 261.63, 329.63]],
    notes: [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66],
    padDur: 7.5, bellMin: 1100, bellVar: 1700, bellVol: 0.12 },
  { chords: [ /* Dm9 - Bbmaj7 - Gm9 - A7sus (긴장감 있는 도전 구간) */
      [73.42, 146.83, 220.00, 349.23], [58.27, 116.54, 174.61, 293.66],
      [98.00, 146.83, 233.08, 349.23], [55.00, 110.00, 164.81, 293.66]],
    notes: [293.66, 349.23, 440.00, 523.25, 587.33, 698.46],
    padDur: 10.5, bellMin: 2100, bellVar: 2600, bellVol: 0.11 },
];
function musicZoneIndex() { return levelIdx >= 15 ? 2 : levelIdx >= 10 ? 1 : 0; }
function musicZone() { return MUSIC_ZONES[musicZoneIndex()]; }
let musicPlaying = false, musicWanted = false, musicChordIdx = 0;
let musicMaster = null, musicFilter = null, musicEcho = null;
let padTimer = null, bellTimer = null;
function buildMusicNodes() {
  if (musicMaster) return;
  musicMaster = audioCtx.createGain();
  musicMaster.gain.value = 0;
  musicMaster.connect(masterGain);
  musicFilter = audioCtx.createBiquadFilter(); /* 패드를 부드럽게 */
  musicFilter.type = "lowpass"; musicFilter.frequency.value = 1100; musicFilter.Q.value = 0.4;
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
  const zone = musicZone();
  const chord = zone.chords[musicChordIdx++ % zone.chords.length];
  const t = audioCtx.currentTime, dur = zone.padDur; /* 다음 코드와 겹쳐 크로스페이드 */
  for (const freq of chord) {
    for (const detune of [-4, 4]) { /* 살짝 어긋난 두 음으로 풍성하게 */
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "triangle"; o.frequency.value = freq; o.detune.value = detune;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 3.2);
      g.gain.setValueAtTime(0.05, t + dur - 1.2);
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
  const zone = musicZone();
  if (Math.random() < 0.88) {
    const idx = Math.floor(Math.pow(Math.random(), 1.4) * zone.notes.length);
    playBell(zone.notes[idx], zone.bellVol);
    if (Math.random() < 0.22) /* 가끔 화음으로 한 음 더 */
      setTimeout(() => { if (musicPlaying) playBell(zone.notes[Math.min(idx + 2, zone.notes.length - 1)], zone.bellVol * 0.62); }, 340);
  }
  bellTimer = setTimeout(scheduleBell, zone.bellMin + Math.random() * zone.bellVar);
}
function startMusic() {
  if (!soundOn || volume <= 0) return; /* 저장된 소리 설정·볼륨 존중 */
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
/* 볼륨 슬라이더: 배경음악+효과음 전체(마스터 게인)를 조절한다.
   0이면 음소거와 같은 효과이고, 값은 진행 저장에 남아 다음에 열어도 유지된다. */
function applyVolume() {
  if (masterGain && audioCtx)
    masterGain.gain.setTargetAtTime(2.6 * volume, audioCtx.currentTime, 0.03);
}
function setVolume(v) {
  volume = Math.min(1, Math.max(0, Number(v) || 0));
  if (volume > 0) {
    lastAudibleVolume = volume;
    if (!soundOn) soundOn = true; /* 슬라이더를 올리면 소리 켜짐으로 연동 */
  }
  saveProgress();
  applyVolume();
  refreshSoundButtons();
  if (volume <= 0) { musicWanted = false; stopMusic(); }
  else if (soundOn) startMusic();
}
/* 첫 사용자 입력 후 음악 시작 (브라우저 자동재생 정책) */
document.addEventListener("pointerdown", startMusic);
document.addEventListener("touchend", startMusic, { passive: true });
document.addEventListener("click", startMusic);
document.addEventListener("keydown", startMusic);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopMusic();
  else if (musicWanted) startMusic();
});

/* ---------- 레벨 + Matter.js 물리 세계 ---------- */
let engine = null, world = null;
let pendingExplosions = []; /* {x,y,radius,dmg,delay} 스텝 단위 지연(솔버 검증 가능하게 setTimeout 대신) */
let pendingAbility = null;  /* {delay} 자동 능력 발동 예약(솔버/테스트용) */
let flySteps = 0, settleCount = 0, quietSteps = 0;
/* 충돌 카테고리: 오른쪽 벽은 외계인·블록만 막고 발사체는 통과시킨다 */
const CAT_WALL = 0x0002, CAT_ALIEN = 0x0004, CAT_BLOCK = 0x0008, CAT_CRAFT = 0x0010;
const DENSITY = { glass: 0.0011, wood: 0.0018, stone: 0.003, tnt: 0.0015 };
const FRICTION = { glass: 0.35, wood: 0.75, stone: 0.9, tnt: 0.6 };
function syncEntity(e) {
  if (!e.body) return;
  e.x = e.body.position.x; e.y = e.body.position.y; e.angle = e.body.angle;
  e.vx = e.body.velocity.x; e.vy = e.body.velocity.y; e.av = e.body.angularVelocity;
}
function syncAll() {
  for (const b of blocks) syncEntity(b);
  for (const pig of pigs) syncEntity(pig);
  for (const pr of projectiles) syncEntity(pr);
}
function loadLevel(idx) {
  const lv = LEVELS[idx];
  queue = [...lv.birds];
  /* Matter 엔진 중력: TIME_SCALE 0.88일 때 1.25(=가속도 약 0.347px/step², 당시 GRAV와 동일).
     TIME_SCALE을 낮추면 중력도 그 제곱 비율로 낮춰 궤적·사거리를 유지하고 비행만 느려진다. */
  engine = Matter.Engine.create({ enableSleeping: false });
  engine.gravity.y = 1.25 * (TIME_SCALE / 0.88) * (TIME_SCALE / 0.88) * (lv.gravity || 1); /* 레벨별 중력 */
  engine.positionIterations = 10;
  engine.velocityIterations = 8;
  world = engine.world;
  const ground = Matter.Bodies.rectangle(W / 2, GROUND + 40, W + 900, 80,
    { isStatic: true, friction: 0.95, restitution: 0, label: "ground" });
  Matter.Composite.add(world, ground);
  /* 오른쪽 경계의 보이지 않는 벽: 고정 화면에서 장애물이 쓰러지며 외계인·블록이
     화면 밖으로 밀려 나가지 않게, 안쪽 면을 화면 오른쪽 끝(x=W)에 맞춘다.
     외계인 중심은 반지름만큼 안쪽에서 멈춰 온전히 보이고, 반발·마찰이 없어
     튕겨 나오거나 벽에 걸려 매달리지 않는다. 발사체는 벽을 통과한다
     (충돌 필터에서 벽 카테고리 제외) — 조준·궤적에 영향을 주지 않기 위해서다. */
  const rightWall = Matter.Bodies.rectangle(W + 30, GROUND - 750, 60, 1500,
    { isStatic: true, friction: 0, frictionStatic: 0, restitution: 0, label: "wall",
      collisionFilter: { category: CAT_WALL, mask: CAT_ALIEN | CAT_BLOCK } });
  Matter.Composite.add(world, rightWall);
  blocks = lv.blocks.map(([x, y, w, h, m]) => {
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      density: DENSITY[m], friction: FRICTION[m], frictionStatic: 1.4, frictionAir: 0.012,
      restitution: 0.04, chamfer: { radius: Math.min(2.5, w / 5, h / 5) }, label: "block",
      collisionFilter: { category: CAT_BLOCK },
    });
    const ent = { x, y, w, h, m, hp: MATERIALS[m].hp, maxHp: MATERIALS[m].hp,
                  vx: 0, vy: 0, angle: 0, av: 0, dead: false, body, lastDmgStep: -99 };
    body.plugin.ent = ent; body.plugin.kind = "block";
    Matter.Composite.add(world, body);
    return ent;
  });
  pigs = lv.pigs.map(([x, y, r, shield]) => { /* shield=1이면 보호막 외계인(11레벨부터) */
    const body = Matter.Bodies.circle(x, y, r, {
      density: 0.0013, friction: 0.85, frictionStatic: 1.2, frictionAir: 0.03, restitution: 0.18, label: "alien",
      collisionFilter: { category: CAT_ALIEN },
    });
    Matter.Body.setInertia(body, Infinity); /* 굴러가지 않게: 항상 똑바로 서 있는 외계인 */
    const ent = { x, y, r, hp: lv.alienHp || 40, maxHp: lv.alienHp || 40,
                  vx: 0, vy: 0, angle: 0, av: 0, dead: false, body,
                  blink: Math.random() * 200, hop: 0, lastDmgStep: -99, outsideSteps: 0,
                  shieldHp: shield ? 35 : 0, shieldMax: shield ? 35 : 0, shieldFxStep: -99 };
    body.plugin.ent = ent; body.plugin.kind = "alien";
    Matter.Composite.add(world, body);
    return ent;
  });
  Matter.Events.on(engine, "collisionStart", onCollisions);
  projectiles = []; particles = []; floaters = []; rings = []; taunt = null;
  pendingExplosions = []; pendingAbility = null; flySteps = 0; settleCount = 0; quietSteps = 0;
  flying = null; aiming = null; state = "aim"; settleTimer = 0;
  document.getElementById("overlay").classList.add("hidden");
  camX = 0;
  banner = { text: "레벨 " + (idx + 1) + (lv.name ? " · " + lv.name : ""),
             sub: "🪐 " + THEMES[idx % THEMES.length].name + gravityLabel(idx), life: 110 };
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
function removeBody(ent) {
  if (ent.body && world) Matter.Composite.remove(world, ent.body);
}
function explode(x, y, radius, dmg) {
  shake = Math.max(shake, 10);
  shockRing(x, y, radius);
  burst(x, y, "#ff9800", 42, 7); burst(x, y, "#f44336", 26, 5); burst(x, y, "#9e9e9e", 20, 3);
  dustBurst(x, Math.min(y + 30, GROUND - 4), 14);
  sfxExplosion();
  syncAll();
  /* 폭발에 휘말린 발사체는 잔해처럼 오래 굴러다니지 않게 표시해 둔다.
     step()에서 약 0.3초 뒤 파편 이펙트와 함께 사라진다(레벨 2에서
     반물질 폭탄이 터진 뒤 로켓/탐사선이 한참 남아 있던 문제 수정). */
  for (const p of projectiles) {
    if (p.dead || p.blastAge >= 0) continue;
    if (Math.hypot(p.x - x, p.y - y) < radius + p.r) p.blastAge = p.age;
  }
  for (const b of blocks) {
    if (b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < radius + Math.max(b.w, b.h) / 2) {
      damageBlock(b, dmg * Math.max(0, 1 - d / (radius * 1.25)) + 18);
      if (!b.dead && b.body) {
        const fall = Math.max(0, 1 - d / radius);
        const imp = (3 + 10 * fall) * VEL_SCALE / Math.sqrt(Math.max(0.6, b.body.mass));
        const a = Math.atan2(b.y - y - 18, b.x - x || 1);
        Matter.Body.setVelocity(b.body, { x: b.body.velocity.x + Math.cos(a) * imp,
                                          y: b.body.velocity.y + Math.sin(a) * imp - 2.2 * fall * VEL_SCALE });
        Matter.Body.setAngularVelocity(b.body, b.body.angularVelocity + (Math.random() - 0.5) * 0.16);
      }
    }
  }
  for (const pig of pigs) {
    if (pig.dead) continue;
    const d = Math.hypot(pig.x - x, pig.y - y);
    if (d < radius + pig.r) {
      damagePig(pig, dmg * Math.max(0, 1 - d / (radius * 1.25)) + 22);
      if (!pig.dead && pig.body) {
        const fall = Math.max(0, 1 - d / radius);
        const imp = (4 + 11 * fall) * VEL_SCALE / Math.sqrt(Math.max(0.5, pig.body.mass));
        const a = Math.atan2(pig.y - y - 16, pig.x - x || 1);
        Matter.Body.setVelocity(pig.body, { x: pig.body.velocity.x + Math.cos(a) * imp,
                                            y: pig.body.velocity.y + Math.sin(a) * imp - 2.6 * fall * VEL_SCALE });
      }
    }
  }
}
function damageBlock(b, dmg) {
  if (b.dead || dmg <= 0) return;
  syncEntity(b);
  b.hp -= dmg;
  if (b.hp <= 0) {
    b.dead = true;
    addScore(MATERIALS[b.m].score, b.x, b.y - 14);
    burst(b.x, b.y, MATERIALS[b.m].color, 14, 4);
    debrisBurst(b.x, b.y, MATERIALS[b.m].color, 9);
    dustBurst(b.x, Math.min(b.y + b.h / 2, GROUND - 4), 7);
    beep(180, 0.18, "square", 0.28, -80); sfxImpact(1.4);
    const bx = b.x, by = b.y;
    removeBody(b);
    if (b.m === "tnt") pendingExplosions.push({ x: bx, y: by, radius: 104, dmg: 125, delay: 4 });
  }
}
function damagePig(pig, dmg) {
  if (pig.dead || dmg <= 0) return;
  syncEntity(pig);
  if (pig.shieldHp > 0) { /* 보호막이 먼저 깎인다. 다 깎이면 그때부터 본체 피해 */
    const absorbed = Math.min(pig.shieldHp, dmg);
    pig.shieldHp -= absorbed;
    dmg -= absorbed;
    if (physicsStepCount - pig.shieldFxStep > 18) {
      pig.shieldFxStep = physicsStepCount;
      floaters.push({ x: pig.x, y: pig.y - pig.r - 18, text: pig.shieldHp > 0 ? "보호막!" : "보호막 파괴!", life: 42 });
      burst(pig.x, pig.y, "#4dd0e1", 10, 3);
      beep(1250, 0.14, "sine", 0.22, -500);
    }
    if (dmg <= 0) return;
  }
  pig.hp -= dmg;
  if (pig.hp <= 0) {
    pig.dead = true;
    addScore(PIG_SCORE, pig.x, pig.y - 24);
    burst(pig.x, pig.y, "#b388ff", 24, 4.5);
    beep(700, 0.3, "sine", 0.4, 500);
    removeBody(pig);
  }
}

/* ---------- 화면 밖 이탈 처리 (안전장치) ----------
   오른쪽 벽이 외계인·블록을 화면 안에 붙잡아 두는 게 기본이지만, 폭발로
   강하게 날아가 벽을 뚫거나 왼쪽·위쪽으로 완전히 벗어나는 예외에서는
   "우주 밖으로 날려보낸 것"으로 처치 처리한다. 경계에 반쯤 걸친 채
   (중심이 화면 밖) 75스텝(약 1.25초) 이상 머물러도 같은 규칙을 적용한다.
   블록이 화면 밖으로 나가면 점수 없이 조용히 제거해 물리 연산 낭비와
   턴 정지 판정 방해를 막는다. */
function defeatAlienOutOfBounds(pig) {
  pig.dead = true;
  const ex = Math.min(W - 42, Math.max(42, pig.x));
  const ey = Math.min(H - 42, Math.max(42, pig.y));
  floaters.push({ x: ex, y: ey - 26, text: "우주 밖으로!", life: 64 });
  addScore(PIG_SCORE, ex, ey - 6);
  burst(ex, ey, "#ffe082", 22, 4.2);
  burst(ex, ey, "#b388ff", 14, 3.2);
  beep(700, 0.3, "sine", 0.4, 500);
  removeBody(pig);
}
function cleanupOutOfBounds() {
  for (const pig of pigs) {
    if (pig.dead) continue;
    const fullyOut = pig.x - pig.r > W || pig.x + pig.r < 0 ||
                     pig.y - pig.r > H || pig.y + pig.r < -180;
    pig.outsideSteps = (pig.x > W || pig.x < 0) ? (pig.outsideSteps || 0) + 1 : 0;
    if (fullyOut || pig.outsideSteps >= 75) defeatAlienOutOfBounds(pig);
  }
  for (const b of blocks) {
    if (b.dead) continue;
    const rad = Math.hypot(b.w, b.h) / 2;
    if (b.x - rad > W + 10 || b.x + rad < -10 || b.y - rad > H + 10 || b.y + rad < -260) {
      b.dead = true; /* 점수·폭발 없이 제거 (반물질 폭탄도 마찬가지) */
      removeBody(b);
    }
  }
  /* 조준 단계에서 마지막 외계인이 이탈 처치되면 바로 클리어 반영 */
  if (state === "aim" && pigs.length && pigs.every(p => p.dead)) win();
}

/* ---------- 발사 ---------- */
function makeProjectile(type, x, y, vx, vy) {
  const spec = BIRDS[type];
  const body = Matter.Bodies.circle(x, y, spec.r, {
    density: 0.0045, friction: 0.35, frictionStatic: 0.5,
    frictionAir: 0, restitution: 0.28, label: "craft",
    collisionFilter: { category: CAT_CRAFT, mask: 0xFFFF & ~CAT_WALL }, /* 오른쪽 벽 통과 */
  });
  Matter.Body.setVelocity(body, { x: vx, y: vy });
  Matter.Body.setAngularVelocity(body, 0.06);
  const p = { type, x, y, vx, vy, r: spec.r, abilityUsed: false, rest: 0, age: 0, trail: [], body,
              firstHitAge: -1, blastAge: -1 };
  body.plugin.ent = p; body.plugin.kind = "craft";
  Matter.Composite.add(world, body);
  projectiles.push(p);
  return p;
}
function launch(dx, dy) {
  const type = queue.shift();
  const p = makeProjectile(type, SLING.x, SLING.y, dx, dy);
  flying = p; state = "fly"; settleTimer = 0; flySteps = 0; settleCount = 0; quietSteps = 0;
  sfxLaunch();
  updateHud();
  return p;
}
function useAbility() {
  const p = flying;
  if (!p || p.abilityUsed || state !== "fly" || p.dead) return;
  syncEntity(p);
  p.abilityUsed = true;
  if (p.type === "blue") {
    const speed = Math.hypot(p.vx, p.vy), base = Math.atan2(p.vy, p.vx);
    for (const off of [-0.13, 0.13]) {
      const q = makeProjectile("blue", p.x, p.y - 4,
        Math.cos(base + off) * speed, Math.sin(base + off) * speed);
      q.abilityUsed = true;
    }
    sfxAbility();
  } else if (p.type === "yellow") {
    const s = Math.hypot(p.vx, p.vy) || 1;
    Matter.Body.setVelocity(p.body, { x: p.vx + (p.vx / s) * 8.5 * VEL_SCALE, y: p.vy + (p.vy / s) * 8.5 * VEL_SCALE });
    burst(p.x, p.y, "#fdd835", 14, 3);
    sfxAbility(); noiseBurst(0.4, 0.4, 600, "bandpass", 3000);
  } else if (p.type === "black") {
    explode(p.x, p.y, 104, 138);
    killProjectile(p);
  }
}
function killProjectile(p) {
  p.dead = true; p.rest = 999;
  removeBody(p);
}

/* ---------- 충돌 피해 (Matter collisionStart) ----------
   충격 속도가 임계값을 넘어야 피해가 들어간다. 1단계처럼 겹친 매 프레임
   피해가 누적되지 않아, 약한 충돌로는 구조물이 잘 안 부서진다(난이도 상향). */
let physicsStepCount = 0;
function onCollisions(ev) {
  for (const pair of ev.pairs) {
    const a = pair.bodyA, b = pair.bodyB;
    const ka = a.plugin.kind, kb = b.plugin.kind;
    const rel = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y) * IMPACT_SCALE;
    for (const body of [a, b]) {
      const ent = body.plugin.ent;
      if (body.plugin.kind === "craft" && ent && !ent.dead && ent.firstHitAge < 0)
        ent.firstHitAge = ent.age;
    }
    if (rel < 2.1) continue;
    handleHit(a, b, rel);
    handleHit(b, a, rel);
  }
}
function handleHit(self, other, rel) {
  const kind = self.plugin.kind, oKind = other.plugin.kind;
  const ent = self.plugin.ent;
  if (!ent || ent.dead) return;
  if (kind === "craft") {
    const spec = BIRDS[ent.type];
    if (oKind === "block") {
      const blk = other.plugin.ent;
      if (blk && !blk.dead) {
        const mult = damageMultiplier(ent.type, blk.m);
        if (mult > 1 && rel > 3.5)
          floaters.push({ x: blk.x, y: blk.y - blk.h / 2 - 10, text: "상성!", life: 42 });
        damageBlock(blk, rel * 6.2 * spec.power * mult);
        sfxImpact(rel / 6);
      }
      if (ent.type === "black" && !ent.abilityUsed && rel > 3.2) {
        ent.abilityUsed = true;
        syncEntity(ent);
        pendingExplosions.push({ x: ent.x, y: ent.y, radius: 112, dmg: 138, delay: 1 });
        killProjectile(ent);
      }
    } else if (oKind === "alien") {
      const pig = other.plugin.ent;
      if (pig && !pig.dead) damagePig(pig, rel * 7 * spec.power + 10);
      if (ent.type === "black" && !ent.abilityUsed) {
        ent.abilityUsed = true;
        syncEntity(ent);
        pendingExplosions.push({ x: ent.x, y: ent.y, radius: 112, dmg: 138, delay: 1 });
        killProjectile(ent);
      }
    } else if (other.label === "ground" && ent.type === "black" && !ent.abilityUsed && rel > 6.5) {
      ent.abilityUsed = true;
      syncEntity(ent);
      pendingExplosions.push({ x: ent.x, y: ent.y, radius: 112, dmg: 138, delay: 1 });
      killProjectile(ent);
    }
  } else if (kind === "alien") {
    if (physicsStepCount - ent.lastDmgStep < 6) return;
    let dmg = 0;
    if (oKind === "block") dmg = rel * Math.min(22, 3 + other.mass * 1.6); /* 무거운 블록이 떨어지면 치명적 */
    else if (other.label === "ground" || oKind === "alien") dmg = rel > 5 ? (rel - 3.6) * 11 : 0;
    if (dmg > 4) { ent.lastDmgStep = physicsStepCount; damagePig(ent, dmg); sfxImpact(rel / 7); }
  } else if (kind === "block") {
    if (physicsStepCount - ent.lastDmgStep < 6) return;
    let dmg = 0;
    if (other.label === "ground") dmg = rel > 5.6 ? (rel - 4) * 17 : 0;      /* 낙하 충격 */
    else if (oKind === "block") dmg = rel > 5 ? (rel - 3.6) * 13 : 0;          /* 블록끼리 연쇄 충격 */
    if (dmg > 4) { ent.lastDmgStep = physicsStepCount; damageBlock(ent, dmg); sfxImpact(rel / 7); }
  }
}

/* ---------- 물리 스텝 ---------- */
function maxWorldSpeed() {
  let m = 0;
  for (const b of blocks) if (!b.dead && b.body) m = Math.max(m, b.body.speed);
  for (const pig of pigs) if (!pig.dead && pig.body) m = Math.max(m, pig.body.speed);
  return m;
}
function worldSettled() { return maxWorldSpeed() < 0.45 * VEL_SCALE; }
function step() {
  if (shake > 0) shake *= 0.85;
  if (banner && --banner.life <= 0) banner = null;
  physicsStepCount++;

  /* 예약된 폭발·능력 (스텝 단위) */
  for (const ex of pendingExplosions) ex.delay--;
  const due = pendingExplosions.filter(ex => ex.delay <= 0);
  pendingExplosions = pendingExplosions.filter(ex => ex.delay > 0);
  for (const ex of due) explode(ex.x, ex.y, ex.radius, ex.dmg);
  if (pendingAbility && --pendingAbility.delay <= 0) { pendingAbility = null; useAbility(); }

  if (engine && screen === "game") Matter.Engine.update(engine, 1000 / 60);
  syncAll();
  cleanupOutOfBounds(); /* 벽을 뚫고 나간 외계인 처치 + 화면 밖 블록 제거 */

  /* 발사체 수명: 느려지거나 화면을 벗어나면 정리 */
  for (const p of projectiles) {
    if (p.dead) continue;
    p.age++;
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 43) p.trail.shift();
    const speed = Math.hypot(p.vx, p.vy);
    /* 정지 판정은 위치와 무관하게 속도만 본다. 예전에는 지면 근처에서만
       셌기 때문에 구조물 위에 얹힌 우주선이 16초 수명 제한까지 남아
       다음 발사로 넘어가지 못했다. 정점 부근의 순간 저속은 지속 시간
       (40스텝)으로 걸러진다. */
    if (p.age > 30 && speed < 1.6 * VEL_SCALE) p.rest++;
    else if (p.rest < 900) p.rest = 0;
    /* 충돌 뒤에는 오래 남기지 않는다: 폭발에 휘말리면 0.3초, 첫 충돌 후
       2초가 지나고 속도가 줄었으면, 늦어도 첫 충돌 후 3초에는 정리한다.
       붕괴 연출은 블록·먼지가 이어가므로 턴 대기가 확 줄어든다. */
    const sinceHit = p.firstHitAge >= 0 ? p.age - p.firstHitAge : -1;
    if (p.blastAge >= 0 && p.age - p.blastAge >= 12) {
      burst(p.x, p.y, BIRDS[p.type].accent, 12, 3.4);
      killProjectile(p);
    }
    else if (p.x > W + 90 || p.x < -90 || p.y > H + 90) killProjectile(p);
    else if (sinceHit > 120 && speed < 5 * VEL_SCALE) killProjectile(p);
    else if (sinceHit > 180) killProjectile(p);
    else if (p.rest > 34 || p.age > 60 * 9) killProjectile(p); /* 수명 상한 9초 */
  }
  projectiles = projectiles.filter(p => !p.dead);
  if (flying && flying.dead) flying = projectiles[0] || null;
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
    flySteps++;
    const quiet = projectiles.length === 0 && pendingExplosions.length === 0;
    quietSteps = quiet ? quietSteps + 1 : 0;
    if (quiet && worldSettled()) { if (++settleCount > 24) endTurn(); }
    else if (quiet && maxWorldSpeed() < 1.35 * VEL_SCALE) { if (++settleCount > 60) endTurn(); }
    else settleCount = 0;
    /* 블록이 미세하게 떨려 정지 판정이 안 걸려도, 발사체가 사라진 뒤
       2.5초가 지나면 턴을 끝낸다(붕괴 연출 시간은 충분히 확보). */
    if (state === "fly" && quietSteps > 150) endTurn();
    if (state === "fly" && flySteps > 60 * 10) { /* 안전장치: 발사 후 10초 넘으면 무조건 턴 종료 */
      for (const p of [...projectiles]) killProjectile(p);
      projectiles = [];
      endTurn();
    }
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
  beep(880, 0.1, "sine", 0.22, 220); /* 가벼운 웃음소리 */
  setTimeout(() => beep(990, 0.1, "sine", 0.22, 220), 130);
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
  beep(660, 0.22, "sine", 0.4); setTimeout(() => beep(880, 0.22, "sine", 0.4), 160); setTimeout(() => beep(1100, 0.4, "sine", 0.45), 320);
}
function lose() {
  state = "done";
  triggerTaunt(true); /* 외계인 전원 승리 반응을 먼저 보여주고 결과창을 띄운다 */
  beep(300, 0.45, "sine", 0.35, -150);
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
  if (p.shieldHp > 0) { /* 보호막: 청록 링 + 회전하는 조각. 남은 양만큼 진하게 */
    const ratio = p.shieldHp / p.shieldMax;
    ctx.strokeStyle = `rgba(77,208,225,${0.35 + ratio * 0.55})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(178,255,255,${0.3 + ratio * 0.6})`;
    ctx.lineWidth = 3.4; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const a0 = now / 700 + i * (Math.PI * 2 / 3);
      ctx.beginPath(); ctx.arc(0, 0, r * 1.3, a0, a0 + 0.7); ctx.stroke();
    }
  }
  if (p.hp < p.maxHp) { /* 다친 표시 */
    ctx.strokeStyle = "rgba(20,0,40,.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.6); ctx.lineTo(r * 0.6, r * 0.7); ctx.stroke();
  }
  ctx.restore();
}
/* 원 vs 회전한 사각형(블록) 충돌 판정 — 궤적 미리보기용 */
function circleRotatedRectHit(cx, cy, r, b) {
  const cos = Math.cos(-(b.angle || 0)), sin = Math.sin(-(b.angle || 0));
  const dx = cx - b.x, dy = cy - b.y;
  const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
  const nx = Math.max(-b.w / 2, Math.min(lx, b.w / 2));
  const ny = Math.max(-b.h / 2, Math.min(ly, b.h / 2));
  return Math.hypot(lx - nx, ly - ny) < r;
}
/* 궤적 미리보기 계산: Matter 물리와 같은 적분 순서(위치 이동 후 중력 가산)로
   땅·블록(회전 반영)·외계인에 처음 닿는 지점까지 시뮬레이션한다.
   점은 스텝 간격이 아니라 경로 거리 약 13px마다 찍는다. 예전에는 2스텝마다
   찍어 속도가 빠른 구간(레벨 4처럼 세게 당길 때)에서 점 간격이 30px 넘게
   벌어져 포물선이 중간에 끊겨 보였다. */
function computeTrajectory(type, bx, by) {
  const r = BIRDS[type].r;
  let px = SLING.x, py = SLING.y;
  let vx = (SLING.x - bx) * LAUNCH, vy = (SLING.y - by) * LAUNCH;
  const pts = [];
  let end = null, lastX = px, lastY = py, carry = 0;
  for (let i = 0; i < 600; i++) {
    const prevX = px, prevY = py;
    px += vx; py += vy; vy += GRAV * levelGravity(); /* 레벨별 중력과 동일하게 */
    if (py + r > GROUND) { end = { x: px, y: GROUND - r, r }; }
    else if (blocks.some(b => !b.dead && circleRotatedRectHit(px, py, r, b)) ||
             pigs.some(pg => !pg.dead && Math.hypot(px - pg.x, py - pg.y) < r + pg.r)) {
      end = { x: px, y: py, r };
    }
    const segEndX = end ? end.x : px, segEndY = end ? end.y : py;
    let segLen = Math.hypot(segEndX - prevX, segEndY - prevY);
    let used = 0;
    while (carry + (segLen - used) >= 13) {
      const need = 13 - carry;
      used += need;
      const t = segLen ? used / segLen : 0;
      lastX = prevX + (segEndX - prevX) * t;
      lastY = prevY + (segEndY - prevY) * t;
      pts.push({ x: lastX, y: lastY });
      carry = 0;
    }
    carry += segLen - used;
    if (end) break;
  }
  return { pts, end };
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
  syncAll(); /* Matter 강체 좌표·각도를 그리기용으로 동기화 */
  ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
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
    /* 성운 중심부 밝은 코어: 질감을 한 겹 더 (하늘은 어둡게 유지) */
    const core = ctx.createRadialGradient(nx + nr * 0.18, ny - nr * 0.12, 4, nx + nr * 0.18, ny - nr * 0.12, nr * 0.42);
    core.addColorStop(0, nc); core.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = core; ctx.fillRect(nx - nr * 0.3, ny - nr * 0.6, nr * 0.95, nr * 0.95);
  });
  const now = performance.now();
  /* 별 대부분은 고정 밝기, 소수(27개 중 1개꼴, 화면에 3~6개)만 은은하게 깜빡인다.
     기존 그리기 루프 안에서 투명도 계산만 바꾸므로 성능 부담은 사실상 없다. */
  ctx.fillStyle = "#ffffff";
  const starCount = Math.min(theme.stars, starField.length);
  for (let i = 0; i < starCount; i++) {
    const st = starField[i];
    ctx.globalAlpha = i % 27 === 0
      ? 0.5 + 0.5 * Math.abs(Math.sin(now / 1100 + st.phase))
      : 0.8;
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    if (i % 27 === 0) { /* 깜빡이는 별에만 십자 반짝임 */
      const tw = 0.5 + 0.5 * Math.abs(Math.sin(now / 1100 + st.phase));
      ctx.globalAlpha = tw * 0.65;
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1;
      const L = 5 + tw * 4;
      ctx.beginPath();
      ctx.moveTo(st.x - L, st.y); ctx.lineTo(st.x + L, st.y);
      ctx.moveTo(st.x, st.y - L); ctx.lineTo(st.x, st.y + L);
      ctx.stroke();
    }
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
  ctx.save(); /* 행성 표면 띠: 원 안쪽으로 클립해 질감 추가 */
  ctx.beginPath(); ctx.arc(0, 0, pl.r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath(); ctx.ellipse(-pl.r * 0.14, -pl.r * 0.28, pl.r * 0.8, pl.r * 0.19, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(pl.r * 0.19, pl.r * 0.33, pl.r * 0.71, pl.r * 0.17, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.16)";
  ctx.beginPath(); ctx.ellipse(0, pl.r * 0.05, pl.r * 1.02, pl.r * 0.13, -0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.10)";
  ctx.beginPath(); ctx.ellipse(-pl.r * 0.3, pl.r * 0.62, pl.r * 0.66, pl.r * 0.12, -0.2, 0, Math.PI * 2); ctx.fill();
  const shade = ctx.createLinearGradient(-pl.r, 0, pl.r, 0); /* 오른쪽 그림자 */
  shade.addColorStop(0.55, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.38)");
  ctx.fillStyle = shade; ctx.fillRect(-pl.r, -pl.r, pl.r * 2, pl.r * 2);
  ctx.restore();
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
  for (const sp of groundSpeckles) { /* 지면 돌·모래 질감 */
    ctx.fillStyle = sp.light ? "rgba(255,255,255,.16)" : "rgba(0,0,0,.22)";
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); ctx.fill();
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
  let aimEnd = null, aimPts = []; /* 궤적 점·목적지 (구조물 위에 그리기 위해 보관) */
  if (current) {
    const bx = aiming ? aiming.x : SLING.x, by = aiming ? aiming.y : SLING.y;
    if (aiming) {
      ctx.strokeStyle = "rgba(77,208,225,.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(SLING.x - 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(SLING.x + 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      /* 궤적 점은 구조물 뒤에 가려 끊겨 보이지 않게, 블록·외계인을 그린 뒤
         목적지 점과 함께 위에 그린다(아래 aimPts). */
      const traj = computeTrajectory(current, bx, by);
      aimPts = traj.pts;
      aimEnd = traj.end;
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

  for (const pt of aimPts) {
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1; ctx.stroke();
  }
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
  try { if (document.body && document.body.classList) document.body.classList.toggle("inGame", name === "game"); } catch (e) { /* 무시 */ }
  $("menuScreen").classList.toggle("hidden", name !== "menu");
  $("levelScreen").classList.toggle("hidden", name !== "levels");
  $("howScreen").classList.toggle("hidden", name !== "how");
  $("pauseScreen").classList.add("hidden");
  if (name !== "game") $("overlay").classList.add("hidden");
  if (name === "menu") refreshMenu();
  if (name === "levels") refreshLevelGrid();
  scheduleFitLayout(); /* 화면 전환에 맞춰 캔버스 크기 재계산 */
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
  const audible = soundOn && volume > 0;
  $("soundBtn").textContent = audible ? "🔊" : "🔇";
  $("menuSoundBtn").textContent = audible ? "🔊 소리 켜짐" : "🔇 소리 꺼짐";
  const pct = Math.round(volume * 100);
  for (const id of ["volumeSlider", "menuVolumeSlider"]) {
    const el = $(id);
    if (el && Number(el.value) !== pct) el.value = pct;
  }
  for (const id of ["volumeLabel", "menuVolumeLabel"]) {
    const el = $(id);
    if (el) el.textContent = pct + "%";
  }
}
function toggleSound() {
  if (soundOn && volume > 0) {
    soundOn = false;
    saveProgress();
    refreshSoundButtons();
    musicWanted = false; stopMusic();
  } else {
    soundOn = true;
    if (volume <= 0) volume = lastAudibleVolume || DEFAULT_VOLUME; /* 음소거 상태에서 켜면 이전 볼륨 복원 */
    saveProgress();
    applyVolume();
    refreshSoundButtons();
    beep(660, 0.12); startMusic();
  }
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
for (const id of ["volumeSlider", "menuVolumeSlider"]) {
  const el = $(id);
  if (el) el.addEventListener("input", () => setVolume(Number(el.value) / 100));
}
refreshSoundButtons(); /* 저장된 볼륨/소리 상태를 슬라이더에 반영 */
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
fitLayout(); /* 첫 프레임부터 16:9 최대 크기 + 고해상도로 */
loop();

/* ---------- PWA 서비스 워커 등록 (GitHub Pages에서 홈 화면 설치·오프라인) ----------
   file:// 미리보기나 Streamlit iframe에서는 등록이 실패할 수 있어 조용히 무시한다. */
try {
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    /* 새 버전이 배포되면 구버전 캐시에 머물지 않도록: 등록 시 업데이트를 확인하고,
       새 서비스 워커가 제어권을 넘겨받으면 한 번만 새로고침해 최신 화면을 보여준다 */
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then(reg => { if (reg && reg.update) reg.update().catch(() => {}); })
      .catch(() => {});
  }
} catch (e) { /* 무시 */ }

/* ---------- 솔버/테스트용 API (자동 검증 하네스에서 사용) ---------- */
function serializeState() {
  syncAll();
  const pack = e => ({ x: e.x, y: e.y, angle: e.angle || 0, vx: e.vx || 0, vy: e.vy || 0,
                       av: e.av || 0, hp: e.hp, dead: e.dead, shieldHp: e.shieldHp || 0 });
  return JSON.stringify({ levelIdx, queue: [...queue], score, levelStartScore,
    blocks: blocks.map(pack), pigs: pigs.map(pack) });
}
function restoreState(json) {
  const st = JSON.parse(json);
  loadLevel(st.levelIdx);
  const apply = (ent, saved) => {
    ent.hp = saved.hp; ent.dead = saved.dead;
    if (saved.dead) { removeBody(ent); return; }
    Matter.Body.setPosition(ent.body, { x: saved.x, y: saved.y });
    Matter.Body.setAngle(ent.body, saved.angle);
    Matter.Body.setVelocity(ent.body, { x: saved.vx, y: saved.vy });
    Matter.Body.setAngularVelocity(ent.body, saved.av);
  };
  blocks.forEach((b, i) => apply(b, st.blocks[i]));
  pigs.forEach((pg, i) => { apply(pg, st.pigs[i]); pg.outsideSteps = 0;
                            if (st.pigs[i].shieldHp != null) pg.shieldHp = st.pigs[i].shieldHp; });
  queue = [...st.queue]; score = st.score; levelStartScore = st.levelStartScore;
  state = "aim"; flying = null; projectiles = [];
  syncAll(); updateHud();
}
if (typeof window !== "undefined") {
  window.SpaceGame = {
    LEVELS, THEMES, BIRDS, MATERIALS, LAUNCH, GRAV, SLING, levelGravity, musicZoneIndex, computeStageSize, isPhoneLandscape, computeTrajectory,
    startLevel, loadLevel, serializeState, restoreState,
    launchWithAbility(dx, dy, abilityDelay = -1) {
      const p = launch(dx, dy);
      if (abilityDelay >= 0) pendingAbility = { delay: abilityDelay };
      return p;
    },
    step(n = 1) { for (let i = 0; i < n; i++) step(); },
    runUntilTurnEnd(maxSteps = 60 * 22) {
      let n = 0;
      while (state === "fly" && n < maxSteps) { step(); n++; }
      return n;
    },
    get state() { return state; },
    get volume() { return volume; },
    get soundOn() { return soundOn; },
    setVolume, toggleSound,
    get masterGainValue() { return masterGain ? masterGain.gain.value : null; },
    get engineGravity() { return engine ? engine.gravity.y : null; },
    get queue() { return [...queue]; },
    get projectiles() { syncAll(); return projectiles.map(p => ({ type: p.type, x: p.x, y: p.y, vx: p.vx, vy: p.vy, age: p.age, rest: p.rest, dead: !!p.dead, firstHitAge: p.firstHitAge, blastAge: p.blastAge })); },
    get pendingExplosions() { return pendingExplosions.length; },
    get particles() { return particles.length; },
    get score() { return score; },
    aliveAliens() { return pigs.filter(pg => !pg.dead).length; },
    alienHpLeft() { return pigs.reduce((sum, pg) => sum + Math.max(0, pg.hp) + Math.max(0, pg.shieldHp || 0), 0); },
    setScreen(name) { screen = name; },
  };
}
