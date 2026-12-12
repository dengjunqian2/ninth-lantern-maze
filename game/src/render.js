// Canvas rendering: beveled stone walls, lantern glow, fog of war, the
// filling minimap, entities (keeper, sentries with vision cones, braziers,
// gems, keys, doors, portals, traps) and ember particles. All drawn, no
// image assets, so the game stays a handful of offline static files.

import { DIRS } from './generators.js';
import { clamp, lerp } from './rng.js';

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, theme, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 0.92 : alpha;
  ctx.fillStyle = theme.panel;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = theme.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawText(ctx, text, x, y, opts) {
  const o = opts || {};
  ctx.save();
  ctx.font = (o.weight || '600') + ' ' + (o.size || 16) + 'px Georgia, "Times New Roman", serif';
  ctx.fillStyle = o.color || '#fff';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'middle';
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawSans(ctx, text, x, y, opts) {
  const o = opts || {};
  ctx.save();
  ctx.font = (o.weight || '600') + ' ' + (o.size || 14) + 'px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = o.color || '#fff';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function hash2(x, y) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Particles {
  constructor() {
    this.list = [];
  }
  burst(x, y, color, count, speed, life, size, gravity) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * (speed || 60);
      this.list.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 18,
        life: (life || 0.8) * (0.5 + Math.random() * 0.8),
        age: 0,
        color,
        size: (size || 3) * (0.6 + Math.random() * 0.9),
        gravity: gravity == null ? 26 : gravity,
      });
    }
    if (this.list.length > 900) this.list.splice(0, this.list.length - 900);
  }
  ember(x, y, color) {
    this.list.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      vx: (Math.random() - 0.5) * 12,
      vy: -22 - Math.random() * 26,
      life: 1.1 + Math.random(),
      age: 0,
      color,
      size: 1.6 + Math.random() * 2.2,
      gravity: -8,
    });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  draw(ctx) {
    ctx.save();
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = t * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function computeView(maze, rect, player, cellTarget) {
  const fit = Math.min(rect.w / maze.width, rect.h / maze.height);
  const cell = Math.max(fit, Math.min(cellTarget || 36, fit * 1.9));
  const viewW = rect.w / cell;
  const viewH = rect.h / cell;
  let camX = player.px + 0.5 - viewW / 2;
  let camY = player.py + 0.5 - viewH / 2;
  camX = clamp(camX, Math.min(0, maze.width - viewW), Math.max(0, maze.width - viewW));
  camY = clamp(camY, Math.min(0, maze.height - viewH), Math.max(0, maze.height - viewH));
  if (maze.width <= viewW) camX = (maze.width - viewW) / 2;
  if (maze.height <= viewH) camY = (maze.height - viewH) / 2;
  return { rect, cell, camX, camY };
}

export function cellToScreen(view, cx, cy) {
  return {
    x: view.rect.x + (cx - view.camX) * view.cell,
    y: view.rect.y + (cy - view.camY) * view.cell,
  };
}

function drawFloorAndWalls(ctx, run, state, theme, view, time) {
  const maze = run.maze;
  const cell = view.cell;
  const x0 = Math.max(0, Math.floor(view.camX) - 1);
  const y0 = Math.max(0, Math.floor(view.camY) - 1);
  const x1 = Math.min(maze.width - 1, Math.ceil(view.camX + view.rect.w / cell) + 1);
  const y1 = Math.min(maze.height - 1, Math.ceil(view.camY + view.rect.h / cell) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = maze.index(x, y);
      const explored = state.explored.has(idx);
      const visible = state.visible.has(idx);
      const p = cellToScreen(view, x, y);
      if (!explored && state.fogOn) {
        ctx.fillStyle = theme.fog;
        ctx.fillRect(p.x, p.y, cell + 1, cell + 1);
        continue;
      }
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = visible
        ? checker ? theme.floor : theme.floorAlt
        : theme.floorSeen;
      ctx.fillRect(p.x, p.y, cell + 1, cell + 1);
      // Floor grain: deterministic speckles per cell.
      if (visible && cell > 18) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        for (let i = 0; i < 3; i++) {
          const gx = p.x + hash2(x * 7 + i, y * 13) * cell;
          const gy = p.y + hash2(x * 17, y * 7 + i) * cell;
          ctx.fillRect(gx, gy, 2, 2);
        }
      }
      if (!visible && state.fogOn) {
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(p.x, p.y, cell + 1, cell + 1);
      }
    }
  }
  // Walls as beveled stone bars.
  const thick = Math.max(3, cell * 0.16);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = maze.index(x, y);
      if (!state.explored.has(idx) && state.fogOn) continue;
      const p = cellToScreen(view, x, y);
      const walls = maze.wallAt(x, y);
      const dim = !state.visible.has(idx) && state.fogOn;
      const drawBar = (bx, by, bw, bh) => {
        ctx.fillStyle = theme.wallShadow;
        ctx.fillRect(bx, by + 2, bw, bh);
        ctx.fillStyle = dim ? theme.wallShadow : theme.wall;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = dim ? theme.wall : theme.wallTop;
        ctx.fillRect(bx, by, bw, Math.min(3, bh));
      };
      if (walls & 1) drawBar(p.x - thick / 2, p.y - thick / 2, cell + thick, thick);
      if (walls & 8) drawBar(p.x - thick / 2, p.y - thick / 2, thick, cell + thick);
      if (y === maze.height - 1 && walls & 4) drawBar(p.x - thick / 2, p.y + cell - thick / 2, cell + thick, thick);
      if (x === maze.width - 1 && walls & 2) drawBar(p.x + cell - thick / 2, p.y - thick / 2, thick, cell + thick);
    }
  }
}

function drawExitGate(ctx, run, state, theme, view, time, unlocked) {
  const p = cellToScreen(view, run.exit.x, run.exit.y);
  const cell = view.cell;
  const cx = p.x + cell / 2;
  const cy = p.y + cell / 2;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  // Beacon light column rising from the gate.
  const grad = ctx.createLinearGradient(cx, p.y - cell * 3.2, cx, p.y + cell);
  const col = unlocked ? theme.exit : theme.danger;
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, col);
  ctx.save();
  ctx.globalAlpha = 0.16 + pulse * 0.12;
  ctx.fillStyle = grad;
  ctx.fillRect(cx - cell * 0.3, p.y - cell * 3.2, cell * 0.6, cell * 4.2);
  ctx.restore();
  // Arch.
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.shadowColor = col;
  ctx.shadowBlur = 12 + pulse * 10;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, p.y + cell * 0.92);
  ctx.lineTo(cx - cell * 0.34, cy);
  ctx.arc(cx, cy, cell * 0.34, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.34, p.y + cell * 0.92);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.2 + pulse * 0.15;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, p.y + cell * 0.92);
  ctx.lineTo(cx - cell * 0.3, cy);
  ctx.arc(cx, cy, cell * 0.3, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.3, p.y + cell * 0.92);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  // EXIT label so the way out is unmistakable in any screenshot.
  ctx.font = '800 ' + Math.max(10, cell * 0.3) + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = unlocked ? 'EXIT' : 'EXIT · LOCKED';
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  roundRect(ctx, cx - w / 2, p.y - cell * 0.52, w, Math.max(16, cell * 0.42), 6);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillText(label, cx, p.y - cell * 0.31);
  ctx.restore();
}

function drawEntities(ctx, run, state, theme, view, time) {
  const cell = view.cell;
  const seen = (x, y) => !state.fogOn || state.explored.has(run.maze.index(x, y));
  // Traps.
  for (const trap of run.traps) {
    if (!seen(trap.x, trap.y)) continue;
    const p = cellToScreen(view, trap.x, trap.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell / 2;
    if (trap.kind === 'mud') {
      ctx.fillStyle = 'rgba(90,64,40,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cell * 0.36, cell * 0.26, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,105,66,0.8)';
      ctx.beginPath();
      ctx.ellipse(cx - cell * 0.1, cy - cell * 0.05, cell * 0.16, cell * 0.1, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = trap.triggered > 0 ? theme.danger : '#9aa3ad';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * cell * 0.22 - cell * 0.08, cy + cell * 0.24);
        ctx.lineTo(cx + i * cell * 0.22, cy - cell * 0.26);
        ctx.lineTo(cx + i * cell * 0.22 + cell * 0.08, cy + cell * 0.24);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Portals.
  for (const portal of run.portals) {
    if (!seen(portal.x, portal.y)) continue;
    const p = cellToScreen(view, portal.x, portal.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell / 2;
    ctx.save();
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring % 2 ? theme.accent2 : theme.gem;
      ctx.globalAlpha = 0.85 - ring * 0.22;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cell * (0.36 - ring * 0.09), cell * (0.24 - ring * 0.05), time * 1.6 + ring, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Pickups.
  for (const pickup of run.pickups) {
    if (pickup.taken || !seen(pickup.x, pickup.y)) continue;
    const p = cellToScreen(view, pickup.x, pickup.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell / 2 + Math.sin(time * 2.4 + pickup.x) * 2;
    ctx.save();
    ctx.fillStyle = pickup.kind === 'sand' ? '#ffd97a' : theme.accent;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    if (pickup.kind === 'sand') {
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.16, cy - cell * 0.24);
      ctx.lineTo(cx + cell * 0.16, cy - cell * 0.24);
      ctx.lineTo(cx + cell * 0.05, cy);
      ctx.lineTo(cx + cell * 0.16, cy + cell * 0.24);
      ctx.lineTo(cx - cell * 0.16, cy + cell * 0.24);
      ctx.lineTo(cx - cell * 0.05, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      roundRect(ctx, cx - cell * 0.13, cy - cell * 0.18, cell * 0.26, cell * 0.4, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.fillRect(cx - cell * 0.05, cy - cell * 0.3, cell * 0.1, cell * 0.12);
    }
    ctx.restore();
  }
  // Gems.
  for (const gem of run.gems) {
    if (gem.taken || !seen(gem.x, gem.y)) continue;
    const p = cellToScreen(view, gem.x, gem.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell / 2 + Math.sin(time * 3 + gem.phase) * cell * 0.05;
    const r = cell * 0.2;
    ctx.save();
    ctx.shadowColor = theme.gem;
    ctx.shadowBlur = 10;
    ctx.fillStyle = theme.gem;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.75, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.75, cy);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.4, cy - r * 0.1);
    ctx.lineTo(cx - r * 0.4, cy - r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Keys.
  for (const key of run.keys) {
    if (key.taken || !seen(key.x, key.y)) continue;
    const p = cellToScreen(view, key.x, key.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell / 2 + Math.sin(time * 2.8 + key.x * 2) * 2;
    const col = theme.keyColors[key.kind];
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(2.4, cell * 0.08);
    ctx.shadowColor = col;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(cx - cell * 0.12, cy - cell * 0.1, cell * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.02, cy);
    ctx.lineTo(cx + cell * 0.24, cy + cell * 0.24);
    ctx.stroke();
    ctx.fillRect(cx + cell * 0.14, cy + cell * 0.1, cell * 0.1, cell * 0.16);
    ctx.fillRect(cx + cell * 0.24, cy + cell * 0.2, cell * 0.1, cell * 0.14);
    ctx.restore();
  }
  // Doors fill their cell.
  for (const door of run.doors) {
    if (door.open || !seen(door.x, door.y)) continue;
    const p = cellToScreen(view, door.x, door.y);
    const col = theme.keyColors[door.kind];
    ctx.save();
    ctx.fillStyle = '#2b2118';
    ctx.fillRect(p.x + 2, p.y + 2, cell - 4, cell - 4);
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x + 3, p.y + 3, cell - 6, cell - 6);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(p.x + (cell * i) / 4, p.y + 4);
      ctx.lineTo(p.x + (cell * i) / 4, p.y + cell - 4);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(p.x + cell / 2, p.y + cell / 2, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(p.x + cell / 2 - 2, p.y + cell / 2, 4, cell * 0.18);
    ctx.restore();
  }
  // Braziers.
  for (const brazier of run.braziers) {
    if (!seen(brazier.x, brazier.y)) continue;
    const p = cellToScreen(view, brazier.x, brazier.y);
    const cx = p.x + cell / 2;
    const cy = p.y + cell * 0.62;
    ctx.save();
    ctx.fillStyle = '#4a3826';
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.3, cy - cell * 0.12);
    ctx.lineTo(cx + cell * 0.3, cy - cell * 0.12);
    ctx.lineTo(cx + cell * 0.16, cy + cell * 0.14);
    ctx.lineTo(cx - cell * 0.16, cy + cell * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 2, cy + cell * 0.14, 4, cell * 0.2);
    if (brazier.lit) {
      const flick = Math.sin(time * 11 + brazier.x * 3) * cell * 0.03;
      const grad = ctx.createRadialGradient(cx, cy - cell * 0.3, 2, cx, cy - cell * 0.3, cell * 0.85);
      grad.addColorStop(0, 'rgba(255,190,90,0.5)');
      grad.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy - cell * 0.3, cell * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.17, cy - cell * 0.1);
      ctx.quadraticCurveTo(cx - cell * 0.2, cy - cell * 0.42, cx + flick, cy - cell * 0.62);
      ctx.quadraticCurveTo(cx + cell * 0.2, cy - cell * 0.42, cx + cell * 0.17, cy - cell * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe6a8';
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.09, cy - cell * 0.1);
      ctx.quadraticCurveTo(cx, cy - cell * 0.4, cx + flick * 0.6, cy - cell * 0.46);
      ctx.quadraticCurveTo(cx + cell * 0.1, cy - cell * 0.3, cx + cell * 0.09, cy - cell * 0.1);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = theme.muted;
      ctx.font = '800 ' + Math.max(10, cell * 0.34) + 'px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', cx, cy - cell * 0.34);
    }
    ctx.restore();
  }
}

export function drawSentry(ctx, sentry, theme, view, time) {
  const cell = view.cell;
  const p = cellToScreen(view, sentry.px, sentry.py);
  const cx = p.x + cell / 2;
  const cy = p.y + cell / 2;
  // Vision cone.
  ctx.save();
  const coneLen = cell * 3.1;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, coneLen);
  grad.addColorStop(0, sentry.alert > 0.4 ? 'rgba(255,80,80,0.34)' : 'rgba(255,210,110,0.2)');
  grad.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, coneLen, sentry.facing - 0.62, sentry.facing + 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Hooded warden body.
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * 0.26, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2b4d';
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.26, cy + cell * 0.36);
  ctx.quadraticCurveTo(cx - cell * 0.3, cy - cell * 0.34, cx, cy - cell * 0.42);
  ctx.quadraticCurveTo(cx + cell * 0.3, cy - cell * 0.34, cx + cell * 0.26, cy + cell * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = theme.danger;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#171021';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.14, cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
  const ex = Math.cos(sentry.facing) * cell * 0.05;
  const ey = Math.sin(sentry.facing) * cell * 0.05;
  ctx.fillStyle = sentry.alert > 0.4 ? '#ff4040' : '#ffd97a';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx - cell * 0.07 + ex, cy - cell * 0.16 + ey, 2.6, 0, Math.PI * 2);
  ctx.arc(cx + cell * 0.07 + ex, cy - cell * 0.16 + ey, 2.6, 0, Math.PI * 2);
  ctx.fill();
  if (sentry.alert > 0.05) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = theme.danger;
    ctx.font = '900 ' + Math.max(14, cell * 0.42) + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - cell * 0.58);
  }
  ctx.restore();
}

export function drawKeeper(ctx, player, theme, view, time, oilRatio) {
  const cell = view.cell;
  const p = cellToScreen(view, player.px, player.py);
  const cx = p.x + cell / 2;
  const cy = p.y + cell / 2;
  const bob = player.moving ? Math.abs(Math.sin(time * 13)) * cell * 0.05 : Math.sin(time * 2.2) * 1.2;
  // Lantern glow.
  const glowR = cell * (2.6 + oilRatio * 2.2) * (1 + Math.sin(time * 7) * 0.03);
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
  grad.addColorStop(0, 'rgba(255,196,96,0.34)');
  grad.addColorStop(0.55, 'rgba(255,160,60,0.12)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.38 + bob, cell * 0.27, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#7a4a26';
  ctx.beginPath();
  ctx.moveTo(-cell * 0.27, cell * 0.38);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.3, 0, -cell * 0.44);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.3, cell * 0.27, cell * 0.38);
  ctx.quadraticCurveTo(0, cell * 0.26, -cell * 0.27, cell * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#5d3819';
  ctx.beginPath();
  ctx.arc(0, -cell * 0.2, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(0, -cell * 0.17, cell * 0.145, 0, Math.PI * 2);
  ctx.fill();
  const fx = Math.cos(player.facing) * cell * 0.045;
  const fy = Math.sin(player.facing) * cell * 0.04;
  ctx.fillStyle = '#2b1c10';
  ctx.beginPath();
  ctx.arc(-cell * 0.055 + fx, -cell * 0.18 + fy, 2.2, 0, Math.PI * 2);
  ctx.arc(cell * 0.055 + fx, -cell * 0.18 + fy, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Held lantern, swung toward facing.
  const lx = Math.cos(player.facing) * cell * 0.34;
  const ly = cell * 0.08 + Math.sin(player.facing) * cell * 0.12 + Math.sin(time * 5) * 1.5;
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cell * 0.14, cell * 0.05);
  ctx.lineTo(lx, ly - cell * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#2b2118';
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.14, cell * 0.22, cell * 0.3, 4);
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = oilRatio > 0.12 ? '#ffd97a' : '#ff8a5a';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.ellipse(lx, ly + cell * 0.01, cell * 0.06, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return { cx, cy };
}

export function drawMazeScene(ctx, run, state, theme, view, time, unlocked) {
  const { rect } = view;
  ctx.save();
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.clip();
  ctx.fillStyle = theme.fog;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawFloorAndWalls(ctx, run, state, theme, view, time);
  // Click-to-walk path preview.
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((c, i) => {
      const p = cellToScreen(view, c.x, c.y);
      const cx = p.x + view.cell / 2;
      const cy = p.y + view.cell / 2;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.restore();
  }
  // Solution ribbon on the win screen.
  if (state.showSolution && run.solution.length > 1) {
    ctx.save();
    ctx.strokeStyle = theme.exit;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(3, view.cell * 0.12);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = theme.exit;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    run.solution.forEach((c, i) => {
      const p = cellToScreen(view, c.x, c.y);
      const cx = p.x + view.cell / 2;
      const cy = p.y + view.cell / 2;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.restore();
  }
  drawEntities(ctx, run, state, theme, view, time);
  drawExitGate(ctx, run, state, theme, view, time, unlocked);
  for (const sentry of run.sentries) {
    if (!state.fogOn || state.explored.has(run.maze.index(Math.round(sentry.px), Math.round(sentry.py)))) {
      drawSentry(ctx, sentry, theme, view, time);
    }
  }
  const keeperPos = drawKeeper(ctx, state.player, theme, view, time, state.oilRatio);
  state.particles.draw(ctx);
  // Vignette.
  const vg = ctx.createRadialGradient(
    rect.x + rect.w / 2, rect.y + rect.h / 2, rect.h * 0.42,
    rect.x + rect.w / 2, rect.y + rect.h / 2, rect.h * 0.86
  );
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = theme.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.stroke();
  ctx.restore();
  return keeperPos;
}

export function drawMinimap(ctx, run, state, theme, rect, unlocked, ghostCell) {
  const maze = run.maze;
  panel(ctx, rect.x, rect.y, rect.w, rect.h, theme);
  const pad = 12;
  const titleH = 26;
  const availW = rect.w - pad * 2;
  const availH = rect.h - pad * 2 - titleH;
  const cell = Math.min(availW / maze.width, availH / maze.height);
  const ox = rect.x + (rect.w - cell * maze.width) / 2;
  const oy = rect.y + titleH + (availH - cell * maze.height) / 2;
  const exploredRatio = state.explored.size / (maze.width * maze.height);
  drawSans(ctx, 'MAP — fills as you explore', rect.x + pad, rect.y + 16, {
    size: 12, weight: '800', color: theme.muted,
  });
  drawSans(ctx, Math.round(exploredRatio * 100) + '%', rect.x + rect.w - pad, rect.y + 16, {
    size: 13, weight: '800', color: theme.accent, align: 'right',
  });
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const idx = maze.index(x, y);
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (!state.explored.has(idx) && state.fogOn) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(px, py, cell, cell);
        continue;
      }
      ctx.fillStyle = state.visible.has(idx) ? theme.floorAlt : theme.floorSeen;
      ctx.fillRect(px, py, cell, cell);
      const walls = maze.wallAt(x, y);
      ctx.fillStyle = theme.wallTop;
      const t = Math.max(1, cell * 0.22);
      if (walls & 1) ctx.fillRect(px, py, cell, t);
      if (walls & 8) ctx.fillRect(px, py, t, cell);
      if (y === maze.height - 1 && walls & 4) ctx.fillRect(px, py + cell - t, cell, t);
      if (x === maze.width - 1 && walls & 2) ctx.fillRect(px + cell - t, py, t, cell);
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  for (const b of run.braziers) {
    if (state.explored.has(maze.index(b.x, b.y)) || !state.fogOn) {
      dot(b.x, b.y, b.lit ? theme.accent : '#8a7a5f', Math.max(2.4, cell * 0.3));
    }
  }
  for (const k of run.keys) {
    if (!k.taken && state.explored.has(maze.index(k.x, k.y))) {
      dot(k.x, k.y, theme.keyColors[k.kind], Math.max(2.2, cell * 0.28));
    }
  }
  for (const d of run.doors) {
    if (!d.open && state.explored.has(maze.index(d.x, d.y))) {
      ctx.fillStyle = theme.keyColors[d.kind];
      ctx.fillRect(ox + d.x * cell + 1, oy + d.y * cell + 1, cell - 2, cell - 2);
    }
  }
  // Exit always marked: the way out is worth finding, and shown.
  const ex = ox + (run.exit.x + 0.5) * cell;
  const ey = oy + (run.exit.y + 0.5) * cell;
  ctx.save();
  ctx.strokeStyle = unlocked ? theme.exit : theme.danger;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ex, ey, Math.max(4.5, cell * 0.52), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = unlocked ? theme.exit : theme.danger;
  ctx.font = '900 ' + Math.max(8, cell * 0.62) + 'px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', ex, ey + 0.5);
  ctx.restore();
  if (ghostCell) dot(ghostCell.x, ghostCell.y, '#e8f4ff', Math.max(3, cell * 0.36));
  for (const s of run.sentries) {
    if (state.explored.has(maze.index(Math.round(s.px), Math.round(s.py)))) {
      dot(s.px, s.py, theme.danger, Math.max(2.6, cell * 0.32));
    }
  }
  // Player arrow.
  const px = ox + (state.player.px + 0.5) * cell;
  const py = oy + (state.player.py + 0.5) * cell;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.player.facing);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = theme.accent2;
  ctx.lineWidth = 1.6;
  const r = Math.max(4.5, cell * 0.55);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * 0.7, r * 0.62);
  ctx.lineTo(-r * 0.35, 0);
  ctx.lineTo(-r * 0.7, -r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  return exploredRatio;
}

export function drawBar(ctx, x, y, w, h, ratio, color, theme, label, valueText) {
  drawSans(ctx, label, x, y - 9, { size: 11, weight: '800', color: theme.muted });
  if (valueText) {
    drawSans(ctx, valueText, x + w, y - 9, { size: 11, weight: '800', color: theme.text, align: 'right' });
  }
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const fill = clamp(ratio, 0, 1);
  if (fill > 0.01) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, Math.max(h, w * fill), h, h / 2);
    ctx.fill();
  }
  ctx.strokeStyle = theme.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  ctx.restore();
}

export function drawStars(ctx, cx, cy, stars, size, theme) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * size * 1.7;
    ctx.save();
    ctx.translate(x, cy);
    ctx.fillStyle = i < stars ? '#ffd97a' : 'rgba(255,255,255,0.16)';
    ctx.strokeStyle = i < stars ? theme.accent : theme.muted;
    ctx.lineWidth = 1.6;
    if (i < stars) {
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? size : size * 0.45;
      const a = -Math.PI / 2 + (p * Math.PI) / 5;
      const vx = Math.cos(a) * r;
      const vy = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function drawLanternIcon(ctx, cx, cy, size, theme, time) {
  ctx.save();
  ctx.translate(cx, cy);
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 2.4);
  grad.addColorStop(0, 'rgba(255,196,96,0.5)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -size * 0.72, size * 0.34, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#2b2118';
  roundRect(ctx, -size * 0.52, -size * 0.72, size * 1.04, size * 1.44, 8);
  ctx.fill();
  ctx.stroke();
  const flick = Math.sin((time || 0) * 9) * size * 0.05;
  ctx.fillStyle = '#ffd97a';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.ellipse(flick, size * 0.05, size * 0.24, size * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath();
  ctx.ellipse(flick, size * 0.14, size * 0.12, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
  return 'rgb(' + mix.join(',') + ')';
}
