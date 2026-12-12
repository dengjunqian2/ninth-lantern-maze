// Run construction: generate the maze, choose start and exit, then place
// braziers, gems, keys and doors, portals, traps, sentries and pickups.
// Placement is verified with BFS so a locked door can never seal its own
// key, and the exit is always reachable once objectives are met.

import { Rng, cellKey } from './rng.js';
import { generateMaze, braidMaze, mazeStats } from './generators.js';
import { bfsPath, bfsDistances, farthestCell, cellsAtDistance } from './pathfind.js';
import { KEY_KINDS } from './themes.js';
import { parForSolution } from './campaign.js';

export function buildRun(config) {
  const rng = new Rng(config.seed);
  const maze = generateMaze(config.generator, config.width, config.height, rng);
  if (config.braid) braidMaze(maze, rng, config.braid);

  const start = { x: 0, y: maze.height - 1 };
  const far = farthestCell(maze, start);
  const exit = far.cell;
  const solution = bfsPath(maze, start, exit) || [start, exit];
  const distFromStart = bfsDistances(maze, start);
  const distFromExit = bfsDistances(maze, exit);
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));
  const occupied = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);

  const claim = (cell) => occupied.add(cellKey(cell.x, cell.y));
  const free = (cell) => !occupied.has(cellKey(cell.x, cell.y));

  const deadEnds = rng
    .shuffle(maze.deadEnds().filter(free))
    .sort((a, b) => distFromStart[maze.index(b.x, b.y)] - distFromStart[maze.index(a.x, a.y)]);

  // Braziers prefer distant dead ends so lighting them means exploring.
  const braziers = [];
  for (const cell of deadEnds) {
    if (braziers.length >= config.braziers) break;
    if (distFromStart[maze.index(cell.x, cell.y)] < 4) continue;
    braziers.push({ x: cell.x, y: cell.y, lit: false, id: braziers.length });
    claim(cell);
  }
  while (braziers.length < config.braziers) {
    const pool = cellsAtDistance(maze, start, 6, 9999).filter(free);
    if (!pool.length) break;
    const cell = rng.pick(pool);
    braziers.push({ x: cell.x, y: cell.y, lit: false, id: braziers.length });
    claim(cell);
  }

  // Keys and doors: door sits on the solution path; its key must be
  // reachable with the door cell blocked, verified by BFS.
  const doors = [];
  const keys = [];
  const doorCells = new Set();
  for (let i = 0; i < (config.keys || 0); i++) {
    const kind = KEY_KINDS[i % KEY_KINDS.length];
    const frac = 0.45 + i * 0.22;
    const at = Math.floor(solution.length * frac);
    let placed = false;
    for (let probe = 0; probe < solution.length && !placed; probe++) {
      const idx = (at + probe) % solution.length;
      const cell = solution[idx];
      if (!free(cell) || idx < 3 || idx > solution.length - 3) continue;
      const blocked = (x, y) => doorCells.has(cellKey(x, y)) || (x === cell.x && y === cell.y);
      const reach = bfsDistances(maze, start, blocked);
      const keyPool = [];
      for (let y = 0; y < maze.height; y++) {
        for (let x = 0; x < maze.width; x++) {
          if (reach[maze.index(x, y)] >= 3 && free({ x, y }) && !onSolution.has(cellKey(x, y))) {
            keyPool.push({ x, y });
          }
        }
      }
      if (!keyPool.length) continue;
      const keyCell = rng.pick(keyPool);
      doors.push({ x: cell.x, y: cell.y, kind, open: false });
      doorCells.add(cellKey(cell.x, cell.y));
      claim(cell);
      keys.push({ x: keyCell.x, y: keyCell.y, kind, taken: false });
      claim(keyCell);
      placed = true;
    }
  }

  // Gems scatter off the solution path to reward detours.
  const gems = [];
  const gemPool = rng.shuffle(
    cellsAtDistance(maze, start, 3, 9999).filter((c) => free(c) && !onSolution.has(cellKey(c.x, c.y)))
  );
  for (const cell of gemPool) {
    if (gems.length >= config.gems) break;
    if (gems.some((g) => Math.abs(g.x - cell.x) + Math.abs(g.y - cell.y) < 3)) continue;
    gems.push({ x: cell.x, y: cell.y, taken: false, phase: rng.range(0, Math.PI * 2) });
    claim(cell);
  }

  // A paired portal: two distant cells that fold the maze.
  const portals = [];
  if (config.portals) {
    const pool = cellsAtDistance(maze, start, 8, 9999).filter(free);
    if (pool.length > 4) {
      const a = rng.pick(pool);
      const farPool = pool.filter((c) => Math.abs(c.x - a.x) + Math.abs(c.y - a.y) > maze.width * 0.7);
      if (farPool.length) {
        const b = rng.pick(farPool);
        portals.push({ x: a.x, y: a.y, pair: 1 });
        portals.push({ x: b.x, y: b.y, pair: 0 });
        claim(a);
        claim(b);
      }
    }
  }

  // Traps: spikes sting and slow; mud drags. Never on the start or exit.
  const traps = [];
  const trapPool = rng.shuffle(cellsAtDistance(maze, start, 4, 9999).filter(free));
  for (const cell of trapPool) {
    if (traps.length >= (config.traps || 0)) break;
    traps.push({ x: cell.x, y: cell.y, kind: rng.chance(0.5) ? 'spike' : 'mud', triggered: 0 });
    claim(cell);
  }

  // Sand clocks for Time Trial, oil flasks elsewhere.
  const pickups = [];
  const pickupPool = rng.shuffle(cellsAtDistance(maze, start, 5, 9999).filter(free));
  const pickupCount = config.mode === 'timetrial' ? 6 : 3;
  for (const cell of pickupPool) {
    if (pickups.length >= pickupCount) break;
    pickups.push({
      x: cell.x,
      y: cell.y,
      kind: config.mode === 'timetrial' ? 'sand' : 'oil',
      taken: false,
    });
    claim(cell);
  }

  // Sentries patrol between junctions and dead ends far from the start.
  const sentries = [];
  const patrolPool = rng.shuffle(
    maze
      .junctions()
      .concat(maze.deadEnds())
      .filter((c) => distFromStart[maze.index(c.x, c.y)] > 7)
  );
  for (let i = 0; i < (config.sentries || 0) && patrolPool.length >= 2; i++) {
    const a = patrolPool.pop();
    let b = patrolPool[0];
    let bestGap = -1;
    for (const cand of patrolPool) {
      const gap = Math.abs(cand.x - a.x) + Math.abs(cand.y - a.y);
      if (gap > bestGap) {
        bestGap = gap;
        b = cand;
      }
    }
    sentries.push({
      x: a.x,
      y: a.y,
      px: a.x,
      py: a.y,
      waypoints: [a, b],
      target: 1,
      path: [],
      moveT: 0,
      facing: 0,
      alert: 0,
      speed: config.sentrySpeed || 0.8,
    });
  }

  const stats = mazeStats(maze);
  return {
    config,
    maze,
    rng,
    start,
    exit,
    solution,
    distFromStart,
    distFromExit,
    braziers,
    gems,
    keys,
    doors,
    portals,
    traps,
    pickups,
    sentries,
    stats,
    par: parForSolution(solution.length, braziers.length),
    solutionLength: solution.length,
  };
}

export function doorAt(run, x, y) {
  for (const d of run.doors) if (d.x === x && d.y === y && !d.open) return d;
  return null;
}

export function trapAt(run, x, y) {
  for (const t of run.traps) if (t.x === x && t.y === y) return t;
  return null;
}

export function portalAt(run, x, y) {
  for (const p of run.portals) if (p.x === x && p.y === y) return p;
  return null;
}

export function exitUnlocked(run, mode, state) {
  if (mode === 'treasure') return state.gemsCollected >= run.gems.length;
  return state.braziersLit >= run.braziers.length;
}

export function objectiveText(run, mode, state) {
  if (mode === 'treasure') {
    return 'Gems ' + state.gemsCollected + '/' + run.gems.length + ' — then the gate';
  }
  if (state.braziersLit < run.braziers.length) {
    return 'Light braziers ' + state.braziersLit + '/' + run.braziers.length;
  }
  return 'The gate is open — escape!';
}
