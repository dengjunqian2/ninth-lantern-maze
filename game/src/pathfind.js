// Breadth-first search, A* and flood-fill helpers over the maze grid.
// A blocked-set predicate lets doors, sentries and traps shape routes
// without the pathfinder knowing what those things are.

import { DIRS } from './generators.js';

export function bfsPath(maze, start, goal, isBlocked) {
  const blocked = isBlocked || (() => false);
  const key = (x, y) => y * maze.width + x;
  const prev = new Map();
  const queue = [{ x: start.x, y: start.y }];
  prev.set(key(start.x, start.y), null);
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const dir of DIRS) {
      if (maze.hasWall(cur.x, cur.y, dir)) continue;
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (!maze.inside(nx, ny)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      if (blocked(nx, ny) && !(nx === goal.x && ny === goal.y)) continue;
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  const goalKey = key(goal.x, goal.y);
  if (!prev.has(goalKey)) return null;
  const path = [];
  let cur = { x: goal.x, y: goal.y };
  while (cur) {
    path.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  path.reverse();
  return path;
}

export function bfsDistances(maze, start, isBlocked) {
  const blocked = isBlocked || (() => false);
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [{ x: start.x, y: start.y }];
  dist[maze.index(start.x, start.y)] = 0;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const d = dist[maze.index(cur.x, cur.y)];
    for (const dir of DIRS) {
      if (maze.hasWall(cur.x, cur.y, dir)) continue;
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (!maze.inside(nx, ny)) continue;
      if (dist[maze.index(nx, ny)] !== -1) continue;
      if (blocked(nx, ny)) continue;
      dist[maze.index(nx, ny)] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function farthestCell(maze, start, isBlocked) {
  const dist = bfsDistances(maze, start, isBlocked);
  let best = { x: start.x, y: start.y };
  let bestDist = 0;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const d = dist[maze.index(x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return { cell: best, distance: bestDist, distances: dist };
}

export function aStarPath(maze, start, goal, isBlocked, costOf) {
  const blocked = isBlocked || (() => false);
  const cost = costOf || (() => 1);
  const key = (x, y) => y * maze.width + x;
  const heuristic = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);
  const open = [{ x: start.x, y: start.y, g: 0, f: heuristic(start.x, start.y) }];
  const cameFrom = new Map();
  const gScore = new Map();
  gScore.set(key(start.x, start.y), 0);
  const closed = new Set();
  let guard = 0;
  while (open.length && guard++ < 100000) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bestI].f) bestI = i;
    const cur = open.splice(bestI, 1)[0];
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.x === goal.x && cur.y === goal.y) {
      const path = [{ x: cur.x, y: cur.y }];
      let k = ck;
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k);
        path.push(prev);
        k = key(prev.x, prev.y);
      }
      path.reverse();
      return path;
    }
    for (const dir of DIRS) {
      if (maze.hasWall(cur.x, cur.y, dir)) continue;
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (!maze.inside(nx, ny)) continue;
      if (blocked(nx, ny) && !(nx === goal.x && ny === goal.y)) continue;
      const nk = key(nx, ny);
      const tentative = cur.g + cost(nx, ny);
      if (gScore.has(nk) && gScore.get(nk) <= tentative) continue;
      gScore.set(nk, tentative);
      cameFrom.set(nk, { x: cur.x, y: cur.y });
      open.push({ x: nx, y: ny, g: tentative, f: tentative + heuristic(nx, ny) });
    }
  }
  return null;
}

export function reachableCount(maze, start, isBlocked) {
  const dist = bfsDistances(maze, start, isBlocked);
  let count = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i] >= 0) count++;
  return count;
}

export function cellsAtDistance(maze, start, minDist, maxDist, isBlocked) {
  const dist = bfsDistances(maze, start, isBlocked);
  const out = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const d = dist[maze.index(x, y)];
      if (d >= minDist && d <= maxDist) out.push({ x, y, dist: d });
    }
  }
  return out;
}

export function lineOfSight(maze, ax, ay, bx, by) {
  // Grid raycast: sample along the segment, blocked by any wall crossing.
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4;
  if (steps === 0) return true;
  let prevX = ax;
  let prevY = ay;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const fx = ax + (bx - ax) * t;
    const fy = ay + (by - ay) * t;
    const cx = Math.round(fx);
    const cy = Math.round(fy);
    if (cx === prevX && cy === prevY) continue;
    if (Math.abs(cx - prevX) + Math.abs(cy - prevY) > 1) return false;
    const dir = DIRS.find((d) => prevX + d.dx === cx && prevY + d.dy === cy);
    if (!dir) return false;
    if (maze.hasWall(prevX, prevY, dir)) return false;
    prevX = cx;
    prevY = cy;
  }
  return true;
}
