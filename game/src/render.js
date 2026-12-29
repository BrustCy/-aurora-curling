// Canvas rendering: aurora rink, pebbled ice, house, stones, brush trail
// and the scoreboard a curling crowd reads at a glance.
import {
  ENDS_IN_MATCH, HACK, HOG_LINE_X, HOUSE, SHEET, STONE_RADIUS,
  STONES_PER_END, TEAMS, VIEW, weightLabel,
} from "./config.js";
import { distanceToButton, previewPath, speedOf } from "./physics.js";

const FONT = "'Avenir Next', 'Segoe UI', system-ui, sans-serif";

// Deterministic pebble so the ice texture never flickers between frames.
function pebble(seed) {
  let value = seed * 2654435761 % 4294967296;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

export function drawScene(ctx, state, time) {
  drawBackdrop(ctx, time);
  drawSheet(ctx);
  drawTrails(ctx, state);
  if (state.phase === "aim" && state.turn === "aurora") drawAim(ctx, state);
  for (const stone of state.stones) if (!stone.removed) drawStone(ctx, stone);
  if (state.phase === "slide" && state.activeStone) drawBrush(ctx, state, time);
  drawScoreboard(ctx, state);
  drawCallBanner(ctx, state);
  if (state.phase === "menu") drawMenu(ctx, state, time);
  if (state.phase === "end" || state.phase === "match") drawEndCard(ctx, state);
  if (state.phase === "aim" && state.turn === "aurora") drawShotControls(ctx, state);
  if (state.phase === "slide") drawSweepMeter(ctx, state);
}

function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#071a2c");
  sky.addColorStop(0.55, "#0a2a3d");
  sky.addColorStop(1, "#06121e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Aurora ribbons over the rink.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 32) {
      const y = 26 + band * 30 + Math.sin(x / 210 + time / 2600 + band * 1.7) * 17;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ["rgba(64,255,196,0.30)", "rgba(84,190,255,0.22)", "rgba(186,120,255,0.16)"][band];
    ctx.lineWidth = 15 - band * 3;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  const random = pebble(77);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 90; i++) {
    const x = random() * VIEW.width, y = random() * 150;
    ctx.globalAlpha = 0.25 + random() * 0.6;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSheet(ctx) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  const ice = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, "#eaf7fb");
  ice.addColorStop(0.5, "#d7edf6");
  ice.addColorStop(1, "#c4e4f2");
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.clip();
  const random = pebble(1234);
  for (let i = 0; i < 1500; i++) {
    const x = SHEET.left + random() * (SHEET.right - SHEET.left);
    const y = SHEET.top + random() * (SHEET.bottom - SHEET.top);
    ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,0.5)" : "rgba(120,170,200,0.20)";
    ctx.beginPath(); ctx.arc(x, y, 1 + random() * 1.7, 0, Math.PI * 2); ctx.fill();
  }
  // Centre line, tee line, hog line and back line.
  ctx.strokeStyle = "rgba(46,110,150,0.45)";
  ctx.lineWidth = 2;
  line(ctx, SHEET.left, HOUSE.y, SHEET.right, HOUSE.y);
  line(ctx, HOUSE.x, SHEET.top, HOUSE.x, SHEET.bottom);
  ctx.strokeStyle = "rgba(214,69,65,0.75)";
  ctx.lineWidth = 7;
  line(ctx, HOG_LINE_X, SHEET.top, HOG_LINE_X, SHEET.bottom);
  line(ctx, HOUSE.x + HOUSE.rings[0] + 26, SHEET.top, HOUSE.x + HOUSE.rings[0] + 26, SHEET.bottom);
  ctx.fillStyle = "rgba(160,40,38,0.8)";
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText("HOG LINE", HOG_LINE_X - 34, SHEET.top + 20);
  ctx.fillStyle = "rgba(47,127,196,0.10)";
  ctx.fillRect(HOG_LINE_X, SHEET.top, HOUSE.x - HOUSE.rings[0] - HOG_LINE_X, SHEET.bottom - SHEET.top);
  ctx.fillStyle = "rgba(23,63,95,0.55)";
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText("GUARD ZONE", 610, SHEET.bottom - 18);
  ctx.fillText("Draws, guards, freezes and takeouts", 520, SHEET.top + 20);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(300 + i * 190, 250 + (i % 2) * 300, 150, 26, -0.18, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? "rgba(84,190,255,0.10)" : "rgba(64,255,196,0.10)";
    ctx.fill();
  }
  drawHouse(ctx);
  drawHack(ctx);
  ctx.restore();
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 26);
  ctx.strokeStyle = "rgba(170,225,245,0.8)";
  ctx.lineWidth = 3;
  ctx.stroke();
}
function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function drawHouse(ctx) {
  const colors = ["#2f7fc4", "#f4fbff", "#e2483d", "#f7fbff"];
  HOUSE.rings.forEach((radius, index) => {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = colors[index];
    ctx.fill();
    ctx.strokeStyle = "rgba(30,80,120,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#173f5f";
  ctx.fill();
  ctx.fillStyle = "rgba(23,63,95,0.75)";
  ctx.font = `800 14px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("THE HOUSE", HOUSE.x, HOUSE.y - HOUSE.rings[0] - 12);
  ctx.textAlign = "left";
}

function drawHack(ctx) {
  ctx.save();
  ctx.translate(HACK.x, HACK.y);
  ctx.fillStyle = "#33566e";
  roundedRect(ctx, -34, -30, 16, 60, 6); ctx.fill();
  ctx.fillStyle = "#f2f8fb";
  roundedRect(ctx, -30, -24, 8, 48, 4); ctx.fill();
  ctx.fillStyle = "rgba(23,63,95,0.75)";
  ctx.font = `800 12px ${FONT}`;
  ctx.fillText("HACK", -38, -42);
  ctx.restore();
}

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (stone.removed || stone.trail.length < 2) continue;
    ctx.beginPath();
    stone.trail.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.strokeStyle = stone.team === "aurora"
      ? "rgba(25,194,184,0.35)" : "rgba(255,106,77,0.35)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  // The brush trail: a polished, sparkling lane where sweeping worked.
  if (state.brushTrail.length > 1) {
    ctx.beginPath();
    state.brushTrail.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 34;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const point of state.brushTrail) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(point.x + Math.sin(point.x) * 9, point.y + Math.cos(point.y) * 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawStone(ctx, stone) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.beginPath();
  ctx.ellipse(3, 6, STONE_RADIUS + 2, STONE_RADIUS * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(25,60,90,0.28)";
  ctx.fill();
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_RADIUS + 2);
  body.addColorStop(0, "#ffffff");
  body.addColorStop(0.45, "#d9e4ea");
  body.addColorStop(1, "#8fa5b3");
  ctx.beginPath(); ctx.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = "rgba(40,70,95,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, STONE_RADIUS * 0.68, 0, Math.PI * 2);
  ctx.fillStyle = team.stone; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, STONE_RADIUS * 0.68, 0, Math.PI * 2);
  ctx.strokeStyle = team.dark; ctx.lineWidth = 2; ctx.stroke();
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handle;
  roundedRect(ctx, -8, -3, 16, 6, 3); ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = team.dark; ctx.fill();
  ctx.restore();
  if (stone.flash > 0.02) {
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 7 * stone.flash, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,240,170,${stone.flash * 0.9})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function drawAim(ctx, state) {
  const { points, rest } = previewPath(state.aimAngle, state.aimSpeed, state.aimCurl);
  points.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, index % 3 === 0 ? 4.2 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10,110,115,0.75)";
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(rest.x, rest.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(10,110,115,0.9)";
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([]);
  const waiting = state.stones.find((stone) => stone.waiting);
  if (waiting) drawStone(ctx, waiting);
}

function drawBrush(ctx, state, time) {
  const stone = state.activeStone;
  if (!stone || stone.removed) return;
  const speed = speedOf(stone);
  if (speed < 5) return;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const wiggle = state.sweeping ? Math.sin(time / 38) * 17 : 0;
  const bx = stone.x + ux * 42 - uy * wiggle;
  const by = stone.y + uy * 42 + ux * wiggle;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  line(ctx, 0, 0, 58, -34);
  ctx.fillStyle = state.sweeping ? "#ffd23f" : "#c9a86a";
  roundedRect(ctx, -7, -24, 15, 48, 6); ctx.fill();
  ctx.strokeStyle = "rgba(90,60,20,0.7)";
  ctx.lineWidth = 1.5;
  for (let i = -20; i <= 20; i += 6) line(ctx, -7, i, 8, i);
  ctx.restore();
  if (state.sweeping) {
    ctx.fillStyle = "#0a6e73";
    ctx.font = `900 17px ${FONT}`;
    ctx.fillText("SWEEP! SWEEP!", stone.x - 128, stone.y - 52);
  }
}

function drawScoreboard(ctx, state) {
  const x = 64, y = 58, w = 1152, h = 92;
  ctx.save();
  roundedRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = "rgba(7,28,44,0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,240,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#eaf9ff";
  ctx.font = `900 25px ${FONT}`;
  ctx.fillText("AURORA SHEET", x + 22, y + 36);
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = "#9fd8e8";
  ctx.fillText(`END ${Math.min(state.end, ENDS_IN_MATCH)} OF ${ENDS_IN_MATCH}`, x + 22, y + 62);
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillStyle = hammerTeam.light;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText(`🔨 HAMMER: ${hammerTeam.name}`, x + 22, y + 84);

  // Per-end score table, the way a rink board keeps it.
  const tableX = x + 500, colW = 54;
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = "#9fd8e8";
  for (let end = 1; end <= ENDS_IN_MATCH; end++) {
    ctx.fillText(String(end), tableX + (end - 1) * colW + 20, y + 24);
  }
  ctx.fillText("TOTAL", tableX + ENDS_IN_MATCH * colW + 8, y + 24);
  ["aurora", "ember"].forEach((id, row) => {
    const team = TEAMS[id];
    const rowY = y + 52 + row * 32;
    ctx.beginPath(); ctx.arc(tableX - 104, rowY - 6, 10, 0, Math.PI * 2);
    ctx.fillStyle = team.stone; ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 17px ${FONT}`;
    ctx.fillText(team.name, tableX - 88, rowY);
    ctx.font = `800 18px ${FONT}`;
    for (let end = 1; end <= ENDS_IN_MATCH; end++) {
      const value = state.endScores[end - 1]?.[id];
      ctx.fillStyle = end === state.end ? "#ffe27a" : "#d8f2fb";
      ctx.fillText(value === undefined ? "·" : String(value),
        tableX + (end - 1) * colW + 18, rowY);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(String(state.totals[id]), tableX + ENDS_IN_MATCH * colW + 26, rowY);
    // Stones still to throw this end, as pips.
    for (let i = 0; i < STONES_PER_END; i++) {
      ctx.beginPath();
      ctx.arc(x + w - 196 + i * 26, rowY - 7, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < state.stonesLeft[id] ? team.stone : "rgba(255,255,255,0.16)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
  ctx.fillStyle = "#9fd8e8";
  ctx.font = `800 12px ${FONT}`;
  ctx.fillText("STONES LEFT", x + w - 196, y + 24);
  ctx.restore();
}

function drawCallBanner(ctx, state) {
  if (!state.banner || state.phase === "menu") return;
  ctx.save();
  ctx.font = `800 19px ${FONT}`;
  const width = ctx.measureText(state.banner).width + 44;
  roundedRect(ctx, (VIEW.width - width) / 2, 654, width, 38, 19);
  ctx.fillStyle = "rgba(7,28,44,0.86)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,240,0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#eaf9ff";
  ctx.textAlign = "center";
  ctx.fillText(state.banner, VIEW.width / 2, 679);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawShotControls(ctx, state) {
  const x = 84, y = 500, w = 250;
  ctx.save();
  roundedRect(ctx, x - 16, y - 44, w + 32, 150, 14);
  ctx.fillStyle = "rgba(7,28,44,0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,240,0.4)";
  ctx.stroke();
  ctx.fillStyle = "#eaf9ff";
  ctx.font = `900 16px ${FONT}`;
  ctx.fillText(`WEIGHT: ${weightLabel(state.aimPower)}`, x, y - 18);
  // Power meter with named zones.
  const zones = [[0, 0.34, "#57b7d6"], [0.34, 0.62, "#2ed3a6"], [0.62, 0.8, "#ffd23f"], [0.8, 1, "#ff6a4d"]];
  for (const [from, to, color] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x + from * w, y, (to - from) * w, 16);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + state.aimPower * w - 3, y - 5, 6, 26);
  ctx.font = `700 12px ${FONT}`;
  ctx.fillStyle = "#cfeef8";
  ctx.fillText("GUARD", x + 8, y + 34);
  ctx.fillText("DRAW", x + 112, y + 34);
  ctx.fillText("TAKEOUT", x + 198, y + 34);
  const curlText = state.aimCurl === 0 ? "STRAIGHT"
    : state.aimCurl > 0 ? `CURL ↷ ${Math.round(state.aimCurl * 100)}%`
      : `CURL ↶ ${Math.round(-state.aimCurl * 100)}%`;
  ctx.font = `900 16px ${FONT}`;
  ctx.fillStyle = "#eaf9ff";
  ctx.fillText(curlText, x, y + 62);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = "#9fd8e8";
  ctx.fillText("Mouse aim · W/S weight · Q/E curl", x, y + 86);
  ctx.fillText("SPACE or click: deliver the stone", x, y + 104);
  ctx.restore();
}

function drawSweepMeter(ctx, state) {
  if (!state.activeStone || state.activeStone.team !== "aurora") return;
  ctx.save();
  roundedRect(ctx, 84, 560, 282, 74, 14);
  ctx.fillStyle = "rgba(7,28,44,0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(140,220,240,0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#eaf9ff";
  ctx.font = `900 16px ${FONT}`;
  ctx.fillText(state.sweeping ? "SWEEPING — line straightens!" : "Hold SPACE + wiggle mouse", 100, 590);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(100, 604, 250, 12);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(100, 604, 250 * state.sweepEnergy, 12);
  ctx.restore();
}

function drawMenu(ctx, state, time) {
  ctx.save();
  ctx.fillStyle = "rgba(4,18,30,0.45)";
  ctx.fillRect(0, 150, VIEW.width, VIEW.height - 150);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 76px ${FONT}`;
  ctx.shadowColor = "rgba(64,255,196,0.65)";
  ctx.shadowBlur = 26;
  ctx.fillText("AURORA SHEET", VIEW.width / 2, 300);
  ctx.shadowBlur = 0;
  ctx.font = `700 25px ${FONT}`;
  ctx.fillStyle = "#bfefff";
  ctx.fillText("Curling under the northern lights — you vs the Ember skip", VIEW.width / 2, 342);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = "#eaf9ff";
  const lines = [
    `${ENDS_IN_MATCH} ends · ${STONES_PER_END} stones each · hammer throws last`,
    "Aim with the mouse, set weight (W/S) and curl (Q/E), deliver with SPACE",
    "Then sweep: hold SPACE and wiggle the mouse to straighten the line",
    "Draw to the button, guard your shot stone, or peel theirs out",
  ];
  lines.forEach((lineText, index) => ctx.fillText(lineText, VIEW.width / 2, 398 + index * 32));
  const pulse = 0.75 + Math.sin(time / 320) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = `900 28px ${FONT}`;
  ctx.fillStyle = "#ffe27a";
  ctx.fillText("Press SPACE or click to throw first stone", VIEW.width / 2, 580);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.restore();
}

function drawEndCard(ctx, state) {
  ctx.save();
  roundedRect(ctx, 350, 268, 580, 218, 20);
  ctx.fillStyle = "rgba(7,28,44,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,226,122,0.75)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe27a";
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText(state.endHeadline, VIEW.width / 2, 330);
  ctx.fillStyle = "#eaf9ff";
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText(state.endDetail, VIEW.width / 2, 372);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText(`AURORA ${state.totals.aurora} — ${state.totals.ember} EMBER`,
    VIEW.width / 2, 420);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = "#9fd8e8";
  ctx.fillText(state.phase === "match"
    ? "Press SPACE for a rematch" : "Press SPACE for the next end",
  VIEW.width / 2, 456);
  ctx.textAlign = "left";
  ctx.restore();
}

export function shotStoneDistance(stone) { return distanceToButton(stone); }
