import { describe, expect, it } from 'vitest';
import { computePowerGrid } from '../src/game/powerGrid';
import type { PlacedBuilding } from '../src/game/types';

describe('computePowerGrid', () => {
  it('powers turrets connected through relay chains from core', () => {
    const buildings: PlacedBuilding[] = [
      { uid: 'c1', typeId: 'core', x: 5, y: 5, level: 1 },
      { uid: 'r1', typeId: 'relay', x: 3, y: 5, level: 1 },
      { uid: 't1', typeId: 'turret', x: 1, y: 5, level: 1 },
    ];
    const res = computePowerGrid(buildings);
    expect(res.poweredUids.has('c1')).toBe(true);
    expect(res.poweredUids.has('r1')).toBe(true);
    expect(res.poweredUids.has('t1')).toBe(true);
    expect(res.unpoweredTurretUids.size).toBe(0);
    expect(res.poweredTurrets).toBe(1);
  });

  it('marks turrets as unpowered when relay is out of range or missing', () => {
    const buildings: PlacedBuilding[] = [
      { uid: 'c1', typeId: 'core', x: 5, y: 5, level: 1 },
      { uid: 't1', typeId: 'turret', x: 1, y: 5, level: 1 },
    ];
    const res = computePowerGrid(buildings);
    expect(res.poweredUids.has('t1')).toBe(false);
    expect(res.unpoweredTurretUids.has('t1')).toBe(true);
    expect(res.poweredTurrets).toBe(0);
    expect(res.totalTurrets).toBe(1);
  });
});
