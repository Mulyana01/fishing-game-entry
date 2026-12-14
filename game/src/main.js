// main.js — Dawnwater Ledger game state and rules. One day on the lake:
// cast, wait, strike, fight the fish, count it in the log, sell it,
// upgrade the tackle, and fill the day quota before dusk at 18:00.

import { Rng, clamp, lerp } from './random.js';
import { rollCatch, RARITIES } from './fish.js';
import { SPOTS, spotById, WEATHERS, weatherForHour } from './spots.js';
import { CATALOG, gearOf, buyItem, sellAll, unsoldValue, logValue } from './shop.js';
import { ReelFight } from './reel.js';
import { Renderer, WATER_Y } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { applyShot } from './shots.js';

const DAY_MINUTES = 720;               // 06:00 → 18:00
const CLOCK_RATE = DAY_MINUTES / 420;  // a full day lasts ~7 minutes
const QUOTA = 1000;

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas.getContext('2d'));
    this.sound = new Sound();
    this.mouse = { x: -100, y: -100 };
    this.buttons = [];
    this.animT = 0;
    this.shotFrozen = false;

    const params = new URLSearchParams(location.search);
    this.seed = Number(params.get('seed')) || 7;
    this.resetDay(this.seed);
    this.phase = 'title';
    // A pretty backdrop behind the title: line already out at dawn.
    this.clockMin = 26;
    this.bobber = { out: true, x: 884, y: WATER_Y + 40 };

    const shot = params.get('shot');
    if (shot) applyShot(this, shot);

    this.input = new Input(canvas, {
      press: () => this.press(),
      release: () => this.release(),
      button: (id) => this.button(id),
      move: (x, y) => { this.mouse.x = x; this.mouse.y = y; },
      key: (code) => this.key(code),
    }, () => this.buttons);

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  resetDay(seed) {
    this.rng = new Rng(seed);
    this.clockMin = 0;
    this.quota = QUOTA;
    this.coins = 60;
    this.bait = 14;
    this.baitTier = 0;
    this.rodTier = 0;
    this.lineTier = 0;
    this.spot = SPOTS[0];
    this.weather = WEATHERS[0];
    this.weatherHour = 6;
    this.log = [];
    this.phase = 'idle';
    this.castPower = 0;
    this.castDir = 1;
    this.castAnim = 0;
    this.cast01 = 0;
    this.bobber = { out: false, x: 0, y: 0 };
    this.pendingFish = null;
    this.biteIn = 0;
    this.biteWindow = 0;
    this.nibble = 0;
    this.nibbleIn = 0;
    this.fight = null;
    this.fishPos = null;
    this.lastCatch = null;
    this.toast = null;
    this.particles = [];
    this.ripples = [];
    this.holding = false;
    this.quotaAnnounced = false;
    this.reelClickT = 0;
    this.strainT = 0;
  }

  // -------------------------------------------------------------- input
  press() {
    this.sound.unlock();
    if (this.shotFrozen) return;
    switch (this.phase) {
      case 'title':
        this.startDay();
        break;
      case 'end':
        this.startDay();
        break;
      case 'catch':
        this.keepFishing();
        break;
      case 'idle':
        if (this.bait > 0) {
          this.phase = 'charging';
          this.castPower = 0;
          this.castDir = 1;
        } else {
          this.say('Out of bait — sell fish at the Tackle Shop.');
          this.sound.ui();
        }
        break;
      case 'bite':
        this.strike();
        break;
      default:
        break; // waiting / reel / panels: holding is read every frame
    }
  }

  release() {
    if (this.shotFrozen) return;
    if (this.phase === 'charging') this.cast();
  }

  button(id) {
    this.sound.unlock();
    if (this.shotFrozen) return;
    if (id === 'start' || id === 'again') { this.startDay(); return; }
    if (id.startsWith('spot:')) {
      const spot = spotById(id.slice(5));
      if (spot.id !== this.spot.id && this.phase === 'idle') {
        this.spot = spot;
        this.say(`${spot.name} — ${spot.blurb}`, 3.4);
        this.sound.ui();
      }
      return;
    }
    if (id === 'log' && ['idle', 'catch', 'shop'].includes(this.phase)) {
      this.phase = 'log';
      this.sound.ui();
      return;
    }
    if (id === 'shop' && ['idle', 'log'].includes(this.phase)) {
      this.phase = 'shop';
      this.sound.ui();
      return;
    }
    if (id === 'close' && ['log', 'shop'].includes(this.phase)) {
      this.phase = 'idle';
      this.fight = null;
      this.fishPos = null;
      this.sound.ui();
      this.checkDayEnd();
      return;
    }
    if (id === 'keep' && this.phase === 'catch') { this.keepFishing(); return; }
    if (id === 'sellall' && ['log', 'shop'].includes(this.phase)) {
      const gained = sellAll(this);
      if (gained > 0) {
        this.sound.coin();
        this.say(`Marla pays ${gained} coins for the log.`);
      }
      return;
    }
    if (id.startsWith('buy:') && this.phase === 'shop') {
      const item = CATALOG.find((i) => i.id === id.slice(4));
      const message = item && buyItem(this, item);
      if (message) {
        this.sound.buy();
        this.say(message);
      }
    }
  }

  key(code) {
    if (this.shotFrozen) return;
    this.sound.unlock();
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      this.button(`spot:${SPOTS[Number(code.slice(-1)) - 1].id}`);
    } else if (code === 'KeyL') {
      if (this.phase === 'log') this.button('close');
      else this.button('log');
    } else if (code === 'KeyB' || code === 'KeyS') {
      if (this.phase === 'shop') this.button('close');
      else this.button('shop');
    } else if (code === 'Escape') {
      this.button('close');
    } else if (code === 'Enter') {
      if (this.phase === 'title' || this.phase === 'end') this.startDay();
      else if (this.phase === 'catch') this.keepFishing();
    } else if (code === 'KeyE') {
      if (['idle', 'log', 'shop', 'catch'].includes(this.phase)) this.endDay();
    }
  }

  // -------------------------------------------------------------- flow
  startDay() {
    const seed = this.shotFrozen ? this.seed
      : (Date.now() % 100000) + Math.floor(Math.random() * 1000);
    this.resetDay(seed);
    this.phase = 'idle';
    this.say(`First light on Dawnwater Lake. Fill the log to ${QUOTA} coins by dusk!`, 4);
    this.sound.ui();
  }

  cast() {
    this.bait -= 1;
    this.cast01 = clamp(this.castPower, 0.04, 1);
    const tip = this.rodTipPos || { x: 638, y: 252 };
    this.castFrom = { x: tip.x, y: tip.y };
    this.castTo = {
      x: 596 + this.cast01 * 512,
      y: WATER_Y + 24 + this.cast01 * 60,
    };
    this.castAnim = 0;
    this.bobber = { out: true, x: tip.x, y: tip.y };
    this.phase = 'casting';
    this.sound.castWhoosh();
  }

  landCast() {
    this.bobber = { out: true, x: this.castTo.x, y: this.castTo.y };
    this.phase = 'waiting';
    this.pendingFish = rollCatch(this.rng, this.spot.id, this.cast01,
      this.baitTier, this.weather);
    const speed = this.spot.biteSpeed * this.weather.biteBoost;
    this.biteIn = this.rng.range(2.4, 7.5) / speed;
    this.nibbleIn = this.rng.range(0.8, 1.8);
    this.nibble = 0;
    this.splash(this.bobber.x, this.bobber.y, 14);
    this.ripple(this.bobber.x, this.bobber.y + 4, 30);
    this.sound.splash(false);
  }

  strike() {
    const startDistance = 6 + this.cast01 * 11;
    this.fight = new ReelFight(this.rng, this.pendingFish, gearOf(this), startDistance);
    this.pendingFish = null;
    this.phase = 'reel';
    this.fishPos = {
      x: this.bobber.x, y: this.bobber.y + 58, angle: Math.PI, jumping: false,
    };
    this.splash(this.bobber.x, this.bobber.y, 22);
    this.ripple(this.bobber.x, this.bobber.y + 4, 44);
    this.sound.hook();
    this.sound.splash(true);
  }

  resolveFight(result) {
    const fish = this.fight.fish;
    if (result === 'caught') {
      this.log.push(fish);
      this.lastCatch = fish;
      this.phase = 'catch';
      this.bobber.out = false;
      this.fishPos = { x: 548, y: WATER_Y + 96, angle: Math.PI - 0.18, jumping: false };
      this.sparkles(560, WATER_Y + 60, 26);
      this.splash(548, WATER_Y + 40, 20);
      this.sound.catchJingle(RARITIES[fish.rarity].star);
      if (!this.quotaAnnounced && logValue(this) >= this.quota) {
        this.quotaAnnounced = true;
        this.say('Quota met! Press E to end the day, or keep fishing for glory.', 4.5);
      }
    } else if (result === 'snapped') {
      this.phase = 'idle';
      this.bobber.out = false;
      this.fight = null;
      this.fishPos = null;
      this.say(`Snap! The ${fish.name} takes your line and the story with it.`, 3.6);
      this.sound.snap();
      this.checkDayEnd();
    } else {
      this.phase = 'idle';
      this.bobber.out = false;
      this.fight = null;
      this.fishPos = null;
      this.say(`The ${fish.name} outlasts you and slips away.`, 3.6);
      this.sound.escape();
      this.checkDayEnd();
    }
  }

  keepFishing() {
    this.phase = 'idle';
    this.fight = null;
    this.fishPos = null;
    this.lastCatch = null;
    this.sound.ui();
    this.checkDayEnd();
  }

  endDay() {
    this.phase = 'end';
    this.bobber.out = false;
    this.fight = null;
    this.fishPos = null;
    const won = logValue(this) >= this.quota;
    if (won) this.sound.catchJingle(5);
    else this.sound.escape();
  }

  checkDayEnd() {
    if (this.phase !== 'idle') return;
    if (this.clockMin >= DAY_MINUTES) { this.endDay(); return; }
    // No bait, nothing to sell, can't afford more: the day is done.
    if (this.bait === 0 && unsoldValue(this) === 0 && this.coins < 30) {
      this.say('No bait and no coins — Marla waves you home.', 3.5);
      this.endDay();
    }
  }

  say(text, dur = 2.8) {
    this.toast = { text, t: dur };
  }

  // -------------------------------------------------------------- fx
  splash(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(-2.7, -0.45);
      const sp = this.rng.range(50, 210);
      this.particles.push({
        x: x + this.rng.range(-8, 8), y,
        vx: Math.cos(a) * sp * 0.55, vy: Math.sin(a) * sp,
        r: this.rng.range(1.5, 3.8),
        life: this.rng.range(0.35, 0.8), maxLife: 0.8,
        color: 'rgba(235,250,252,0.95)',
      });
    }
  }

  sparkles(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + this.rng.range(-70, 70), y: y + this.rng.range(-46, 30),
        vx: this.rng.range(-16, 16), vy: this.rng.range(-52, -14),
        r: this.rng.range(1.6, 3.6),
        life: this.rng.range(0.6, 1.3), maxLife: 1.3,
        color: 'rgba(255,216,120,0.95)',
      });
    }
  }

  ripple(x, y, r) {
    this.ripples.push({ x, y, r: r * 0.35, alpha: 0.55, grow: r });
  }

  // -------------------------------------------------------------- loop
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.shotFrozen) dt = 0;
    this.update(dt);
    this.renderer.draw(this);
  }

  update(dt) {
    if (dt <= 0) return;
    this.animT += dt;
    this.holding = this.input ? this.input.holding : false;
    if (this.toast && this.toast.t > 0) this.toast.t -= dt;

    // Particles and ripples always settle.
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.ripples) {
      r.r += (r.grow || 30) * dt * 0.9;
      r.alpha -= dt * 0.5;
    }
    this.ripples = this.ripples.filter((r) => r.alpha > 0.02);

    // The day clock runs while you fish; panels pause it.
    const clockRuns = !['title', 'end', 'log', 'shop', 'catch'].includes(this.phase);
    if (clockRuns) {
      this.clockMin = Math.min(DAY_MINUTES, this.clockMin + dt * CLOCK_RATE);
      const hour = 6 + Math.floor(this.clockMin / 60);
      if (hour !== this.weatherHour && hour % 2 === 0) {
        this.weatherHour = hour;
        this.weather = weatherForHour(this.rng, hour);
        this.say(`Weather turns: ${this.weather.name}. ${this.weather.note}`, 3.6);
      }
      if (this.clockMin >= DAY_MINUTES && ['idle', 'waiting', 'charging'].includes(this.phase)) {
        this.endDay();
        return;
      }
    }

    switch (this.phase) {
      case 'charging': {
        this.castPower += this.castDir * dt * 0.8;
        if (this.castPower >= 1) { this.castPower = 1; this.castDir = -1; }
        if (this.castPower <= 0) { this.castPower = 0; this.castDir = 1; }
        break;
      }
      case 'casting': {
        this.castAnim += dt / 0.55;
        const t = clamp(this.castAnim, 0, 1);
        const from = this.castFrom, to = this.castTo;
        const cx = (from.x + to.x) / 2;
        const cy = Math.min(from.y, to.y) - 190;
        const inv = 1 - t;
        this.bobber.x = inv * inv * from.x + 2 * inv * t * cx + t * t * to.x;
        this.bobber.y = inv * inv * from.y + 2 * inv * t * cy + t * t * to.y;
        if (this.castAnim >= 1) this.landCast();
        break;
      }
      case 'waiting': {
        this.biteIn -= dt;
        this.nibbleIn -= dt;
        if (this.nibble > 0) this.nibble -= dt;
        if (this.nibbleIn <= 0 && this.biteIn > 0.7) {
          this.nibble = 0.55;
          this.nibbleIn = this.rng.range(0.9, 2.2);
          this.ripple(this.bobber.x, this.bobber.y + 4, 20);
          this.sound.nibble();
        }
        if (this.biteIn <= 0) {
          this.phase = 'bite';
          this.biteWindow = 0.95;
          this.splash(this.bobber.x, this.bobber.y, 16);
          this.ripple(this.bobber.x, this.bobber.y + 4, 40);
          this.sound.bite();
        }
        break;
      }
      case 'bite': {
        this.biteWindow -= dt;
        if (this.biteWindow <= 0) {
          this.phase = 'idle';
          this.bobber.out = false;
          this.pendingFish = null;
          this.say('Too slow — it stole the bait and left a ripple.', 3);
          this.sound.escape();
          this.checkDayEnd();
        }
        break;
      }
      case 'reel': {
        const result = this.fight.update(dt, this.holding);
        this.updateFishPos(dt);
        if (this.holding) {
          this.reelClickT -= dt;
          if (this.reelClickT <= 0) {
            this.reelClickT = 0.09;
            this.sound.reelClick();
          }
        }
        if (this.fight.tension01 > 0.82) {
          this.strainT -= dt;
          if (this.strainT <= 0) {
            this.strainT = 0.34;
            this.sound.strain();
          }
        }
        if (result) this.resolveFight(result);
        break;
      }
      default:
        break;
    }
  }

  updateFishPos(dt) {
    const fight = this.fight;
    const targetX = clamp(512 + fight.distance * 37, 512, 1146);
    const depthY = WATER_Y + 74 + fight.fish.sizeT * 96 +
      Math.sin(this.animT * 1.7) * 13;
    if (fight.jumping > 0) {
      const progress = 1 - fight.jumping / 0.85;
      this.fishPos = {
        x: lerp(this.fishPos.x, targetX, dt * 3),
        y: WATER_Y + 8 - Math.sin(progress * Math.PI) * 158,
        angle: Math.PI + lerp(0.68, -0.68, progress),
        jumping: true,
      };
      if (progress > 0.92 && !this.jumpSplashed) {
        this.jumpSplashed = true;
        this.splash(this.fishPos.x, WATER_Y + 8, 24);
        this.ripple(this.fishPos.x, WATER_Y + 10, 52);
        this.sound.splash(true);
      }
    } else {
      this.jumpSplashed = false;
      const wasJumping = this.fishPos.jumping;
      this.fishPos = {
        x: lerp(this.fishPos.x, targetX, dt * 2.6),
        y: lerp(this.fishPos.y, depthY, dt * (wasJumping ? 5 : 2.2)),
        angle: Math.PI + Math.sin(this.animT * 2.3) * 0.14 +
          (fight.surging ? -0.22 : 0.1),
        jumping: false,
      };
      if (this.rng.chance(dt * 2.2)) {
        this.ripple(this.fishPos.x, WATER_Y + 8, 26);
      }
    }
  }
}

const canvas = document.getElementById('game');
new Game(canvas);
