import { describe, expect, it } from 'vitest';
import { migrateBaseSnapshot, migratePlayerProfile } from '../src/game/migrations';
import { CURRENT_SCHEMA_VERSION } from '../src/game/types';

describe('migrations', () => {
  it('migrates v0 base snapshot to current schemaVersion', () => {
    const v0 = {
      id: 'legacy_base',
      name: 'Старая база',
      buildings: [{ typeId: 'core', x: 5, y: 5 }],
    };
    const migrated = migrateBaseSnapshot(v0);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.buildings[0].uid).toBe('migrated_0');
    expect(migrated.buildings[0].level).toBe(1);
  });

  it('migrates player profile with defaults', () => {
    const profile = migratePlayerProfile({
      base: { buildings: [{ typeId: 'core', x: 5, y: 5 }] },
    });
    expect(profile.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(profile.alloy).toBe(400);
    expect(profile.crystal).toBe(120);
  });
});
