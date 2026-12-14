// shots.js — deterministic screenshot scenes for ?shot=cover|reel|log|shop
// (see shots.json). Each scene freezes the clock and animation time and
// deals the game a fixed hand — same seed, same picture, every run —
// so the four marketing screenshots always show the real game at its
// best: water, line, a fish on the end, a catch counted, and the log
// and shop showing what the day is worth.

import { Rng } from './random.js';
import { speciesById } from './fish.js';
import { spotById, WEATHERS } from './spots.js';
import { gearOf } from './shop.js';
import { ReelFight } from './reel.js';
import { WATER_Y } from './render.js';

// Build a log entry exactly the way rollCatch would have priced it.
function entry(speciesId, kg, sold = false) {
  const sp = speciesById(speciesId);
  const sizeT = Math.min(1, Math.max(0, (kg - sp.kg[0]) / (sp.kg[1] - sp.kg[0])));
  return {
    speciesId,
    name: sp.name,
    rarity: sp.rarity,
    kg,
    cm: Math.round(sp.cm[0] + (sp.cm[1] - sp.cm[0]) * sizeT),
    value: Math.max(3, Math.round(kg * sp.value * (0.85 + sizeT * 0.5))),
    sizeT,
    sold,
  };
}

function base(game, seed) {
  game.rng = new Rng(seed);
  game.quota = 1000;
  game.particles = [];
  game.ripples = [];
  game.fight = null;
  game.fishPos = null;
  game.lastCatch = null;
  game.pendingFish = null;
  game.toast = null;
  game.holding = false;
  game.nibble = 0;
  game.shotFrozen = true;
}

const SCENES = {
  // Dawn on the shallows: line out, bobber down, a shadow circling the
  // bait, three fish already counted in the log.
  cover(game) {
    base(game, game.seed);
    game.phase = 'waiting';
    game.clockMin = 72;                    // 07:12
    game.animT = 4.2;
    game.spot = spotById('shallows');
    game.weather = WEATHERS[0];            // Clear Dawn
    game.coins = 145;
    game.bait = 11;
    game.baitTier = 0; game.rodTier = 0; game.lineTier = 0;
    game.log = [
      entry('perch', 0.62),
      entry('darter', 0.34),
      entry('carp', 2.9),
    ];
    game.castPower = 0.62;
    game.bobber = { out: true, x: 884, y: WATER_Y + 40 };
    game.pendingFish = entry('trout', 1.35);
    game.ripples = [
      { x: 884, y: WATER_Y + 42, r: 26, alpha: 0.5 },
      { x: 884, y: WATER_Y + 42, r: 48, alpha: 0.3 },
      { x: 700, y: WATER_Y + 88, r: 34, alpha: 0.22 },
    ];
    game.toast = { text: 'Caught & counted: Copperbelly Carp · +62 coins', t: 2.4 };
  },

  // The fight at its peak: an Aurora Salmon leaping on a taut line,
  // tension needle in the green, stamina draining.
  reel(game) {
    base(game, game.seed);
    game.phase = 'reel';
    game.clockMin = 205;                   // 09:25
    game.animT = 7.3;
    game.spot = spotById('falls');
    game.weather = WEATHERS[1];            // Light Breeze
    game.coins = 230;
    game.bait = 8;
    game.baitTier = 1; game.rodTier = 1; game.lineTier = 1;
    game.log = [
      entry('trout', 0.9), entry('perch', 0.55), entry('trout', 1.6),
      entry('bream', 1.4), entry('pike', 2.2),
    ];
    game.castPower = 0.85;
    game.bobber = { out: true, x: 1024, y: WATER_Y + 66 };
    const fish = entry('salmon', 3.8);
    const fight = new ReelFight(game.rng, fish, gearOf(game), 16);
    fight.distance = 9.4;
    fight.tension = 57;                    // needle mid-green
    fight.stamina = fight.staminaMax * 0.54;
    fight.jumping = 0.46;                  // mid-leap
    fight.message = 'It leaps! Slacken, slacken!';
    fight.messageT = 2.2;
    game.fight = fight;
    game.fishPos = { x: 852, y: WATER_Y - 104, angle: Math.PI + 0.42, jumping: true };
    game.holding = true;
    // Splash crown where it burst out of the pool.
    const rng = new Rng(game.seed + 5);
    for (let i = 0; i < 46; i++) {
      const a = rng.range(-2.6, -0.5);
      const sp = rng.range(40, 210);
      const age = rng.range(0.08, 0.42); // pre-integrate the frozen splash
      game.particles.push({
        x: 852 + rng.range(-40, 26) + Math.cos(a) * sp * 0.5 * age,
        y: WATER_Y + 4 + Math.sin(a) * sp * age + 260 * age * age,
        vx: Math.cos(a) * sp * 0.5, vy: Math.sin(a) * sp,
        r: rng.range(1.6, 4.2), life: rng.range(0.3, 0.8), maxLife: 0.8,
        color: 'rgba(235,250,252,0.95)',
      });
    }
    game.ripples = [
      { x: 852, y: WATER_Y + 10, r: 58, alpha: 0.55 },
      { x: 852, y: WATER_Y + 10, r: 96, alpha: 0.32 },
      { x: 852, y: WATER_Y + 10, r: 140, alpha: 0.18 },
    ];
  },

  // Midday ledger: eight fish counted, the collection filling in,
  // quota nearly met.
  log(game) {
    base(game, game.seed);
    game.phase = 'log';
    game.clockMin = 402;                   // 12:42
    game.animT = 5.1;
    game.spot = spotById('deep');
    game.weather = WEATHERS[1];
    game.coins = 415;
    game.bait = 6;
    game.baitTier = 1; game.rodTier = 1; game.lineTier = 1;
    game.log = [
      entry('minnow', 0.18),
      entry('perch', 0.74),
      entry('darter', 0.41),
      entry('trout', 1.25),
      entry('pike', 2.6, true),
      entry('carp', 3.4),
      entry('bream', 1.7),
      entry('salmon', 4.4),
    ];
    game.bobber = { out: false, x: 0, y: 0 };
  },

  // The tackle stall with a pocketful of coins and a log worth selling.
  shop(game) {
    base(game, game.seed);
    game.phase = 'shop';
    game.clockMin = 318;                   // 11:18
    game.animT = 3.6;
    game.spot = spotById('shallows');
    game.weather = WEATHERS[3];            // Golden Calm
    game.coins = 520;
    game.bait = 4;
    game.baitTier = 1; game.rodTier = 1; game.lineTier = 0;
    game.log = [
      entry('perch', 0.66),
      entry('catfish', 2.4),
      entry('trout', 1.1),
      entry('carp', 2.2),
      entry('bream', 1.3),
      entry('eel', 1.15),
    ];
    game.bobber = { out: false, x: 0, y: 0 };
  },
};

export function applyShot(game, shot) {
  const scene = SCENES[shot];
  if (!scene) return false;
  scene(game);
  return true;
}
