// Stone physics: ice friction, handle curl, sweeping and collisions.
import {
  CURL_ACCEL, FRICTION, HOG_LINE_X, HOUSE, RESTITUTION, SHEET,
  STOP_SPEED, STONE_RADIUS, SWEPT_FRICTION,
} from "./config.js";

let nextStoneId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0, curl: 0,
    angle: Math.random() * Math.PI * 2, spin: 0, moving: false,
    crossedHog: x > HOG_LINE_X, trail: [], removed: false, flash: 0,
  };
}
export function speedOf(stone) { return Math.hypot(stone.vx, stone.vy); }
export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}
export function inHouse(stone) {
  return distanceToButton(stone) <= HOUSE.rings[0] + STONE_RADIUS;
}

export function launch(stone, angle, speed, curl) {
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.curl = curl;
  stone.spin = curl * 1.6;
  stone.moving = true;
  stone.trail = [{ x: stone.x, y: stone.y }];
}

// One fixed step. `sweeping` is true while the brush works the ice ahead
// of the delivered stone: less drag, and the line straightens.
export function stepStones(stones, dt, sweeping, onClack) {
  for (const stone of stones) {
    if (stone.removed || !stone.moving) continue;
    const speed = speedOf(stone);
    if (speed < STOP_SPEED) { stone.vx = 0; stone.vy = 0; stone.moving = false; continue; }
    const ux = stone.vx / speed, uy = stone.vy / speed;
    const drag = FRICTION * (sweeping ? SWEPT_FRICTION : 1);
    // Curl bites harder as the stone slows, like a real handle.
    const bend = stone.curl * CURL_ACCEL * (1.25 - Math.min(1, speed / 780))
      * (sweeping ? 0.35 : 1);
    stone.vx += (-uy * bend - ux * drag) * dt;
    stone.vy += (ux * bend - uy * drag) * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt;
    if (stone.x > HOG_LINE_X) stone.crossedHog = true;
    const last = stone.trail[stone.trail.length - 1];
    if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 14) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 90) stone.trail.shift();
    }
  }
  collide(stones, onClack);
  for (const stone of stones) {
    if (stone.removed) continue;
    const out = stone.y < SHEET.top - 6 || stone.y > SHEET.bottom + 6
      || stone.x > SHEET.right + 10 || stone.x < SHEET.left - 30;
    if (out) { stone.removed = true; stone.moving = false; }
  }
}

function collide(stones, onClack) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.removed || b.removed) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = STONE_RADIUS * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const impulse = closing * (1 + RESTITUTION) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = speedOf(a) >= STOP_SPEED;
      b.moving = speedOf(b) >= STOP_SPEED;
      a.flash = b.flash = 1;
      b.curl = a.curl * 0.4; // a struck stone keeps a whisper of the handle
      if (onClack) onClack(Math.min(1, closing / 420));
    }
  }
}

export function anyMoving(stones) {
  return stones.some((stone) => !stone.removed && stone.moving);
}

// End scoring: only the team owning the closest stone scores, one point
// for each of its stones nearer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((stone) => !stone.removed && inHouse(stone))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (!live.length) return { team: null, points: 0, counting: [] };
  const winner = live[0].team;
  const bestOther = live.find((stone) => stone.team !== winner);
  const limit = bestOther ? distanceToButton(bestOther) : Infinity;
  const counting = live.filter(
    (stone) => stone.team === winner && distanceToButton(stone) < limit);
  return { team: winner, points: counting.length, counting };
}

// Dotted preview of the called line, integrated with the same physics so
// the aim the player reads is the shot the ice will play.
export function previewPath(angle, speed, curl) {
  const ghost = makeStone("aurora", 178, 408);
  launch(ghost, angle, speed, curl);
  const points = [];
  for (let step = 0; step < 520; step++) {
    stepStones([ghost], 1 / 60, false, null);
    if (step % 9 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (!ghost.moving || ghost.removed) break;
  }
  return { points, rest: { x: ghost.x, y: ghost.y } };
}
