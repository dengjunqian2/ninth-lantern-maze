// Seven maze generators. A maze is a grid of cells; each cell stores a
// wall bitmask (N=1, E=2, S=4, W=8). Generators also record the order in
// which walls were carved so the title screen and the gallery can replay
// the carving as an animation.

import { Rng } from './rng.js';

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: NORTH, opposite: SOUTH, name: 'north' },
  { dx: 1, dy: 0, wall: EAST, opposite: WEST, name: 'east' },
  { dx: 0, dy: 1, wall: SOUTH, opposite: NORTH, name: 'south' },
  { dx: -1, dy: 0, wall: WEST, opposite: EAST, name: 'west' },
];

export const GENERATORS = [
  {
    id: 'backtracker',
    name: 'Recursive Backtracker',
    short: 'Backtrack',
    character: 'Long winding rivers of corridor, few branches, deep dead ends.',
    trait: 'riverine',
  },
  {
    id: 'prim',
    name: "Prim's Frontier",
    short: 'Prim',
    character: 'Grows like frost from one seed; many short branches, even spread.',
    trait: 'frosty',
  },
  {
    id: 'kruskal',
    name: 'Kruskal Forest',
    short: 'Kruskal',
    character: 'Separate groves merge wall by wall; balanced, maze-like everywhere.',
    trait: 'groved',
  },
  {
    id: 'wilson',
    name: "Wilson's Loop-Erased Walk",
    short: 'Wilson',
    character: 'A drunkard walks and erases his loops; perfectly uniform mazes.',
    trait: 'uniform',
  },
  {
    id: 'aldous',
    name: 'Aldous-Broder Wander',
    short: 'Aldous',
    character: 'Pure random wandering that only carves into the unseen; organic.',
    trait: 'organic',
  },
  {
    id: 'braided',
    name: 'Braided Loops',
    short: 'Braided',
    character: 'A backtracker maze with dead ends knocked through into loops.',
    trait: 'loopy',
  },
  {
    id: 'division',
    name: 'Recursive Division',
    short: 'Division',
    character: 'Walls first: chambers split by partitions with a single doorway.',
    trait: 'chambered',
  },
];

export function generatorById(id) {
  for (const g of GENERATORS) if (g.id === id) return g;
  return GENERATORS[0];
}

export class Maze {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.walls = new Uint8Array(width * height).fill(15);
    this.carveOrder = [];
  }
  index(x, y) {
    return y * this.width + x;
  }
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }
  wallAt(x, y) {
    return this.walls[this.index(x, y)];
  }
  hasWall(x, y, dir) {
    return (this.wallAt(x, y) & dir.wall) !== 0;
  }
  carve(x, y, dir) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!this.inside(nx, ny)) return false;
    this.walls[this.index(x, y)] &= ~dir.wall;
    this.walls[this.index(nx, ny)] &= ~dir.opposite;
    this.carveOrder.push({ x, y, nx, ny });
    return true;
  }
  addWall(x, y, dir) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!this.inside(nx, ny)) return;
    this.walls[this.index(x, y)] |= dir.wall;
    this.walls[this.index(nx, ny)] |= dir.opposite;
  }
  neighbors(x, y) {
    const out = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (this.inside(nx, ny)) out.push({ x: nx, y: ny, dir });
    }
    return out;
  }
  openNeighbors(x, y) {
    const out = [];
    for (const dir of DIRS) {
      if (this.hasWall(x, y, dir)) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (this.inside(nx, ny)) out.push({ x: nx, y: ny, dir });
    }
    return out;
  }
  degree(x, y) {
    return this.openNeighbors(x, y).length;
  }
  deadEnds() {
    const out = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.degree(x, y) === 1) out.push({ x, y });
      }
    }
    return out;
  }
  junctions() {
    const out = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.degree(x, y) >= 3) out.push({ x, y });
      }
    }
    return out;
  }
}

function genBacktracker(maze, rng) {
  const visited = new Uint8Array(maze.width * maze.height);
  const stack = [{ x: 0, y: 0 }];
  visited[maze.index(0, 0)] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = maze
      .neighbors(cur.x, cur.y)
      .filter((n) => !visited[maze.index(n.x, n.y)]);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = rng.pick(options);
    maze.carve(cur.x, cur.y, next.dir);
    visited[maze.index(next.x, next.y)] = 1;
    stack.push({ x: next.x, y: next.y });
  }
  return maze;
}

function genPrim(maze, rng) {
  const inMaze = new Uint8Array(maze.width * maze.height);
  const frontier = [];
  const sx = rng.int(0, maze.width - 1);
  const sy = rng.int(0, maze.height - 1);
  inMaze[maze.index(sx, sy)] = 1;
  const pushFrontier = (x, y) => {
    for (const n of maze.neighbors(x, y)) {
      if (!inMaze[maze.index(n.x, n.y)]) frontier.push({ x, y, nx: n.x, ny: n.y, dir: n.dir });
    }
  };
  pushFrontier(sx, sy);
  while (frontier.length) {
    const i = Math.floor(rng.next() * frontier.length);
    const edge = frontier[i];
    frontier.splice(i, 1);
    if (inMaze[maze.index(edge.nx, edge.ny)]) continue;
    maze.carve(edge.x, edge.y, edge.dir);
    inMaze[maze.index(edge.nx, edge.ny)] = 1;
    pushFrontier(edge.nx, edge.ny);
  }
  return maze;
}

function genKruskal(maze, rng) {
  const parent = new Int32Array(maze.width * maze.height);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a) => {
    let root = a;
    while (parent[root] !== root) root = parent[root];
    while (parent[a] !== root) {
      const nxt = parent[a];
      parent[a] = root;
      a = nxt;
    }
    return root;
  };
  const edges = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (x + 1 < maze.width) edges.push({ x, y, dir: DIRS[1] });
      if (y + 1 < maze.height) edges.push({ x, y, dir: DIRS[2] });
    }
  }
  for (const edge of rng.shuffle(edges)) {
    const a = maze.index(edge.x, edge.y);
    const b = maze.index(edge.x + edge.dir.dx, edge.y + edge.dir.dy);
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) continue;
    parent[ra] = rb;
    maze.carve(edge.x, edge.y, edge.dir);
  }
  return maze;
}

function genWilson(maze, rng) {
  const inMaze = new Uint8Array(maze.width * maze.height);
  const startX = rng.int(0, maze.width - 1);
  const startY = rng.int(0, maze.height - 1);
  inMaze[maze.index(startX, startY)] = 1;
  let remaining = maze.width * maze.height - 1;
  let guard = 0;
  while (remaining > 0 && guard++ < 100000) {
    let x = rng.int(0, maze.width - 1);
    let y = rng.int(0, maze.height - 1);
    if (inMaze[maze.index(x, y)]) continue;
    const path = [{ x, y }];
    const posInPath = new Map();
    posInPath.set(maze.index(x, y), 0);
    let steps = 0;
    while (!inMaze[maze.index(x, y)] && steps++ < 100000) {
      const options = maze.neighbors(x, y);
      const next = rng.pick(options);
      x = next.x;
      y = next.y;
      const idx = maze.index(x, y);
      if (inMaze[idx]) {
        path.push({ x, y });
        break;
      }
      if (posInPath.has(idx)) {
        const cut = posInPath.get(idx);
        for (let i = path.length - 1; i > cut; i--) {
          posInPath.delete(maze.index(path[i].x, path[i].y));
        }
        path.length = cut + 1;
      } else {
        posInPath.set(idx, path.length);
        path.push({ x, y });
      }
    }
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i];
      const b = path[i + 1];
      const dir = DIRS.find((d) => a.x + d.dx === b.x && a.y + d.dy === b.y);
      if (dir) maze.carve(a.x, a.y, dir);
      if (!inMaze[maze.index(a.x, a.y)]) {
        inMaze[maze.index(a.x, a.y)] = 1;
        remaining--;
      }
    }
  }
  return maze;
}

function genAldous(maze, rng) {
  const visited = new Uint8Array(maze.width * maze.height);
  let x = rng.int(0, maze.width - 1);
  let y = rng.int(0, maze.height - 1);
  visited[maze.index(x, y)] = 1;
  let remaining = maze.width * maze.height - 1;
  let guard = 0;
  while (remaining > 0 && guard++ < 2000000) {
    const next = rng.pick(maze.neighbors(x, y));
    if (!visited[maze.index(next.x, next.y)]) {
      maze.carve(x, y, next.dir);
      visited[maze.index(next.x, next.y)] = 1;
      remaining--;
    }
    x = next.x;
    y = next.y;
  }
  return maze;
}

function genBraided(maze, rng, braidAmount) {
  genBacktracker(maze, rng);
  const amount = braidAmount == null ? 0.75 : braidAmount;
  for (const end of maze.deadEnds()) {
    if (!rng.chance(amount)) continue;
    const closed = maze
      .neighbors(end.x, end.y)
      .filter((n) => maze.hasWall(end.x, end.y, n.dir));
    if (closed.length) {
      const pick = rng.pick(closed);
      maze.carve(end.x, end.y, pick.dir);
    }
  }
  return maze;
}

function genDivision(maze, rng) {
  // Start fully open, then add partition walls with one doorway each.
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      let walls = 0;
      if (y === 0) walls |= NORTH;
      if (x === maze.width - 1) walls |= EAST;
      if (y === maze.height - 1) walls |= SOUTH;
      if (x === 0) walls |= WEST;
      maze.walls[maze.index(x, y)] = walls;
    }
  }
  const divide = (x0, y0, x1, y1) => {
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (w < 2 && h < 2) return;
    const vertical = w > h ? true : h > w ? false : rng.chance(0.5);
    if (vertical && w >= 2) {
      const wallX = rng.int(x0, x1 - 1);
      const doorY = rng.int(y0, y1);
      for (let y = y0; y <= y1; y++) {
        if (y === doorY) continue;
        maze.addWall(wallX, y, DIRS[1]);
        maze.carveOrder.push({ x: wallX, y, nx: wallX + 1, ny: y, wall: true });
      }
      divide(x0, y0, wallX, y1);
      divide(wallX + 1, y0, x1, y1);
    } else if (h >= 2) {
      const wallY = rng.int(y0, y1 - 1);
      const doorX = rng.int(x0, x1);
      for (let x = x0; x <= x1; x++) {
        if (x === doorX) continue;
        maze.addWall(x, wallY, DIRS[2]);
        maze.carveOrder.push({ x, y: wallY, nx: x, ny: wallY + 1, wall: true });
      }
      divide(x0, y0, x1, wallY);
      divide(x0, wallY + 1, x1, y1);
    }
  };
  divide(0, 0, maze.width - 1, maze.height - 1);
  return maze;
}

const BUILDERS = {
  backtracker: genBacktracker,
  prim: genPrim,
  kruskal: genKruskal,
  wilson: genWilson,
  aldous: genAldous,
  braided: genBraided,
  division: genDivision,
};

export function generateMaze(generatorId, width, height, seed) {
  const rng = seed instanceof Rng ? seed : new Rng(seed);
  const maze = new Maze(width, height);
  const builder = BUILDERS[generatorId] || genBacktracker;
  builder(maze, rng);
  maze.generatorId = generatorId;
  return maze;
}

export function braidMaze(maze, rng, amount) {
  for (const end of maze.deadEnds()) {
    if (!rng.chance(amount)) continue;
    const closed = maze
      .neighbors(end.x, end.y)
      .filter((n) => maze.hasWall(end.x, end.y, n.dir));
    if (closed.length) {
      const pick = rng.pick(closed);
      maze.carve(end.x, end.y, pick.dir);
    }
  }
  return maze;
}

export function mazeStats(maze) {
  let passages = 0;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) passages += maze.degree(x, y);
  }
  return {
    cells: maze.width * maze.height,
    passages: passages / 2,
    deadEnds: maze.deadEnds().length,
    junctions: maze.junctions().length,
  };
}
