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

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}

function inInnerGrid(x: number, y: number): boolean {
  return x >= 1 && x <= GRID_SIZE - 2 && y >= 1 && y <= GRID_SIZE - 2;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function loadRaidLevel(): number {
  try {
    const raw = localStorage.getItem(RAID_LEVEL_KEY);
    const parsed = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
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

/**
 * Generates a fresh random enemy base scaled to `level`.
 * Guarantees:
 * - All buildings are strictly inside the inner 10x10 area (never on the drop ring).
 * - Zero overlaps and exactly one `core`.
 * - Every generated turret is powered by the core or an active relay (verified via computePowerGrid).
 */
export function generateRandomBase(level: number): BotBase {
  const safeLevel = Math.max(1, Math.floor(level));
  const difficulty: BotBase['difficulty'] =
    safeLevel <= 2 ? 'easy' : safeLevel <= 5 ? 'medium' : 'hard';

  const occupied = new Set<string>();
  const buildings: PlacedBuilding[] = [];
  let uidCounter = 1;

  const place = (typeId: string, x: number, y: number, lvl = 1): boolean => {
    if (!inInnerGrid(x, y)) return false;
    const k = key(x, y);
    if (occupied.has(k)) return false;
    occupied.add(k);
    buildings.push({
      uid: `gen_${safeLevel}_${uidCounter++}`,
      typeId,
      x,
      y,
      level: Math.max(1, Math.min(3, lvl)),
    });
    return true;
  };

  // Scaling knobs per level
  const relayCount = safeLevel <= 2 ? 1 : safeLevel <= 5 ? randInt(1, 2) : Math.min(3, 2 + Math.floor((safeLevel - 6) / 3));
  const turretCount = Math.min(8, 2 + Math.floor(safeLevel * 0.75));
  const storageCount = safeLevel <= 2 ? 1 : 2;
  const mineCount = safeLevel <= 2 ? 0 : safeLevel <= 5 ? 1 : 2;
  const targetWalls = Math.min(20, 4 + safeLevel * 2);

  const turretMaxLevel = safeLevel >= 9 ? 3 : safeLevel >= 4 ? 2 : 1;
  const wallLevel = safeLevel >= 8 ? 3 : safeLevel >= 4 ? 2 : 1;
  const coreLevel = safeLevel >= 7 ? 3 : safeLevel >= 3 ? 2 : 1;

  // 1. Place Core (slightly randomized around center)
  const coreX = randInt(4, 7);
  const coreY = randInt(4, 7);
  place('core', coreX, coreY, coreLevel);

  const powerSources: Array<{ x: number; y: number }> = [{ x: coreX, y: coreY }];

  // 2. Place Relays within powerRadius (3) of existing power sources, keeping them spread out
  for (let r = 0; r < relayCount; r++) {
    const candidates: Array<{ x: number; y: number }> = [];
    for (let x = 2; x <= GRID_SIZE - 3; x++) {
      for (let y = 2; y <= GRID_SIZE - 3; y++) {
        if (occupied.has(key(x, y))) continue;
        const nearSource = powerSources.some((s) => dist(s, { x, y }) <= 2.95);
        const notTooClose = powerSources.every((s) => dist(s, { x, y }) >= 1.9);
        if (nearSource && notTooClose) {
          candidates.push({ x, y });
        }
      }
    }
    if (candidates.length > 0) {
      const chosen = pick(candidates);
      const relayLvl = safeLevel >= 6 ? 2 : 1;
      if (place('relay', chosen.x, chosen.y, relayLvl)) {
        powerSources.push(chosen);
      }
    }
  }

  // 3. Build turret pool scaled to level
  const turretPool: string[] = [];
  for (let i = 0; i < turretCount; i++) {
    const roll = Math.random();
    if (safeLevel <= 2) {
      turretPool.push('turret');
    } else if (safeLevel <= 5) {
      if (roll < 0.55) turretPool.push('turret');
      else if (roll < 0.85) turretPool.push('mortar');
      else turretPool.push('laser');
    } else {
      if (roll < 0.35) turretPool.push('turret');
      else if (roll < 0.68) turretPool.push('mortar');
      else turretPool.push('laser');
    }
  }

  // Collect all valid cells within powerRadius (3) of placed power sources
  const poweredCells = (): Array<{ x: number; y: number }> => {
    const list: Array<{ x: number; y: number }> = [];
    for (let x = 2; x <= GRID_SIZE - 3; x++) {
      for (let y = 2; y <= GRID_SIZE - 3; y++) {
        if (occupied.has(key(x, y))) continue;
        if (powerSources.some((s) => dist(s, { x, y }) <= 2.95)) {
          list.push({ x, y });
        }
      }
    }
    return shuffle(list);
  };

  for (const tType of turretPool) {
    const candidates = poweredCells();
    if (candidates.length === 0) break;
    // Prefer cells slightly separated from existing turrets so layouts feel tactical
    const spaced = candidates.find((c) =>
      buildings
        .filter((b) => b.typeId === 'turret' || b.typeId === 'mortar' || b.typeId === 'laser')
        .every((b) => dist(b, c) >= 1.5)
    );
    const chosen = spaced ?? candidates[0];
    const lvl = turretMaxLevel > 1 && Math.random() < 0.45 ? turretMaxLevel : Math.max(1, turretMaxLevel - 1);
    place(tType, chosen.x, chosen.y, lvl);
  }

  // 4. Place storages near the base
  const storageCandidates: Array<{ x: number; y: number }> = [];
  for (let x = 2; x <= GRID_SIZE - 3; x++) {
    for (let y = 2; y <= GRID_SIZE - 3; y++) {
      if (occupied.has(key(x, y))) continue;
      if (dist({ x, y }, { x: coreX, y: coreY }) <= 4.2) {
        storageCandidates.push({ x, y });
      }
    }
  }
  for (const c of shuffle(storageCandidates).slice(0, storageCount)) {
    place('storage', c.x, c.y, safeLevel >= 5 ? 2 : 1);
  }

  // 5. Place hidden EMP mines near perimeter of the cluster
  const mineCandidates: Array<{ x: number; y: number }> = [];
  for (let x = 1; x <= GRID_SIZE - 2; x++) {
    for (let y = 1; y <= GRID_SIZE - 2; y++) {
      if (occupied.has(key(x, y))) continue;
      const d = dist({ x, y }, { x: coreX, y: coreY });
      if (d >= 2.2 && d <= 4.8) mineCandidates.push({ x, y });
    }
  }
  for (const c of shuffle(mineCandidates).slice(0, mineCount)) {
    place('mine', c.x, c.y, safeLevel >= 7 ? 2 : 1);
  }

  // 6. Place walls around the base using a random tactical archetype
  const archetype = pick(['ring', 'corners', 'cross'] as const);
  const wallCandidates: Array<{ x: number; y: number }> = [];

  for (let x = 1; x <= GRID_SIZE - 2; x++) {
    for (let y = 1; y <= GRID_SIZE - 2; y++) {
      if (occupied.has(key(x, y))) continue;
      const dx = Math.abs(x - coreX);
      const dy = Math.abs(y - coreY);
      const manhattan = dx + dy;

      if (archetype === 'ring') {
        if (Math.max(dx, dy) === 2 || (Math.max(dx, dy) === 3 && Math.random() < 0.45)) {
          wallCandidates.push({ x, y });
        }
      } else if (archetype === 'corners') {
        if ((dx === 2 && dy >= 1 && dy <= 2) || (dy === 2 && dx >= 1 && dx <= 2) || manhattan === 4) {
          wallCandidates.push({ x, y });
        }
      } else {
        // cross / bunker arms
        if (dx === 1 || dy === 1 || (Math.max(dx, dy) === 2 && Math.random() < 0.5)) {
          if (manhattan >= 2 && manhattan <= 4) wallCandidates.push({ x, y });
        }
      }
    }
  }

  for (const c of shuffle(wallCandidates).slice(0, targetWalls)) {
    place('wall', c.x, c.y, wallLevel);
  }

  // 7. Final safety check: verify power grid; remove any unpowered turret just in case
  const grid = computePowerGrid(buildings);
  const cleaned = buildings.filter((b) => !grid.unpoweredTurretUids.has(b.uid));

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
    buildings: cleaned,
  };
}
