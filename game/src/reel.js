// reel.js — the fight. Hold to reel: the fish comes closer but line
// tension climbs, fastest while the fish surges. Release to bleed
// tension off, but a surging fish takes line back. Tension pinned at
// the line's cap snaps it. The fish tires over time, sooner when you
// keep the tension in the safe green band.

import { clamp } from './random.js';
import { speciesById } from './fish.js';

export class ReelFight {
  // catchInfo: the rolled fish (speciesId, kg, sizeT...).
  // gear: { rod, line } from shop.gearOf. startDistance: metres of line out.
  constructor(rng, catchInfo, gear, startDistance) {
    this.rng = rng;
    this.fish = catchInfo;
    this.species = speciesById(catchInfo.speciesId);
    this.gear = gear;
    this.distance = startDistance;
    this.startDistance = startDistance;
    this.tension = 18;                       // 0..line.tensionCap
    this.staminaMax = this.species.stamina * (0.7 + catchInfo.sizeT * 0.7);
    this.stamina = this.staminaMax;
    this.surge = 0;                          // seconds of surge remaining
    this.surgeCooldown = rng.range(1.2, 2.6);
    this.jumping = 0;                        // seconds of leap remaining
    this.jumpCooldown = rng.range(2.5, 5);
    this.overTension = 0;                    // grace timer at the cap
    this.result = null;                      // 'caught' | 'snapped' | 'escaped'
    this.message = 'Hold to reel — keep the needle in the green!';
    this.messageT = 3;
    this.elapsed = 0;
  }

  get stamina01() { return clamp(this.stamina / this.staminaMax, 0, 1); }
  get tension01() { return clamp(this.tension / this.gear.line.tensionCap, 0, 1); }
  get progress01() { return clamp(1 - this.distance / this.startDistance, 0, 1); }
  get surging() { return this.surge > 0; }

  // Safe band on the tension meter, as a fraction of the cap.
  static SAFE_LO = 0.22;
  static SAFE_HI = 0.68;

  update(dt, holding) {
    if (this.result) return this.result;
    this.elapsed += dt;
    if (this.messageT > 0) this.messageT -= dt;

    const tired = 1 - this.stamina01;        // 0 fresh → 1 spent
    const pull = this.species.pull * (0.55 + this.fish.sizeT * 0.8) * (1 - tired * 0.55);

    // --- fish behaviour: surges and leaps -------------------------------
    this.surgeCooldown -= dt;
    if (this.surge > 0) {
      this.surge -= dt;
    } else if (this.surgeCooldown <= 0 && this.stamina01 > 0.12) {
      this.surge = this.rng.range(0.7, 1.5) * (0.6 + pull * 0.4);
      this.surgeCooldown = this.rng.range(1.6, 3.4) * (1 + tired);
      this.say('It surges — ease off the reel!');
    }
    this.jumpCooldown -= dt;
    if (this.jumping > 0) {
      this.jumping -= dt;
    } else if (this.jumpCooldown <= 0 && this.rng.chance(this.species.jump * dt * 8)) {
      this.jumping = 0.85;
      this.jumpCooldown = this.rng.range(3, 6);
      this.tension += 14 * pull;             // a leap jerks the line
      this.say('It leaps! Slacken, slacken!');
    }

    // --- tension ---------------------------------------------------------
    const cap = this.gear.line.tensionCap;
    if (holding) {
      const gain = (20 + pull * 30) * (this.surging ? 2.3 : 1);
      this.tension += gain * dt;
    } else {
      this.tension -= 46 * dt;
    }
    if (this.surging && !holding) this.tension += pull * 7 * dt;
    this.tension = clamp(this.tension, 0, cap);

    if (this.tension >= cap - 0.01) {
      this.overTension += dt;
      this.say('The line is singing — it will snap!');
      if (this.overTension > 0.45) {
        this.result = 'snapped';
        return this.result;
      }
    } else {
      this.overTension = Math.max(0, this.overTension - dt * 2);
    }

    // --- distance ---------------------------------------------------------
    if (holding) {
      const reelRate = 3.4 * this.gear.rod.reelPower * (1 - pull * 0.22);
      this.distance -= Math.max(0.6, reelRate) * dt;
    }
    if (this.surging) {
      this.distance += pull * (holding ? 1.1 : 3.2) * dt;
    } else if (!holding && this.stamina01 > 0.3) {
      this.distance += pull * 0.55 * dt;     // it drifts back out
    }
    this.distance = clamp(this.distance, 0, this.startDistance * 1.35);

    // --- stamina ----------------------------------------------------------
    const inSafe = this.tension01 >= ReelFight.SAFE_LO && this.tension01 <= ReelFight.SAFE_HI;
    if (holding && inSafe) {
      this.stamina -= dt * 1.5;              // good pressure tires it fast
    } else if (this.surging) {
      this.stamina -= dt * 0.85;             // surging costs the fish too
    } else {
      this.stamina -= dt * 0.3;
    }
    this.stamina = Math.max(0, this.stamina);
    if (this.stamina01 < 0.25 && this.stamina01 > 0) this.say('It’s tiring — bring it home!');

    // --- endings ------------------------------------------------------------
    if (this.distance <= 0.4) {
      this.result = 'caught';
    } else if (this.elapsed > 75) {
      this.result = 'escaped';               // it simply outlasted you
    }
    return this.result;
  }

  say(text) {
    if (this.messageT <= 0 || this.message !== text) {
      this.message = text;
      this.messageT = 2.2;
    }
  }
}
