import { getBuildingDef } from './registry';
import { CURRENT_SCHEMA_VERSION, GRID_SIZE, type BotBase, type PlacedBuilding } from './types';

interface CompactBuilding {
  type: string;
  x: number;
  y: number;
  level: number;
}

interface SharePayload {
  name: string;
  buildings: CompactBuilding[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeBaseCode(name: string, buildings: PlacedBuilding[]): string {
  const payload: SharePayload = {
    name: name.trim() || 'База друга',
    buildings: buildings.map((b) => ({
      type: b.typeId,
      x: b.x,
      y: b.y,
      level: b.level,
    })),
  };
  return `BR1:${toBase64Url(JSON.stringify(payload))}`;
}

export function buildShareUrl(name: string, buildings: PlacedBuilding[]): string {
  const code = encodeBaseCode(name, buildings);
  return `${window.location.origin}${window.location.pathname}?base=${encodeURIComponent(code)}`;
}

export function decodeBaseCode(
  input: string
): { ok: true; bot: BotBase } | { ok: false; error: string } {
  try {
    let raw = input.trim();
    if (!raw) return { ok: false, error: 'Введите код или ссылку базы' };

    if (raw.includes('?')) {
      const url = new URL(raw, 'http://localhost');
      const param = url.searchParams.get('base');
      if (!param) return { ok: false, error: 'В ссылке отсутствует параметр ?base=' };
      raw = param.trim();
    }

    if (!raw.startsWith('BR1:')) {
      return { ok: false, error: 'Неверный формат кода (ожидается BR1:...)' };
    }

    const json = fromBase64Url(raw.slice(4));
    const parsed = JSON.parse(json) as SharePayload;
    if (!parsed || !Array.isArray(parsed.buildings)) {
      return { ok: false, error: 'Повреждённые данные базы' };
    }

    const occupied = new Set<string>();
    const counts = new Map<string, number>();
    let coreCount = 0;
    let powerScore = 0;
    const buildings: PlacedBuilding[] = [];

    for (let i = 0; i < parsed.buildings.length; i++) {
      const b = parsed.buildings[i];
      if (!b || typeof b.type !== 'string') {
        return { ok: false, error: `Неизвестное здание: ${String(b?.type)}` };
      }
      const def = getBuildingDef(b.type);
      if (!def) {
        return { ok: false, error: `Неизвестное здание: ${String(b.type)}` };
      }
      if (
        typeof b.x !== 'number' ||
        typeof b.y !== 'number' ||
        !Number.isInteger(b.x) ||
        !Number.isInteger(b.y) ||
        b.x < 1 ||
        b.x >= GRID_SIZE - 1 ||
        b.y < 1 ||
        b.y >= GRID_SIZE - 1
      ) {
        return { ok: false, error: 'Координаты здания выходят за допустимую зону' };
      }
      const key = `${b.x},${b.y}`;
      if (occupied.has(key)) {
        return { ok: false, error: 'Обнаружено наложение зданий' };
      }
      occupied.add(key);

      const nextCount = (counts.get(b.type) ?? 0) + 1;
      if (nextCount > def.maxCount) {
        return { ok: false, error: `Превышен лимит «${def.name}» (макс. ${def.maxCount})` };
      }
      counts.set(b.type, nextCount);

      if (b.type === 'core') coreCount++;
      const safeLevel =
        typeof b.level === 'number' && Number.isFinite(b.level)
          ? Math.max(1, Math.min(3, Math.floor(b.level)))
          : 1;

      if (def.category === 'turret') powerScore += 20 * safeLevel;
      else if (b.type === 'relay') powerScore += 8 * safeLevel;
      else if (b.type === 'mine') powerScore += 10 * safeLevel;
      else if (b.type === 'wall') powerScore += 3 * safeLevel;
      else if (b.type === 'core') powerScore += 25 * safeLevel;

      buildings.push({
        uid: `friend_${i}`,
        typeId: b.type,
        x: b.x,
        y: b.y,
        level: safeLevel,
      });
    }

    if (coreCount !== 1) {
      return { ok: false, error: 'На базе должно быть ровно одно Ядро (core)' };
    }

    const difficulty: BotBase['difficulty'] =
      powerScore >= 220 ? 'hard' : powerScore >= 110 ? 'medium' : 'easy';
    const rewardAlloy = Math.round(Math.min(480, Math.max(80, 60 + powerScore * 1.15)));
    const rewardCrystal = Math.round(Math.min(180, Math.max(25, 20 + powerScore * 0.4)));
    const trophies = Math.round(Math.min(420, Math.max(80, 70 + powerScore * 0.9)));

    return {
      ok: true,
      bot: {
        id: 'friend_challenge',
        name: `Вызов друга: ${parsed.name || 'База'}`,
        difficulty,
        trophies,
        rewardAlloy,
        rewardCrystal,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        buildings,
      },
    };
  } catch {
    return { ok: false, error: 'Не удалось прочитать код базы' };
  }
}
