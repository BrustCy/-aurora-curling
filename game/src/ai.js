// The Ember skip: reads the house and calls a draw, guard or takeout.
import { FRICTION, HACK, HOUSE, speedToPower } from "./config.js";
import { distanceToButton, inHouse } from "./physics.js";

// Speed that slides a stone from the hack to rest near a target point,
// from v^2 = 2 * drag * distance, with a touch extra for the curl.
function drawSpeedTo(x, y) {
  const distance = Math.hypot(x - HACK.x, y - HACK.y);
  return Math.sqrt(2 * FRICTION * distance) * 1.015;
}
function aimAt(x, y, curl) {
  // Aim a little wide of the target: the handle brings it back.
  const bendOffset = curl * 46;
  return Math.atan2(y - bendOffset - HACK.y, x - HACK.x);
}
function shot(kind, x, y, speed, curl, call) {
  return { kind, angle: aimAt(x, y, curl), power: clampPower(speed), curl, call };
}
function clampPower(speed) {
  return Math.max(0.08, Math.min(0.98, speedToPower(speed)));
}

export function planAiShot(state) {
  const stones = state.stones.filter((stone) => !stone.removed);
  const mine = stones.filter((stone) => stone.team === "ember");
  const theirs = stones.filter((stone) => stone.team === "aurora");
  const theirBest = theirs.filter(inHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  const myBest = mine.filter(inHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
  const stonesLeft = state.stonesLeft.ember;
  const curl = Math.random() < 0.5 ? -0.75 : 0.75;
  const jitter = (amount) => (Math.random() - 0.5) * amount;

  // Lying shot against us late in the end: peel it out of the house.
  if (theirBest && (!myBest || distanceToButton(theirBest) < distanceToButton(myBest))
      && stonesLeft <= 3) {
    const speed = drawSpeedTo(theirBest.x, theirBest.y) * 1.42;
    return shot("takeout", theirBest.x + jitter(10), theirBest.y + jitter(10),
      speed, curl * 0.45, "Ember calls the takeout");
  }
  // Ahead with stones to protect: throw a guard in front of the house.
  if (myBest && stonesLeft >= 3 && Math.random() < 0.55) {
    const gx = HOUSE.x - 215 + jitter(36);
    const gy = HOUSE.y + jitter(70);
    return shot("guard", gx, gy, drawSpeedTo(gx, gy), curl,
      "Ember guards the house");
  }
  // Otherwise draw to the button, or freeze onto our shot stone.
  if (myBest && stonesLeft <= 2) {
    const fx = myBest.x - 38, fy = myBest.y + jitter(14);
    return shot("freeze", fx, fy, drawSpeedTo(fx, fy), curl,
      "Ember freezes to shot stone");
  }
  const tx = HOUSE.x + jitter(52), ty = HOUSE.y + jitter(52);
  return shot("draw", tx, ty, drawSpeedTo(tx, ty), curl,
    "Ember draws to the button");
}

// Human-scale execution error, smaller when the game is on the line.
export function addExecutionError(plan, pressure) {
  const spread = pressure ? 0.55 : 1;
  return {
    ...plan,
    angle: plan.angle + (Math.random() - 0.5) * 0.016 * spread,
    power: Math.max(0.05, Math.min(0.99,
      plan.power + (Math.random() - 0.5) * 0.045 * spread)),
    curl: plan.curl + (Math.random() - 0.5) * 0.2,
  };
}
