// render.js — every pixel of Dawnwater Ledger is drawn here on one
// 1280×800 canvas: dawn sky, layered hills, the lake above and below
// the surface, dock and angler, parametric fish, HUD and panels.
// The renderer is a pure function of game state + animation time, so
// screenshot scenes render identically every run.

import { clamp, lerp, Rng } from './random.js';
import { SPECIES, RARITIES, speciesById } from './fish.js';
import { SPOTS } from './spots.js';
import { CATALOG, gearOf, itemStatus, unsoldValue, logValue } from './shop.js';
import { ReelFight } from './reel.js';

export const W = 1280;
export const H = 800;
export const WATER_Y = 412;

const TITLE_FONT = 'Georgia, "Palatino Linotype", "Times New Roman", serif';
const UI_FONT = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const CREAM = '#fdf6e3';
const GOLD = '#e8b64c';
const INK = '#0a2e38';

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  const r = Math.round(lerp(ca[0], cb[0], t));
  const g = Math.round(lerp(ca[1], cb[1], t));
  const bl = Math.round(lerp(ca[2], cb[2], t));
  return `rgb(${r},${g},${bl})`;
}

// Sky palettes across the day: [hour, top, horizon, hillFar, hillNear, sun]
const SKIES = [
  [6,  '#3d5a80', '#f4a261', '#5b7a72', '#2e5e5a', '#ffd9a0'],
  [9,  '#7fb6d9', '#f7e3bc', '#6f9a8a', '#35705f', '#fff3c4'],
  [13, '#5ea9dd', '#eaf3e2', '#74a58c', '#3a7a63', '#fffbe8'],
  [16.5, '#6d9ec4', '#f6cf9a', '#648a7c', '#2f6656', '#ffe3ae'],
  [18, '#46538a', '#e8836b', '#4c6a68', '#274e4c', '#ffb27d'],
];

function skyAt(hour) {
  let i = 0;
  while (i < SKIES.length - 2 && hour > SKIES[i + 1][0]) i++;
  const a = SKIES[i], b = SKIES[i + 1];
  const t = clamp((hour - a[0]) / (b[0] - a[0]), 0, 1);
  return {
    top: mix(a[1], b[1], t), horizon: mix(a[2], b[2], t),
    hillFar: mix(a[3], b[3], t), hillNear: mix(a[4], b[4], t),
    sun: mix(a[5], b[5], t),
  };
}

export function formatClock(clockMin) {
  const total = 360 + Math.floor(clockMin);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    // Fixed-seed set dressing: pines, reeds, rocks, plants, clouds.
    const rng = new Rng(20261214);
    this.pinesFar = Array.from({ length: 46 }, () => ({
      x: rng.range(-20, W + 20), s: rng.range(0.5, 1.1),
    }));
    this.pinesNear = Array.from({ length: 30 }, () => ({
      x: rng.range(-20, W + 20), s: rng.range(0.8, 1.7),
    }));
    this.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: rng.range(0, W), y: rng.range(36, 190), s: rng.range(0.6, 1.5),
      speed: rng.range(2, 6), phase: i * 1.7,
    }));
    this.reeds = Array.from({ length: 90 }, () => ({
      x: rng.range(0, W), h: rng.range(26, 74), lean: rng.range(-7, 7),
      side: rng.chance(0.5),
    })).filter((r) => r.x > 470 || r.x < 60);
    this.lilies = Array.from({ length: 16 }, () => ({
      x: rng.range(500, 1240), y: rng.range(WATER_Y + 14, WATER_Y + 92),
      r: rng.range(9, 22), flower: rng.chance(0.3),
    }));
    this.plants = Array.from({ length: 42 }, () => ({
      x: rng.range(20, 1260), h: rng.range(40, 150), sway: rng.range(0, 6.28),
      w: rng.range(3, 7),
    }));
    this.rocks = Array.from({ length: 22 }, () => ({
      x: rng.range(0, W), y: rng.range(716, 792), r: rng.range(14, 52),
    }));
    this.ambient = Array.from({ length: 8 }, (_, i) => ({
      species: SPECIES[i % SPECIES.length],
      y: rng.range(478, 660), speed: rng.range(14, 34) * (i % 2 ? 1 : -1),
      offset: rng.range(0, 1600), len: rng.range(46, 110),
      bob: rng.range(0, 6.28),
    }));
    this.birds = Array.from({ length: 5 }, (_, i) => ({
      offset: i * 260 + rng.range(0, 90), y: rng.range(70, 170),
      speed: rng.range(16, 26), flap: rng.range(0, 6.28),
    }));
  }

  // ------------------------------------------------------------------
  draw(game) {
    const ctx = this.ctx;
    game.buttons = [];
    const hour = 6 + game.clockMin / 60;
    const sky = skyAt(hour);

    this.drawSky(game, sky, hour);
    this.drawHills(game, sky);
    this.drawWater(game, sky);
    this.drawUnderwater(game);
    this.drawSpotFeature(game);
    this.drawDockAndAngler(game);
    this.drawLineAndBobber(game);
    this.drawEffects(game);
    if (game.weather.id === 'rain') this.drawRain(game);
    this.drawHud(game);
    this.drawBottomBar(game);

    if (game.phase === 'charging') this.drawPowerMeter(game);
    if (game.phase === 'reel' && game.fight) this.drawFightMeters(game);
    if (game.phase === 'bite') this.drawBiteMark(game);
    if (game.toast && game.toast.t > 0) this.drawToast(game);
    if (game.phase === 'title') this.drawTitle(game);
    if (game.phase === 'catch' && game.lastCatch) this.drawCatchCard(game);
    if (game.phase === 'log') this.drawLogPanel(game);
    if (game.phase === 'shop') this.drawShopPanel(game);
    if (game.phase === 'end') this.drawEndPanel(game);
  }

  // ------------------------------------------------------------------
  drawSky(game, sky, hour) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, WATER_Y);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.72, sky.horizon);
    grad.addColorStop(1, mix(sky.horizon, '#ffffff', 0.25));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, WATER_Y + 2);

    // Sun travelling its arc; dawn and dusk sit low and huge.
    const dayT = clamp((hour - 6) / 12, 0, 1);
    const sunX = lerp(180, 1100, dayT);
    const sunY = WATER_Y - 26 - Math.sin(dayT * Math.PI) * 268;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
    glow.addColorStop(0, 'rgba(255,236,190,0.85)');
    glow.addColorStop(0.35, 'rgba(255,214,150,0.35)');
    glow.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);
    ctx.fillStyle = sky.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
    game.sunX = sunX;

    // Clouds: soft stacked ellipses drifting with the breeze.
    ctx.fillStyle = 'rgba(255,250,240,0.75)';
    for (const c of this.clouds) {
      const cx = ((c.x + game.animT * c.speed) % (W + 340)) - 170;
      const cy = c.y + Math.sin(game.animT * 0.12 + c.phase) * 4;
      for (const [dx, dy, r] of [[0, 0, 34], [-36, 7, 24], [38, 8, 26], [4, -14, 25]]) {
        ctx.beginPath();
        ctx.ellipse(cx + dx * c.s, cy + dy * c.s, r * c.s * 1.5, r * c.s * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Distant birds, two-stroke wings.
    ctx.strokeStyle = 'rgba(30,50,60,0.65)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const b of this.birds) {
      const bx = ((b.offset + game.animT * b.speed) % (W + 160)) - 80;
      const by = b.y + Math.sin(game.animT * 0.7 + b.flap) * 7;
      const flap = Math.sin(game.animT * 7 + b.flap) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by - flap);
      ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 13, by - flap);
      ctx.stroke();
    }
  }

  drawHills(game, sky) {
    const ctx = this.ctx;
    // Far ridge.
    ctx.fillStyle = sky.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, WATER_Y);
    const ridge = [[0, 318], [170, 262], [360, 300], [560, 238], [760, 292],
      [950, 252], [1130, 300], [1280, 272], [1280, WATER_Y]];
    for (const [x, y] of ridge) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    for (const p of this.pinesFar) {
      const baseY = 316 - Math.sin(p.x * 0.004) * 26;
      this.pine(p.x, baseY, 30 * p.s, mix(sky.hillFar, '#173d3a', 0.45));
    }

    // Near shore: a tree line the lake laps against.
    ctx.fillStyle = sky.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, WATER_Y);
    ctx.lineTo(0, 372);
    ctx.quadraticCurveTo(320, 340, 640, 366);
    ctx.quadraticCurveTo(960, 392, 1280, 356);
    ctx.lineTo(1280, WATER_Y);
    ctx.closePath();
    ctx.fill();
    for (const p of this.pinesNear) {
      const baseY = 384 - Math.sin(p.x * 0.003 + 1) * 14;
      this.pine(p.x, baseY, 52 * p.s, mix(sky.hillNear, '#0e2f2c', 0.55));
    }

    // Morning mist lying on the far shore, gone by mid-morning.
    const mist = clamp(1 - (game.clockMin - 40) / 150, 0, 1) * 0.5;
    if (mist > 0.02) {
      const grad = ctx.createLinearGradient(0, WATER_Y - 64, 0, WATER_Y + 6);
      grad.addColorStop(0, 'rgba(255,246,230,0)');
      grad.addColorStop(1, `rgba(255,246,230,${mist})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, WATER_Y - 64, W, 70);
    }
  }

  pine(x, baseY, h, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const w = h * 0.34;
    for (let i = 0; i < 3; i++) {
      const y = baseY - (h / 3) * i;
      const ww = w * (1 - i * 0.24);
      ctx.beginPath();
      ctx.moveTo(x - ww / 2, y);
      ctx.lineTo(x + ww / 2, y);
      ctx.lineTo(x, y - h / 2.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(x - 1.6, baseY - 2, 3.2, 7);
  }

  // ------------------------------------------------------------------
  drawWater(game, sky) {
    const ctx = this.ctx;
    const spot = game.spot;
    const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
    grad.addColorStop(0, spot.waterTop);
    grad.addColorStop(0.35, mix(spot.waterTop, spot.waterDeep, 0.55));
    grad.addColorStop(1, spot.waterDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

    // Sun glitter path.
    const sx = game.sunX || 640;
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = WATER_Y + 8 + t * 190;
      const spread = 26 + t * 150;
      const wob = Math.sin(game.animT * 2.1 + i * 1.93) * spread * 0.55;
      const len = 14 + t * 52 * (0.6 + 0.4 * Math.sin(game.animT * 3 + i * 2.7));
      ctx.strokeStyle = `rgba(255,226,160,${0.34 - t * 0.2})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx + wob - len / 2, y);
      ctx.lineTo(sx + wob + len / 2, y);
      ctx.stroke();
    }

    // Surface wavelets.
    ctx.lineWidth = 1.8;
    for (let row = 0; row < 9; row++) {
      const y = WATER_Y + 12 + row * 26;
      ctx.strokeStyle = `rgba(220,245,240,${0.20 - row * 0.016})`;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 32) {
        const yy = y + Math.sin(x * 0.02 + game.animT * (1.1 + row * 0.12) + row * 2.1) * 2.4;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // Bright surface line where sky meets water.
    ctx.fillStyle = 'rgba(255,244,214,0.55)';
    ctx.fillRect(0, WATER_Y - 1.5, W, 3);

    // Lily pads with the odd flower.
    for (const l of this.lilies) {
      const bob = Math.sin(game.animT * 1.3 + l.x) * 1.6;
      ctx.fillStyle = '#2f7d5c';
      ctx.beginPath();
      ctx.ellipse(l.x, l.y + bob, l.r, l.r * 0.42, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.lineTo(l.x, l.y + bob);
      ctx.closePath();
      ctx.fill();
      if (l.flower) {
        ctx.fillStyle = '#f2a7bb';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(l.x + Math.cos(a) * 4.5, l.y + bob - 3 + Math.sin(a) * 2.4,
            4.6, 3, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.arc(l.x, l.y + bob - 3, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Reeds along the near shore.
    ctx.strokeStyle = '#2c6e52';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (const r of this.reeds) {
      const sway = Math.sin(game.animT * 1.4 + r.x * 0.05) * 3;
      ctx.beginPath();
      ctx.moveTo(r.x, WATER_Y + 26);
      ctx.quadraticCurveTo(r.x + r.lean * 0.4, WATER_Y + 26 - r.h * 0.6,
        r.x + r.lean + sway, WATER_Y + 26 - r.h);
      ctx.stroke();
      if (r.h > 58) {
        ctx.fillStyle = '#7a5230';
        ctx.beginPath();
        ctx.ellipse(r.x + r.lean + sway, WATER_Y + 20 - r.h, 3.4, 9, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawUnderwater(game) {
    const ctx = this.ctx;
    // God rays slanting down from the surface.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, WATER_Y, W, H - WATER_Y);
    ctx.clip();
    for (let i = 0; i < 6; i++) {
      const x = 140 + i * 210 + Math.sin(game.animT * 0.24 + i * 1.9) * 26;
      const grad = ctx.createLinearGradient(x, WATER_Y, x + 130, H);
      grad.addColorStop(0, 'rgba(255,240,200,0.13)');
      grad.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, WATER_Y);
      ctx.lineTo(x + 74, WATER_Y);
      ctx.lineTo(x + 218, H);
      ctx.lineTo(x + 92, H);
      ctx.closePath();
      ctx.fill();
    }

    // Lake bed.
    ctx.fillStyle = 'rgba(6,34,44,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 748);
    ctx.quadraticCurveTo(420, 712, 820, 742);
    ctx.quadraticCurveTo(1100, 762, W, 736);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,60,66,0.9)';
    for (const r of this.rocks) {
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.55, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }

    // Swaying weed.
    ctx.strokeStyle = 'rgba(46,130,96,0.75)';
    ctx.lineCap = 'round';
    for (const p of this.plants) {
      ctx.lineWidth = p.w;
      const sway = Math.sin(game.animT * 0.9 + p.sway) * 12;
      ctx.beginPath();
      ctx.moveTo(p.x, 782);
      ctx.quadraticCurveTo(p.x + sway * 0.4, 782 - p.h * 0.6,
        p.x + sway, 782 - p.h);
      ctx.stroke();
    }

    // Ambient fish going about their business, as silhouettes.
    for (const a of this.ambient) {
      const span = W + 320;
      let x = (a.offset + game.animT * a.speed) % span;
      if (x < 0) x += span;
      x -= 160;
      const y = a.y + Math.sin(game.animT * 0.8 + a.bob) * 12;
      const flip = a.speed < 0;
      ctx.save();
      ctx.globalAlpha = 0.34;
      this.drawFish(a.species, x, y, a.len, flip ? Math.PI : 0,
        Math.sin(game.animT * 3 + a.bob) * 0.5, true);
      ctx.restore();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------
  drawSpotFeature(game) {
    const ctx = this.ctx;
    const feature = game.spot.feature;
    if (feature === 'willow') {
      // A great willow leaning over the shallows on the right bank.
      ctx.strokeStyle = '#4a3826';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1266, WATER_Y + 8);
      ctx.quadraticCurveTo(1236, 300, 1172, 238);
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(1206, 268);
      ctx.quadraticCurveTo(1140, 226, 1078, 232);
      ctx.stroke();
      // Hanging fronds.
      for (let i = 0; i < 42; i++) {
        const t = i / 41;
        const x = 1046 + t * 226;
        const topY = 222 + Math.sin(t * Math.PI) * -34 + (i % 5) * 7;
        const len = 118 + Math.sin(i * 2.39) * 34;
        const sway = Math.sin(game.animT * 0.9 + i * 0.7) * 7;
        ctx.strokeStyle = i % 3 ? 'rgba(63,130,84,0.85)' : 'rgba(96,160,96,0.85)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(x, topY);
        ctx.quadraticCurveTo(x + sway * 0.4, topY + len * 0.6, x + sway, topY + len);
        ctx.stroke();
      }
      // Layered canopy blobs over the fronds.
      for (const [ex, ey, er, col] of [
        [1160, 206, 128, 'rgba(58,120,78,0.95)'],
        [1092, 222, 74, 'rgba(74,140,90,0.95)'],
        [1228, 218, 82, 'rgba(66,130,84,0.95)'],
        [1152, 188, 86, 'rgba(88,154,98,0.95)'],
        [1206, 196, 62, 'rgba(100,166,104,0.9)'],
      ]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(ex, ey, er, er * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (feature === 'heron') {
      // A heron standing in the shallows, statue-still, judging you.
      const x = 1152, y = WATER_Y + 30;
      ctx.strokeStyle = '#33424e';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x, y - 44); ctx.lineTo(x - 3, y + 6);
      ctx.moveTo(x + 9, y - 44); ctx.lineTo(x + 13, y + 6);
      ctx.stroke();
      ctx.fillStyle = '#8fa8b8';
      ctx.beginPath();
      ctx.ellipse(x + 2, y - 56, 40, 19, -0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6d8a9e';
      ctx.beginPath();
      ctx.ellipse(x + 12, y - 60, 30, 13, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // S-curved neck and dagger beak.
      ctx.strokeStyle = '#a9bfcc';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x - 30, y - 62);
      ctx.quadraticCurveTo(x - 52, y - 84, x - 38, y - 104);
      ctx.stroke();
      ctx.fillStyle = '#c7d6df';
      ctx.beginPath();
      ctx.ellipse(x - 40, y - 108, 13, 8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8b64c';
      ctx.beginPath();
      ctx.moveTo(x - 50, y - 110);
      ctx.lineTo(x - 88, y - 100);
      ctx.lineTo(x - 49, y - 102);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x - 44, y - 110, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Its reflection.
      ctx.strokeStyle = 'rgba(200,225,235,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 26 + i * 4, y + 14 + i * 9);
        ctx.lineTo(x + 30 - i * 5, y + 14 + i * 9);
        ctx.stroke();
      }
    } else if (feature === 'falls') {
      // Mistfall: a cliff on the right with water pouring into the pool.
      ctx.fillStyle = '#3d5a5e';
      ctx.beginPath();
      ctx.moveTo(1086, WATER_Y + 4);
      ctx.lineTo(1112, 196);
      ctx.lineTo(1180, 150);
      ctx.lineTo(W, 168);
      ctx.lineTo(W, WATER_Y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2e4a4e';
      ctx.beginPath();
      ctx.moveTo(1148, WATER_Y + 4);
      ctx.lineTo(1172, 210);
      ctx.lineTo(1226, 176);
      ctx.lineTo(1244, WATER_Y + 4);
      ctx.closePath();
      ctx.fill();
      this.pine(1156, 178, 74, '#1d453f');
      this.pine(1224, 190, 92, '#173d38');
      this.pine(1122, 196, 56, '#1d453f');
      // The falling sheet.
      const fx = 1164;
      const grad = ctx.createLinearGradient(fx, 208, fx, WATER_Y);
      grad.addColorStop(0, 'rgba(225,246,250,0.95)');
      grad.addColorStop(1, 'rgba(190,232,242,0.75)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - 17, 212);
      ctx.quadraticCurveTo(fx - 22, 320, fx - 30, WATER_Y + 6);
      ctx.lineTo(fx + 32, WATER_Y + 6);
      ctx.quadraticCurveTo(fx + 24, 320, fx + 18, 212);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) {
        const lx = fx - 14 + i * 5;
        const off = (game.animT * 260 + i * 47) % 190;
        ctx.beginPath();
        ctx.moveTo(lx, 216 + off);
        ctx.lineTo(lx + (i - 3) * 1.4, 252 + off);
        ctx.stroke();
      }
      // Foam and mist where it lands.
      ctx.fillStyle = 'rgba(240,252,252,0.85)';
      for (let i = 0; i < 9; i++) {
        const fx2 = fx - 52 + i * 13;
        const r = 12 + Math.sin(game.animT * 3.2 + i * 1.8) * 4;
        ctx.beginPath();
        ctx.ellipse(fx2, WATER_Y + 12 + (i % 3) * 6, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const mist = ctx.createRadialGradient(fx, WATER_Y - 6, 6, fx, WATER_Y - 6, 120);
      mist.addColorStop(0, 'rgba(245,252,250,0.5)');
      mist.addColorStop(1, 'rgba(245,252,250,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(fx - 130, WATER_Y - 130, 260, 150);
    }
  }

  // ------------------------------------------------------------------
  // Rod tip position depends on what the angler is doing; the line and
  // the rod both read it from here so they never disagree.
  rodTip(game) {
    const hand = { x: 436, y: 430 };
    const phase = game.phase;
    if (phase === 'charging') {
      const pull = game.castPower;
      return { hand, tip: { x: 436 - pull * 130, y: 252 - pull * 46 } };
    }
    if (phase === 'casting') {
      const t = game.castAnim; // 0..1 swing
      const ang = lerp(-2.25, -0.72, t * t * (3 - 2 * t));
      return { hand, tip: { x: hand.x + Math.cos(ang) * 252, y: hand.y + Math.sin(ang) * 252 } };
    }
    if (phase === 'reel' && game.fight) {
      const bend = 0.35 + game.fight.tension01 * 0.85;
      return { hand, tip: { x: hand.x + 196 - bend * 58, y: hand.y - 168 + bend * 66 } };
    }
    if (phase === 'bite') {
      return { hand, tip: { x: hand.x + 208, y: hand.y - 196 } };
    }
    // Idle / waiting / panels: rod resting up, gentle bob.
    const bob = Math.sin(game.animT * 1.15) * 4;
    return { hand, tip: { x: hand.x + 202, y: hand.y - 178 + bob } };
  }

  drawDockAndAngler(game) {
    const ctx = this.ctx;
    const deckY = 482;

    // Posts going down into the water.
    ctx.fillStyle = '#4c3823';
    for (const px of [36, 168, 300, 428]) {
      ctx.fillRect(px, deckY, 17, 196);
      ctx.fillStyle = 'rgba(10,40,50,0.45)';
      ctx.fillRect(px, WATER_Y + 66, 17, 130);
      ctx.fillStyle = '#4c3823';
    }
    // Deck planks with gaps and grain.
    for (let i = 0; i < 9; i++) {
      const x = i * 52 - 6;
      ctx.fillStyle = i % 2 ? '#8a6544' : '#966f4b';
      ctx.fillRect(x, deckY, 48, 15);
      ctx.strokeStyle = 'rgba(70,45,25,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 5, deckY + 5 + (i % 3) * 3);
      ctx.lineTo(x + 43, deckY + 5 + (i % 3) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e4f31';
    ctx.fillRect(0, deckY + 15, 462, 9);

    // Tackle box, bait tin and the day's bucket (tails = catches!).
    ctx.fillStyle = '#2e6e63';
    ctx.beginPath();
    ctx.roundRect(96, deckY - 40, 86, 40, 6);
    ctx.fill();
    ctx.fillStyle = '#245a51';
    ctx.fillRect(96, deckY - 40, 86, 11);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(139, deckY - 40, 15, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.ellipse(222, deckY - 4, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(198, deckY - 20, 48, 17);
    ctx.fillStyle = '#8d949e';
    ctx.beginPath();
    ctx.ellipse(222, deckY - 20, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bucket.
    ctx.fillStyle = '#7d8894';
    ctx.beginPath();
    ctx.moveTo(262, deckY - 44);
    ctx.lineTo(314, deckY - 44);
    ctx.lineTo(306, deckY);
    ctx.lineTo(270, deckY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d6873';
    ctx.beginPath();
    ctx.ellipse(288, deckY - 44, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    const tails = Math.min(5, game.log.length);
    for (let i = 0; i < tails; i++) {
      const entry = game.log[game.log.length - 1 - i];
      const sp = speciesById(entry.speciesId);
      const tx = 272 + i * 9;
      const wag = Math.sin(game.animT * 4 + i * 1.6) * 3;
      ctx.fillStyle = sp.fin;
      ctx.beginPath();
      ctx.moveTo(tx, deckY - 42);
      ctx.lineTo(tx - 7 + wag, deckY - 66);
      ctx.lineTo(tx + 8 + wag, deckY - 64);
      ctx.closePath();
      ctx.fill();
    }

    // Lantern on a post at the dock's end — lit at dawn and dusk.
    ctx.fillStyle = '#4c3823';
    ctx.fillRect(448, deckY - 118, 9, 118);
    const lit = game.clockMin < 110 || game.clockMin > 600;
    if (lit) {
      const glow = ctx.createRadialGradient(452, deckY - 132, 4, 452, deckY - 132, 86);
      glow.addColorStop(0, 'rgba(255,196,96,0.75)');
      glow.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(452 - 90, deckY - 222, 180, 180);
    }
    ctx.fillStyle = '#2c2c30';
    ctx.beginPath();
    ctx.roundRect(438, deckY - 150, 29, 38, 5);
    ctx.fill();
    ctx.fillStyle = lit ? '#ffcf7d' : '#9db4ba';
    ctx.beginPath();
    ctx.roundRect(443, deckY - 144, 19, 26, 4);
    ctx.fill();

    // --- The angler, sitting on the dock edge, legs dangling. -------
    const hipX = 392, hipY = deckY - 6;
    const lean = game.phase === 'reel' ? -7 : game.phase === 'charging' ? -game.castPower * 9 : 0;
    const shoulderX = hipX + 6 + lean, shoulderY = hipY - 84;
    const swing = Math.sin(game.animT * 1.6) * 5;
    // Legs + boots.
    ctx.strokeStyle = '#3c4a57';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX + 4, hipY - 4);
    ctx.lineTo(hipX + 34, hipY + 8);
    ctx.lineTo(hipX + 36 + swing, hipY + 62);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hipX - 8, hipY - 2);
    ctx.lineTo(hipX + 18, hipY + 12);
    ctx.lineTo(hipX + 16 - swing, hipY + 58);
    ctx.stroke();
    ctx.fillStyle = '#2b2b2e';
    ctx.beginPath();
    ctx.ellipse(hipX + 42 + swing, hipY + 66, 13, 6, 0.2, 0, Math.PI * 2);
    ctx.ellipse(hipX + 22 - swing, hipY + 62, 13, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Torso: mustard oilskin jacket.
    ctx.fillStyle = '#d99a35';
    ctx.beginPath();
    ctx.moveTo(hipX - 22, hipY + 2);
    ctx.quadraticCurveTo(hipX - 28, shoulderY + 26, shoulderX - 17, shoulderY);
    ctx.quadraticCurveTo(shoulderX + 4, shoulderY - 10, shoulderX + 20, shoulderY + 4);
    ctx.quadraticCurveTo(hipX + 30, hipY - 34, hipX + 24, hipY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(150,95,25,0.65)';
    ctx.fillRect(shoulderX - 3, shoulderY + 2, 6, hipY - shoulderY - 4);
    // Head, beard, wide-brim hat.
    const headX = shoulderX + 7, headY = shoulderY - 26;
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(headX, headY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.ellipse(headX + 8, headY + 12, 11, 9, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e5e5a';
    ctx.beginPath();
    ctx.ellipse(headX + 2, headY - 11, 29, 7.5, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(headX, headY - 17, 17, 12, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(headX - 16, headY - 14, 32, 4);

    // Rod (drawn before arms so hands wrap the grip).
    const { hand, tip } = this.rodTip(game);
    const midX = (hand.x + tip.x) / 2;
    const bendSag = game.phase === 'reel' && game.fight
      ? game.fight.tension01 * 34 : 7;
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(hand.x - 34, hand.y + 13);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();
    ctx.strokeStyle = '#7a5a36';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(hand.x, hand.y);
    ctx.quadraticCurveTo(midX, (hand.y + tip.y) / 2 + bendSag, tip.x, tip.y);
    ctx.stroke();
    // Reel drum.
    ctx.fillStyle = '#39424c';
    ctx.beginPath();
    ctx.arc(hand.x - 4, hand.y + 13, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(hand.x - 4, hand.y + 13, 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (game.phase === 'reel' && game.holding) {
      const a = game.animT * 14;
      ctx.strokeStyle = '#c8ccd2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hand.x - 4, hand.y + 13);
      ctx.lineTo(hand.x - 4 + Math.cos(a) * 15, hand.y + 13 + Math.sin(a) * 15);
      ctx.stroke();
    }

    // Arms to the grip.
    ctx.strokeStyle = '#d99a35';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(shoulderX + 12, shoulderY + 12);
    ctx.quadraticCurveTo(shoulderX + 38, shoulderY + 38, hand.x - 2, hand.y - 2);
    ctx.stroke();
    ctx.strokeStyle = '#c98a2c';
    ctx.beginPath();
    ctx.moveTo(shoulderX + 2, shoulderY + 16);
    ctx.quadraticCurveTo(shoulderX + 26, shoulderY + 52, hand.x - 20, hand.y + 6);
    ctx.stroke();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(hand.x - 1, hand.y - 1, 7.5, 0, Math.PI * 2);
    ctx.arc(hand.x - 20, hand.y + 6, 7, 0, Math.PI * 2);
    ctx.fill();

    game.rodTipPos = tip;
  }

  // ------------------------------------------------------------------
  drawLineAndBobber(game) {
    const ctx = this.ctx;
    const tip = game.rodTipPos || { x: 638, y: 252 };
    const phase = game.phase;

    // The hooked fish, whenever there is one on the line.
    if ((phase === 'reel' || phase === 'catch') && game.fishPos && game.fight) {
      const fp = game.fishPos;
      const sp = speciesById(game.fight.fish.speciesId);
      const len = 90 + game.fight.fish.sizeT * 150;
      const wag = Math.sin(game.animT * (fp.jumping ? 16 : 7)) * 0.55;
      ctx.save();
      if (!fp.jumping) ctx.globalAlpha = 0.92;
      this.drawFish(sp, fp.x, fp.y, len, fp.angle, wag, false);
      ctx.restore();
      // Line straight to its mouth.
      const mouthX = fp.x + Math.cos(fp.angle) * len * 0.48;
      const mouthY = fp.y + Math.sin(fp.angle) * len * 0.48;
      ctx.strokeStyle = 'rgba(250,250,245,0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      const sag = game.fight.tension01 > 0.55 ? 4 : 42;
      ctx.quadraticCurveTo((tip.x + mouthX) / 2, Math.max(tip.y, mouthY) + sag, mouthX, mouthY);
      ctx.stroke();
      return;
    }

    if (!game.bobber.out) {
      // Line hanging from the tip with the bobber reeled up to it.
      const sway = Math.sin(game.animT * 1.8) * 6;
      ctx.strokeStyle = 'rgba(250,250,245,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(tip.x + 16 + sway, tip.y + 62, tip.x + 8 + sway, tip.y + 108);
      ctx.stroke();
      this.bobberShape(tip.x + 8 + sway, tip.y + 116, 0);
      return;
    }

    const b = game.bobber;
    const dip = phase === 'bite' ? 13 : (game.nibble > 0 ? Math.sin(game.nibble * 22) * 4.5 : 0);
    const bobY = b.y + Math.sin(game.animT * 2.2) * 2.2 + dip;

    // A curious shadow circling the bait while you wait.
    if (phase === 'waiting' || phase === 'bite') {
      const sp = game.pendingFish ? speciesById(game.pendingFish.speciesId) : SPECIES[2];
      const orbit = game.animT * 0.85;
      const fx = b.x + Math.cos(orbit) * 74;
      const fy = b.y + 66 + Math.sin(orbit * 1.7) * 15;
      ctx.save();
      ctx.globalAlpha = phase === 'bite' ? 0.85 : 0.5;
      this.drawFish(sp, fx, fy, 92 + (game.pendingFish ? game.pendingFish.sizeT * 80 : 20),
        Math.cos(orbit) > 0 ? 0.12 : Math.PI - 0.12,
        Math.sin(game.animT * 5.2) * 0.5, phase !== 'bite');
      ctx.restore();
    }

    // Line with a lazy sag to the bobber.
    ctx.strokeStyle = 'rgba(250,250,245,0.88)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, bobY) + 34, b.x, bobY - 12);
    ctx.stroke();
    // Leader down to the hook and bait.
    ctx.strokeStyle = 'rgba(250,250,245,0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(b.x, bobY + 6);
    ctx.lineTo(b.x + 3, bobY + 44);
    ctx.stroke();
    ctx.fillStyle = game.baitTier === 2 ? '#ffe9a8' : game.baitTier === 1 ? '#b8f0c8' : '#c98a6b';
    ctx.beginPath();
    ctx.ellipse(b.x + 4, bobY + 48, 5, 8, 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (game.baitTier > 0) {
      const glow = ctx.createRadialGradient(b.x + 4, bobY + 48, 2, b.x + 4, bobY + 48, 30);
      glow.addColorStop(0, game.baitTier === 2 ? 'rgba(255,220,130,0.55)' : 'rgba(150,240,180,0.45)');
      glow.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(b.x - 28, bobY + 16, 64, 64);
    }
    this.bobberShape(b.x, bobY, dip);
  }

  bobberShape(x, y, dip) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(dip * 0.02, -0.2, 0.35));
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath();
    ctx.ellipse(0, 3, 10, 8, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.ellipse(0, 3, 10, 8, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1.6, -15, 3.2, 13);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(0, -16, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Parametric fish: body, tail, fins, eye and a per-species pattern.
  // angle 0 faces right, PI faces left. wag drives the tail beat.
  drawFish(sp, x, y, len, angle, wag, silhouette) {
    const ctx = this.ctx;
    const body = silhouette ? '#0d3542' : sp.body;
    const belly = silhouette ? '#0d3542' : sp.belly;
    const fin = silhouette ? '#0a2c38' : sp.fin;
    const h = len * (sp.pattern === 'eel' ? 0.16 : sp.pattern === 'plates' ? 0.3 : 0.36);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (Math.cos(angle) < 0) ctx.scale(1, -1);

    // Tail fin, beating.
    const tailX = -len * 0.46;
    const tailSwing = wag * len * 0.09;
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(tailX + len * 0.06, 0);
    ctx.quadraticCurveTo(tailX - len * 0.13, -h * 0.72 + tailSwing, tailX - len * 0.2, -h * 0.78 + tailSwing);
    ctx.quadraticCurveTo(tailX - len * 0.1, tailSwing * 0.6, tailX - len * 0.2, h * 0.78 + tailSwing);
    ctx.quadraticCurveTo(tailX - len * 0.13, h * 0.72 + tailSwing, tailX + len * 0.06, 0);
    ctx.closePath();
    ctx.fill();

    // Dorsal fin.
    ctx.beginPath();
    ctx.moveTo(-len * 0.22, -h * 0.42);
    ctx.quadraticCurveTo(0, -h * (sp.pattern === 'plates' ? 0.95 : 0.78), len * 0.2, -h * 0.4);
    ctx.quadraticCurveTo(0, -h * 0.52, -len * 0.22, -h * 0.42);
    ctx.closePath();
    ctx.fill();

    // Body.
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, body);
    grad.addColorStop(0.55, body);
    grad.addColorStop(1, belly);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len * 0.48, 0);
    ctx.quadraticCurveTo(-len * 0.3, -h * 0.58, len * 0.08, -h * 0.52);
    ctx.quadraticCurveTo(len * 0.38, -h * 0.44, len * 0.5, -h * 0.06);
    ctx.quadraticCurveTo(len * 0.52, h * 0.1, len * 0.4, h * 0.3);
    ctx.quadraticCurveTo(len * 0.1, h * 0.56, -len * 0.28, h * 0.5);
    ctx.quadraticCurveTo(-len * 0.44, h * 0.34, -len * 0.48, 0);
    ctx.closePath();
    ctx.fill();

    if (!silhouette) {
      ctx.save();
      ctx.clip();
      if (sp.pattern === 'stripes') {
        ctx.fillStyle = 'rgba(40,60,50,0.4)';
        for (let i = 0; i < 5; i++) {
          const sx = -len * 0.3 + i * len * 0.14;
          ctx.beginPath();
          ctx.ellipse(sx, 0, len * 0.035, h * 0.55, 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sp.pattern === 'spots' || sp.pattern === 'aurora') {
        const cols = sp.pattern === 'aurora'
          ? ['rgba(217,111,142,0.75)', 'rgba(127,208,140,0.7)', 'rgba(95,184,230,0.7)']
          : ['rgba(30,45,55,0.55)', 'rgba(226,112,58,0.65)'];
        for (let i = 0; i < 26; i++) {
          const px = -len * 0.4 + ((i * 37) % 80) / 80 * len * 0.82;
          const py = Math.sin(i * 2.7) * h * 0.32;
          ctx.fillStyle = cols[i % cols.length];
          ctx.beginPath();
          ctx.arc(px, py, len * 0.016 + (i % 3), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sp.pattern === 'scales') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.6;
        for (let row = 0; row < 4; row++) {
          for (let i = 0; i < 8; i++) {
            ctx.beginPath();
            ctx.arc(-len * 0.36 + i * len * 0.1 + (row % 2) * len * 0.05,
              -h * 0.3 + row * h * 0.2, len * 0.05, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();
          }
        }
      } else if (sp.pattern === 'plates') {
        ctx.fillStyle = 'rgba(230,238,245,0.75)';
        for (let i = 0; i < 7; i++) {
          const px = -len * 0.36 + i * len * 0.12;
          ctx.beginPath();
          ctx.moveTo(px, -h * 0.46);
          ctx.lineTo(px + len * 0.045, -h * 0.72);
          ctx.lineTo(px + len * 0.09, -h * 0.46);
          ctx.closePath();
          ctx.fill();
        }
      } else if (sp.pattern === 'koi') {
        ctx.fillStyle = 'rgba(226,112,58,0.9)';
        for (const [px, py, r] of [[-0.24, -0.14, 0.15], [0.05, 0.16, 0.12], [0.3, -0.18, 0.1], [-0.02, -0.3, 0.09]]) {
          ctx.beginPath();
          ctx.ellipse(px * len, py * h * 2, r * len, r * len * 0.62, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(214,69,65,0.9)';
        ctx.beginPath();
        ctx.ellipse(len * 0.36, -h * 0.16, len * 0.07, len * 0.05, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Gill curve.
      ctx.strokeStyle = 'rgba(20,40,48,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(len * 0.3, 0, h * 0.42, -1.15, 1.15);
      ctx.stroke();
      ctx.restore();
    }

    // Pectoral fin.
    ctx.fillStyle = fin;
    ctx.beginPath();
    ctx.moveTo(len * 0.16, h * 0.18);
    ctx.quadraticCurveTo(len * 0.02, h * 0.62, -len * 0.06, h * 0.58);
    ctx.quadraticCurveTo(len * 0.04, h * 0.3, len * 0.16, h * 0.18);
    ctx.closePath();
    ctx.fill();

    if (sp.pattern === 'whiskers' && !silhouette) {
      ctx.strokeStyle = 'rgba(230,238,240,0.85)';
      ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(len * 0.46, h * 0.14 * s);
        ctx.quadraticCurveTo(len * 0.62, h * 0.3 * s, len * 0.7, h * 0.16 * s);
        ctx.stroke();
      }
    }

    // Eye + mouth.
    if (!silhouette) {
      ctx.fillStyle = '#10222b';
      ctx.beginPath();
      ctx.arc(len * 0.38, -h * 0.14, Math.max(2.4, len * 0.028), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(len * 0.39, -h * 0.17, Math.max(1, len * 0.011), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,40,48,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(len * 0.47, h * 0.06, len * 0.035, 0.4, 2.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------
  drawEffects(game) {
    const ctx = this.ctx;
    // Ripples.
    for (const r of game.ripples) {
      ctx.strokeStyle = `rgba(235,250,248,${r.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Splash droplets and catch sparkles.
    for (const p of game.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawRain(game) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(210,235,245,0.5)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      const speed = 620 + (i % 7) * 60;
      const x = ((i * 173 + game.animT * 90) % (W + 80)) - 40;
      const y = ((i * 311 + game.animT * speed) % (H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
      ctx.stroke();
    }
    // Rain rings on the surface.
    ctx.strokeStyle = 'rgba(230,248,248,0.4)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 26; i++) {
      const x = (i * 211) % W;
      const t = (game.animT * 1.4 + i * 0.37) % 1;
      ctx.beginPath();
      ctx.ellipse(x, WATER_Y + 16 + (i % 5) * 22, 4 + t * 15, (4 + t * 15) * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------
  // UI helpers. Every clickable thing registers itself in game.buttons
  // while it is drawn, so hit-testing always matches what is on screen.
  button(game, id, x, y, w, h, label, opts = {}) {
    const ctx = this.ctx;
    const hover = game.mouse.x >= x && game.mouse.x <= x + w &&
      game.mouse.y >= y && game.mouse.y <= y + h;
    const enabled = opts.enabled !== false;
    if (enabled) game.buttons.push({ id, x, y, w, h });
    ctx.fillStyle = !enabled
      ? (opts.active ? 'rgba(196,154,74,0.85)' : 'rgba(13,52,63,0.72)')
      : opts.primary
        ? (hover ? '#f0c05e' : GOLD)
        : opts.active
          ? 'rgba(232,182,76,0.92)'
          : hover ? 'rgba(24,74,86,0.95)' : 'rgba(13,52,63,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, opts.radius ?? 10);
    ctx.fill();
    ctx.strokeStyle = opts.primary || opts.active ? '#9a742a' : 'rgba(232,182,76,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = !enabled ? 'rgba(220,230,228,0.45)'
      : (opts.primary || opts.active) ? '#3a2a08' : CREAM;
    ctx.font = `${opts.bold ? '700 ' : '600 '}${opts.fontSize ?? 17}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    return hover;
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = 'rgba(9,40,50,0.94)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(232,182,76,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,182,76,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 13);
    ctx.stroke();
  }

  coinIcon(x, y, r) {
    const ctx = this.ctx;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a742a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#9a742a';
    ctx.font = `700 ${r * 1.25}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('c', x, y + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------------
  drawHud(game) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, 66);
    grad.addColorStop(0, 'rgba(7,34,43,0.92)');
    grad.addColorStop(1, 'rgba(7,34,43,0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 66);
    ctx.fillStyle = 'rgba(232,182,76,0.65)';
    ctx.fillRect(0, 66, W, 2);

    ctx.textAlign = 'left';
    ctx.fillStyle = GOLD;
    ctx.font = `700 23px ${TITLE_FONT}`;
    ctx.fillText('Dawnwater Ledger', 22, 30);
    ctx.fillStyle = 'rgba(253,246,227,0.75)';
    ctx.font = `500 14.5px ${UI_FONT}`;
    ctx.fillText(`${game.spot.name} · ${game.weather.name}`, 22, 53);

    // Clock with a little day-arc beside it.
    const cx = 336;
    ctx.fillStyle = CREAM;
    ctx.font = `700 27px ${UI_FONT}`;
    ctx.fillText(formatClock(game.clockMin), cx, 40);
    const arcX = cx + 128, arcY = 52, arcR = 30;
    ctx.strokeStyle = 'rgba(253,246,227,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(arcX, arcY, arcR, Math.PI, Math.PI * 2);
    ctx.stroke();
    const dayT = clamp(game.clockMin / 720, 0, 1);
    const sunA = Math.PI + dayT * Math.PI;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(arcX + Math.cos(sunA) * arcR, arcY + Math.sin(sunA) * arcR, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253,246,227,0.65)';
    ctx.font = `500 12px ${UI_FONT}`;
    ctx.fillText('06:00', arcX - arcR - 12, 64);
    ctx.fillText('18:00', arcX + arcR - 22, 64);

    // Bait, coins, catches.
    const stat = (x, label, value) => {
      ctx.fillStyle = 'rgba(253,246,227,0.65)';
      ctx.font = `600 12.5px ${UI_FONT}`;
      ctx.fillText(label, x, 24);
      ctx.fillStyle = CREAM;
      ctx.font = `700 24px ${UI_FONT}`;
      ctx.fillText(value, x, 52);
    };
    stat(540, 'BAIT', `${game.bait}`);
    ctx.fillStyle = game.baitTier === 2 ? '#ffe9a8' : game.baitTier === 1 ? '#b8f0c8' : '#e0a583';
    ctx.beginPath();
    ctx.ellipse(596, 44, 6, 10, 0.5, 0, Math.PI * 2);
    ctx.fill();
    stat(636, 'COINS', `${game.coins}`);
    this.coinIcon(702, 43, 10);
    stat(744, 'CAUGHT', `${game.log.length}`);
    ctx.fillStyle = 'rgba(253,246,227,0.75)';
    ctx.font = `500 14px ${UI_FONT}`;
    ctx.fillText(game.log.length === 1 ? 'fish in the log' : 'fish in the log', 744, 62);

    // Quota: the day's target, always in sight.
    const qx = 896, qw = 356;
    const worth = logValue(game);
    const qT = clamp(worth / game.quota, 0, 1);
    ctx.fillStyle = 'rgba(253,246,227,0.65)';
    ctx.font = `600 12.5px ${UI_FONT}`;
    ctx.fillText('DAY QUOTA — LOG VALUE', qx, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(qx, 32, qw, 17, 8);
    ctx.fill();
    const qGrad = ctx.createLinearGradient(qx, 0, qx + qw, 0);
    qGrad.addColorStop(0, '#3fae7c');
    qGrad.addColorStop(1, GOLD);
    ctx.fillStyle = qGrad;
    if (qT > 0.01) {
      ctx.beginPath();
      ctx.roundRect(qx, 32, Math.max(17, qw * qT), 17, 8);
      ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = 'rgba(4,24,32,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = CREAM;
    ctx.font = `700 13.5px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${worth} / ${game.quota} coins${worth >= game.quota ? '  — quota met!' : ''}`,
      qx + qw / 2, 45);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  drawBottomBar(game) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, H - 78, 0, H);
    grad.addColorStop(0, 'rgba(7,34,43,0)');
    grad.addColorStop(0.35, 'rgba(7,34,43,0.82)');
    grad.addColorStop(1, 'rgba(7,34,43,0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, H - 78, W, 78);

    const inPanel = ['title', 'log', 'shop', 'end', 'catch'].includes(game.phase);
    const busy = ['charging', 'casting', 'waiting', 'bite', 'reel'].includes(game.phase);

    // Spot tabs.
    SPOTS.forEach((spot, i) => {
      this.button(game, `spot:${spot.id}`, 20 + i * 196, H - 62, 186, 46,
        `${i + 1} · ${spot.name}`,
        { active: game.spot.id === spot.id, enabled: !inPanel && !busy, fontSize: 16 });
    });

    this.button(game, 'log', 622, H - 62, 118, 46, 'Catch Log',
      { enabled: !inPanel && game.phase !== 'reel', fontSize: 16 });
    this.button(game, 'shop', 750, H - 62, 118, 46, 'Tackle Shop',
      { enabled: !inPanel && !busy, fontSize: 16 });

    // Context hint.
    const hints = {
      idle: game.bait > 0
        ? 'Hold SPACE or press-and-hold to charge your cast'
        : 'Out of bait — sell fish at the Tackle Shop',
      charging: 'Release to cast — farther water, bigger fish',
      casting: 'Away it goes…',
      waiting: 'Watch the bobber. Strike the moment it plunges!',
      bite: 'STRIKE! Press SPACE or tap!',
      reel: 'Hold to reel · release when it surges or leaps',
    };
    ctx.fillStyle = 'rgba(253,246,227,0.92)';
    ctx.font = `600 16.5px ${UI_FONT}`;
    ctx.textAlign = 'center';
    if (hints[game.phase]) ctx.fillText(hints[game.phase], 640, H - 84);

    // Big action button, bottom right.
    const action = {
      idle: ['CAST', game.bait > 0],
      charging: ['CASTING…', false],
      casting: ['…', false],
      waiting: ['WAITING…', false],
      bite: ['STRIKE!', true],
      reel: [game.holding ? 'REELING!' : 'HOLD TO REEL', true],
    }[game.phase];
    if (action && !inPanel) {
      this.button(game, 'action', 1022, H - 68, 238, 56, action[0],
        { primary: true, bold: true, fontSize: 21, enabled: action[1] });
    }
  }

  // ------------------------------------------------------------------
  drawPowerMeter(game) {
    const ctx = this.ctx;
    const x = 470, y = 120, w = 340, h = 30;
    ctx.fillStyle = 'rgba(7,34,43,0.85)';
    ctx.beginPath();
    ctx.roundRect(x - 14, y - 38, w + 28, h + 56, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.font = `700 16px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('CAST POWER', x + w / 2, y - 14);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#3fae7c');
    grad.addColorStop(0.65, GOLD);
    grad.addColorStop(1, '#d64541');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 9);
    ctx.fill();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * game.castPower), h, 9);
    ctx.fill();
    // Depth zones under the meter.
    ctx.font = `600 13px ${UI_FONT}`;
    ctx.fillStyle = 'rgba(253,246,227,0.8)';
    ctx.fillText('shallows', x + w * 0.16, y + h + 19);
    ctx.fillText('mid-water', x + w * 0.5, y + h + 19);
    ctx.fillText('the deep', x + w * 0.85, y + h + 19);
    ctx.textAlign = 'left';
  }

  drawFightMeters(game) {
    const ctx = this.ctx;
    const fight = game.fight;
    const x = 340, w = 600;
    const y = 118;
    ctx.fillStyle = 'rgba(7,34,43,0.86)';
    ctx.beginPath();
    ctx.roundRect(x - 18, y - 46, w + 36, 150, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const sp = speciesById(fight.fish.speciesId);
    const rar = RARITIES[fight.fish.rarity];
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
    ctx.font = `700 21px ${TITLE_FONT}`;
    ctx.fillText(`${sp.name}`, x, y - 16);
    ctx.fillStyle = rar.color;
    ctx.font = `700 15px ${UI_FONT}`;
    ctx.fillText(`${'★'.repeat(rar.star)} ${rar.label} · ${fight.fish.kg.toFixed(2)} kg`, x + 252, y - 16);
    ctx.fillStyle = 'rgba(253,246,227,0.85)';
    ctx.font = `600 15px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${fight.distance.toFixed(1)} m out`, x + w, y - 16);
    ctx.textAlign = 'left';

    // Tension meter with its safe green band.
    const ty = y + 2, th = 24;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(x, ty, w, th, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(63,174,124,0.85)';
    ctx.fillRect(x + w * ReelFight.SAFE_LO, ty + 3,
      w * (ReelFight.SAFE_HI - ReelFight.SAFE_LO), th - 6);
    ctx.fillStyle = 'rgba(214,69,65,0.85)';
    ctx.fillRect(x + w * 0.86, ty + 3, w * 0.14, th - 6);
    const t01 = fight.tension01;
    const needleX = x + w * t01;
    ctx.fillStyle = t01 > 0.86 ? '#ff5a52' : '#fdf6e3';
    ctx.beginPath();
    ctx.moveTo(needleX - 8, ty - 7);
    ctx.lineTo(needleX + 8, ty - 7);
    ctx.lineTo(needleX, ty + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(needleX - 2, ty, 4, th);
    ctx.fillStyle = 'rgba(253,246,227,0.8)';
    ctx.font = `600 12.5px ${UI_FONT}`;
    ctx.fillText('LINE TENSION', x, ty + th + 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = fight.surging ? '#ffb27d' : 'rgba(253,246,227,0.8)';
    ctx.fillText(fight.surging ? 'IT SURGES!' : fight.jumping > 0 ? 'IT LEAPS!' : 'steady…', x + w, ty + th + 16);
    ctx.textAlign = 'left';

    // Fish stamina.
    const sy = ty + th + 26;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(x, sy, w, 14, 7);
    ctx.fill();
    const sGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    sGrad.addColorStop(0, '#5fb8e6');
    sGrad.addColorStop(1, '#3fae7c');
    ctx.fillStyle = sGrad;
    if (fight.stamina01 > 0.01) {
      ctx.beginPath();
      ctx.roundRect(x, sy, Math.max(14, w * fight.stamina01), 14, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(253,246,227,0.8)';
    ctx.font = `600 12.5px ${UI_FONT}`;
    ctx.fillText('FISH STAMINA', x, sy + 30);
    ctx.textAlign = 'right';
    ctx.fillText(fight.messageT > 0 ? fight.message : '', x + w, sy + 30);
    ctx.textAlign = 'left';
  }

  drawBiteMark(game) {
    const ctx = this.ctx;
    const b = game.bobber;
    const pulse = 1 + Math.sin(game.animT * 16) * 0.14;
    ctx.save();
    ctx.translate(b.x, b.y - 74);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fdf6e3';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.fillStyle = '#fdf6e3';
    ctx.font = `800 38px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 2);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  drawToast(game) {
    const ctx = this.ctx;
    const alpha = clamp(game.toast.t / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `600 18px ${UI_FONT}`;
    const w = ctx.measureText(game.toast.text).width + 52;
    const x = (W - w) / 2, y = 92;
    ctx.fillStyle = 'rgba(7,34,43,0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 44, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.toast.text, W / 2, y + 23);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  // ------------------------------------------------------------------
  drawTitle(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,26,34,0.38)';
    ctx.fillRect(0, 0, W, H);
    const x = 290, y = 108, w = 700, h = 560;
    this.panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = `700 58px ${TITLE_FONT}`;
    ctx.fillText('Dawnwater Ledger', W / 2, y + 82);
    ctx.fillStyle = 'rgba(253,246,227,0.9)';
    ctx.font = `italic 500 20px ${TITLE_FONT}`;
    ctx.fillText('One lake. One day. Every fish counted.', W / 2, y + 118);

    ctx.font = `500 17.5px ${UI_FONT}`;
    ctx.fillStyle = CREAM;
    const lines = [
      'Fish from first light (06:00) to dusk (18:00) across three spots.',
      'Hold to charge your cast, strike when the bobber plunges, then',
      'work the reel: hold to gain line, release when the fish surges',
      'or leaps, and keep the tension needle in the green.',
      '',
      `Fill the catch log to ${game.quota} coins of fish before dark.`,
      'Sell your catch at the tackle shop for better bait, rods and line —',
      'and keep an eye out for the Dawnfather Koi.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 168 + i * 27));

    // The three spots, as a menu of the day.
    SPOTS.forEach((spot, i) => {
      const sx = x + 44 + i * 212;
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(sx, y + 396, 196, 78, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,182,76,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.font = `700 16.5px ${UI_FONT}`;
      ctx.fillText(spot.name, sx + 98, y + 424);
      ctx.fillStyle = 'rgba(253,246,227,0.8)';
      ctx.font = `500 13.5px ${UI_FONT}`;
      ctx.fillText(spot.depth, sx + 98, y + 446);
    });

    this.button(game, 'start', W / 2 - 150, y + 492, 300, 54, 'Start the day  →',
      { primary: true, bold: true, fontSize: 21 });
    ctx.textAlign = 'left';
  }

  drawCatchCard(game) {
    const ctx = this.ctx;
    const entry = game.lastCatch;
    const sp = speciesById(entry.speciesId);
    const rar = RARITIES[entry.rarity];
    const x = 742, y = 120, w = 470, h = 452;
    this.panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(253,246,227,0.75)';
    ctx.font = `700 15px ${UI_FONT}`;
    ctx.fillText('— CAUGHT & COUNTED IN THE LOG —', x + w / 2, y + 40);

    // The fish itself, gently wagging, over a ripple.
    ctx.strokeStyle = 'rgba(180,230,235,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + 196, 120 + i * 34, 15 + i * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const len = 210 + entry.sizeT * 150;
    this.drawFish(sp, x + w / 2, y + 148, len, -0.06,
      Math.sin(game.animT * 6) * 0.6, false);

    ctx.fillStyle = CREAM;
    ctx.font = `700 34px ${TITLE_FONT}`;
    ctx.fillText(sp.name, x + w / 2, y + 258);
    ctx.fillStyle = rar.color;
    ctx.font = `700 17px ${UI_FONT}`;
    ctx.fillText(`${'★'.repeat(rar.star)}${'☆'.repeat(5 - rar.star)}  ${rar.label}`, x + w / 2, y + 286);
    ctx.fillStyle = CREAM;
    ctx.font = `600 19px ${UI_FONT}`;
    ctx.fillText(`${entry.kg.toFixed(2)} kg   ·   ${entry.cm} cm`, x + w / 2, y + 318);
    ctx.font = `italic 500 15.5px ${TITLE_FONT}`;
    ctx.fillStyle = 'rgba(253,246,227,0.8)';
    ctx.fillText(sp.note, x + w / 2, y + 346);

    this.coinIcon(x + w / 2 - 62, y + 382, 13);
    ctx.fillStyle = GOLD;
    ctx.font = `700 25px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`worth ${entry.value} coins`, x + w / 2 - 40, y + 391);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(253,246,227,0.75)';
    ctx.font = `500 14.5px ${UI_FONT}`;
    ctx.fillText(`Log total: ${logValue(game)} / ${game.quota} coins · ${game.log.length} fish today`,
      x + w / 2, y + 418);
    this.button(game, 'keep', x + 40, y + h + 14, 186, 48, 'Keep fishing',
      { primary: true, bold: true, fontSize: 17 });
    this.button(game, 'log', x + 244, y + h + 14, 186, 48, 'Open the log',
      { fontSize: 17 });
    ctx.textAlign = 'left';
  }

  drawLogPanel(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,26,34,0.42)';
    ctx.fillRect(0, 0, W, H);
    const x = 110, y = 92, w = 1060, h = 596;
    this.panel(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = GOLD;
    ctx.font = `700 34px ${TITLE_FONT}`;
    ctx.fillText('Catch Log', x + 38, y + 54);
    ctx.fillStyle = 'rgba(253,246,227,0.85)';
    ctx.font = `500 16px ${UI_FONT}`;
    ctx.fillText('What the day is worth, fish by fish.', x + 38, y + 80);

    // Headline numbers, top right.
    const worth = logValue(game);
    const best = game.log.reduce((a, e) => (!a || e.value > a.value ? e : a), null);
    ctx.textAlign = 'right';
    ctx.fillStyle = CREAM;
    ctx.font = `700 26px ${UI_FONT}`;
    ctx.fillText(`${worth} coins of fish`, x + w - 38, y + 52);
    ctx.fillStyle = worth >= game.quota ? '#7fd08c' : 'rgba(253,246,227,0.8)';
    ctx.font = `600 15.5px ${UI_FONT}`;
    ctx.fillText(worth >= game.quota
      ? `Quota of ${game.quota} met — the day is yours`
      : `${game.quota - worth} coins short of the ${game.quota} quota`,
      x + w - 38, y + 78);
    ctx.textAlign = 'left';

    // Left: the entries themselves, newest first.
    const listX = x + 38, listY = y + 104, listW = 560;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(listX, listY, listW, 392, 12);
    ctx.fill();
    if (game.log.length === 0) {
      ctx.fillStyle = 'rgba(253,246,227,0.7)';
      ctx.font = `italic 500 17px ${TITLE_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('No fish yet. The lake is patient; be patient back.',
        listX + listW / 2, listY + 200);
      ctx.textAlign = 'left';
    }
    const rows = [...game.log].reverse().slice(0, 9);
    rows.forEach((entry, i) => {
      const ry = listY + 16 + i * 41;
      const sp = speciesById(entry.speciesId);
      const rar = RARITIES[entry.rarity];
      this.drawFish(sp, listX + 58, ry + 14, 74, 0, 0.25, false);
      ctx.fillStyle = CREAM;
      ctx.font = `600 16.5px ${UI_FONT}`;
      ctx.fillText(entry.name, listX + 112, ry + 12);
      ctx.fillStyle = rar.color;
      ctx.font = `700 13px ${UI_FONT}`;
      ctx.fillText(`${'★'.repeat(rar.star)} ${rar.label}`, listX + 112, ry + 30);
      ctx.fillStyle = 'rgba(253,246,227,0.85)';
      ctx.font = `500 15px ${UI_FONT}`;
      ctx.fillText(`${entry.kg.toFixed(2)} kg · ${entry.cm} cm`, listX + 330, ry + 20);
      ctx.textAlign = 'right';
      if (entry.sold) {
        ctx.fillStyle = 'rgba(253,246,227,0.55)';
        ctx.font = `600 14.5px ${UI_FONT}`;
        ctx.fillText(`sold · ${entry.value}c`, listX + listW - 18, ry + 20);
      } else {
        ctx.fillStyle = GOLD;
        ctx.font = `700 16.5px ${UI_FONT}`;
        ctx.fillText(`${entry.value} coins`, listX + listW - 18, ry + 20);
      }
      ctx.textAlign = 'left';
      if (i < rows.length - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(listX + 16, ry + 38);
        ctx.lineTo(listX + listW - 16, ry + 38);
        ctx.stroke();
      }
    });
    if (game.log.length > 9) {
      ctx.fillStyle = 'rgba(253,246,227,0.65)';
      ctx.font = `500 13.5px ${UI_FONT}`;
      ctx.fillText(`…and ${game.log.length - 9} earlier fish, all counted.`,
        listX + 16, listY + 392 - 12);
    }

    // Right: the collection — every species, caught or still a rumour.
    const colX = x + 634, colY = y + 104, colW = 388;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(colX, colY, colW, 392, 12);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.font = `700 16px ${UI_FONT}`;
    const caughtIds = new Set(game.log.map((e) => e.speciesId));
    ctx.fillText(`LAKE COLLECTION — ${caughtIds.size} / ${SPECIES.length} SPECIES`,
      colX + 18, colY + 30);
    SPECIES.forEach((sp, i) => {
      const cx = colX + 18 + (i % 2) * 188;
      const cy = colY + 48 + Math.floor(i / 2) * 56;
      const caught = caughtIds.has(sp.id);
      ctx.save();
      if (!caught) ctx.globalAlpha = 0.55;
      this.drawFish(sp, cx + 44, cy + 16, 76, 0, 0.2, !caught);
      ctx.restore();
      ctx.fillStyle = caught ? CREAM : 'rgba(253,246,227,0.5)';
      ctx.font = `600 13.5px ${UI_FONT}`;
      ctx.fillText(caught ? sp.name : '· · · unknown · · ·', cx + 2, cy + 44);
      ctx.fillStyle = RARITIES[sp.rarity].color;
      ctx.font = `700 11.5px ${UI_FONT}`;
      ctx.fillText('★'.repeat(RARITIES[sp.rarity].star), cx + 130, cy + 44);
    });

    // Footer: best fish + actions.
    ctx.fillStyle = 'rgba(253,246,227,0.88)';
    ctx.font = `500 15.5px ${UI_FONT}`;
    ctx.fillText(best
      ? `Best of the day: ${best.name}, ${best.kg.toFixed(2)} kg, worth ${best.value} coins.`
      : 'The best fish of the day is still out there.',
      x + 38, y + h - 76);
    const unsold = unsoldValue(game);
    this.button(game, 'sellall', x + 38, y + h - 62, 300, 46,
      unsold > 0 ? `Sell all unsold fish (+${unsold}c)` : 'Nothing left to sell',
      { enabled: unsold > 0, fontSize: 16 });
    this.button(game, 'shop', x + 354, y + h - 62, 220, 46, 'Tackle Shop', { fontSize: 16 });
    this.button(game, 'close', x + w - 258, y + h - 62, 220, 46, 'Back to the water',
      { primary: true, bold: true, fontSize: 16 });
  }

  drawShopPanel(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,26,34,0.42)';
    ctx.fillRect(0, 0, W, H);
    const x = 150, y = 84, w = 980, h = 612;
    this.panel(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = GOLD;
    ctx.font = `700 34px ${TITLE_FONT}`;
    ctx.fillText('Tackle Shop', x + 38, y + 54);
    ctx.fillStyle = 'rgba(253,246,227,0.85)';
    ctx.font = `500 16px ${UI_FONT}`;
    ctx.fillText('Old Marla’s stall. She buys fish and sells second chances.', x + 38, y + 80);

    this.coinIcon(x + w - 210, y + 44, 13);
    ctx.fillStyle = CREAM;
    ctx.font = `700 27px ${UI_FONT}`;
    ctx.fillText(`${game.coins} coins`, x + w - 188, y + 54);
    const unsold = unsoldValue(game);
    ctx.fillStyle = 'rgba(253,246,227,0.8)';
    ctx.font = `500 14.5px ${UI_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Unsold fish in the log: ${unsold} coins`, x + w - 38, y + 80);
    ctx.textAlign = 'left';

    // Sell card across the top.
    const sellY = y + 100;
    ctx.fillStyle = 'rgba(232,182,76,0.13)';
    ctx.beginPath();
    ctx.roundRect(x + 38, sellY, w - 76, 62, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.font = `600 17px ${UI_FONT}`;
    ctx.fillText(unsold > 0
      ? `Sell the whole log (${game.log.filter((e) => !e.sold).length} fish) to Marla`
      : 'The log is sold out — go catch tomorrow’s stock',
      x + 62, sellY + 27);
    ctx.fillStyle = 'rgba(253,246,227,0.75)';
    ctx.font = `500 14px ${UI_FONT}`;
    ctx.fillText('Sold fish still count toward the day quota.', x + 62, sellY + 49);
    this.button(game, 'sellall', x + w - 308, sellY + 10, 232, 42,
      unsold > 0 ? `Sell all · +${unsold}c` : 'Nothing to sell',
      { primary: unsold > 0, bold: true, enabled: unsold > 0, fontSize: 16 });

    // Item cards, two columns.
    CATALOG.forEach((item, i) => {
      const cx = x + 38 + (i % 2) * 462;
      const cy = y + 178 + Math.floor(i / 2) * 89;
      const status = itemStatus(game, item);
      ctx.fillStyle = status === 'owned' ? 'rgba(63,174,124,0.14)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.roundRect(cx, cy, 442, 79, 12);
      ctx.fill();
      ctx.strokeStyle = status === 'owned' ? 'rgba(127,208,140,0.55)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = CREAM;
      ctx.font = `700 18px ${UI_FONT}`;
      ctx.fillText(item.name, cx + 20, cy + 29);
      ctx.fillStyle = 'rgba(253,246,227,0.78)';
      ctx.font = `500 13.5px ${UI_FONT}`;
      ctx.fillText(item.desc, cx + 20, cy + 53, 230);
      const label = status === 'owned' ? 'Fitted ✓'
        : status === 'locked' ? 'Buy the tier below first'
        : status === 'cant' ? `${item.price}c — not enough`
        : `Buy · ${item.price}c`;
      this.button(game, `buy:${item.id}`, cx + 442 - 196, cy + 17, 176, 44, label,
        { primary: status === 'buy', bold: status === 'buy',
          enabled: status === 'buy', fontSize: 15 });
    });

    // Footer: current kit + close.
    const gear = gearOf(game);
    ctx.fillStyle = 'rgba(253,246,227,0.88)';
    ctx.font = `500 15.5px ${UI_FONT}`;
    ctx.fillText(`Your kit: ${gear.rod.name} · ${gear.line.name} · ${gear.bait.name} · ${game.bait} bait in the tin`,
      x + 38, y + h - 76);
    this.button(game, 'log', x + 38, y + h - 62, 220, 46, 'Catch Log', { fontSize: 16 });
    this.button(game, 'close', x + w - 258, y + h - 62, 220, 46, 'Back to the water',
      { primary: true, bold: true, fontSize: 16 });
  }

  drawEndPanel(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,26,34,0.45)';
    ctx.fillRect(0, 0, W, H);
    const x = 290, y = 96, w = 700, h = 588;
    this.panel(x, y, w, h);
    const worth = logValue(game);
    const won = worth >= game.quota;
    const best = game.log.reduce((a, e) => (!a || e.value > a.value ? e : a), null);
    const caughtIds = new Set(game.log.map((e) => e.speciesId));

    ctx.textAlign = 'center';
    ctx.fillStyle = won ? GOLD : '#a9c6d4';
    ctx.font = `700 44px ${TITLE_FONT}`;
    ctx.fillText(won ? 'Quota met — what a day!' : 'Dusk. The ledger closes.', W / 2, y + 70);
    ctx.fillStyle = 'rgba(253,246,227,0.9)';
    ctx.font = `italic 500 18px ${TITLE_FONT}`;
    ctx.fillText(won
      ? 'Marla counts the coins twice, just to be sure. The lake approves.'
      : 'Short of quota, but the lake keeps your seat warm for tomorrow.',
      W / 2, y + 104);

    if (best) {
      const sp = speciesById(best.speciesId);
      ctx.strokeStyle = 'rgba(180,230,235,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(W / 2, y + 238, 170, 20, 0, 0, Math.PI * 2);
      ctx.stroke();
      this.drawFish(sp, W / 2, y + 196, 250 + best.sizeT * 130, -0.05,
        Math.sin(game.animT * 5) * 0.55, false);
      ctx.fillStyle = CREAM;
      ctx.font = `600 18px ${UI_FONT}`;
      ctx.fillText(`Best fish: ${best.name} — ${best.kg.toFixed(2)} kg, ${best.cm} cm, ${best.value} coins`,
        W / 2, y + 282);
    }

    // The day, in numbers.
    const stats = [
      ['Fish caught', `${game.log.length}`],
      ['Species found', `${caughtIds.size} / ${SPECIES.length}`],
      ['Log value', `${worth} coins`],
      ['Day quota', `${game.quota} coins ${won ? '✓' : '✗'}`],
      ['Coins in pocket', `${game.coins}`],
      ['Bait left', `${game.bait}`],
    ];
    stats.forEach(([label, value], i) => {
      const sx = x + 70 + (i % 3) * 196;
      const sy = y + 322 + Math.floor(i / 3) * 86;
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(sx, sy, 180, 72, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(253,246,227,0.7)';
      ctx.font = `600 13px ${UI_FONT}`;
      ctx.fillText(label.toUpperCase(), sx + 90, sy + 26);
      ctx.fillStyle = CREAM;
      ctx.font = `700 22px ${UI_FONT}`;
      ctx.fillText(value, sx + 90, sy + 54);
    });

    this.button(game, 'again', W / 2 - 160, y + h - 78, 320, 54, 'Fish another day  →',
      { primary: true, bold: true, fontSize: 20 });
    ctx.textAlign = 'left';
  }
}
