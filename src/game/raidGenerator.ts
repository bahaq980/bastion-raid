import { computePowerGrid } from './powerGrid';
import { RAID_TEMPLATES, type RaidDifficulty, type RaidTemplate } from './raidTemplates';
import {
  CURRENT_SCHEMA_VERSION,
  GRID_SIZE,
  type BotBase,
  type PlacedBuilding,
} from './types';

export type { RaidDifficulty } from './raidTemplates';
export type RaidDifficultyChoice = 'auto' | RaidDifficulty;

export interface RaidLevelProgress {
  stars: 1 | 2 | 3;
  difficulty: RaidDifficulty;
}

export type RaidProgressMap = Record<number, RaidLevelProgress>;

export interface GeneratedRaidBase extends BotBase {
  templateId: string;
  raidDifficulty: RaidDifficulty;
}

export const RAID_LEVEL_KEY = 'bastion_raid_level';
export const RAID_DIFFICULTY_KEY = 'bastion_raid_difficulty';
export const RAID_PROGRESS_KEY = 'bastion_raid_progress';

export const DIFFICULTY_MULTIPLIERS: Record<RaidDifficulty, number> = {
  easy: 1.0,
  medium: 1.35,
  hard: 1.75,
  expert: 2.25,
};

export const DIFFICULTY_LABELS: Record<RaidDifficulty, string> = {
  easy: 'Лёгкий',
  medium: 'Средний',
  hard: 'Сложный',
  expert: 'Эксперт',
};

const SYMBOL_TO_TYPE: Record<string, string> = {
  '#': 'wall',
  C: 'core',
  R: 'relay',
  T: 'turret',
  M: 'mortar',
  L: 'laser',
  S: 'storage',
  E: 'mine',
};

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

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function resolveDifficulty(level: number, choice: RaidDifficultyChoice): RaidDifficulty {
  if (choice !== 'auto') return choice;
  const safe = Math.max(1, Math.floor(level));
  if (safe <= 2) return 'easy';
  if (safe <= 5) return 'medium';
  if (safe <= 8) return 'hard';
  return 'expert';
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

export function loadRaidDifficulty(): RaidDifficultyChoice {
  try {
    const raw = localStorage.getItem(RAID_DIFFICULTY_KEY);
    if (raw === 'auto' || raw === 'easy' || raw === 'medium' || raw === 'hard' || raw === 'expert') {
      return raw;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function saveRaidDifficulty(choice: RaidDifficultyChoice): void {
  try {
    localStorage.setItem(RAID_DIFFICULTY_KEY, choice);
  } catch {
    // ignore storage errors
  }
}

export function loadRaidProgress(): RaidProgressMap {
  try {
    const raw = localStorage.getItem(RAID_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as RaidProgressMap;
  } catch {
    return {};
  }
}

export function saveRaidProgress(progress: RaidProgressMap): void {
  try {
    localStorage.setItem(RAID_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export function recordRaidLevelWin(
  progress: RaidProgressMap,
  level: number,
  stars: 1 | 2 | 3,
  difficulty: RaidDifficulty
): RaidProgressMap {
  const prev = progress[level];
  const bestStars = prev && prev.stars > stars ? prev.stars : stars;
  const bestDifficulty = prev && prev.stars > stars ? prev.difficulty : difficulty;
  const next: RaidProgressMap = {
    ...progress,
    [level]: { stars: bestStars, difficulty: bestDifficulty },
  };
  saveRaidProgress(next);
  return next;
}

export function getHighestUnlockedLevel(progress: RaidProgressMap, fallbackLevel = 1): number {
  let maxCompleted = 0;
  for (const [lvlStr, entry] of Object.entries(progress)) {
    const lvl = parseInt(lvlStr, 10);
    if (Number.isFinite(lvl) && entry && entry.stars >= 1 && lvl > maxCompleted) {
      maxCompleted = lvl;
    }
  }
  return Math.max(fallbackLevel, maxCompleted + 1);
}

/** Applies one of the 8 symmetries of a 10x10 square (4 rotations x optional mirror). */
function transformCoord(x: number, y: number, rotation: number, flipX: boolean): { x: number; y: number } {
  const size = GRID_SIZE - 2; // 10
  let tx = flipX ? size - 1 - x : x;
  let ty = y;

  for (let r = 0; r < rotation; r++) {
    const nx = size - 1 - ty;
    const ny = tx;
    tx = nx;
    ty = ny;
  }
  return { x: tx, y: ty };
}

function buildFromTemplate(
  template: RaidTemplate,
  level: number,
  difficulty: RaidDifficulty
): PlacedBuilding[] {
  const rotation = randInt(0, 3);
  const flipX = Math.random() < 0.5;

  const raw: Array<{ typeId: string; x: number; y: number }> = [];
  for (let row = 0; row < template.rows.length; row++) {
    const line = template.rows[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      const typeId = SYMBOL_TO_TYPE[ch];
      if (!typeId) continue;
      const t = transformCoord(col, row, rotation, flipX);
      raw.push({ typeId, x: t.x, y: t.y });
    }
  }

  // Safe shift (±1) only if the entire layout stays strictly inside 0..9 (inner grid 1..10)
  const size = GRID_SIZE - 2;
  let minX = size;
  let maxX = 0;
  let minY = size;
  let maxY = 0;
  for (const item of raw) {
    if (item.x < minX) minX = item.x;
    if (item.x > maxX) maxX = item.x;
    if (item.y < minY) minY = item.y;
    if (item.y > maxY) maxY = item.y;
  }

  const dxOptions = [0];
  if (minX >= 1) dxOptions.push(-1);
  if (maxX <= size - 2) dxOptions.push(1);
  const dyOptions = [0];
  if (minY >= 1) dyOptions.push(-1);
  if (maxY <= size - 2) dyOptions.push(1);

  const shiftX = pick(dxOptions);
  const shiftY = pick(dyOptions);

  // Level scaling based on level number + difficulty
  const diffOffset =
    difficulty === 'easy' ? 0 : difficulty === 'medium' ? 1 : difficulty === 'hard' ? 2 : 3;
  const effScore = level + diffOffset * 2;
  const turretMaxLvl = effScore >= 10 ? 3 : effScore >= 5 ? 2 : 1;
  const wallLvl = effScore >= 9 ? 3 : effScore >= 4 ? 2 : 1;
  const coreLvl = effScore >= 8 ? 3 : effScore >= 3 ? 2 : 1;
  const relayLvl = effScore >= 7 ? 2 : 1;

  let uidCounter = 1;
  const occupied = new Set<string>();
  const buildings: PlacedBuilding[] = [];

  for (const item of raw) {
    const gx = item.x + shiftX + 1;
    const gy = item.y + shiftY + 1;
    if (gx < 1 || gx > GRID_SIZE - 2 || gy < 1 || gy > GRID_SIZE - 2) continue;
    const k = `${gx},${gy}`;
    if (occupied.has(k)) continue;
    occupied.add(k);

    let bLevel = 1;
    if (item.typeId === 'core') bLevel = coreLvl;
    else if (item.typeId === 'relay') bLevel = relayLvl;
    else if (item.typeId === 'wall') bLevel = wallLvl;
    else if (item.typeId === 'storage') bLevel = effScore >= 6 ? 2 : 1;
    else if (item.typeId === 'mine') bLevel = effScore >= 8 ? 2 : 1;
    else if (item.typeId === 'turret' || item.typeId === 'mortar' || item.typeId === 'laser') {
      bLevel =
        turretMaxLvl > 1 && Math.random() < 0.55
          ? turretMaxLvl
          : Math.max(1, turretMaxLvl - 1);
    }

    buildings.push({
      uid: `gen_${level}_${uidCounter++}`,
      typeId: item.typeId,
      x: gx,
      y: gy,
      level: Math.max(1, Math.min(3, bLevel)),
    });
  }

  return buildings;
}

export interface GenerateBaseOptions {
  difficulty?: RaidDifficultyChoice;
  excludeTemplateId?: string;
}

/**
 * Generates a varied tactical enemy base from 24 handcrafted templates (6 per difficulty)
 * with 8 square symmetries and safe ±1 shifting.
 */
export function generateRandomBase(
  level: number,
  options: GenerateBaseOptions = {}
): GeneratedRaidBase {
  const safeLevel = Math.max(1, Math.floor(level));
  const raidDifficulty = resolveDifficulty(safeLevel, options.difficulty ?? 'auto');
  const pool = RAID_TEMPLATES.filter((t) => t.difficulty === raidDifficulty);
  const filtered =
    options.excludeTemplateId && pool.length > 1
      ? pool.filter((t) => t.id !== options.excludeTemplateId)
      : pool;
  const chosen = pick(filtered.length > 0 ? filtered : pool);

  const buildings = buildFromTemplate(chosen, safeLevel, raidDifficulty);

  // Safety check: ensure every turret is powered by core or an active relay
  const grid = computePowerGrid(buildings);
  const cleaned = buildings.filter((b) => !grid.unpoweredTurretUids.has(b.uid));

  const mult = DIFFICULTY_MULTIPLIERS[raidDifficulty];
  const baseBotDifficulty: BotBase['difficulty'] =
    raidDifficulty === 'expert' ? 'hard' : raidDifficulty;

  const trophies = Math.round((80 + safeLevel * 40) * mult);
  const rewardAlloy = Math.round((140 + safeLevel * 42) * mult);
  const rewardCrystal = Math.round((25 + safeLevel * 11) * mult);

  const name = `${pick(NAME_PREFIXES)} «${chosen.name}» · Ур. ${safeLevel}`;

  return {
    id: `random_lvl_${safeLevel}_${Date.now()}`,
    templateId: chosen.id,
    raidDifficulty,
    name,
    difficulty: baseBotDifficulty,
    trophies,
    rewardAlloy,
    rewardCrystal,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    buildings: cleaned,
  };
}
