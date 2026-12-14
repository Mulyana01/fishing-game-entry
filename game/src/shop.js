// shop.js — the dockside tackle stall: bait, rods and line. Upgrades
// change real numbers in the fight (reel power, tension headroom) and
// in the odds table (rare-fish boost), so a good morning funds a
// better afternoon.

export const BAITS = [
  { tier: 0, name: 'Garden Worms',  desc: 'Honest worms. Every fish knows them.' },
  { tier: 1, name: 'Glowworm Bait', desc: 'Glows in deep water; rarer fish notice.' },
  { tier: 2, name: 'Starfall Lure', desc: 'It hums. Marla won’t say why.' },
];

export const RODS = [
  { tier: 0, name: 'Willow Rod',   reelPower: 1.0,  desc: 'Bends like it means it.' },
  { tier: 1, name: 'Cedar Rod',    reelPower: 1.35, desc: 'Stiffer spine, faster retrieve.' },
  { tier: 2, name: 'Dawnwood Rod', reelPower: 1.75, desc: 'Carved from one storm-felled tree.' },
];

export const LINES = [
  { tier: 0, name: 'Hemp Line',      tensionCap: 100, desc: 'Trustworthy until it isn’t.' },
  { tier: 1, name: 'Braided Line',   tensionCap: 125, desc: 'Forgives a hard surge.' },
  { tier: 2, name: 'Silksteel Line', tensionCap: 155, desc: 'You could tow the dock with it.' },
];

// One flat catalogue the shop panel renders; `kind` says which gear
// slot it fills, `tier` which rung. Bait packs are consumables.
export const CATALOG = [
  { id: 'baitpack', kind: 'baitpack', name: 'Bait ×6', price: 30,
    desc: 'Six more casts in the tin.' },
  { id: 'bait1', kind: 'bait', tier: 1, name: 'Glowworm Bait', price: 120,
    desc: BAITS[1].desc },
  { id: 'bait2', kind: 'bait', tier: 2, name: 'Starfall Lure', price: 340,
    desc: BAITS[2].desc },
  { id: 'rod1', kind: 'rod', tier: 1, name: 'Cedar Rod', price: 180,
    desc: RODS[1].desc },
  { id: 'rod2', kind: 'rod', tier: 2, name: 'Dawnwood Rod', price: 460,
    desc: RODS[2].desc },
  { id: 'line1', kind: 'line', tier: 1, name: 'Braided Line', price: 150,
    desc: LINES[1].desc },
  { id: 'line2', kind: 'line', tier: 2, name: 'Silksteel Line', price: 400,
    desc: LINES[2].desc },
];

// state: { coins, bait, baitTier, rodTier, lineTier, log: [...] }
export function gearOf(state) {
  return {
    bait: BAITS[state.baitTier],
    rod: RODS[state.rodTier],
    line: LINES[state.lineTier],
  };
}

export function itemStatus(state, item) {
  if (item.kind === 'baitpack') {
    return state.coins >= item.price ? 'buy' : 'cant';
  }
  const ownedTier = item.kind === 'bait' ? state.baitTier
    : item.kind === 'rod' ? state.rodTier : state.lineTier;
  if (ownedTier >= item.tier) return 'owned';
  if (ownedTier < item.tier - 1) return 'locked'; // buy the rung below first
  return state.coins >= item.price ? 'buy' : 'cant';
}

// Returns a message for the toast line, or null if the sale was refused.
export function buyItem(state, item) {
  if (itemStatus(state, item) !== 'buy') return null;
  state.coins -= item.price;
  if (item.kind === 'baitpack') {
    state.bait += 6;
    return 'Bait tin topped up: +6 casts.';
  }
  if (item.kind === 'bait') state.baitTier = item.tier;
  if (item.kind === 'rod') state.rodTier = item.tier;
  if (item.kind === 'line') state.lineTier = item.tier;
  return `${item.name} fitted and ready.`;
}

// The ledger side of the stall: everything unsold in the log sells at
// its counted value. Returns the coins gained.
export function sellAll(state) {
  let gained = 0;
  for (const entry of state.log) {
    if (!entry.sold) {
      entry.sold = true;
      gained += entry.value;
    }
  }
  state.coins += gained;
  return gained;
}

export function unsoldValue(state) {
  let total = 0;
  for (const entry of state.log) if (!entry.sold) total += entry.value;
  return total;
}

export function logValue(state) {
  let total = 0;
  for (const entry of state.log) total += entry.value;
  return total;
}
