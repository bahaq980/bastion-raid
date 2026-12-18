import { GRID_SIZE } from './types';

export interface GridPoint {
  x: number;
  y: number;
}

interface AStarNode {
  x: number;
  y: number;
  g: number;
  f: number;
  parent: AStarNode | null;
}

const DIRS = [
  { dx: 1, dy: 0, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 1, cost: Math.SQRT2 },
  { dx: 1, dy: -1, cost: Math.SQRT2 },
  { dx: -1, dy: 1, cost: Math.SQRT2 },
  { dx: -1, dy: -1, cost: Math.SQRT2 },
];

function key(x: number, y: number): number {
  return y * GRID_SIZE + x;
}

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * A* pathfinding on the 12x12 grid.
 * If `blockedSet` prevents reaching `goal`, returns null so the caller can fall back to attacking a blocking wall.
 */
export function findPath(
  start: GridPoint,
  goal: GridPoint,
  blockedSet: Set<number>,
  flying: boolean
): GridPoint[] | null {
  const sx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(start.x)));
  const sy = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(start.y)));
  const gx = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(goal.x)));
  const gy = Math.max(0, Math.min(GRID_SIZE - 1, Math.round(goal.y)));

  if (sx === gx && sy === gy) {
    return [{ x: gx, y: gy }];
  }

  const open: AStarNode[] = [{ x: sx, y: sy, g: 0, f: heuristic(sx, sy, gx, gy), parent: null }];
  const gScore = new Map<number, number>([[key(sx, sy), 0]]);
  const closed = new Set<number>();

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    const cKey = key(current.x, current.y);

    if (current.x === gx && current.y === gy) {
      const path: GridPoint[] = [];
      let curr: AStarNode | null = current;
      while (curr) {
        path.push({ x: curr.x, y: curr.y });
        curr = curr.parent;
      }
      path.reverse();
      return path.slice(1);
    }

    closed.add(cKey);

    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;

      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;

      // Allow stepping onto the goal tile even if it's a building
      if (!flying && !(nx === gx && ny === gy) && blockedSet.has(nKey)) {
        continue;
      }

      // Prevent diagonal corner cutting through walls
      if (!flying && dir.dx !== 0 && dir.dy !== 0) {
        if (blockedSet.has(key(current.x + dir.dx, current.y)) || blockedSet.has(key(current.x, current.y + dir.dy))) {
          continue;
        }
      }

      const tentativeG = current.g + dir.cost;
      const prevG = gScore.get(nKey) ?? Infinity;
      if (tentativeG < prevG) {
        gScore.set(nKey, tentativeG);
        const f = tentativeG + heuristic(nx, ny, gx, gy);
        const existing = open.find((n) => n.x === nx && n.y === ny);
        if (existing) {
          existing.g = tentativeG;
          existing.f = f;
          existing.parent = current;
        } else {
          open.push({ x: nx, y: ny, g: tentativeG, f, parent: current });
        }
      }
    }
  }

  return null;
}
