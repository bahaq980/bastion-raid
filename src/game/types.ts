export const GRID_SIZE = 12;
export const CURRENT_SCHEMA_VERSION = 1;

export type BuildingCategory = 'core' | 'power' | 'defense' | 'turret' | 'trap' | 'economy';
export type TargetingMode = 'nearest' | 'highest_hp';
export type UnitPriority = 'nearest' | 'wall_relay' | 'relay_core';
export type TargetCategory = 'power' | 'turret' | 'wall';

export interface BuildingLevelDef {
  level: number;
  hp: number;
  damage?: number;
  upgradeAlloy: number;
  upgradeCrystal: number;
}

export interface BuildingDef {
  id: string;
  name: string;
  category: BuildingCategory;
  description: string;
  hp: number;
  costAlloy: number;
  costCrystal: number;
  powerRadius?: number;
  requiresPower?: boolean;
  blocksMovement?: boolean;
  attackRange?: number;
  minRange?: number;
  damage?: number;
  fireInterval?: number;
  splashRadius?: number;
  targeting?: TargetingMode;
  triggerRadius?: number;
  stunDuration?: number;
  hiddenUntilTriggered?: boolean;
  lootBonusAlloy?: number;
  lootBonusCrystal?: number;
  maxCount: number;
  deletable: boolean;
  color: string;
  levels: BuildingLevelDef[];
}

export interface UnitDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  hp: number;
  damage: number;
  attackInterval: number;
  range: number;
  speed: number;
  flying: boolean;
  priority: UnitPriority;
  bonusVsTags: string[];
  bonusMultiplier: number;
  color: string;
}

export interface AbilityDef {
  id: string;
  name: string;
  description: string;
  radius: number;
  duration: number;
  charges: number;
  color: string;
}

export interface FeatureFlags {
  enableSound: boolean;
  enable2xSpeed: boolean;
  enableUpgrades: boolean;
  scoutDurationSec: number;
  raidDurationSec: number;
  maxUnitSlots: number;
}

export interface PlacedBuilding {
  uid: string;
  typeId: string;
  x: number;
  y: number;
  level: number;
}

export interface BaseSnapshot {
  id: string;
  name: string;
  schemaVersion: number;
  buildings: PlacedBuilding[];
}

export interface BotBase extends BaseSnapshot {
  difficulty: 'easy' | 'medium' | 'hard';
  trophies: number;
  rewardAlloy: number;
  rewardCrystal: number;
}

export interface PlayerProfile {
  schemaVersion: number;
  alloy: number;
  crystal: number;
  trophies: number;
  base: BaseSnapshot;
}

export interface PowerEdge {
  fromUid: string;
  toUid: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface PowerGridResult {
  poweredUids: Set<string>;
  unpoweredTurretUids: Set<string>;
  edges: PowerEdge[];
  totalTurrets: number;
  poweredTurrets: number;
}

export interface SimBuilding extends PlacedBuilding {
  hp: number;
  maxHp: number;
  powered: boolean;
  empTimer: number;
  fireCooldown: number;
  triggered: boolean;
  destroyed: boolean;
}

export interface SimUnit {
  uid: string;
  typeId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  stunTimer: number;
  smokeTimer: number;
  attackCooldown: number;
  targetUid: string | null;
  manualTargetUid?: string | null;
  targetCategories?: TargetCategory[];
  path: Array<{ x: number; y: number }>;
  repathTimer: number;
  pathGridVersion?: number;
  facingAngle?: number;
  state?: 'idle' | 'moving' | 'attacking' | 'stunned';
  stuckTimer?: number;
}

export interface SimProjectile {
  uid: string;
  kind: 'bullet' | 'mortar' | 'laser';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  x: number;
  y: number;
  progress: number;
  duration: number;
  damage: number;
  splashRadius?: number;
  targetUnitUid?: string;
  color: string;
}

export interface SimEffect {
  uid: string;
  kind: 'explosion' | 'emp' | 'smoke' | 'hit' | 'floating_text';
  x: number;
  y: number;
  radius: number;
  ttl: number;
  maxTtl: number;
  color: string;
  text?: string;
}

export type BattleEventKind = 'shoot' | 'laser' | 'mortar' | 'explosion' | 'emp' | 'smoke' | 'power_down' | 'victory';

export interface BattleResult {
  destructionPct: number;
  stars: 0 | 1 | 2 | 3;
  coreDestroyed: boolean;
  lootAlloy: number;
  lootCrystal: number;
  trophyDelta: number;
  durationSec: number;
  unitsDeployed: number;
  unitsSurvived: number;
}
