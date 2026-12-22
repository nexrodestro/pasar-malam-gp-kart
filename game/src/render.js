// render.js — all drawing: the pre-rendered night market, karts with paper
// lanterns, item icons, HUD, title / countdown / finish screens.
import {
  WORLD, TRACK_WIDTH, TOTAL_LAPS, SAMPLES, START_INDEX,
  centerline, pointAt, stalls, lightPoles, mulberry32,
} from './track.js';
import { ITEMS } from './karts.js';

export const VIEW = { w: 1280, h: 720 };
const FONT = '"Trebuchet MS","Segoe UI",Verdana,sans-serif';

// ---------------------------------------------------------------- world art
let worldCanvas = null;
export function buildWorld() {
  if (worldCanvas) return worldCanvas;
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');
  const rng = mulberry32(99);

  // Night ground: deep indigo with warm market-dust patches.
  g.fillStyle = '#171d3d'; g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${40 + rng() * 40 | 0},${34 + rng() * 30 | 0},${80 + rng() * 50 | 0},0.35)`;
    g.beginPath();
    g.ellipse(rng() * WORLD.w, rng() * WORLD.h, 60 + rng() * 190, 40 + rng() * 120, rng() * 3, 0, 7);
    g.fill();
  }
  // Warm pools of light under the stalls.
  for (const s of stalls) {
    const grad = g.createRadialGradient(s.x, s.y, 8, s.x, s.y, 150);
    grad.addColorStop(0, 'rgba(255,180,80,0.30)');
    grad.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(s.x, s.y, 150, 0, 7); g.fill();
  }

  drawTrack(g);
  for (const s of stalls) drawStall(g, s);
  drawStringLights(g);
  drawStartLine(g);
  worldCanvas = c;
  return c;
}

function trackPath(g, lateral = 0) {
  g.beginPath();
  for (let i = 0; i <= SAMPLES; i += 3) {
    const p = pointAt(i % SAMPLES, lateral);
    if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
  }
  g.closePath();
}

function drawTrack(g) {
  // Shoulder glow, asphalt, then painted edges.
  trackPath(g);
  g.strokeStyle = 'rgba(255,170,70,0.20)'; g.lineWidth = TRACK_WIDTH + 34;
  g.lineJoin = 'round'; g.stroke();
  trackPath(g);
  g.strokeStyle = '#2c3157'; g.lineWidth = TRACK_WIDTH; g.stroke();
  trackPath(g);
  g.strokeStyle = '#343a66'; g.lineWidth = TRACK_WIDTH - 26; g.stroke();
  // Asphalt speckle.
  const rng = mulberry32(5);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 1500; i++) {
    const p = pointAt(rng() * SAMPLES, (rng() - 0.5) * (TRACK_WIDTH - 30));
    g.fillRect(p.x, p.y, 3, 3);
  }
  // Cream edge lines + orange lantern curbs.
  for (const side of [-1, 1]) {
    trackPath(g, side * (TRACK_WIDTH / 2 - 7));
    g.strokeStyle = '#f5e6c4'; g.lineWidth = 6; g.stroke();
    g.setLineDash([26, 26]);
    trackPath(g, side * (TRACK_WIDTH / 2 + 4));
    g.strokeStyle = '#ff8c3b'; g.lineWidth = 11; g.stroke();
    g.setLineDash([]);
  }
  // Centre dashes.
  g.setLineDash([34, 40]);
  trackPath(g);
  g.strokeStyle = 'rgba(255,233,176,0.55)'; g.lineWidth = 7; g.stroke();
  g.setLineDash([]);
}

function drawStall(g, s) {
  g.save();
  g.translate(s.x, s.y);
  // Keep signs readable: never draw a stall upside down.
  let a = s.angle;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI / 2 || a < -Math.PI / 2) a += Math.PI;
  g.rotate(a);
  // Booth shadow + counter.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(g, -s.w / 2 + 5, -s.d / 2 + 7, s.w, s.d, 8); g.fill();
  g.fillStyle = '#4a3220';
  roundRect(g, -s.w / 2, -s.d / 2, s.w, s.d, 8); g.fill();
  // Striped awning in the goods colour.
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#fff3da' : s.colour;
    g.fillRect(-s.w / 2 + (s.w / stripes) * i, -s.d / 2, s.w / stripes + 1, s.d * 0.62);
  }
  g.fillStyle = 'rgba(255,190,90,0.85)';
  g.fillRect(-s.w / 2, s.d * 0.12, s.w, 5); // warm light strip under awning
  // Goods dots on the counter.
  const rng = mulberry32(s.x * 7 + s.y);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = ['#ffd24d', '#ff7847', '#7ee06b', '#ff5d8f'][i % 4];
    g.beginPath();
    g.arc(-s.w / 2 + 12 + rng() * (s.w - 24), s.d * 0.24 + rng() * s.d * 0.2, 5, 0, 7);
    g.fill();
  }
  // Sign.
  g.fillStyle = '#1d1430';
  roundRect(g, -s.w / 2, -s.d / 2 - 21, s.w, 20, 5); g.fill();
  g.fillStyle = '#ffe9b0';
  g.font = `bold 15px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(s.word, 0, -s.d / 2 - 10);
  g.restore();
}

function drawStringLights(g) {
  const bulbColours = ['#ffd24d', '#ff8c3b', '#ff5d8f', '#57c7ff', '#7ee06b'];
  for (let i = 0; i < lightPoles.length; i++) {
    const a = lightPoles[i], b = lightPoles[(i + 1) % lightPoles.length];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 420) continue;
    g.strokeStyle = 'rgba(20,16,40,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(a.x, a.y - 34);
    g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 6, b.x, b.y - 34);
    g.stroke();
    for (let t = 0.08; t < 1; t += 0.115) {
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * (a.x + b.x) / 2 + t * t * b.x;
      const y = (1 - t) * (1 - t) * (a.y - 34) + 2 * (1 - t) * t * ((a.y + b.y) / 2 - 6) + t * t * (b.y - 34);
      const col = bulbColours[(i + Math.round(t * 9)) % bulbColours.length];
      const grad = g.createRadialGradient(x, y, 1, x, y, 17);
      grad.addColorStop(0, col); grad.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
      g.fillStyle = '#fff6dd';
      g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
    }
    // Pole.
    g.strokeStyle = '#3a2c1c'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x, a.y - 36); g.stroke();
  }
}

function drawStartLine(g) {
  const p = pointAt(START_INDEX, 0);
  const angle = Math.atan2(p.ty, p.tx);
  g.save(); g.translate(p.x, p.y); g.rotate(angle);
  const sq = TRACK_WIDTH / 10;
  for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) {
    g.fillStyle = (r + i) % 2 ? '#14141c' : '#f7f2e2';
    g.fillRect(-sq + r * sq, -TRACK_WIDTH / 2 + i * sq, sq, sq);
  }
  // Banner poles + cloth across the track.
  for (const side of [-1, 1]) {
    g.fillStyle = '#5a3d22';
    g.fillRect(-7, side * (TRACK_WIDTH / 2 + 16) - 7, 14, 14);
  }
  g.fillStyle = '#c92a3a';
  g.fillRect(-17, -TRACK_WIDTH / 2 - 14, 34, TRACK_WIDTH + 28);
  g.fillStyle = '#ffd23f';
  g.fillRect(-17, -TRACK_WIDTH / 2 - 14, 34, 9);
  g.fillRect(-17, TRACK_WIDTH / 2 + 5, 34, 9);
  g.save();
  g.rotate(Math.PI / 2);
  g.fillStyle = '#fff3da';
  g.font = `900 30px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('★ PASAR MALAM GP ★', 0, 1);
  g.restore();
  g.restore();
}

// ------------------------------------------------------------------- helpers
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function panel(g, x, y, w, h, alpha = 0.62) {
  g.fillStyle = `rgba(13,16,40,${alpha})`;
  roundRect(g, x, y, w, h, 14); g.fill();
  g.strokeStyle = 'rgba(255,201,77,0.55)'; g.lineWidth = 2;
  roundRect(g, x, y, w, h, 14); g.stroke();
}

// Item icons drawn as simple readable shapes (no emoji, no borrowed art).
export function drawItemIcon(g, item, x, y, size) {
  g.save(); g.translate(x, y); g.scale(size / 40, size / 40);
  if (item === 'chili') {
    g.rotate(0.7);
    g.fillStyle = '#e8321e';
    g.beginPath();
    g.moveTo(-4, -16);
    g.quadraticCurveTo(14, -8, 10, 10);
    g.quadraticCurveTo(7, 20, -3, 19);
    g.quadraticCurveTo(4, 6, -4, -16);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.ellipse(3, -2, 3, 9, 0.4, 0, 7); g.fill();
    g.strokeStyle = '#3f8f2e'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-4, -15); g.quadraticCurveTo(-9, -22, -3, -25); g.stroke();
  } else if (item === 'satay') {
    g.rotate(-0.6);
    g.strokeStyle = '#d9a45b'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 24); g.lineTo(0, -24); g.stroke();
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#a85a28', '#c47a35', '#96501f', '#b96a2c'][i];
      roundRect(g, -10, -22 + i * 11, 20, 10, 4); g.fill();
      g.fillStyle = 'rgba(255,220,160,0.5)';
      g.fillRect(-7, -20 + i * 11, 6, 3);
    }
  } else if (item === 'esteh') {
    g.fillStyle = 'rgba(190,235,255,0.9)';
    g.beginPath();
    g.moveTo(-13, -14); g.lineTo(13, -14); g.lineTo(9, 20); g.lineTo(-9, 20);
    g.closePath(); g.fill();
    g.fillStyle = '#b45a1b';
    g.beginPath();
    g.moveTo(-11.5, -6); g.lineTo(11.5, -6); g.lineTo(9, 18); g.lineTo(-9, 18);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillRect(-7, -3, 7, 7); g.fillRect(2, 5, 7, 7);
    g.strokeStyle = '#ff5d8f'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(4, -6); g.lineTo(12, -24); g.stroke();
  }
  g.restore();
}

// --------------------------------------------------------------------- karts
function drawKart(g, k, time) {
  g.save(); g.translate(k.x, k.y);
  // Shadow + shield bubble under/over body.
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.beginPath(); g.ellipse(3, 6, 27, 17, 0, 0, 7); g.fill();
  g.rotate(k.angle + (k.spin > 0 ? Math.sin(time * 22) * 0.5 * k.spin : 0));

  // Wheels.
  g.fillStyle = '#14141c';
  for (const [wx, wy] of [[15, -17], [15, 17], [-16, -17], [-16, 17]]) {
    roundRect(g, wx - 8, wy - 5, 16, 10, 4); g.fill();
  }
  // Body: delivery-kart shell with a crate on the back.
  g.fillStyle = k.colour;
  roundRect(g, -24, -16, 48, 32, 11); g.fill();
  g.fillStyle = k.dark;
  roundRect(g, -24, -16, 48, 10, 5); g.fill();
  g.fillStyle = '#8a5a2b';
  roundRect(g, -23, -12, 15, 24, 3); g.fill();
  g.strokeStyle = 'rgba(60,35,10,0.7)'; g.lineWidth = 2;
  g.strokeRect(-21, -10, 11, 20);
  g.beginPath(); g.moveTo(-21, 0); g.lineTo(-10, 0); g.stroke();
  // Nose stripe + headlights.
  g.fillStyle = '#fff3da';
  roundRect(g, 12, -4, 12, 8, 3); g.fill();
  for (const side of [-1, 1]) {
    const grad = g.createRadialGradient(26, side * 10, 1, 26, side * 10, 20);
    grad.addColorStop(0, 'rgba(255,240,190,0.9)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(26, side * 10, 20, 0, 7); g.fill();
  }
  // Driver: suit + helmet with visor.
  g.fillStyle = k.dark;
  g.beginPath(); g.arc(-1, 0, 10.5, 0, 7); g.fill();
  g.fillStyle = k.colour;
  g.beginPath(); g.arc(1, 0, 9, 0, 7); g.fill();
  g.fillStyle = '#20263f';
  g.beginPath(); g.arc(5.5, 0, 5.2, -1.1, 1.1); g.fill();

  // THE LANTERNS: two paper lanterns on rear poles. Dim cream when empty,
  // swelling amber suns as drift charge fills — readable in a still frame.
  const charge = k.boost > 0 ? 1 : k.lantern;
  for (const side of [-1, 1]) {
    const lx = -27, ly = side * 19;
    g.strokeStyle = '#5a3d22'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-18, side * 12); g.lineTo(lx, ly); g.stroke();
    if (charge > 0.03) {
      const glowR = 20 + charge * 52;
      const grad = g.createRadialGradient(lx, ly, 2, lx, ly, glowR);
      grad.addColorStop(0, `rgba(255,190,70,${0.75 * charge})`);
      grad.addColorStop(0.5, `rgba(255,130,40,${0.35 * charge})`);
      grad.addColorStop(1, 'rgba(255,110,30,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(lx, ly, glowR, 0, 7); g.fill();
    }
    const r = 7.5 + charge * 4.5;
    g.fillStyle = charge > 0.65 ? '#ffb02e' : charge > 0.25 ? '#ffcf6e' : '#e8dcc0';
    g.beginPath(); g.ellipse(lx, ly, r * 0.82, r, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(160,80,20,0.75)'; g.lineWidth = 1.6;
    for (const f of [-0.55, 0, 0.55]) {
      g.beginPath(); g.ellipse(lx, ly, Math.max(1.5, r * 0.82 * (1 - Math.abs(f))), r, 0, 0, 7); g.stroke();
    }
    g.fillStyle = '#c92a3a';
    g.fillRect(lx - 3, ly - r - 3, 6, 4);
    g.fillRect(lx - 3, ly + r - 1, 6, 4);
  }
  g.restore();

  // Shield bubble + slow stars + name plate (screen-aligned).
  if (k.shield > 0) {
    g.strokeStyle = 'rgba(110,220,255,0.9)'; g.lineWidth = 3.5;
    g.fillStyle = 'rgba(110,220,255,0.16)';
    g.beginPath(); g.arc(k.x, k.y, 38 + Math.sin(time * 5) * 2, 0, 7); g.fill(); g.stroke();
  }
  if (k.slowed > 0) {
    g.fillStyle = '#ffd23f'; g.font = `bold 19px ${FONT}`; g.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + i * 2.1;
      g.fillText('★', k.x + Math.cos(a) * 26, k.y - 30 + Math.sin(a) * 7);
    }
  }
  g.font = `900 ${k.isPlayer ? 17 : 14}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = k.isPlayer ? '▼ YOU' : k.name;
  const w = g.measureText(label).width + 14;
  g.fillStyle = k.isPlayer ? 'rgba(255,210,63,0.95)' : 'rgba(13,16,40,0.72)';
  roundRect(g, k.x - w / 2, k.y - 52, w, 21, 8); g.fill();
  g.fillStyle = k.isPlayer ? '#23160a' : '#ffe9b0';
  g.fillText(label, k.x, k.y - 41);
}

function drawPickups(g, race, time) {
  for (const p of race.pickups) {
    if (!p.active) continue;
    const bob = Math.sin(time * 3.2 + p.spin) * 4;
    const grad = g.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, 42);
    grad.addColorStop(0, 'rgba(255,215,110,0.75)');
    grad.addColorStop(1, 'rgba(255,215,110,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(p.x, p.y + bob, 42, 0, 7); g.fill();
    g.save(); g.translate(p.x, p.y + bob); g.rotate(Math.sin(time * 2 + p.spin) * 0.16);
    g.fillStyle = '#ffb02e';
    roundRect(g, -17, -17, 34, 34, 8); g.fill();
    g.fillStyle = '#ff7847';
    roundRect(g, -17, -17, 34, 12, 6); g.fill();
    g.strokeStyle = '#8a4d10'; g.lineWidth = 2.5;
    roundRect(g, -17, -17, 34, 34, 8); g.stroke();
    g.fillStyle = '#fff3da';
    g.font = `900 25px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 0, 3);
    g.restore();
  }
}

// ----------------------------------------------------------------------- HUD
function drawHud(g, race) {
  const player = race.karts[0];
  // Position + lap, huge top-left.
  panel(g, 18, 16, 272, 118);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffd23f';
  g.font = `900 58px ${FONT}`;
  const posText = 'POS ' + race.playerPlace;
  g.fillText(posText, 34, 82);
  const posW = g.measureText(posText).width;
  g.fillStyle = '#9fb4ff'; g.font = `900 28px ${FONT}`;
  g.fillText('/ 8', 42 + posW, 82);
  g.fillStyle = '#fff3da'; g.font = `900 34px ${FONT}`;
  g.fillText('LAP ' + Math.min(player.lap, TOTAL_LAPS) + ' / ' + TOTAL_LAPS, 34, 122);

  // Lantern charge meter under the panel.
  panel(g, 18, 144, 272, 44);
  g.fillStyle = '#ffe9b0'; g.font = `900 16px ${FONT}`;
  g.fillText('LANTERN', 32, 172);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(g, 118, 156, 154, 18, 9); g.fill();
  const charge = player.boost > 0 ? 1 : player.lantern;
  if (charge > 0) {
    g.fillStyle = charge > 0.65 ? '#ffb02e' : '#ffcf6e';
    roundRect(g, 118, 156, Math.max(16, 154 * charge), 18, 9); g.fill();
  }

  // Item slot bottom-right with icon + name; speed beside it.
  panel(g, VIEW.w - 252, VIEW.h - 128, 234, 110);
  g.fillStyle = '#9fb4ff'; g.font = `900 17px ${FONT}`; g.textAlign = 'center';
  g.fillText('ITEM — CLICK / E', VIEW.w - 135, VIEW.h - 100);
  if (player.item) {
    drawItemIcon(g, player.item, VIEW.w - 196, VIEW.h - 58, 58);
    g.fillStyle = '#fff3da'; g.font = `900 24px ${FONT}`; g.textAlign = 'left';
    const words = ITEMS[player.item].label.split(' ');
    g.fillText(words[0], VIEW.w - 158, VIEW.h - 66);
    g.fillText(words.slice(1).join(' '), VIEW.w - 158, VIEW.h - 38);
  } else {
    g.fillStyle = 'rgba(255,243,218,0.4)'; g.font = `900 30px ${FONT}`;
    g.fillText('— empty —', VIEW.w - 135, VIEW.h - 52);
  }
  panel(g, 18, VIEW.h - 92, 196, 74);
  g.fillStyle = '#fff3da'; g.font = `900 40px ${FONT}`; g.textAlign = 'left';
  g.fillText(String(Math.max(0, Math.round(player.speed * 0.42))), 34, VIEW.h - 40);
  g.fillStyle = '#9fb4ff'; g.font = `900 18px ${FONT}`;
  g.fillText('km/h', 118, VIEW.h - 40);

  drawMinimap(g, race);

  // Centre banner (item events, final lap, finish).
  if (race.banner && race.bannerT > 0) {
    const scale = Math.min(1, (1.9 - race.bannerT) * 6);
    g.save();
    g.translate(VIEW.w / 2, 118); g.scale(scale, scale);
    g.font = `900 46px ${FONT}`; g.textAlign = 'center';
    const w = g.measureText(race.banner.text).width + 56;
    panel(g, -w / 2, -40, w, 72, 0.78);
    g.fillStyle = race.banner.colour;
    g.fillText(race.banner.text, 0, 14);
    g.restore();
  }
}

function drawMinimap(g, race) {
  const mx = VIEW.w - 252, my = 16, mw = 234, mh = 168;
  panel(g, mx, my, mw, mh, 0.55);
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  g.beginPath();
  for (let i = 0; i <= SAMPLES; i += 6) {
    const p = centerline[i % SAMPLES];
    const x = mx + p.x * sx, y = my + p.y * sy;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.strokeStyle = '#f5e6c4'; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = '#343a66'; g.lineWidth = 4; g.stroke();
  for (const k of race.karts) {
    g.fillStyle = k.colour;
    g.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
    g.lineWidth = k.isPlayer ? 3 : 1.5;
    g.beginPath();
    g.arc(mx + k.x * sx, my + k.y * sy, k.isPlayer ? 7 : 5, 0, 7);
    g.fill(); g.stroke();
  }
  g.fillStyle = '#ffe9b0'; g.font = `900 15px ${FONT}`; g.textAlign = 'left';
  g.fillText('PASAR MALAM CIRCUIT', mx + 12, my + mh - 10);
}

// ------------------------------------------------------------------- screens
function drawTitle(g, race, time) {
  g.fillStyle = 'rgba(9,11,30,0.42)';
  g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.textAlign = 'center';
  g.font = `900 104px ${FONT}`;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillText('PASAR MALAM GP', VIEW.w / 2 + 5, 178);
  const grad = g.createLinearGradient(0, 90, 0, 185);
  grad.addColorStop(0, '#ffe9b0'); grad.addColorStop(0.55, '#ffb02e'); grad.addColorStop(1, '#ff7847');
  g.fillStyle = grad;
  g.fillText('PASAR MALAM GP', VIEW.w / 2, 172);
  g.font = `900 31px ${FONT}`; g.fillStyle = '#fff3da';
  g.fillText('Drift to light your lantern boost — 8 karts · 3 laps · chili / satay / es-teh items', VIEW.w / 2, 224);
  panel(g, VIEW.w / 2 - 372, 452, 744, 196, 0.78);
  g.font = `700 25px ${FONT}`; g.fillStyle = '#e8ecff';
  const lines = [
    'W / ↑ drive      S / ↓ brake      A D / ← → steer',
    'Hold SHIFT or SPACE + steer = DRIFT → lanterns charge → release = BOOST',
    'CLICK or E = use item      P pause      R restart',
    '🌶 chili = boost    satay = slow the rival ahead    es teh = shield',
  ];
  lines.forEach((line, i) => g.fillText(line, VIEW.w / 2, 502 + i * 40));
  if (Math.sin(time * 4) > -0.25) {
    g.font = `900 38px ${FONT}`; g.fillStyle = '#7ee06b';
    g.fillText('CLICK OR PRESS ENTER TO RACE', VIEW.w / 2, 700 - 8);
  }
}

function drawCountdown(g, race) {
  const n = Math.ceil(race.countdown - 0.6);
  const text = race.countdown <= 0.6 ? 'GO!' : String(Math.max(1, n));
  g.textAlign = 'center';
  g.font = `900 138px ${FONT}`;
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillText(text, VIEW.w / 2 + 6, VIEW.h / 2 + 66);
  g.fillStyle = text === 'GO!' ? '#7ee06b' : '#ffd23f';
  g.fillText(text, VIEW.w / 2, VIEW.h / 2 + 60);
  g.font = `900 34px ${FONT}`; g.fillStyle = '#fff3da';
  g.fillText('8 KARTS · 3 LAPS · FIRST ACROSS WINS', VIEW.w / 2, VIEW.h - 34);
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + s.toFixed(2).padStart(5, '0');
}

function drawFinish(g, race) {
  const player = race.karts[0];
  g.fillStyle = 'rgba(9,11,30,0.55)';
  g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.textAlign = 'center';
  g.font = `900 84px ${FONT}`;
  g.fillStyle = player.place === 1 ? '#ffd23f' : '#fff3da';
  g.fillText(player.place === 1 ? '🏆 YOU WIN!' : 'FINISH — P' + player.place, VIEW.w / 2 + 238, 128);
  panel(g, VIEW.w / 2 - 62, 158, 600, 8 * 46 + 26, 0.85);
  const sorted = [...race.karts].sort((a, b) => a.place - b.place);
  sorted.forEach((k, i) => {
    const y = 206 + i * 46;
    if (k.isPlayer) {
      g.fillStyle = 'rgba(255,210,63,0.22)';
      roundRect(g, VIEW.w / 2 - 46, y - 32, 568, 42, 9); g.fill();
    }
    g.fillStyle = k.colour;
    g.beginPath(); g.arc(VIEW.w / 2 - 6, y - 11, 13, 0, 7); g.fill();
    g.textAlign = 'left';
    g.font = `900 29px ${FONT}`; g.fillStyle = '#fff3da';
    g.fillText((i + 1) + '.  ' + k.name, VIEW.w / 2 + 20, y);
    g.textAlign = 'right';
    g.font = `700 26px ${FONT}`; g.fillStyle = '#9fb4ff';
    g.fillText(k.finished ? formatTime(k.finishTime) : 'LAP ' + Math.min(k.lap, TOTAL_LAPS) + '/3',
      VIEW.w / 2 + 500, y);
  });
  g.textAlign = 'center';
  g.font = `900 32px ${FONT}`; g.fillStyle = '#7ee06b';
  g.fillText('PRESS R OR CLICK TO RACE AGAIN', VIEW.w / 2, 692);
}

// ---------------------------------------------------------------- main entry
export function drawScene(g, race, time) {
  const player = race.karts[0];
  const zoom = race.zoom || (race.state === 'title' ? 0.62 : 0.98);
  const focus = race.state === 'title'
    ? { x: 980, y: 1500 }
    : { x: player.x + player.vx * 0.22 + (race.state === 'finished' ? 250 : 0), y: player.y + player.vy * 0.22 };
  const camX = Math.max(VIEW.w / zoom / 2, Math.min(WORLD.w - VIEW.w / zoom / 2, focus.x));
  const camY = Math.max(VIEW.h / zoom / 2, Math.min(WORLD.h - VIEW.h / zoom / 2, focus.y));

  g.fillStyle = '#0b1026';
  g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.save();
  g.translate(VIEW.w / 2, VIEW.h / 2);
  g.scale(zoom, zoom);
  g.translate(-camX, -camY);
  g.drawImage(buildWorld(), 0, 0);
  drawPickups(g, race, time);
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.max);
    g.fillStyle = p.kind === 'flame'
      ? `rgba(255,${140 + a * 90 | 0},40,${a * 0.85})`
      : `rgba(220,220,235,${a * 0.4})`;
    g.beginPath(); g.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 2 - a : a), 0, 7); g.fill();
  }
  const order = [...race.karts].sort((a, b) => a.y - b.y);
  for (const k of order) drawKart(g, k, time);
  g.restore();

  // Vignette to keep the night mood and HUD contrast.
  const vig = g.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.95);
  vig.addColorStop(0, 'rgba(5,6,20,0)');
  vig.addColorStop(1, 'rgba(5,6,20,0.42)');
  g.fillStyle = vig;
  g.fillRect(0, 0, VIEW.w, VIEW.h);

  if (race.state === 'title') drawTitle(g, race, time);
  else {
    drawHud(g, race);
    if (race.state === 'countdown') drawCountdown(g, race);
    if (race.state === 'finished') drawFinish(g, race);
    if (race.state === 'paused') {
      g.fillStyle = 'rgba(9,11,30,0.5)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
      g.textAlign = 'center'; g.font = `900 72px ${FONT}`; g.fillStyle = '#fff3da';
      g.fillText('PAUSED — P TO RESUME', VIEW.w / 2, VIEW.h / 2);
    }
  }
}
