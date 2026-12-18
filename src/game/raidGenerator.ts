import { computePowerGrid } from './powerGrid';
import {
  CURRENT_SCHEMA_VERSION,
  GRID_SIZE,
  type BotBase,
  type PlacedBuilding,
} from './types';

export const RAID_LEVEL_KEY = 'bastion_raid_level';

const NAME_PREFIXES = [
  'Аванпост',
  'Сектор',
  'Бастион',
  'Цитадель',
  'Редут',
  'Бункер',
  'Крепость',
  'Узел',
];

const NAME_SUFFIXES = [
  'Альфа',
  'Омега',
  'Север',
  'Вектор',
  'Титан',
  'Импульс',
  'Искра',
  'Кварц',
  'Орион',
  'Базальт',
];

interface Point {
  x: number;
  y: number;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}

function inInnerGrid(x: number, y: number): boolean {
  return x >= 1 && x <= GRID_SIZE - 2 && y >= 1 && y <= GRID_SIZE - 2;
}

export function loadRaidLevel(): number {
  try {
    const raw = localStorage.getItem(RAID_LEVEL_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  } catch {
    return 1;
  }
}

export function saveRaidLevel(level: number): void {
  try {
    localStorage.setItem(RAID_LEVEL_KEY, String(Math.max(1, Math.floor(level))));
  } catch {
    // ignore storage errors
  }
}

function rotateCoord(p: Point, rot: 0 | 1 | 2 | 3, mirrorX: boolean): Point {
  const cx = (GRID_SIZE - 1) / 2;
  const cy = (GRID_SIZE - 1) / 2;
  let dx = p.x - cx;
  let dy = p.y - cy;
  if (mirrorX) dx = -dx;

  let rx = dx;
  let ry = dy;
  if (rot === 1) {
    rx = -dy;
    ry = dx;
  } else if (rot === 2) {
    rx = -dx;
    ry = -dy;
  } else if (rot === 3) {
    rx = dy;
    ry = -dx;
  }
  return { x: Math.round(cx + rx), y: Math.round(cy + ry) };
}

function buildRectWalls(x1: number, y1: number, x2: number, y2: number, openings: Point[] = []): Point[] {
  const openSet = new Set(openings.map((o) => key(o.x, o.y)));
  const pts: Point[] = [];
  for (let x = x1; x <= x2; x++) {
    for (let y = y1; y <= y2; y++) {
      if (x === x1 || x === x2 || y === y1 || y === y2) {
        if (!openSet.has(key(x, y))) {
          pts.push({ x, y });
        }
      }
    }
  }
  return pts;
}

function buildRoomWalls(cx: number, cy: number, halfW: number, halfH: number, openings: Point[] = []): Point[] {
  return buildRectWalls(cx - halfW, cy - halfH, cx + halfW, cy + halfH, openings);
}

function pruneIsolatedWalls(buildings: PlacedBuilding[]): PlacedBuilding[] {
  const walls = buildings.filter((b) => b.typeId === 'wall');
  const wallKeys = new Set(walls.map((w) => key(w.x, w.y)));

  return buildings.filter((b) => {
    if (b.typeId !== 'wall') return true;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (wallKeys.has(key(b.x + dx, b.y + dy))) return true;
      }
    }
    return false;
  });
}

function validateBaseLayout(buildings: PlacedBuilding[], level: number): boolean {
  const occupied = new Set<string>();
  let core: PlacedBuilding | null = null;
  let coreCount = 0;

  for (const b of buildings) {
    if (!inInnerGrid(b.x, b.y)) return false;
    const k = key(b.x, b.y);
    if (occupied.has(k)) return false;
    occupied.add(k);
    if (b.typeId === 'core') {
      core = b;
      coreCount++;
    }
  }

  if (coreCount !== 1 || !core) return false;
  if (core.x < 2 || core.x > GRID_SIZE - 3 || core.y < 2 || core.y > GRID_SIZE - 3) return false;

  const grid = computePowerGrid(buildings);
  if (grid.unpoweredTurretUids.size > 0) return false;

  if (level >= 3) {
    const wallKeys = new Set(buildings.filter((b) => b.typeId === 'wall').map((w) => key(w.x, w.y)));
    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];
    let coveredDirs = 0;
    for (const d of dirs) {
      let hasWall = false;
      for (let step = 1; step <= 3; step++) {
        if (wallKeys.has(key(core.x + d.dx * step, core.y + d.dy * step))) {
          hasWall = true;
          break;
        }
      }
      if (hasWall) coveredDirs++;
    }
    const minDirs = level >= 5 ? 4 : 3;
    if (coveredDirs < minDirs) return false;
  }

  return true;
}

function buildArchetype(level: number, rot: 0 | 1 | 2 | 3, mirrorX: boolean): PlacedBuilding[] {
  const buildings: PlacedBuilding[] = [];
  const occupied = new Set<string>();
  let uidCounter = 0;

  const place = (typeId: string, rawX: number, rawY: number, bLevel: number) => {
    const p = rotateCoord({ x: rawX, y: rawY }, rot, mirrorX);
    if (!inInnerGrid(p.x, p.y)) return;
    const k = key(p.x, p.y);
    if (occupied.has(k)) return;
    occupied.add(k);
    uidCounter += 1;
    buildings.push({
      uid: `rg_${uidCounter}`,
      typeId,
      x: p.x,
      y: p.y,
      level: Math.max(1, Math.min(3, bLevel)),
    });
  };

  const bLvl = level >= 7 ? 3 : level >= 4 ? 2 : 1;
  const wallLvl = level >= 6 ? 2 : 1;

  if (level <= 2) {
    // Archetype 1: Outpost (U-shaped bastion around core, 1 relay, 2-3 turrets)
    const walls = buildRoomWalls(5, 5, 2, 2, [
      { x: 5, y: 7 },
      { x: 4, y: 7 },
      { x: 6, y: 7 },
    ]);
    for (const w of walls) place('wall', w.x, w.y, wallLvl);

    place('core', 5, 5, bLvl);
    place('relay', 5, 4, bLvl);
    place('turret', 4, 4, bLvl);
    place('turret', 6, 4, bLvl);
    if (level === 2) place('turret', 5, 6, 1);
    place('storage', 6, 6, 1);
    if (level === 2) place('mine', 5, 8, 1);
  } else if (level <= 4) {
    // Archetype 2: Citadel (closed 5x5 box around core, 1-2 relays, mortar + turrets)
    const walls = buildRoomWalls(5, 5, 2, 2);
    for (const w of walls) place('wall', w.x, w.y, wallLvl);

    place('core', 5, 5, bLvl);
    place('relay', 4, 5, bLvl);
    if (level === 4) place('relay', 6, 5, bLvl);
    place('mortar', 5, 4, bLvl);
    place('turret', 4, 4, bLvl);
    place('turret', 6, 4, bLvl);
    if (level === 4) place('turret', 6, 6, bLvl);
    place('storage', 2, 5, 1);
    place('storage', 8, 5, 1);
    place('mine', 5, 8, 1);
  } else if (level <= 6) {
    // Archetype 3: Double Compartment / Cross (core in inner chamber, relay in walled pocket)
    const outerWalls = buildRectWalls(2, 2, 8, 8, [
      { x: 5, y: 2 },
      { x: 5, y: 8 },
    ]);
    const innerWalls = buildRoomWalls(5, 5, 1, 1, [{ x: 6, y: 5 }]);
    for (const w of [...outerWalls, ...innerWalls]) place('wall', w.x, w.y, wallLvl);
    // Pocket divider around relay
    place('wall', 7, 4, wallLvl);
    place('wall', 7, 6, wallLvl);

    place('core', 5, 5, bLvl);
    place('relay', 7, 5, bLvl);
    place('relay', 3, 5, bLvl);
    place('mortar', 4, 3, bLvl);
    place('laser', 6, 3, bLvl);
    place('turret', 3, 7, bLvl);
    place('turret', 7, 7, bLvl);
    place('storage', 3, 3, 1);
    place('storage', 7, 3, 1);
    place('mine', 5, 2, 1);
    place('mine', 5, 8, 1);
  } else {
    // Archetype 4: Fortress / Labyrinth (2 wall layers, 3 relays with redundant power, full defense mix)
    const outerWalls = buildRectWalls(2, 2, 9, 9, [
      { x: 2, y: 5 },
      { x: 9, y: 6 },
    ]);
    const innerWalls = buildRoomWalls(5, 5, 2, 2);
    for (const w of [...outerWalls, ...innerWalls]) place('wall', w.x, w.y, wallLvl);

    place('core', 5, 5, bLvl);
    place('relay', 4, 5, bLvl);
    place('relay', 7, 5, bLvl);
    place('relay', 5, 7, bLvl);

    place('laser', 5, 4, bLvl);
    place('laser', 6, 6, bLvl);
    place('mortar', 4, 6, bLvl);
    place('mortar', 6, 4, bLvl);
    place('turret', 3, 3, bLvl);
    place('turret', 8, 3, bLvl);
    place('turret', 8, 8, bLvl);

    place('storage', 3, 8, 2);
    place('storage', 8, 5, 2);
    place('mine', 2, 5, 2);
    place('mine', 9, 6, 2);
    place('mine', 5, 1, 2);
  }

  return pruneIsolatedWalls(buildings);
}

export function generateRandomBase(level: number): BotBase {
  const safeLevel = Math.max(1, Math.floor(level));
  const difficulty: BotBase['difficulty'] =
    safeLevel <= 2 ? 'easy' : safeLevel <= 5 ? 'medium' : 'hard';

  let chosen: PlacedBuilding[] | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const rot = (attempt % 4) as 0 | 1 | 2 | 3;
    const mirror = Math.random() < 0.5;
    const candidate = buildArchetype(safeLevel, rot, mirror);
    if (validateBaseLayout(candidate, safeLevel)) {
      chosen = candidate;
      break;
    }
  }

  if (!chosen) {
    chosen = buildArchetype(safeLevel, 0, false);
  }

  const name = `${pick(NAME_PREFIXES)} «${pick(NAME_SUFFIXES)}» · Ур. ${safeLevel}`;
  const trophies = 80 + safeLevel * 45;
  const rewardAlloy = 140 + safeLevel * 45;
  const rewardCrystal = 25 + safeLevel * 12;

  return {
    id: `random_lvl_${safeLevel}_${Date.now()}`,
    name,
    difficulty,
    trophies,
    rewardAlloy,
    rewardCrystal,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    buildings: chosen,
  };
}
