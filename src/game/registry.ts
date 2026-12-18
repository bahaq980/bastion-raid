import buildingsData from '../data/buildings.json';
import unitsData from '../data/units.json';
import abilitiesData from '../data/abilities.json';
import featureFlagsData from '../data/featureFlags.json';
import botsData from '../data/bots.json';
import type {
  AbilityDef,
  BotBase,
  BuildingDef,
  FeatureFlags,
  UnitDef,
} from './types';

export const BUILDINGS: BuildingDef[] = buildingsData as BuildingDef[];
export const UNITS: UnitDef[] = unitsData as UnitDef[];
export const ABILITIES: AbilityDef[] = abilitiesData as AbilityDef[];
export const FEATURE_FLAGS: FeatureFlags = featureFlagsData as FeatureFlags;
export const BOTS: BotBase[] = botsData as BotBase[];

const buildingMap = new Map<string, BuildingDef>(BUILDINGS.map((b) => [b.id, b]));
const unitMap = new Map<string, UnitDef>(UNITS.map((u) => [u.id, u]));
const abilityMap = new Map<string, AbilityDef>(ABILITIES.map((a) => [a.id, a]));
const botMap = new Map<string, BotBase>(BOTS.map((b) => [b.id, b]));

export function getBuildingDef(id: string): BuildingDef | undefined {
  return buildingMap.get(id);
}

export function getUnitDef(id: string): UnitDef | undefined {
  return unitMap.get(id);
}

export function getAbilityDef(id: string): AbilityDef | undefined {
  return abilityMap.get(id);
}

export function getBotBase(id: string): BotBase | undefined {
  return botMap.get(id);
}

export function getBuildingStatsAtLevel(typeId: string, level: number): { hp: number; damage: number } {
  const def = getBuildingDef(typeId);
  if (!def) return { hp: 100, damage: 0 };
  const lvl = def.levels.find((l) => l.level === level) ?? def.levels[0];
  return {
    hp: lvl?.hp ?? def.hp,
    damage: lvl?.damage ?? def.damage ?? 0,
  };
}
