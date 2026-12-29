// Aurora Sheet: rink geometry, teams and shot tuning in one place.
export const VIEW = { width: 1280, height: 720 };
export const SHEET = { left: 64, right: 1216, top: 168, bottom: 648 };
export const HOUSE = { x: 1018, y: 408, rings: [122, 82, 44, 15] };
export const HACK = { x: 178, y: 408 };
export const HOG_LINE_X = 452;
export const STONE_RADIUS = 17;
export const STONES_PER_END = 6;
export const ENDS_IN_MATCH = 4;
export const FRICTION = 148;          // px/s^2 of ice drag on a sliding stone
export const SWEPT_FRICTION = 0.62;   // sweeping polishes the ice ahead of the stone
export const CURL_ACCEL = 24;         // lateral bend at full handle, grows as stone slows
export const RESTITUTION = 0.93;      // stone-on-stone energy kept in a hit
export const STOP_SPEED = 7;

export const TEAMS = {
  aurora: {
    id: "aurora", name: "AURORA", short: "YOU", human: true,
    stone: "#19c2b8", dark: "#0a6e73", light: "#a7fff4", handle: "#e8fffb",
  },
  ember: {
    id: "ember", name: "EMBER", short: "CPU", human: false,
    stone: "#ff6a4d", dark: "#a8321f", light: "#ffd2a8", handle: "#fff3e2",
  },
};

export function otherTeam(id) { return id === "aurora" ? "ember" : "aurora"; }

// Weight labels a skip would call: the power meter is divided by these.
export const WEIGHT_ZONES = [
  { upTo: 0.34, label: "GUARD" },
  { upTo: 0.62, label: "DRAW" },
  { upTo: 0.8, label: "HIT & ROLL" },
  { upTo: 1.01, label: "TAKEOUT" },
];
export function weightLabel(power) {
  return WEIGHT_ZONES.find((zone) => power < zone.upTo).label;
}
export function powerToSpeed(power) { return 260 + power * 430; }
export function speedToPower(speed) { return (speed - 260) / 430; }
