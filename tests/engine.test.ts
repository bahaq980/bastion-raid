import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../src/game/engine';
import type { BaseSnapshot } from '../src/game/types';

function makeBase(buildings: BaseSnapshot['buildings']): BaseSnapshot {
  return {
    id: 'test_base',
    name: 'Test',
    schemaVersion: 1,
    buildings,
  };
}

describe('BattleEngine Mechanics', () => {
  it('blinds turrets inside smoke radius so they cannot shoot', () => {
    const engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 't1', typeId: 'turret', x: 3, y: 5, level: 1 },
      ])
    );

    engine.deployUnit('tank', 0, 5);
    engine.useAbility('smoke', 3, 5);

    for (let i = 0; i < 40; i++) engine.step(0.05); // 2.0s inside smoke duration (3.5s)
    expect(engine.projectiles.length).toBe(0);
    expect(engine.units[0].hp).toBe(engine.units[0].maxHp);
  });

  it('ignores flying drones on ground EMP mines', () => {
    const engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 'm1', typeId: 'mine', x: 2, y: 5, level: 1 },
      ])
    );

    engine.deployUnit('drone', 0, 5);
    for (let i = 0; i < 40; i++) engine.step(0.05);

    const mine = engine.buildings.find((b) => b.uid === 'm1')!;
    expect(mine.triggered).toBe(false);
    expect(engine.units[0].stunTimer).toBe(0);
  });

  it('triggers ground EMP mines on ground units', () => {
    const engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 'm1', typeId: 'mine', x: 1, y: 5, level: 1 },
      ])
    );

    engine.deployUnit('trooper', 0, 5);
    for (let i = 0; i < 15; i++) engine.step(0.05);

    const mine = engine.buildings.find((b) => b.uid === 'm1')!;
    expect(mine.triggered).toBe(true);
    expect(engine.units[0].stunTimer).toBeGreaterThan(0);
  });

  it('scales storage bonus loot by storage level', () => {
    const lv1Engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 's1', typeId: 'storage', x: 4, y: 5, level: 1 },
      ]),
      { rewardAlloy: 100, rewardCrystal: 50 }
    );
    const lv3Engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 's1', typeId: 'storage', x: 4, y: 5, level: 3 },
      ]),
      { rewardAlloy: 100, rewardCrystal: 50 }
    );

    lv1Engine.buildings.find((b) => b.uid === 's1')!.destroyed = true;
    lv3Engine.buildings.find((b) => b.uid === 's1')!.destroyed = true;

    expect(lv3Engine.getResult().lootAlloy).toBeGreaterThan(lv1Engine.getResult().lootAlloy);
    expect(lv3Engine.getResult().lootCrystal).toBeGreaterThan(lv1Engine.getResult().lootCrystal);
  });

  it('cuts power to all downstream turrets when EMP stuns the core and restores after EMP ends', () => {
    const engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 'r1', typeId: 'relay', x: 2, y: 5, level: 1 },
        { uid: 't1', typeId: 'turret', x: 1, y: 3, level: 1 }, // far from core EMP blast
      ])
    );

    expect(engine.buildings.find((b) => b.uid === 't1')!.powered).toBe(true);
    engine.useAbility('emp', 5, 5); // hits core only (distance to r1 is 3, to t1 is ~4.5)

    expect(engine.buildings.find((b) => b.uid === 'r1')!.powered).toBe(false);
    expect(engine.buildings.find((b) => b.uid === 't1')!.powered).toBe(false);
    expect(engine.powerEdges.length).toBe(0);

    // Advance past 4.0s EMP duration
    for (let i = 0; i < 85; i++) engine.step(0.05);

    expect(engine.buildings.find((b) => b.uid === 'r1')!.powered).toBe(true);
    expect(engine.buildings.find((b) => b.uid === 't1')!.powered).toBe(true);
  });

  it('cuts power only to turrets fed through an EMP-stunned relay', () => {
    const engine = new BattleEngine(
      makeBase([
        { uid: 'core', typeId: 'core', x: 5, y: 5, level: 1 },
        { uid: 't_direct', typeId: 'turret', x: 6, y: 5, level: 1 },
        { uid: 'r1', typeId: 'relay', x: 2, y: 5, level: 1 },
        { uid: 't_relay', typeId: 'turret', x: 1, y: 3, level: 1 },
      ])
    );

    engine.useAbility('emp', 2, 5); // stuns r1, NOT core or t_direct

    expect(engine.buildings.find((b) => b.uid === 't_direct')!.powered).toBe(true);
    expect(engine.buildings.find((b) => b.uid === 't_relay')!.powered).toBe(false);
  });
});
