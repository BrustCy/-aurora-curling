// Aurora Sheet game loop: turns, hammer, ends, sweeping and shot scenes.
import {
  ENDS_IN_MATCH, HACK, HOUSE, STONES_PER_END, TEAMS, VIEW,
  otherTeam, powerToSpeed,
} from "./config.js";
import {
  anyMoving, distanceToButton, inHouse, launch, makeStone,
  scoreEnd, speedOf, stepStones,
} from "./physics.js";
import { addExecutionError, planAiShot } from "./ai.js";
import {
  ensureAudio, playClack, playRelease, playScore, playWhistle,
  setRumble, startRumble, stopRumble,
} from "./audio.js";
import { drawScene } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const status = document.getElementById("status");
const params = new URLSearchParams(location.search);
const shotScene = params.get("shot");

const state = {
  phase: "menu", end: 1, hammer: "aurora", turn: "aurora",
  stones: [], stonesLeft: { aurora: STONES_PER_END, ember: STONES_PER_END },
  totals: { aurora: 0, ember: 0 }, endScores: [],
  aimAngle: 0, aimPower: 0.52, aimSpeed: powerToSpeed(0.52), aimCurl: 0.7,
  activeStone: null, sweeping: false, sweepEnergy: 0, brushTrail: [],
  banner: "", endHeadline: "", endDetail: "", aiTimer: 0, settleTimer: 0,
};
const keys = new Set();
const mouse = { x: HOUSE.x, y: HOUSE.y, down: false, lastX: 0, wiggle: 0 };

function say(text) { state.banner = text; status.textContent = text; }
function waitingStone(team) {
  const stone = makeStone(team, HACK.x, HACK.y);
  stone.waiting = true;
  state.stones.push(stone);
  return stone;
}
function firstThrower() { return otherTeam(state.hammer); }

function startMatch() {
  state.end = 1;
  state.hammer = "aurora";
  state.totals = { aurora: 0, ember: 0 };
  state.endScores = [];
  startEnd();
}
function startEnd() {
  state.stones = [];
  state.brushTrail = [];
  state.stonesLeft = { aurora: STONES_PER_END, ember: STONES_PER_END };
  state.turn = firstThrower();
  state.phase = "aim";
  waitingStone(state.turn);
  say(`End ${state.end}: ${TEAMS[state.hammer].name} holds the hammer 🔨 — `
    + `${TEAMS[state.turn].name} to throw`);
  if (state.turn === "ember") state.aiTimer = 1.1;
}

function deliver(angle, power, curl) {
  const stone = state.stones.find((candidate) => candidate.waiting)
    || waitingStone(state.turn);
  stone.waiting = false;
  stone.x = HACK.x; stone.y = HACK.y;
  launch(stone, angle, powerToSpeed(power), curl);
  state.activeStone = stone;
  state.stonesLeft[state.turn] -= 1;
  state.phase = "slide";
  state.sweepEnergy = 0;
  state.brushTrail = [];
  playRelease();
  startRumble();
}

function finishShot() {
  stopRumble();
  const thrown = state.activeStone;
  state.activeStone = null;
  state.sweeping = false;
  if (thrown && !thrown.removed && !thrown.crossedHog) {
    thrown.removed = true;
    say("Hogged! The stone never crossed the hog line");
    playWhistle();
  }
  for (const stone of state.stones) {
    if (!stone.removed && !stone.crossedHog && !stone.waiting) stone.removed = true;
  }
  const totalLeft = state.stonesLeft.aurora + state.stonesLeft.ember;
  if (totalLeft === 0) { finishEnd(); return; }
  state.turn = otherTeam(state.turn);
  if (state.stonesLeft[state.turn] === 0) state.turn = otherTeam(state.turn);
  state.phase = "aim";
  waitingStone(state.turn);
  const shot = currentShotStone();
  say(shot
    ? `${TEAMS[shot.team].name} lies shot — ${TEAMS[state.turn].name} to throw`
    : `${TEAMS[state.turn].name} to throw`);
  if (state.turn === "ember") state.aiTimer = 1.0;
}
function currentShotStone() {
  return state.stones.filter((stone) => !stone.removed && !stone.waiting && inHouse(stone))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0] || null;
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const scores = { aurora: 0, ember: 0 };
  if (result.team) {
    scores[result.team] = result.points;
    state.totals[result.team] += result.points;
    for (const stone of result.counting) stone.flash = 1;
    state.hammer = otherTeam(result.team);
    state.endHeadline = `${TEAMS[result.team].name} SCORES ${result.points}`;
    state.endDetail = result.points >= 3
      ? "A big end! The hammer changes hands."
      : "Closest stones count. Hammer to the other skip.";
    playScore(result.points);
  } else {
    state.endHeadline = "BLANK END";
    state.endDetail = "No stone in the house — hammer stays put.";
  }
  state.endScores[state.end - 1] = scores;
  if (state.end >= ENDS_IN_MATCH) {
    state.phase = "match";
    const winner = state.totals.aurora === state.totals.ember ? null
      : state.totals.aurora > state.totals.ember ? "aurora" : "ember";
    state.endHeadline = winner
      ? `${TEAMS[winner].name} WINS THE MATCH 🏆` : "MATCH TIED 🤝";
    state.endDetail = winner === "aurora"
      ? "You out-curled the Ember skip under the lights."
      : winner ? "The Ember skip takes it. Run it back?" : "Honours even on the sheet.";
  } else {
    state.phase = "end";
  }
  say(state.endHeadline);
}

function update(dt) {
  for (const stone of state.stones) stone.flash = Math.max(0, stone.flash - dt * 1.6);
  if (state.phase === "aim") {
    if (state.turn === "aurora") updateAim(dt);
    else {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) {
        const pressure = state.end === ENDS_IN_MATCH && state.stonesLeft.ember <= 2;
        const plan = addExecutionError(planAiShot(state), pressure);
        say(plan.call);
        deliver(plan.angle, plan.power, plan.curl);
      }
    }
  }
  if (state.phase === "slide") {
    const stone = state.activeStone;
    const wantsSweep = stone && stone.team === "aurora"
      && (keys.has(" ") || mouse.down) && mouse.wiggle > 26;
    state.sweeping = Boolean(wantsSweep);
    state.sweepEnergy = Math.max(0, Math.min(1,
      state.sweepEnergy + (state.sweeping ? dt * 2.4 : -dt * 1.8)));
    mouse.wiggle = Math.max(0, mouse.wiggle - dt * 260);
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      stepStones(state.stones, dt / steps, state.sweeping && state.sweepEnergy > 0.12,
        (strength) => playClack(strength));
    }
    if (state.sweeping && stone && !stone.removed) {
      const speed = speedOf(stone);
      if (speed > 5) {
        state.brushTrail.push({
          x: stone.x + stone.vx / speed * 42,
          y: stone.y + stone.vy / speed * 42,
        });
        if (state.brushTrail.length > 140) state.brushTrail.shift();
      }
    }
    if (stone) setRumble(speedOf(stone), state.sweeping);
    if (!anyMoving(state.stones)) {
      state.settleTimer += dt;
      if (state.settleTimer > 0.45) { state.settleTimer = 0; finishShot(); }
    } else state.settleTimer = 0;
  }
}

function updateAim(dt) {
  const fine = keys.has("shift") ? 0.25 : 1;
  if (keys.has("arrowleft") || keys.has("a")) state.aimAngle -= 0.14 * dt * fine;
  if (keys.has("arrowright") || keys.has("d")) state.aimAngle += 0.14 * dt * fine;
  if (keys.has("w") || keys.has("arrowup")) state.aimPower += 0.32 * dt * fine;
  if (keys.has("s") || keys.has("arrowdown")) state.aimPower -= 0.32 * dt * fine;
  if (keys.has("q")) state.aimCurl -= 1.5 * dt;
  if (keys.has("e")) state.aimCurl += 1.5 * dt;
  state.aimAngle = Math.max(-0.24, Math.min(0.24, state.aimAngle));
  state.aimPower = Math.max(0.05, Math.min(0.99, state.aimPower));
  state.aimCurl = Math.max(-1, Math.min(1, state.aimCurl));
  state.aimSpeed = powerToSpeed(state.aimPower);
}

function advance() {
  ensureAudio();
  if (state.phase === "menu") startMatch();
  else if (state.phase === "aim" && state.turn === "aurora") {
    say("Aurora delivers — sweep it home!");
    deliver(state.aimAngle, state.aimPower, state.aimCurl);
  } else if (state.phase === "end") {
    state.end += 1;
    startEnd();
  } else if (state.phase === "match") startMatch();
}

function toView(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
  const offsetX = (rect.width - VIEW.width * scale) / 2;
  const offsetY = (rect.height - VIEW.height * scale) / 2;
  return {
    x: (event.clientX - rect.left - offsetX) / scale,
    y: (event.clientY - rect.top - offsetY) / scale,
  };
}
canvas.addEventListener("pointermove", (event) => {
  const point = toView(event);
  mouse.wiggle += Math.abs(point.x - mouse.lastX);
  mouse.lastX = point.x;
  mouse.x = point.x; mouse.y = point.y;
  if (state.phase === "aim" && state.turn === "aurora" && point.x > HACK.x + 60) {
    state.aimAngle = Math.max(-0.24, Math.min(0.24,
      Math.atan2(point.y - HACK.y, point.x - HACK.x)));
  }
});
canvas.addEventListener("pointerdown", (event) => {
  mouse.down = true;
  ensureAudio();
  if (state.phase !== "slide") advance();
  event.preventDefault();
});
window.addEventListener("pointerup", () => { mouse.down = false; });
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === " " || key.startsWith("arrow")) event.preventDefault();
  if (key === " " && !keys.has(" ") && state.phase !== "slide") advance();
  keys.add(key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * ratio);
  canvas.height = Math.floor(window.innerHeight * ratio);
}
window.addEventListener("resize", resize);
resize();

// Screenshot scenes: real game state, posed mid-end so the sheet, both
// teams' stones, the brush trail, hammer and score all read at a glance.
function poseShotScene(name) {
  state.end = 3;
  state.hammer = "aurora";
  state.totals = { aurora: 3, ember: 2 };
  state.endScores = [{ aurora: 2, ember: 0 }, { aurora: 0, ember: 2 }, undefined, undefined];
  state.stonesLeft = { aurora: 2, ember: 1 };
  const placed = [
    ["aurora", HOUSE.x - 12, HOUSE.y - 18], ["ember", HOUSE.x + 34, HOUSE.y + 30],
    ["aurora", HOUSE.x - 58, HOUSE.y + 44], ["ember", HOUSE.x - 96, HOUSE.y - 52],
    ["aurora", HOUSE.x - 228, HOUSE.y - 26], ["ember", HOUSE.x - 168, HOUSE.y + 88],
    ["aurora", HOUSE.x + 72, HOUSE.y - 64], ["ember", 640, 300],
  ];
  state.stones = placed.map(([team, x, y]) => {
    const stone = makeStone(team, x, y);
    stone.crossedHog = true;
    stone.angle = x / 90;
    return stone;
  });
  state.brushTrail = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    state.brushTrail.push({
      x: 560 + t * 360,
      y: 486 - t * 92 + Math.sin(t * 9) * 13,
    });
  }
  if (name === "aim") {
    state.phase = "aim"; state.turn = "aurora";
    state.aimAngle = -0.035; state.aimPower = 0.56; state.aimCurl = 0.8;
    state.aimSpeed = powerToSpeed(state.aimPower);
    waitingStone("aurora");
    say("End 3: AURORA holds the hammer 🔨 — draw to the button");
  } else if (name === "score") {
    state.phase = "end";
    state.endScores[2] = { aurora: 2, ember: 0 };
    state.totals = { aurora: 5, ember: 2 };
    state.endHeadline = "AURORA SCORES 2";
    state.endDetail = "Closest stones count. Hammer to the other skip.";
    say("AURORA SCORES 2");
  } else {
    state.phase = "slide"; state.turn = "aurora";
    const active = makeStone("aurora", 856, 402);
    active.vx = 300; active.vy = -42; active.moving = true; active.crossedHog = true;
    active.trail = state.brushTrail.map((point) => ({ x: point.x - 44, y: point.y + 8 }));
    state.stones.push(active);
    state.activeStone = active;
    state.sweeping = true;
    state.sweepEnergy = 0.82;
    say("Sweep! Sweep! Aurora stone curling to the button");
  }
}
if (shotScene) poseShotScene(shotScene);
else say("Aurora Sheet — press SPACE to play");

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (!shotScene) update(dt);
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#07131f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.width * scale) / 2,
    (canvas.height - VIEW.height * scale) / 2);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
