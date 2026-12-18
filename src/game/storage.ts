import { migratePlayerProfile } from './migrations';
import { BOTS } from './registry';
import { CURRENT_SCHEMA_VERSION, type BotBase, type PlayerProfile } from './types';

export interface StorageAdapter {
  loadProfile(): Promise<PlayerProfile>;
  saveProfile(profile: PlayerProfile): Promise<void>;
  listOpponents(): Promise<BotBase[]>;
}

const STORAGE_KEY = 'bastion_raid_profile_v1';

export function createDefaultProfile(): PlayerProfile {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    alloy: 450,
    crystal: 140,
    trophies: 100,
    base: {
      id: 'player_base',
      name: 'Моя база',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      buildings: [
        { uid: 'p_core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 'p_r1', typeId: 'relay', x: 3, y: 5, level: 1 },
        { uid: 'p_t1', typeId: 'turret', x: 3, y: 4, level: 1 },
        { uid: 'p_t2', typeId: 'turret', x: 6, y: 6, level: 1 },
        { uid: 'p_s1', typeId: 'storage', x: 5, y: 3, level: 1 },
        { uid: 'p_w1', typeId: 'wall', x: 4, y: 3, level: 1 },
        { uid: 'p_w2', typeId: 'wall', x: 6, y: 3, level: 1 },
      ],
    },
  };
}

export class LocalStorageAdapter implements StorageAdapter {
  async loadProfile(): Promise<PlayerProfile> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const def = createDefaultProfile();
        await this.saveProfile(def);
        return def;
      }
      return migratePlayerProfile(JSON.parse(raw));
    } catch {
      const def = createDefaultProfile();
      await this.saveProfile(def);
      return def;
    }
  }

  async saveProfile(profile: PlayerProfile): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }

  async listOpponents(): Promise<BotBase[]> {
    return BOTS;
  }
}

export const storage: StorageAdapter = new LocalStorageAdapter();
