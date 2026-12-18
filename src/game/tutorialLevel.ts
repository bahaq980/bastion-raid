import { CURRENT_SCHEMA_VERSION, type BotBase } from './types';

export const TUTORIAL_BOT: BotBase = {
  id: 'tutorial_practice',
  name: 'Тренировочная база',
  difficulty: 'easy',
  trophies: 0,
  rewardAlloy: 60,
  rewardCrystal: 20,
  schemaVersion: CURRENT_SCHEMA_VERSION,
  buildings: [
    { uid: 'tut_core', typeId: 'core', x: 5, y: 5, level: 1 },
    { uid: 'tut_relay', typeId: 'relay', x: 8, y: 5, level: 1 },
    { uid: 'tut_t1', typeId: 'turret', x: 8, y: 3, level: 1 },
    { uid: 'tut_t2', typeId: 'turret', x: 8, y: 7, level: 1 },
    { uid: 'tut_t3', typeId: 'turret', x: 4, y: 5, level: 1 },
    { uid: 'tut_s1', typeId: 'storage', x: 5, y: 3, level: 1 },
    { uid: 'tut_w1', typeId: 'wall', x: 4, y: 4, level: 1 },
    { uid: 'tut_w2', typeId: 'wall', x: 4, y: 6, level: 1 },
  ],
};
