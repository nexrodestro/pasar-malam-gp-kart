// track.js — the night-market circuit: spline geometry, stalls, lights, item rows.
// One closed loop threading between glowing market stalls. Everything here is
// pure geometry/data; rendering lives in render.js, driving in karts.js.

export const WORLD = { w: 2900, h: 2050 };
export const TRACK_WIDTH = 215;
export const TOTAL_LAPS = 3;

// Control points of the loop (clockwise). A long start straight along the
// south stalls, a sweeping east bend, a tight lantern hairpin in the north,
// then a fast west descent back to the banner.
const CONTROL = [
  [520, 1620], [1050, 1660], [1620, 1640], [2150, 1560], [2520, 1280],
  [2560, 900], [2300, 600], [1920, 470], [1620, 640], [1380, 430],
  [1030, 360], [700, 470], [470, 760], [420, 1150], [440, 1450],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sampled centerline: SAMPLES points, each with tangent + curvature estimate.
export const SAMPLES = 720;
export const centerline = [];
{
  const n = CONTROL.length;
  for (let i = 0; i < SAMPLES; i++) {
    const seg = (i / SAMPLES) * n;
    const k = Math.floor(seg) % n, t = seg - Math.floor(seg);
    const [x, y] = catmullRom(
      CONTROL[(k + n - 1) % n], CONTROL[k], CONTROL[(k + 1) % n], CONTROL[(k + 2) % n], t);
    centerline.push({ x, y, tx: 1, ty: 0, curve: 0 });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = centerline[(i + SAMPLES - 2) % SAMPLES], b = centerline[(i + 2) % SAMPLES];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    centerline[i].tx = dx / len; centerline[i].ty = dy / len;
    const c = centerline[(i + 14) % SAMPLES];
    centerline[i].curve = Math.abs(Math.atan2(c.y - centerline[i].y, c.x - centerline[i].x)
      - Math.atan2(dy, dx));
    if (centerline[i].curve > Math.PI) centerline[i].curve = 2 * Math.PI - centerline[i].curve;
  }
}

// Cumulative arc length, for honest progress/lap maths.
export const arcLength = [0];
for (let i = 1; i <= SAMPLES; i++) {
  const a = centerline[i - 1], b = centerline[i % SAMPLES];
  arcLength.push(arcLength[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
}
export const TRACK_LENGTH = arcLength[SAMPLES];

export function pointAt(indexFloat, lateral = 0) {
  const i = ((Math.floor(indexFloat) % SAMPLES) + SAMPLES) % SAMPLES;
  const f = indexFloat - Math.floor(indexFloat);
  const a = centerline[i], b = centerline[(i + 1) % SAMPLES];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  // Normal points to the driver's left.
  return { x: x - a.ty * lateral, y: y + a.tx * lateral, tx: a.tx, ty: a.ty, curve: a.curve };
}

// Nearest centerline sample to (x,y), searched in a window around `hint`
// so a kart can never teleport its progress across the infield.
export function nearestIndex(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let d = -46; d <= 46; d++) {
    const i = ((hint + d) % SAMPLES + SAMPLES) % SAMPLES;
    const dx = centerline[i].x - x, dy = centerline[i].y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function nearestIndexGlobal(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < SAMPLES; i += 2) {
    const dx = centerline[i].x - x, dy = centerline[i].y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestD) { bestD = dist; best = i; }
  }
  return nearestIndex(x, y, best);
}

// Deterministic RNG so stalls, lights and demo scenes are stable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Market stalls: awning-topped booths packed along both edges of the track,
// kept clear of the racing surface. Each has a goods colour + sign word.
const GOODS = [
  ['SATE', '#ff7847'], ['ES TEH', '#57c7ff'], ['CABAI', '#ff4d4d'],
  ['KOPI', '#c98a4b'], ['MIE', '#ffd24d'], ['BUAH', '#7ee06b'],
  ['ROTI', '#ffb3d9'], ['JAMU', '#9be15d'], ['BAKSO', '#ff9f43'],
  ['SOTO', '#ffe08a'], ['GORENGAN', '#f7b731'], ['KUE', '#e77fbf'],
];
export const stalls = [];
{
  const rng = mulberry32(20261222);
  for (let i = 0; i < SAMPLES; i += 11) {
    for (const side of [-1, 1]) {
      if (rng() < 0.30) continue;
      const lateral = side * (TRACK_WIDTH / 2 + 78 + rng() * 55);
      const p = pointAt(i + rng() * 6, lateral);
      if (p.x < 90 || p.y < 90 || p.x > WORLD.w - 90 || p.y > WORLD.h - 90) continue;
      // Keep stalls off every other part of the loop (hairpin neighbours).
      const near = nearestIndexGlobal(p.x, p.y);
      if (near.dist < TRACK_WIDTH / 2 + 52) continue;
      if (stalls.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 122)) continue;
      const [word, colour] = GOODS[Math.floor(rng() * GOODS.length)];
      stalls.push({
        x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx) + (side > 0 ? Math.PI : 0),
        w: 104 + rng() * 34, d: 74 + rng() * 22, word, colour,
        glow: 0.55 + rng() * 0.45,
      });
    }
  }
}

// String-light poles hugging the track edge; bulbs sag between neighbours.
export const lightPoles = [];
for (let i = 0; i < SAMPLES; i += 24) {
  const side = (i / 24) % 2 === 0 ? 1 : -1;
  const p = pointAt(i, side * (TRACK_WIDTH / 2 + 26));
  lightPoles.push({ x: p.x, y: p.y, side, index: i });
}

// Item pickup rows: four glowing crates across the track at set fractions.
export const ITEM_ROWS = [0.10, 0.34, 0.55, 0.78, 0.93];
export function makePickups() {
  const pickups = [];
  for (const frac of ITEM_ROWS) {
    for (const lateral of [-72, -24, 24, 72]) {
      const p = pointAt(frac * SAMPLES, lateral);
      pickups.push({ x: p.x, y: p.y, active: true, respawn: 0, spin: frac * 9 + lateral });
    }
  }
  return pickups;
}

// Start grid slots: two columns behind the line, player in slot 5 (P6-ish
// drama: seven rivals to pass), staggered so all 8 read on the grid shot.
export const START_INDEX = 26; // sample where the finish line sits
export function gridSlot(slot) {
  const row = Math.floor(slot / 2), col = slot % 2;
  const back = 46 + row * 74;
  const idx = START_INDEX - back / (TRACK_LENGTH / SAMPLES);
  return pointAt(idx, col === 0 ? -46 : 46);
}
