// karts.js — drivers, driving physics, the lantern-drift boost, market items,
// AI rivals and race bookkeeping (laps, checkpoints, positions, finish order).
import {
  SAMPLES, TRACK_WIDTH, TOTAL_LAPS, START_INDEX, TRACK_LENGTH,
  centerline, pointAt, nearestIndex, gridSlot, makePickups, mulberry32,
} from './track.js';

export const ROSTER = [
  { name: 'YOU',   colour: '#ffd23f', dark: '#c78f00', skill: 1.00 },
  { name: 'SARI',  colour: '#ff5d8f', dark: '#b02a55', skill: 0.985 },
  { name: 'BIMO',  colour: '#4dc3ff', dark: '#1c6ea8', skill: 0.975 },
  { name: 'RINA',  colour: '#7ee06b', dark: '#3f8f2e', skill: 0.965 },
  { name: 'DODI',  colour: '#ff7847', dark: '#b04a1e', skill: 0.955 },
  { name: 'MAYA',  colour: '#c792ff', dark: '#7a45c4', skill: 0.945 },
  { name: 'EKO',   colour: '#4de8d2', dark: '#1d8f7d', skill: 0.935 },
  { name: 'TARI',  colour: '#f2f2f2', dark: '#9a9a9a', skill: 0.925 },
];
const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7]; // player starts 5th on the grid

export const ITEMS = {
  chili: { label: 'CABAI BOOST', short: 'CHILI' },
  satay: { label: 'SATE SLOW', short: 'SATAY' },
  esteh: { label: 'ES TEH SHIELD', short: 'ES TEH' },
};

const TOP_SPEED = 448, BOOST_SPEED = 648, OFFTRACK_SPEED = 205;

export function createRace(seed = 7) {
  const rng = mulberry32(seed);
  const karts = ROSTER.map((r, i) => {
    const slot = GRID_ORDER.indexOf(i);
    const p = gridSlot(slot);
    return {
      id: i, ...r, isPlayer: i === 0,
      x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), vx: 0, vy: 0,
      sample: Math.round(START_INDEX - (46 + Math.floor(slot / 2) * 74) / (TRACK_LENGTH / SAMPLES)),
      lap: 1, sector: 3, started: false, progress: 0, raceDist: -slot * 10,
      drifting: false, driftDir: 0, lantern: 0, boost: 0,
      item: null, shield: 0, slowed: 0, spin: 0,
      finished: false, finishTime: 0, place: 0,
      aiOffset: (rng() - 0.5) * 92, aiWobble: rng() * Math.PI * 2,
      itemTimer: 2 + rng() * 5, offTrack: false, speed: 0,
    };
  });
  for (const k of karts) {
    k.sample = ((k.sample % SAMPLES) + SAMPLES) % SAMPLES;
    k.progress = progressOf(k);
    k.raceDist = k.progress;
  }
  return {
    karts, pickups: makePickups(), rng, time: 0,
    state: 'title', countdown: 3.6, finishOrder: [], banner: null, bannerT: 0,
    particles: [], playerPlace: 5,
  };
}

// Race progress in "laps" units: lap-1 + fraction around the loop from the line.
function progressOf(k) {
  let frac = (k.sample - START_INDEX) / SAMPLES;
  if (frac < -0.5) frac += 1;
  if (frac > 0.5) frac -= 1;
  return (k.lap - 1) + frac;
}

function angleLerpTurn(current, target, maxStep) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// --- AI: aim at a point ahead on the racing line, brake for curvature,
// drift the hairpin, spend items now and then, mild rubber-banding. ---
function aiInput(race, k, dt) {
  const ahead = 26 + k.speed * 0.055;
  const wob = Math.sin(race.time * 0.7 + k.aiWobble) * 16;
  const target = pointAt(k.sample + ahead, k.aiOffset + wob);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = angleDiff(want, k.angle);
  const curveAhead = Math.max(
    centerline[(k.sample + 30) % SAMPLES].curve,
    centerline[(k.sample + 55) % SAMPLES].curve);
  const player = race.karts[0];
  const gap = (player.raceDist - k.raceDist) * TRACK_LENGTH; // metres-ish behind player
  const rubber = Math.max(0.94, Math.min(1.055, 1 + gap * 0.000012));
  let throttle = 1;
  if (curveAhead > 0.55 && k.speed > 300) throttle = 0.35;
  else if (curveAhead > 0.38 && k.speed > 380) throttle = 0.6;
  const drift = Math.abs(diff) > 0.62 && k.speed > 285;
  k.itemTimer -= dt;
  let useItem = false;
  if (k.item && k.itemTimer <= 0) { useItem = true; k.itemTimer = 4 + race.rng() * 6; }
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle, brake: curveAhead > 0.7 && k.speed > 340,
    drift, useItem, pace: k.skill * rubber,
  };
}

export function useItem(race, k) {
  if (!k.item || k.finished) return;
  const item = k.item; k.item = null;
  if (item === 'chili') {
    k.boost = Math.max(k.boost, 1.7);
    if (k.isPlayer) setBanner(race, 'CABAI BOOST!', '#ff5a3c');
  } else if (item === 'esteh') {
    k.shield = 9;
    if (k.isPlayer) setBanner(race, 'ES TEH SHIELD!', '#57c7ff');
  } else if (item === 'satay') {
    // Slow the nearest rival ahead; a shield drinks it instead.
    let victim = null, bestGap = Infinity;
    for (const o of race.karts) {
      if (o === k || o.finished) continue;
      const gap = o.raceDist - k.raceDist;
      if (gap > 0.001 && gap < 0.16 && gap < bestGap) { bestGap = gap; victim = o; }
    }
    if (victim) {
      if (victim.shield > 0) { victim.shield = 0; setBanner(race, victim.name + ' BLOCKED IT!', '#57c7ff'); }
      else {
        victim.slowed = 2.3; victim.spin = 1;
        setBanner(race, 'SATE HIT ' + victim.name + '!', '#ffb347');
      }
    } else if (k.isPlayer) setBanner(race, 'SATE MISSED…', '#ffb347');
  }
}

export function setBanner(race, text, colour) {
  race.banner = { text, colour }; race.bannerT = 1.9;
}

function grantItem(race, k) {
  // Comeback weighting: karts further back draw chili more often.
  const place = k.place || 4;
  const r = race.rng();
  const chiliW = 0.30 + place * 0.045;
  k.item = r < chiliW ? 'chili' : r < chiliW + 0.36 ? 'satay' : 'esteh';
  if (k.isPlayer) setBanner(race, 'GOT ' + ITEMS[k.item].label + ' — CLICK / E', '#ffe9b0');
}

// --- One kart, one physics step. Input: {steer -1..1, throttle, brake, drift} ---
function driveKart(race, k, input, dt) {
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let fSpeed = k.vx * fx + k.vy * fy;
  let lSpeed = -k.vx * fy + k.vy * fx;
  k.speed = fSpeed;

  const near = nearestIndex(k.x, k.y, k.sample);
  k.sample = near.index;
  k.offTrack = near.dist > TRACK_WIDTH / 2 - 6;

  // Steering: sharper while drifting, scaled by speed so standstill is calm.
  const speedFactor = Math.min(1, Math.abs(fSpeed) / 190);
  const wasDrifting = k.drifting;
  k.drifting = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 235 && !k.offTrack;
  if (k.drifting) k.driftDir = Math.sign(input.steer);
  const turnRate = (k.drifting ? 2.55 : 1.95) * speedFactor;
  k.angle += input.steer * turnRate * dt * (fSpeed < 0 ? -1 : 1);
  if (k.drifting) k.angle += k.driftDir * 0.55 * dt; // nose tucks into the slide

  // Lantern charge: drifting lights the paper lanterns; release = boost.
  if (k.drifting) k.lantern = Math.min(1, k.lantern + dt / 1.15);
  if (wasDrifting && !k.drifting) {
    if (k.lantern > 0.34) {
      k.boost = Math.max(k.boost, 0.55 + k.lantern * 1.25);
      if (k.isPlayer) setBanner(race, 'LANTERN BOOST!', '#ffc94d');
    }
    k.lantern = 0;
  }

  let top = TOP_SPEED * (input.pace || 1);
  if (k.boost > 0) { top = BOOST_SPEED; k.boost -= dt; }
  if (k.slowed > 0) { top = Math.min(top, 168); k.slowed -= dt; }
  if (k.offTrack) top = Math.min(top, OFFTRACK_SPEED);
  if (k.shield > 0) k.shield -= dt;
  if (k.spin > 0) k.spin = Math.max(0, k.spin - dt * 0.8);

  const accel = k.boost > 0 ? 560 : 385;
  if (input.throttle > 0 && fSpeed < top) fSpeed += accel * input.throttle * dt;
  if (input.brake) fSpeed -= (fSpeed > 12 ? 520 : 190) * dt; // brake, then reverse
  fSpeed -= fSpeed * (k.offTrack ? 0.85 : 0.16) * dt;        // rolling drag
  if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 300 * dt);
  fSpeed = Math.max(-120, fSpeed);

  // Grip: lateral velocity bleeds off fast normally, slowly in a drift —
  // that leftover sideways slide is the whole feel of the game.
  const grip = k.drifting ? 1.35 : 7.5;
  lSpeed -= lSpeed * Math.min(1, grip * dt);

  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * fSpeed - nfy * lSpeed;
  k.vy = nfy * fSpeed + nfx * lSpeed;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(40, Math.min(2860, k.x));
  k.y = Math.max(40, Math.min(2010, k.y));
  k.speed = fSpeed;

  // Lap bookkeeping with ordered quarter checkpoints: no infield shortcuts.
  const frac = ((k.sample - START_INDEX) % SAMPLES + SAMPLES) % SAMPLES / SAMPLES;
  const sector = Math.floor(frac * 4);
  if (sector > k.sector) k.sector = sector; // forward through the quarters
  if (k.sector === 3 && sector === 0 && fSpeed > 0) {
    k.sector = 0;
    if (!k.started) k.started = true; // first crossing starts lap 1
    else if (!k.finished) {
      k.lap += 1;
      if (k.lap > TOTAL_LAPS) {
        k.finished = true; k.finishTime = race.time;
        race.finishOrder.push(k);
        if (k.isPlayer) setBanner(race, 'FINISH!', '#7ee06b');
      } else if (k.isPlayer) {
        setBanner(race, k.lap === TOTAL_LAPS ? 'FINAL LAP!' : 'LAP ' + k.lap + ' / ' + TOTAL_LAPS, '#ffe9b0');
      }
    }
  }
  k.progress = progressOf(k);
  k.raceDist = k.finished ? TOTAL_LAPS + (1000 - k.finishTime) / 10000 : k.progress;
}

// Soft kart-kart pushes so the pack jostles instead of ghosting through.
function collideKarts(race) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = ks[i], b = ks[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 46 * 46 || d2 === 0) continue;
    const d = Math.sqrt(d2), push = (46 - d) / 2;
    const ux = dx / d, uy = dy / d;
    a.x -= ux * push; a.y -= uy * push;
    b.x += ux * push; b.y += uy * push;
    a.vx -= ux * 26; a.vy -= uy * 26;
    b.vx += ux * 26; b.vy += uy * 26;
  }
}

function updatePickups(race, dt) {
  for (const p of race.pickups) {
    if (!p.active) { p.respawn -= dt; if (p.respawn <= 0) p.active = true; continue; }
    for (const k of race.karts) {
      if (k.item || k.finished) continue;
      const dx = k.x - p.x, dy = k.y - p.y;
      if (dx * dx + dy * dy < 40 * 40) {
        p.active = false; p.respawn = 6;
        grantItem(race, k);
        break;
      }
    }
  }
}

export function updatePlaces(race) {
  const sorted = [...race.karts].sort((a, b) => b.raceDist - a.raceDist);
  sorted.forEach((k, i) => { k.place = i + 1; });
  race.playerPlace = race.karts[0].place;
  return sorted;
}

// Advance the whole race. playerInput drives kart 0 (or null = autopilot,
// used by the headless sim test so a full race can prove itself).
export function stepRace(race, playerInput, dt) {
  race.time += dt;
  if (race.bannerT > 0) race.bannerT -= dt;
  for (const k of race.karts) {
    if (k.finished) { // victory cruise: keep rolling gently
      driveKart(race, k, aiInput(race, k, dt), dt);
      continue;
    }
    const input = k.isPlayer && playerInput ? playerInput : aiInput(race, k, dt);
    if (input.useItem) useItem(race, k);
    driveKart(race, k, input, dt);
  }
  collideKarts(race);
  updatePickups(race, dt);
  updatePlaces(race);
  spawnParticles(race, dt);
}

function spawnParticles(race, dt) {
  for (const k of race.karts) {
    if (k.drifting && race.rng() < 0.85) {
      race.particles.push({
        x: k.x - Math.cos(k.angle) * 20, y: k.y - Math.sin(k.angle) * 20,
        vx: -k.vx * 0.15 + (race.rng() - 0.5) * 40, vy: -k.vy * 0.15 + (race.rng() - 0.5) * 40,
        life: 0.55, max: 0.55, kind: 'smoke', size: 7 + race.rng() * 8,
      });
    }
    if (k.boost > 0) {
      race.particles.push({
        x: k.x - Math.cos(k.angle) * 26, y: k.y - Math.sin(k.angle) * 26,
        vx: -Math.cos(k.angle) * 130, vy: -Math.sin(k.angle) * 130,
        life: 0.34, max: 0.34, kind: 'flame', size: 11 + race.rng() * 7,
      });
    }
  }
  for (const p of race.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0).slice(-420);
}
