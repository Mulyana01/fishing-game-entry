// fish.js — the twelve original species of Dawnwater Lake, their rarity,
// size ranges, market value and how hard they fight on the line.

export const RARITIES = {
  common:    { label: 'Common',    color: '#b8c9c4', star: 1 },
  uncommon:  { label: 'Uncommon',  color: '#7fd08c', star: 2 },
  rare:      { label: 'Rare',      color: '#5fb8e6', star: 3 },
  epic:      { label: 'Epic',      color: '#c792ea', star: 4 },
  legendary: { label: 'Legendary', color: '#f2c14e', star: 5 },
};

// pull: how hard it drags the tension up. stamina: seconds of fight in it.
// jump: chance per second to leap. value: coins per kilogram at market.
// spots: affinity weight per spot id (0 = never seen there).
export const SPECIES = [
  { id: 'minnow', name: 'Pebble Minnow', rarity: 'common',
    kg: [0.05, 0.3], cm: [6, 14], value: 50, pull: 0.25, stamina: 4, jump: 0.02,
    body: '#9fb8ad', belly: '#e6efe4', fin: '#7d9a8c', pattern: 'plain',
    spots: { shallows: 30, deep: 6, falls: 10 },
    note: 'Bold for its size. The lake’s punctuation.' },
  { id: 'darter', name: 'Reed Darter', rarity: 'common',
    kg: [0.1, 0.6], cm: [12, 26], value: 46, pull: 0.4, stamina: 6, jump: 0.08,
    body: '#6fae7e', belly: '#eef3d8', fin: '#4c8460', pattern: 'stripes',
    spots: { shallows: 26, deep: 4, falls: 8 },
    note: 'Lives between the reeds and argues with shadows.' },
  { id: 'perch', name: 'Sunstripe Perch', rarity: 'common',
    kg: [0.2, 1.1], cm: [16, 34], value: 40, pull: 0.55, stamina: 8, jump: 0.05,
    body: '#d9a94f', belly: '#f7e8bd', fin: '#b97e2e', pattern: 'stripes',
    spots: { shallows: 22, deep: 12, falls: 10 },
    note: 'Wears the sunrise down its flank.' },
  { id: 'catfish', name: 'Mudwhisker Catfish', rarity: 'common',
    kg: [0.8, 4.5], cm: [35, 78], value: 18, pull: 0.95, stamina: 16, jump: 0.01,
    body: '#5d6b73', belly: '#c3cdd2', fin: '#43525b', pattern: 'whiskers',
    spots: { shallows: 8, deep: 22, falls: 4 },
    note: 'Tastes the whole lake through its whiskers.' },
  { id: 'trout', name: 'Emberfin Trout', rarity: 'uncommon',
    kg: [0.4, 2.2], cm: [28, 55], value: 56, pull: 0.85, stamina: 13, jump: 0.16,
    body: '#7d9bb3', belly: '#f2e3cf', fin: '#e2703a', pattern: 'spots',
    spots: { shallows: 6, deep: 10, falls: 26 },
    note: 'Fins the colour of a banked campfire.' },
  { id: 'pike', name: 'Glasswing Pike', rarity: 'uncommon',
    kg: [0.9, 5.0], cm: [45, 92], value: 33, pull: 1.1, stamina: 15, jump: 0.1,
    body: '#4e7d6b', belly: '#dcead9', fin: '#9fc6ae', pattern: 'spots',
    spots: { shallows: 5, deep: 20, falls: 8 },
    note: 'All jaw and patience. Mostly jaw.' },
  { id: 'carp', name: 'Copperbelly Carp', rarity: 'uncommon',
    kg: [1.2, 6.5], cm: [40, 85], value: 21, pull: 1.0, stamina: 20, jump: 0.03,
    body: '#a9703f', belly: '#e8b878', fin: '#7d4f27', pattern: 'scales',
    spots: { shallows: 16, deep: 14, falls: 5 },
    note: 'Old, round, and entirely unbothered.' },
  { id: 'bream', name: 'Moonscale Bream', rarity: 'rare',
    kg: [0.6, 2.8], cm: [30, 52], value: 86, pull: 0.8, stamina: 12, jump: 0.07,
    body: '#b9c7d9', belly: '#f4f7fb', fin: '#8fa6c4', pattern: 'scales',
    spots: { shallows: 7, deep: 13, falls: 12 },
    note: 'Each scale holds a little borrowed moonlight.' },
  { id: 'sturgeon', name: 'Thornback Sturgeon', rarity: 'rare',
    kg: [3.0, 14.0], cm: [80, 150], value: 40, pull: 1.6, stamina: 30, jump: 0.04,
    body: '#66707e', belly: '#d5dbe2', fin: '#49525f', pattern: 'plates',
    spots: { shallows: 0, deep: 11, falls: 3 },
    note: 'A slow grey sentence written along the lake bed.' },
  { id: 'eel', name: 'Velvet Eel', rarity: 'rare',
    kg: [0.5, 2.4], cm: [55, 105], value: 92, pull: 1.05, stamina: 18, jump: 0.06,
    body: '#3f4a6b', belly: '#93a3c9', fin: '#2c3550', pattern: 'eel',
    spots: { shallows: 3, deep: 12, falls: 7 },
    note: 'Slips through the dark like a rumour.' },
  { id: 'salmon', name: 'Aurora Salmon', rarity: 'epic',
    kg: [1.5, 6.0], cm: [55, 95], value: 112, pull: 1.45, stamina: 24, jump: 0.22,
    body: '#5f8f7b', belly: '#f3d9c8', fin: '#d96f8e', pattern: 'aurora',
    spots: { shallows: 0, deep: 4, falls: 10 },
    note: 'Runs up the falls carrying colours from the sky.' },
  { id: 'koi', name: 'Dawnfather Koi', rarity: 'legendary',
    kg: [4.0, 11.0], cm: [70, 118], value: 165, pull: 1.8, stamina: 38, jump: 0.12,
    body: '#f0e6d2', belly: '#fffaf0', fin: '#e2703a', pattern: 'koi',
    spots: { shallows: 1.2, deep: 1.6, falls: 2.4 },
    note: 'One fish. Older than the dock. Everyone has a story.' },
];

export function speciesById(id) {
  return SPECIES.find((s) => s.id === id);
}

// Roll which fish takes the bait. cast01: 0 = dropped at your feet,
// 1 = full-power cast into the deep water. baitTier and weather shift
// the odds toward rarer fish; far casts favour heavy species.
export function rollCatch(rng, spotId, cast01, baitTier, weather) {
  const rareBoost = 1 + baitTier * 0.55 + (weather ? weather.rareBoost : 0);
  const pairs = [];
  for (const sp of SPECIES) {
    let w = sp.spots[spotId] || 0;
    if (w <= 0) continue;
    const stars = RARITIES[sp.rarity].star;
    if (stars >= 3) w *= rareBoost;
    if (stars >= 4) w *= rareBoost;
    // Heavy fish hold in deeper water: far casts help, short casts hurt.
    const heft = Math.min(1, sp.kg[1] / 8);
    w *= 0.45 + cast01 * (0.55 + heft * 1.15);
    pairs.push([sp, w]);
  }
  const species = rng.weighted(pairs);
  const sizeT = Math.pow(rng.bell(), 1.25);
  const kg = species.kg[0] + (species.kg[1] - species.kg[0]) * sizeT;
  const cm = species.cm[0] + (species.cm[1] - species.cm[0]) * sizeT;
  const value = Math.max(3, Math.round(kg * species.value * (0.85 + sizeT * 0.5)));
  return {
    speciesId: species.id,
    name: species.name,
    rarity: species.rarity,
    kg: Math.round(kg * 100) / 100,
    cm: Math.round(cm),
    value,
    sizeT,
    sold: false,
  };
}
