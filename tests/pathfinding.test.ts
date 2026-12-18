import { describe, expect, it } from 'vitest';
import { findPath } from '../src/game/pathfinding';
import { GRID_SIZE } from '../src/game/types';

describe('findPath', () => {
  it('routes ground units around walls', () => {
    const blocked = new Set<number>([
      5 * GRID_SIZE + 4,
      5 * GRID_SIZE + 5,
      5 * GRID_SIZE + 6,
    ]);
    const path = findPath({ x: 5, y: 3 }, { x: 5, y: 7 }, blocked, false);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(4);
    expect(path![path!.length - 1]).toEqual({ x: 5, y: 7 });
  });

  it('allows flying units to ignore walls', () => {
    const blocked = new Set<number>([
      5 * GRID_SIZE + 4,
      5 * GRID_SIZE + 5,
      5 * GRID_SIZE + 6,
    ]);
    const path = findPath({ x: 5, y: 3 }, { x: 5, y: 7 }, blocked, true);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(4);
  });
});
