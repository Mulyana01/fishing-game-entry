// spots.js — the three fishing spots on Dawnwater Lake and the day's
// shifting weather. Each spot repaints the scene a little: water tint,
// backdrop feature, and which fish hold there (see fish.js affinities).

export const SPOTS = [
  {
    id: 'shallows',
    name: 'Willow Shallows',
    depth: 'Shallow · 1–3 m',
    blurb: 'Warm reed beds. Small fish, quick bites, the odd old carp.',
    biteSpeed: 1.25,          // bites come faster here
    waterTop: '#2a8a8f', waterDeep: '#0d4453',
    feature: 'willow',
  },
  {
    id: 'deep',
    name: 'Heron Deep',
    depth: 'Deep channel · 9–14 m',
    blurb: 'The old river channel. Slow bites, heavy fish, sturgeon country.',
    biteSpeed: 0.8,
    waterTop: '#1d6f86', waterDeep: '#072f47',
    feature: 'heron',
  },
  {
    id: 'falls',
    name: 'Mistfall Pool',
    depth: 'Falls pool · 4–7 m',
    blurb: 'Cold, bright water under the falls. Trout, salmon, and a legend.',
    biteSpeed: 1.0,
    waterTop: '#2b93a4', waterDeep: '#0a3d55',
    feature: 'falls',
  },
];

export function spotById(id) {
  return SPOTS.find((s) => s.id === id) || SPOTS[0];
}

// Weather turns over every couple of game-hours. It nudges bite speed
// and rare-fish odds, and the renderer draws it (rain streaks, mist...).
export const WEATHERS = [
  { id: 'dawn',  name: 'Clear Dawn',   icon: '☀', biteBoost: 1.0,  rareBoost: 0.0,
    note: 'Glass water. Fish can see you thinking.' },
  { id: 'breeze', name: 'Light Breeze', icon: '≋', biteBoost: 1.2,  rareBoost: 0.1,
    note: 'A ripple hides the line. Biting well.' },
  { id: 'rain',  name: 'Soft Rain',    icon: '☂', biteBoost: 1.35, rareBoost: 0.35,
    note: 'Rain rings everywhere — the big ones rise.' },
  { id: 'golden', name: 'Golden Calm', icon: '✦', biteBoost: 0.9,  rareBoost: 0.6,
    note: 'That strange gold light. Something old is awake.' },
];

export function weatherForHour(rng, hour) {
  // Dawn starts clear; after that the lake decides.
  if (hour < 8) return WEATHERS[0];
  return rng.pick(WEATHERS);
}
