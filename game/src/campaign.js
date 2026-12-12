// The 24-level campaign: four chapters of six, each chapter with its own
// palette, generator mix and mechanic ramp. Par times scale with the
// solution length the generator actually produced, so stars stay fair.

export const CHAPTERS = [
  {
    id: 'ember',
    name: 'Chapter I — Ember Halls',
    theme: 'ember',
    blurb: 'Learn the lantern. Light every brazier, mind the oil.',
    generators: ['backtracker', 'prim', 'backtracker', 'kruskal', 'prim', 'braided'],
  },
  {
    id: 'flood',
    name: 'Chapter II — Flooded Vaults',
    theme: 'flood',
    blurb: 'Keys, doors and drowned corridors. The water slows you in mud.',
    generators: ['kruskal', 'wilson', 'division', 'prim', 'wilson', 'braided'],
  },
  {
    id: 'thorn',
    name: 'Chapter III — Thorn Gardens',
    theme: 'thorn',
    blurb: 'Sentries patrol the briar. Portals fold the garden in on itself.',
    generators: ['wilson', 'aldous', 'braided', 'division', 'aldous', 'kruskal'],
  },
  {
    id: 'starless',
    name: 'Chapter IV — Starless Deep',
    theme: 'starless',
    blurb: 'No sky, thin oil, every trick at once. The ninth lantern waits.',
    generators: ['aldous', 'division', 'wilson', 'braided', 'kruskal', 'wilson'],
  },
];

const LEVEL_NAMES = [
  'First Wick', 'Ash Corridor', 'The Coal Stair', 'Soot and Stone', 'Brazier Row', 'Ember Gate',
  'Ankle Deep', 'The Sunken Vault', 'Key of the Tide', 'Drowned Archive', 'Sluice and Stone', 'Floodgate',
  'Briar Entry', 'The Thorn Court', 'Sentry Walk', 'Folded Garden', 'Rose of Thorns', 'Thorn Gate',
  'No Stars', 'The Deep Stair', 'Oil and Silence', 'The Ninth Door', 'Lanternfall', 'The Ninth Lantern',
];

const SIZES = [
  [11, 9], [13, 11], [15, 11], [17, 13], [19, 13], [21, 15],
  [19, 15], [21, 15], [23, 17], [25, 17], [27, 19], [29, 19],
  [25, 19], [27, 19], [29, 21], [31, 21], [33, 23], [35, 23],
  [31, 23], [33, 23], [35, 25], [37, 27], [39, 29], [41, 31],
];

export const CAMPAIGN = LEVEL_NAMES.map((name, i) => {
  const chapter = Math.floor(i / 6);
  const within = i % 6;
  const size = SIZES[i];
  return {
    index: i,
    id: 'level-' + (i + 1),
    name,
    chapter,
    within,
    theme: CHAPTERS[chapter].theme,
    generator: CHAPTERS[chapter].generators[within],
    width: size[0],
    height: size[1],
    seed: 'ninth-lantern-level-' + (i + 1),
    braziers: 1 + Math.floor(i / 4),
    gems: 3 + Math.floor(i / 2),
    keys: chapter === 0 ? (within >= 4 ? 1 : 0) : 1 + (within >= 3 ? 1 : 0),
    sentries: chapter < 2 ? 0 : chapter === 2 ? 1 + (within >= 3 ? 1 : 0) : 2 + (within >= 4 ? 1 : 0),
    portals: chapter >= 2 && within >= 2 ? 1 : 0,
    traps: chapter === 0 ? within : 3 + i,
    oilSeconds: 150 - chapter * 18 - within * 4,
    fogRadius: 5.2 - chapter * 0.35,
  };
});

export const MODES = [
  {
    id: 'campaign',
    name: 'Campaign',
    blurb: '24 levels, 4 chapters. Light the braziers, reach the gate.',
  },
  {
    id: 'endless',
    name: 'Endless',
    blurb: 'Seeded mazes forever. Pick size, algorithm and theme; share the seed.',
  },
  {
    id: 'timetrial',
    name: 'Time Trial',
    blurb: 'The clock counts down. Sand clocks add five seconds each.',
  },
  {
    id: 'fogrun',
    name: 'Fog Run',
    blurb: 'A guttering lantern: tiny light radius, score for explored ground.',
  },
  {
    id: 'treasure',
    name: 'Treasure Hunt',
    blurb: 'The gate stays sealed until every gem is in your satchel.',
  },
  {
    id: 'ghost',
    name: 'Ghost Race',
    blurb: 'Race the pale keeper on the minimap. It knows the way out.',
  },
];

export const DIFFICULTIES = [
  { id: 'stroll', name: 'Stroll', sizeScale: 0.8, fogBonus: 1.4, sentrySpeed: 0.55, oilScale: 1.6, scoreScale: 0.8 },
  { id: 'keeper', name: 'Keeper', sizeScale: 1.0, fogBonus: 0, sentrySpeed: 0.8, oilScale: 1.0, scoreScale: 1.0 },
  { id: 'warden', name: 'Warden', sizeScale: 1.15, fogBonus: -0.7, sentrySpeed: 1.05, oilScale: 0.75, scoreScale: 1.35 },
  { id: 'starless', name: 'Starless', sizeScale: 1.3, fogBonus: -1.3, sentrySpeed: 1.3, oilScale: 0.55, scoreScale: 1.8 },
];

export function difficultyById(id) {
  for (const d of DIFFICULTIES) if (d.id === id) return d;
  return DIFFICULTIES[1];
}

export function parForSolution(solutionLength, braziers) {
  // A brisk keeper crosses about 3.2 cells a second; braziers add detours.
  return Math.round(solutionLength / 2.6 + braziers * 7 + 8);
}

export function starsForRun(time, par, exploredRatio, caughtCount) {
  let stars = 1;
  if (time <= par * 1.35) stars = 2;
  if (time <= par && caughtCount === 0) stars = 3;
  if (exploredRatio > 0.92 && time <= par * 1.15 && caughtCount === 0) stars = 3;
  return stars;
}

export function scoreForRun(opts) {
  const base = 1000;
  const timeBonus = Math.max(0, Math.round((opts.par * 2 - opts.time) * 12));
  const gemBonus = opts.gems * 150;
  const brazierBonus = opts.braziers * 250;
  const exploreBonus = Math.round(opts.exploredRatio * 800);
  const stepPenalty = Math.max(0, opts.steps - opts.solutionLength) * 2;
  const caughtPenalty = opts.caught * 300;
  const raw = base + timeBonus + gemBonus + brazierBonus + exploreBonus - stepPenalty - caughtPenalty;
  return Math.max(50, Math.round(raw * (opts.scoreScale || 1)));
}
