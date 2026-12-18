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
    let coreCount = 0;
    const buildings: PlacedBuilding[] = [];

    for (let i = 0; i < parsed.buildings.length; i++) {
      const b = parsed.buildings[i];
      if (!b || typeof b.type !== 'string' || !getBuildingDef(b.type)) {
        return { ok: false, error: `Неизвестное здание: ${String(b?.type)}` };
      }
      if (
        typeof b.x !== 'number' ||
        typeof b.y !== 'number' ||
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
      if (b.type === 'core') coreCount++;
      buildings.push({
        uid: `friend_${i}`,
        typeId: b.type,
        x: b.x,
        y: b.y,
        level: typeof b.level === 'number' && b.level >= 1 ? Math.min(3, b.level) : 1,
      });
    }

    if (coreCount !== 1) {
      return { ok: false, error: 'На базе должно быть ровно одно Ядро (core)' };
    }

    return {
      ok: true,
      bot: {
        id: 'friend_challenge',
        name: `Вызов друга: ${parsed.name || 'База'}`,
        difficulty: 'medium',
        trophies: 250,
        rewardAlloy: 260,
        rewardCrystal: 90,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        buildings,
      },
    };
  } catch {
    return { ok: false, error: 'Не удалось прочитать код базы' };
  }
}
