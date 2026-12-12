// localStorage persistence: campaign stars and best times, lifetime stats,
// settings and the achievement ledger. Everything degrades gracefully when
// storage is unavailable (private mode, file URLs).

const KEY = 'ninth-lantern-save-v1';

export const ACHIEVEMENTS = [
  { id: 'first-light', name: 'First Light', desc: 'Finish any maze.' },
  { id: 'chapter-1', name: 'Ember Keeper', desc: 'Clear Chapter I.' },
  { id: 'chapter-2', name: 'Tide Walker', desc: 'Clear Chapter II.' },
  { id: 'chapter-3', name: 'Thorn Runner', desc: 'Clear Chapter III.' },
  { id: 'ninth', name: 'The Ninth Lantern', desc: 'Clear the final level.' },
  { id: 'three-stars', name: 'Gilded Wick', desc: 'Earn three stars on any level.' },
  { id: 'all-stars', name: 'Constellation', desc: 'Earn 72 campaign stars.' },
  { id: 'speedster', name: 'Swift Keeper', desc: 'Finish a maze in under 30 seconds.' },
  { id: 'explorer', name: 'Cartographer', desc: 'Explore 95% of a maze and still escape.' },
  { id: 'gem-hoard', name: 'Gem Hoard', desc: 'Collect 100 gems in total.' },
  { id: 'brazier-master', name: 'Brazier Master', desc: 'Light 50 braziers in total.' },
  { id: 'ghost-beater', name: 'Outran the Pale Keeper', desc: 'Win a Ghost Race.' },
  { id: 'fog-walker', name: 'Fog Walker', desc: 'Finish a Fog Run.' },
  { id: 'treasure', name: 'Satchel Full', desc: 'Finish a Treasure Hunt.' },
  { id: 'clockwork', name: 'Clockwork', desc: 'Finish a Time Trial with 10s to spare.' },
  { id: 'untouched', name: 'Untouched', desc: 'Clear a sentry level without being caught.' },
  { id: 'marathon', name: 'Marathon Keeper', desc: 'Take 10,000 lifetime steps.' },
  { id: 'all-generators', name: 'Seven Carvers', desc: 'Finish a maze from every generator.' },
  { id: 'endless-10', name: 'Endless Keeper', desc: 'Finish 10 Endless mazes.' },
];

export function defaultSave() {
  return {
    levels: {},
    stats: {
      runs: 0,
      wins: 0,
      steps: 0,
      cells: 0,
      gems: 0,
      braziers: 0,
      caught: 0,
      playSeconds: 0,
      endlessWins: 0,
      ghostWins: 0,
      generatorsWon: {},
    },
    achievements: {},
    settings: {
      muted: false,
      fog: true,
      minimapSize: 'large',
      colorblind: false,
      theme: 'ember',
      difficulty: 'keeper',
      shake: true,
    },
    unlocked: 1,
  };
}

export function loadSave() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const base = defaultSave();
    return {
      levels: parsed.levels || {},
      stats: Object.assign(base.stats, parsed.stats || {}),
      achievements: parsed.achievements || {},
      settings: Object.assign(base.settings, parsed.settings || {}),
      unlocked: parsed.unlocked || 1,
    };
  } catch (err) {
    return defaultSave();
  }
}

export function storeSave(save) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch (err) {
    // Storage may be unavailable; the game continues without persistence.
  }
}

export function recordLevelResult(save, levelId, result) {
  const prev = save.levels[levelId] || { stars: 0, bestTime: null, bestScore: 0, plays: 0 };
  prev.plays += 1;
  if (result.stars > prev.stars) prev.stars = result.stars;
  if (prev.bestTime == null || result.time < prev.bestTime) prev.bestTime = result.time;
  if (result.score > prev.bestScore) prev.bestScore = result.score;
  save.levels[levelId] = prev;
  return prev;
}

export function totalStars(save) {
  let total = 0;
  for (const id of Object.keys(save.levels)) total += save.levels[id].stars || 0;
  return total;
}

export function chapterCleared(save, chapter) {
  for (let i = 0; i < 6; i++) {
    const rec = save.levels['level-' + (chapter * 6 + i + 1)];
    if (!rec || !rec.stars) return false;
  }
  return true;
}

export function evaluateAchievements(save, run) {
  const earned = [];
  const grant = (id) => {
    if (!save.achievements[id]) {
      save.achievements[id] = Date.now();
      earned.push(id);
    }
  };
  if (run && run.won) {
    grant('first-light');
    if (run.stars === 3) grant('three-stars');
    if (run.time < 30) grant('speedster');
    if (run.exploredRatio >= 0.95) grant('explorer');
    if (run.mode === 'ghost') grant('ghost-beater');
    if (run.mode === 'fogrun') grant('fog-walker');
    if (run.mode === 'treasure') grant('treasure');
    if (run.mode === 'timetrial' && run.timeLeft >= 10) grant('clockwork');
    if (run.sentries > 0 && run.caught === 0) grant('untouched');
    if (run.levelIndex === 23) grant('ninth');
  }
  if (chapterCleared(save, 0)) grant('chapter-1');
  if (chapterCleared(save, 1)) grant('chapter-2');
  if (chapterCleared(save, 2)) grant('chapter-3');
  if (totalStars(save) >= 72) grant('all-stars');
  if (save.stats.gems >= 100) grant('gem-hoard');
  if (save.stats.braziers >= 50) grant('brazier-master');
  if (save.stats.steps >= 10000) grant('marathon');
  if (save.stats.endlessWins >= 10) grant('endless-10');
  if (Object.keys(save.stats.generatorsWon).length >= 7) grant('all-generators');
  return earned;
}

export function achievementById(id) {
  for (const a of ACHIEVEMENTS) if (a.id === id) return a;
  return null;
}
