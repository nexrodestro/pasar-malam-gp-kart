// main.js — game shell: keyboard + mouse input, race state machine, sound,
// deterministic screenshot scenes (#shot=...) and a headless sim test (#simtest).
import { SAMPLES, START_INDEX, pointAt } from './track.js';
import { createRace, stepRace, updatePlaces, useItem, setBanner } from './karts.js';
import { drawScene, VIEW } from './render.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
let race = createRace(7);
let shotMode = null;

// --------------------------------------------------------------- tiny synth
let audio = null;
function beep(freq, dur = 0.09, type = 'square', gain = 0.045) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), amp = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audio.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + dur);
  } catch (e) { /* sound is optional */ }
}

// -------------------------------------------------------------------- input
const keys = new Set();
let mouseSteer = 0, mouseDown = false;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (race.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (e.code === 'KeyE' && race.state === 'racing') { useItem(race, race.karts[0]); beep(880); }
  else if (e.code === 'KeyP') {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
  } else if (e.code === 'KeyR' && race.state !== 'title') startRace();
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouseSteer = ((e.clientX - r.left) / r.width - 0.5) * 2;
});
canvas.addEventListener('mousedown', () => {
  mouseDown = true;
  if (race.state === 'title' || race.state === 'finished') startRace();
  else if (race.state === 'racing') { useItem(race, race.karts[0]); beep(880); }
});
addEventListener('mouseup', () => { mouseDown = false; });

function playerInput() {
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
  if (steer === 0 && mouseDown) steer = Math.max(-1, Math.min(1, mouseSteer * 1.6));
  return {
    steer,
    throttle: (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0,
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
    pace: 1,
  };
}

function startRace() {
  race = createRace((Math.random() * 1e9) | 0);
  race.state = 'countdown';
  race.countdown = 3.6;
  beep(440, 0.12);
}

// ------------------------------------------------- deterministic shot scenes
// Real game states, posed exactly: the same physics/render code, frozen at
// the moment each screenshot needs. Also handy as an attract/demo mode.
function placeKart(k, sampleFloat, lateral, speed) {
  const p = pointAt(sampleFloat, lateral);
  k.x = p.x; k.y = p.y;
  k.angle = Math.atan2(p.ty, p.tx);
  k.vx = p.tx * speed; k.vy = p.ty * speed; k.speed = speed;
  k.sample = ((Math.round(sampleFloat) % SAMPLES) + SAMPLES) % SAMPLES;
}

function setupShot(name) {
  shotMode = name;
  race = createRace(7);
  const [player, ...rivals] = race.karts;
  if (name === 'grid') {
    race.state = 'countdown'; race.countdown = 2.6; race.zoom = 0.8; // shows "2"
    race.time = 0;
  } else if (name === 'drift') {
    race.state = 'racing'; race.time = 74.2; race.zoom = 1.1;
    // Player mid-drift through the lantern hairpin, lanterns fully lit,
    // rivals alongside, an item row just ahead. Lap 2, fighting for P2.
    const base = SAMPLES * 0.545;
    placeKart(player, base, -34, 392);
    player.angle += 0.52; // nose tucked, sliding sideways
    player.drifting = true; player.lantern = 1; player.lap = 2; player.sector = 2;
    player.item = 'chili';
    const spots = [[20, 46], [2, 60], [-24, -56], [-46, 34], [-68, -24], [-92, 50], [-116, -42]];
    rivals.forEach((k, i) => {
      placeKart(k, base + spots[i][0], spots[i][1], 380);
      k.lap = 2; k.sector = 2;
      if (i === 1) { k.drifting = true; k.lantern = 0.82; k.angle += 0.44; }
      if (i === 0) k.shield = 5;
    });
    setBanner(race, 'LANTERN BOOST READY!', '#ffc94d');
    race.bannerT = 1.4;
    for (let i = 0; i < 26; i++) { // drift smoke already in the air
      race.particles.push({
        x: player.x - 30 - i * 7 + (i % 5) * 6, y: player.y + 16 + (i % 4) * 7,
        vx: 0, vy: 0, life: 0.4, max: 0.55, kind: 'smoke', size: 9 + (i % 4) * 3,
      });
    }
  } else if (name === 'item') {
    race.state = 'racing'; race.time = 41.7;
    const base = SAMPLES * 0.10 - 16; // rolling into the first item row
    placeKart(player, base, -24, 410);
    player.lap = 1; player.sector = 0; player.item = 'chili';
    const spots = [[58, 42], [26, -64], [-38, 54], [-64, -32], [-90, 20], [-116, -50], [-142, 42]];
    rivals.forEach((k, i) => { placeKart(k, base + spots[i][0], spots[i][1], 400); k.lap = 1; });
    rivals[1].slowed = 2; rivals[1].spin = 0.8; // just got skewered
    setBanner(race, 'SATE HIT BIMO!', '#ffb347');
    race.bannerT = 1.4;
  } else if (name === 'finish') {
    race.state = 'finished'; race.time = 168.42;
    // Player just across the banner in P1, rivals streaming in behind.
    placeKart(player, START_INDEX + 13, -18, 430);
    player.lap = 4; player.finished = true; player.finishTime = 168.42; player.boost = 0.8;
    const times = [171.05, 173.88, 176.20, 179.64, 183.11, 187.45, 192.90];
    rivals.forEach((k, i) => {
      placeKart(k, START_INDEX + 13 - (i + 1) * 30, (i % 2 ? 44 : -48), 405);
      k.lap = 4; k.finished = i < 3; k.finishTime = times[i];
      if (!k.finished) k.lap = 3;
    });
    race.finishOrder = [player, ...rivals.slice(0, 3)];
  }
  updatePlaces(race);
  if (name === 'finish') { race.karts.forEach((k, i) => { k.place = i + 1; }); race.playerPlace = 1; }
  if (name === 'drift') { player.place = 2; race.playerPlace = 2; }
}

// ------------------------------------------------------------ headless test
// #simtest fast-forwards a full autopilot race and reports into the DOM, so
// lap logic / AI / finish order can be verified without a human driver.
function runSimTest() {
  const sim = createRace(42);
  sim.state = 'racing';
  const dt = 1 / 60;
  let steps = 0, nan = false;
  while (sim.finishOrder.length < 8 && steps < 60 * 420) {
    stepRace(sim, null, dt);
    steps++;
    for (const k of sim.karts) if (!Number.isFinite(k.x + k.y + k.vx + k.vy)) nan = true;
    if (nan) break;
  }
  const order = sim.finishOrder.map((k) => k.name + '@' + k.finishTime.toFixed(1)).join(' ');
  const msg = 'SIMTEST finished=' + sim.finishOrder.length + '/8 time=' + sim.time.toFixed(1)
    + 's nan=' + nan + ' order: ' + order;
  document.getElementById('simresult').textContent = msg;
  document.title = msg;
  race = sim; race.state = 'finished';
}

// --------------------------------------------------------------------- loop
const hash = location.hash.replace('#', '');
if (hash.startsWith('shot=')) setupShot(hash.slice(5));
else if (hash === 'simtest') runSimTest();

let last = performance.now(), lastCountBeep = 4;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotMode) {
    if (race.state === 'countdown') {
      race.countdown -= dt;
      const n = Math.ceil(race.countdown - 0.6);
      if (n !== lastCountBeep && n >= 0) { lastCountBeep = n; beep(n === 0 ? 990 : 440, 0.14); }
      if (race.countdown <= 0) race.state = 'racing';
    } else if (race.state === 'racing') {
      // Fixed-step physics at 120 Hz for stable drift feel.
      const steps = Math.max(1, Math.round(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) stepRace(race, playerInput(), dt / steps);
      const player = race.karts[0];
      if (player.finished) { race.state = 'finished'; beep(784, 0.2); setTimeout(() => beep(1046, 0.3), 180); }
    } else if (race.state === 'finished') {
      stepRace(race, null, dt); // rivals keep cruising behind the results
    }
  }
  drawScene(g, race, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
