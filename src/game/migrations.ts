import { CURRENT_SCHEMA_VERSION, type BaseSnapshot, type PlayerProfile } from './types';

export function migrateBaseSnapshot(raw: unknown): BaseSnapshot {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid base snapshot');
  }
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 0;

  let buildings = Array.isArray(obj.buildings) ? obj.buildings : [];

  if (version < 1) {
    // v0 -> v1: ensure uid, level, and normalize legacy typeId aliases if any
    buildings = buildings.map((b: Record<string, unknown>, idx: number) => ({
      uid: typeof b.uid === 'string' ? b.uid : `migrated_${idx}`,
      typeId: typeof b.typeId === 'string' ? b.typeId : 'wall',
      x: typeof b.x === 'number' ? b.x : 5,
      y: typeof b.y === 'number' ? b.y : 5,
      level: typeof b.level === 'number' && b.level >= 1 ? b.level : 1,
    }));
  }

  return {
    id: typeof obj.id === 'string' ? obj.id : 'player_base',
    name: typeof obj.name === 'string' ? obj.name : 'Моя база',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    buildings: buildings as BaseSnapshot['buildings'],
  };
}

export function migratePlayerProfile(raw: unknown): PlayerProfile {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid player profile');
  }
  const obj = raw as Record<string, unknown>;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    alloy: typeof obj.alloy === 'number' ? obj.alloy : 400,
    crystal: typeof obj.crystal === 'number' ? obj.crystal : 120,
    trophies: typeof obj.trophies === 'number' ? obj.trophies : 100,
    base: migrateBaseSnapshot(obj.base),
  };
}
