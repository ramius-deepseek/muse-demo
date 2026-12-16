"use strict";
/* 새총 대작전 (Slingshot Siege)
   물리 기반 새총 게임: 6개 레벨, 4종 새 특수 능력, 파괴 가능한 구조물,
   TNT 폭발, 파티클, 점수·별점, 효과음(WebAudio) */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = 960, H = 540, GROUND = 500;
const GRAV = 0.45;
const SLING = { x: 190, y: 430 }; /* 최대한 당겨도 화면 왼쪽 밖으로 나가지 않게 앞쪽에 배치 */

const BIRDS = {
  red:    { color: "#e53935", belly: "#ffcdd2", r: 17, power: 1.0, name: "빨강" },
  blue:   { color: "#1e88e5", belly: "#bbdefb", r: 13, power: 0.8, name: "파랑" },
  yellow: { color: "#fdd835", belly: "#fff9c4", r: 15, power: 0.9, name: "노랑" },
  black:  { color: "#37474f", belly: "#b0bec5", r: 19, power: 1.5, name: "검정" },
};
const MATERIALS = {
  wood:  { hp: 60,  color: "#a9743f", edge: "#7c5227", score: 300 },
  glass: { hp: 25,  color: "#a8d8ea", edge: "#6fb3cc", score: 200 },
  stone: { hp: 140, color: "#8d99ae", edge: "#5f6b7d", score: 500 },
  tnt:   { hp: 10,  color: "#d32f2f", edge: "#8e1414", score: 1000 },
};

/* 블록: [x, y, w, h, 재질]  (x,y = 중심) / 돼지: [x, y, 반지름] */
const LEVELS = [
  { name: "첫 구조물", birds: ["red", "red", "blue"],
    blocks: [
      [700,470,16,60,"wood"],[760,470,16,60,"wood"],[730,432,110,14,"wood"],
      [730,402,16,46,"glass"],[730,372,80,12,"wood"],
      [850,470,16,60,"wood"],[850,432,70,14,"glass"],
    ],
    pigs: [[730,478,20],[730,345,17],[850,478,18]] },
  { name: "쌍둥이 탑", birds: ["blue", "yellow", "red", "black"],
    blocks: [
      [640,470,16,60,"glass"],[700,470,16,60,"glass"],[670,432,110,14,"wood"],
      [670,400,16,50,"wood"],[670,368,90,12,"glass"],
      [790,462,18,76,"wood"],[850,462,18,76,"wood"],[820,416,110,14,"stone"],
      [820,386,44,44,"tnt"],[820,350,90,12,"wood"],
    ],
    pigs: [[670,478,20],[670,342,16],[820,478,21],[820,322,15]] },
  { name: "돌 요새", birds: ["yellow", "black", "blue", "red", "black"],
    blocks: [
      [600,455,18,90,"stone"],[660,455,18,90,"stone"],[630,402,110,14,"stone"],
      [630,368,50,50,"tnt"],[630,334,100,12,"wood"],
      [760,470,16,60,"wood"],[820,470,16,60,"wood"],[790,432,110,14,"glass"],
      [790,402,16,46,"glass"],[790,372,80,12,"wood"],
      [900,455,18,90,"stone"],[900,402,70,14,"stone"],[900,368,44,44,"tnt"],
    ],
    pigs: [[630,476,22],[630,308,16],[790,478,19],[790,345,15],[900,476,20]] },
  { name: "다리", birds: ["yellow", "red", "blue", "black", "red"],
    blocks: [
      [600,455,22,90,"stone"],[840,455,22,90,"stone"],[720,403,300,14,"wood"],
      [660,470,16,60,"glass"],[780,470,16,60,"glass"],
      [630,374,44,44,"tnt"],[810,374,44,44,"tnt"],[720,345,240,14,"wood"],
    ],
    pigs: [[700,481,19],[750,481,19],[720,380,16],[720,321,17]] },
  { name: "피라미드", birds: ["blue", "black", "yellow", "red", "black", "blue"],
    blocks: [
      [610,482,70,36,"stone"],[690,482,70,36,"wood"],[770,482,70,36,"wood"],[850,482,70,36,"stone"],
      [650,446,70,36,"glass"],[730,446,44,44,"tnt"],[810,446,70,36,"glass"],
      [690,410,70,36,"wood"],[770,410,70,36,"wood"],
      [730,374,70,36,"glass"],
    ],
    pigs: [[530,481,19],[625,412,16],[835,412,16],[730,340,16],[915,482,18]] },
  { name: "최종 요새", birds: ["black", "yellow", "blue", "red", "black", "red"],
    blocks: [
      [558,450,18,100,"stone"],[622,450,18,100,"stone"],[590,393,110,14,"wood"],
      [555,364,44,44,"tnt"],[590,360,16,52,"glass"],[590,327,90,14,"wood"],
      [698,450,18,100,"wood"],[762,450,18,100,"wood"],[730,393,110,14,"stone"],
      [695,364,44,44,"tnt"],[730,360,16,52,"glass"],[730,327,90,14,"stone"],
      [838,450,18,100,"stone"],[902,450,18,100,"stone"],[870,393,110,14,"wood"],
      [835,364,44,44,"tnt"],[870,360,16,52,"glass"],[870,327,90,14,"wood"],
    ],
    pigs: [[590,481,19],[730,481,19],[870,481,19],[590,303,17],[730,303,17],[870,303,17]] },
];

let levelIdx = 0, score = 0, queue = [], blocks = [], pigs = [],
    projectiles = [], particles = [], floaters = [],
    aiming = null, flying = null, state = "aim", settleTimer = 0,
    soundOn = true, shake = 0, clouds = [], camX = 0, banner = null;

for (let i = 0; i < 7; i++)
  clouds.push({ x: Math.random() * W, y: 30 + Math.random() * 110, s: 0.6 + Math.random(), v: 0.15 + Math.random() * 0.25 });

/* ---------- 효과음 ---------- */
let audioCtx = null;
function beep(freq, dur, type = "sine", vol = 0.15, slide = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* 소리 없이 진행 */ }
}

/* ---------- 레벨 ---------- */
function loadLevel(idx) {
  const lv = LEVELS[idx];
  queue = [...lv.birds];
  blocks = lv.blocks.map(([x, y, w, h, m]) => ({ x, y, w, h, m, hp: MATERIALS[m].hp, vy: 0, vx: 0, angle: 0, av: 0, dead: false }));
  pigs = lv.pigs.map(([x, y, r]) => ({ x, y, r, hp: 40, vy: 0, vx: 0, angle: 0, av: 0, dead: false, blink: Math.random() * 200 }));
  projectiles = []; particles = []; floaters = [];
  flying = null; aiming = null; state = "aim"; settleTimer = 0;
  document.getElementById("overlay").classList.add("hidden");
  camX = 0; banner = { text: "레벨 " + (idx + 1) + (lv.name ? " · " + lv.name : ""), life: 110 };
  updateHud();
}
function updateHud() {
  document.getElementById("levelLabel").textContent = (levelIdx + 1) + " / " + LEVELS.length;
  document.getElementById("scoreLabel").textContent = score.toLocaleString();
  const icon = { red: "🔴", blue: "🔵", yellow: "🟡", black: "⚫" };
  document.getElementById("birdsLabel").textContent = queue.map(b => icon[b]).join("") || "—";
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
function explode(x, y, radius, dmg) {
  shake = Math.max(shake, 10);
  burst(x, y, "#ff9800", 42, 7); burst(x, y, "#f44336", 26, 5); burst(x, y, "#9e9e9e", 20, 3);
  beep(90, 0.5, "sawtooth", 0.25, -60);
  for (const b of blocks) {
    if (b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < radius) { damageBlock(b, dmg * (1 - d / radius) + 20);
      b.vx += (b.x - x) / (d + 20) * 7; b.vy -= 3.5; b.av += (Math.random() - 0.5) * 0.22; }
  }
  for (const p of pigs) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < radius) { damagePig(p, dmg * (1 - d / radius) + 25);
      p.vx += (p.x - x) / (d + 20) * 8; p.vy -= 4; p.av += (Math.random() - 0.5) * 0.3; }
  }
}
function damageBlock(b, dmg) {
  if (b.dead) return;
  b.hp -= dmg;
  if (b.hp <= 0) {
    b.dead = true;
    addScore(MATERIALS[b.m].score, b.x, b.y - 14);
    burst(b.x, b.y, MATERIALS[b.m].color, 18, 4);
    beep(180, 0.15, "square", 0.08, -80);
    if (b.m === "tnt") setTimeout(() => explode(b.x, b.y, 130, 160), 60);
  }
}
function damagePig(p, dmg) {
  if (p.dead) return;
  p.hp -= dmg;
  if (p.hp <= 0) {
    p.dead = true;
    addScore(5000, p.x, p.y - 24);
    burst(p.x, p.y, "#7cb342", 24, 4.5);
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
    for (const off of [-2.2, 2.2]) {
      projectiles.push({ ...p, vy: p.vy + off, abilityUsed: true, trail: [] });
    }
    beep(900, 0.2, "sine", 0.12, 400);
  } else if (p.type === "yellow") {
    const s = Math.hypot(p.vx, p.vy) || 1;
    p.vx += (p.vx / s) * 9; p.vy += (p.vy / s) * 9;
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
  if (p.trail.length > 22) p.trail.shift();
  const speed = Math.hypot(p.vx, p.vy);
  const spec = BIRDS[p.type];

  for (const b of blocks) {
    if (b.dead || !circleRectHit(p, b)) continue;
    damageBlock(b, speed * 9 * spec.power);
    b.av += ((p.y - b.y) * p.vx - (p.x - b.x) * p.vy) * 0.00045 * spec.power;
    b.vx += p.vx * 0.16 * spec.power;
    if (b.dead) { p.vx *= 0.72; p.vy *= 0.72; }
    else { p.vx *= -0.25; p.vy *= 0.4; p.x += p.vx * 2; }
    if (p.type === "black" && !p.abilityUsed) { p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999; }
  }
  for (const pig of pigs) {
    if (pig.dead) continue;
    if (Math.hypot(p.x - pig.x, p.y - pig.y) < p.r + pig.r) {
      damagePig(pig, speed * 10 * spec.power + 15);
      pig.vx += p.vx * 0.35; pig.av += p.vx * 0.012;
      p.vx *= 0.55; p.vy *= 0.55;
      if (p.type === "black" && !p.abilityUsed) { p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999; }
    }
  }
  if (p.y + p.r > GROUND) {
    p.y = GROUND - p.r;
    p.vy *= -0.35; p.vx *= 0.65;
    if (Math.abs(p.vy) < 1.2) p.vy = 0;
    if (p.type === "black" && !p.abilityUsed && speed > 6) {
      p.abilityUsed = true; explode(p.x, p.y, 125, 170); p.rest = 999;
    }
  }
  if (speed < 0.9 && p.y + p.r >= GROUND - 1) p.rest++; else if (p.rest < 900) p.rest = 0;
  if (p.x > W + 60 || p.x < -60) p.rest = 999;
}
/* 받침이 사라진 블록·돼지는 떨어지고, 착지 충격으로 피해 */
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
  obj.vx = (obj.vx || 0) * 0.92;
  obj.angle = (obj.angle || 0) + (obj.av || 0);
  obj.av = (obj.av || 0) * 0.94;
  if (bottom < support - 1) {
    obj.vy += GRAV; obj.y += obj.vy;
    if (obj.y + halfH >= support) {
      obj.y = support - halfH;
      if (obj.vy > 5) onLand((obj.vy - 4) * 14);
      if (Math.abs(obj.av) > 0.02) obj.av *= -0.35; else obj.av = 0;
      obj.vy = 0;
    }
  } else {
    obj.vy = 0;
    /* 착지 후 가까운 직각으로 서서히 정렬 */
    const target = Math.round(obj.angle / (Math.PI / 2)) * (Math.PI / 2);
    obj.angle += (target - obj.angle) * 0.08;
  }
}
function step() {
  for (const c of clouds) { c.x += c.v; if (c.x > W + 90) c.x = -90; }
  if (shake > 0) shake *= 0.85;
  /* 화면 고정: 카메라가 새를 따라 좌우로 움직이지 않는다 (camX는 항상 0) */
  if (banner && --banner.life <= 0) banner = null;

  projectiles = projectiles.filter(p => p.rest < 70);
  for (const p of projectiles) stepProjectile(p);
  for (const b of blocks) if (!b.dead) stepFalling(b, b.h / 2, d => damageBlock(b, d));
  for (const pig of pigs) if (!pig.dead) stepFalling(pig, pig.r, d => damagePig(pig, d));

  particles = particles.filter(pt => --pt.life > 0);
  for (const pt of particles) { pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.18; }
  floaters = floaters.filter(f => --f.life > 0);
  for (const f of floaters) f.y -= 0.8;

  if (state === "fly") {
    const busy = projectiles.length > 0 || blocks.some(b => !b.dead && b.vy > 0.5);
    if (!busy) {
      if (++settleTimer > 45) endTurn();
    } else settleTimer = 0;
  }
}
function endTurn() {
  flying = null;
  if (pigs.every(p => p.dead)) return win();
  if (queue.length === 0) return lose();
  state = "aim";
}
function win() {
  state = "done";
  const bonus = queue.length * 10000;
  if (bonus) addScore(bonus, SLING.x + 60, SLING.y - 90);
  const stars = queue.length >= 2 ? 3 : queue.length === 1 ? 2 : 1;
  showOverlay(levelIdx === LEVELS.length - 1 ? "🏆 전체 클리어!" : "🎉 레벨 클리어!", "★".repeat(stars) + "☆".repeat(3 - stars),
    `점수 ${score.toLocaleString()}점` + (bonus ? ` (남은 새 보너스 +${bonus.toLocaleString()})` : ""));
  beep(660, 0.2); setTimeout(() => beep(880, 0.2), 160); setTimeout(() => beep(1100, 0.35), 320);
}
function lose() {
  state = "done";
  showOverlay("😢 실패…", "", "돼지가 아직 남아 있어요. 각도와 능력을 바꿔 다시 도전해 보세요.");
  beep(300, 0.4, "sine", 0.12, -150);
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
function drawBird(x, y, type, angle = 0) {
  const s = BIRDS[type];
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = "#263238"; /* 꼬리깃 */
  for (const a of [-0.5, -0.15, 0.2]) {
    ctx.save(); ctx.rotate(Math.PI + a);
    ctx.beginPath(); ctx.ellipse(s.r * 1.05, 0, s.r * 0.55, s.r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const grad = ctx.createRadialGradient(-s.r * 0.35, -s.r * 0.4, s.r * 0.2, 0, 0, s.r * 1.15);
  grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.25, s.color); grad.addColorStop(1, s.color);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1.5; ctx.stroke();
  const flap = Math.sin(performance.now() / 90) * 0.35;
  ctx.fillStyle = s.color; /* 날개 */
  ctx.save(); ctx.translate(-s.r * 0.25, s.r * 0.1); ctx.rotate(-0.5 + flap);
  ctx.beginPath(); ctx.ellipse(-s.r * 0.35, 0, s.r * 0.62, s.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = s.belly;
  ctx.beginPath(); ctx.ellipse(2, s.r * 0.45, s.r * 0.55, s.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(s.r * 0.35, -s.r * 0.3, s.r * 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(s.r * 0.45, -s.r * 0.3, s.r * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#222"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.r * 0.05, -s.r * 0.75); ctx.lineTo(s.r * 0.65, -s.r * 0.5); ctx.stroke();
  ctx.fillStyle = "#fb8c00";
  ctx.beginPath();
  ctx.moveTo(s.r * 0.7, -s.r * 0.1); ctx.lineTo(s.r * 1.25, s.r * 0.12); ctx.lineTo(s.r * 0.7, s.r * 0.35);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawPig(p) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
  ctx.fillStyle = "#7cb342";
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#558b2f";
  ctx.beginPath(); ctx.arc(-p.r * 0.55, -p.r * 0.8, p.r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.r * 0.55, -p.r * 0.8, p.r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#aed581";
  ctx.beginPath(); ctx.ellipse(0, p.r * 0.15, p.r * 0.42, p.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#33691e";
  ctx.beginPath(); ctx.arc(-p.r * 0.16, p.r * 0.15, p.r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.r * 0.16, p.r * 0.15, p.r * 0.09, 0, Math.PI * 2); ctx.fill();
  const blink = (performance.now() / 16 + p.blink) % 220 < 8;
  ctx.fillStyle = "#fff";
  for (const sx of [-0.42, 0.42]) {
    ctx.beginPath(); ctx.ellipse(sx * p.r, -p.r * 0.38, p.r * 0.24, blink ? 1.5 : p.r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (!blink) {
    ctx.fillStyle = "#222";
    for (const sx of [-0.42, 0.42]) {
      ctx.beginPath(); ctx.arc(sx * p.r - 2, -p.r * 0.38, p.r * 0.11, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (p.hp < 40) { /* 다친 표시 */
    ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-p.r * 0.6, -p.r * 0.6); ctx.lineTo(p.r * 0.6, p.r * 0.7); ctx.stroke();
  }
  ctx.restore();
}
function drawBlock(b) {
  const m = MATERIALS[b.m];
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle || 0);
  ctx.fillStyle = m.color;
  ctx.strokeStyle = m.edge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 3); ctx.fill(); ctx.stroke();
  if (b.m === "tnt") {
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("TNT", 0, 0);
  } else if (b.m === "wood") {
    ctx.strokeStyle = "rgba(90,55,20,.55)"; ctx.lineWidth = 1.4;
    const horiz = b.w >= b.h;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      if (horiz) { ctx.moveTo(-b.w/2 + 3, i * b.h / 4); ctx.quadraticCurveTo(0, i * b.h / 4 + 2, b.w/2 - 3, i * b.h / 4); }
      else { ctx.moveTo(i * b.w / 4, -b.h/2 + 3); ctx.quadraticCurveTo(i * b.w / 4 + 2, 0, i * b.w / 4, b.h/2 - 3); }
      ctx.stroke();
    }
  } else if (b.m === "stone") {
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.beginPath(); ctx.ellipse(-b.w/5, -b.h/5, Math.min(9, b.w/4), Math.min(5, b.h/4), -0.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.16)";
    ctx.beginPath(); ctx.ellipse(b.w/5, b.h/5, Math.min(8, b.w/4), Math.min(4, b.h/4), -0.5, 0, Math.PI*2); ctx.fill();
  } else if (b.m === "glass") {
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-b.w / 2 + 4, b.h / 2 - 4); ctx.lineTo(b.w / 2 - 4, -b.h / 2 + 4); ctx.stroke();
  }
  const ratio = b.hp / MATERIALS[b.m].hp;
  if (ratio < 0.65) { /* 금 간 표시 */
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-b.w / 4, -b.h / 2); ctx.lineTo(0, 0); ctx.lineTo(-b.w / 5, b.h / 2);
    if (ratio < 0.35) { ctx.moveTo(b.w / 3, -b.h / 2); ctx.lineTo(b.w / 6, b.h / 4); }
    ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  ctx.save();
  /* 폭발 때도 화면이 흔들리지 않게 고정 */
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#7ec8e3"); sky.addColorStop(0.7, "#cdeffd"); sky.addColorStop(1, "#e8f9ff");
  ctx.fillStyle = sky; ctx.fillRect(-12, -12, W + 24, H + 24);
  ctx.fillStyle = "#fff59d";
  ctx.beginPath(); ctx.arc(880, 66, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.92)";
  for (const c of clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 42 * c.s, 17 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 30 * c.s, c.y + 5, 32 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#9ccc65"; /* 먼 언덕 */
  ctx.beginPath(); ctx.ellipse(240, GROUND + 26, 340, 92, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7cb342";
  ctx.beginPath(); ctx.ellipse(760, GROUND + 30, 400, 110, 0, Math.PI, Math.PI * 2); ctx.fill();
  /* 나무 (시차 배경) */
  for (let i = 0; i < 6; i++) {
    const tx = ((i * 190 + 60 - camX * 0.35) % (W + 160) + W + 160) % (W + 160) - 80;
    ctx.fillStyle = "#6d4c41"; ctx.fillRect(tx - 5, GROUND - 58, 10, 58);
    ctx.fillStyle = "#43a047";
    ctx.beginPath(); ctx.arc(tx, GROUND - 84, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#66bb6a";
    ctx.beginPath(); ctx.arc(tx - 20, GROUND - 62, 22, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(tx + 20, GROUND - 62, 22, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#66bb4a"; ctx.fillRect(-12, GROUND, W + 24, H - GROUND + 12);
  ctx.fillStyle = "#8d6e63"; ctx.fillRect(-12, GROUND + 14, W + 24, H - GROUND);
  ctx.save(); ctx.translate(-camX, 0);

  /* 새총 */
  ctx.strokeStyle = "#6d4c41"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(SLING.x, GROUND); ctx.lineTo(SLING.x, SLING.y + 16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SLING.x, SLING.y + 18); ctx.lineTo(SLING.x - 17, SLING.y - 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SLING.x, SLING.y + 18); ctx.lineTo(SLING.x + 17, SLING.y - 14); ctx.stroke();

  const current = state === "aim" ? queue[0] : null;
  let aimEnd = null; /* 궤적 최종 목적지 (구조물 위에 그리기 위해 보관) */
  if (current) {
    const bx = aiming ? aiming.x : SLING.x, by = aiming ? aiming.y : SLING.y;
    if (aiming) {
      ctx.strokeStyle = "#4e342e"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(SLING.x - 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(SLING.x + 17, SLING.y - 14); ctx.lineTo(bx, by); ctx.stroke();
      /* 궤적 미리보기: 실제 발사 물리와 같은 식으로, 땅·블록·돼지에
         처음 닿는 지점(최종 목적지)까지 끝까지 시뮬레이션한다 */
      const r = BIRDS[current].r;
      let px = SLING.x, py = SLING.y, vx = (SLING.x - bx) * 0.16, vy = (SLING.y - by) * 0.16;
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
    drawBird(bx, by, current);
    /* 대기 중인 새들 */
    queue.slice(1).forEach((t, i) => drawBird(34 + i * 38, GROUND - BIRDS[t].r, t));
  }

  ctx.fillStyle = "rgba(0,0,0,.16)";
  for (const b of blocks) if (!b.dead) {
    ctx.beginPath(); ctx.ellipse(b.x, GROUND + 7, b.w * 0.55, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of pigs) if (!p.dead) {
    ctx.beginPath(); ctx.ellipse(p.x, GROUND + 7, p.r * 0.9, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of blocks) if (!b.dead) drawBlock(b);
  for (const p of pigs) if (!p.dead) drawPig(p);

  if (aimEnd) {
    /* 최종 목적지 표시: 주황 링 + X (구조물 위에 보이게 마지막에 그림) */
    const { x: endX, y: endY, r } = aimEnd;
    const pulse = 11 + Math.sin(performance.now() / 140) * 2.5;
    if (endX >= 0 && endX <= W) {
      ctx.strokeStyle = "#ff5722"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(endX, endY, pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(endX - 6, endY - 6); ctx.lineTo(endX + 6, endY + 6);
      ctx.moveTo(endX + 6, endY - 6); ctx.lineTo(endX - 6, endY + 6);
      ctx.stroke();
    } else {
      /* 목적지가 화면 밖이면 가장자리에 방향 화살표로 표시 */
      const edgeX = endX > W ? W - 14 : 14, dir = endX > W ? 1 : -1;
      ctx.fillStyle = "#ff5722";
      ctx.beginPath();
      ctx.moveTo(edgeX + dir * 12, GROUND - r);
      ctx.lineTo(edgeX - dir * 8, GROUND - r - 11);
      ctx.lineTo(edgeX - dir * 8, GROUND - r + 11);
      ctx.closePath(); ctx.fill();
    }
  }

  for (const p of projectiles) {
    ctx.fillStyle = "rgba(255,255,255,.55)";
    p.trail.forEach((t, i) => {
      ctx.beginPath(); ctx.arc(t.x, t.y, 2 + i * 0.12, 0, Math.PI * 2); ctx.fill();
    });
    drawBird(p.x, p.y, p.type, Math.atan2(p.vy, p.vx) * 0.6);
  }
  for (const pt of particles) {
    ctx.globalAlpha = Math.min(1, pt.life / 30);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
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
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function loop() { step(); draw(); requestAnimationFrame(loop); }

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
  a.y = Math.min(a.y, GROUND - 16);
  return a;
}
canvas.addEventListener("pointerdown", e => {
  e.preventDefault();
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
    /* 터치: 누른 지점 기준 상대 드래그. 당길수록 새가 손가락 위로 떠서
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
  const dx = (SLING.x - aiming.x) * 0.16, dy = (SLING.y - aiming.y) * 0.16;
  aiming = null; aimPointerId = null; touchGrab = null;
  /* 살짝만 당겼다 놓으면 발사 취소 (조준을 되돌릴 수 있다) */
  if (Math.hypot(dx, dy) > 2.2) launch(dx, dy);
}
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", e => {
  if (e.pointerId !== aimPointerId) return;
  aiming = null; aimPointerId = null; touchGrab = null;
});
canvas.addEventListener("contextmenu", e => e.preventDefault()); /* 길게 눌러도 메뉴 안 뜨게 */

document.getElementById("restartBtn").addEventListener("click", () => loadLevel(levelIdx));
document.getElementById("retryBtn").addEventListener("click", () => loadLevel(levelIdx));
document.getElementById("nextBtn").addEventListener("click", () => {
  if (levelIdx < LEVELS.length - 1) loadLevel(++levelIdx);
});
document.getElementById("soundBtn").addEventListener("click", e => {
  soundOn = !soundOn;
  e.target.textContent = soundOn ? "🔊" : "🔇";
});

loadLevel(0);
loop();
