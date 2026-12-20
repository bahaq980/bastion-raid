import { describe, expect, it } from 'vitest';
import { BUILDINGS, UNITS, ABILITIES } from '../src/game/registry';

describe('Balance & Data Integrity', () => {
  it('ensures every building has strictly increasing HP and non-decreasing damage across levels', () => {
    for (const b of BUILDINGS) {
      expect(b.levels.length).toBeGreaterThanOrEqual(1);
      for (let i = 1; i < b.levels.length; i++) {
        const prev = b.levels[i - 1];
        const curr = b.levels[i];
        expect(curr.level).toBe(prev.level + 1);
        expect(curr.hp, `${b.id} lv${curr.level} hp`).toBeGreaterThan(prev.hp);
        if (typeof prev.damage === 'number' && typeof curr.damage === 'number') {
          expect(curr.damage, `${b.id} lv${curr.level} damage`).toBeGreaterThan(prev.damage);
        }
      }
    }
  });

  it('ensures units and abilities have valid positive parameters', () => {
    for (const u of UNITS) {
      expect(u.cost).toBeGreaterThan(0);
      expect(u.hp).toBeGreaterThan(0);
      expect(u.damage).toBeGreaterThan(0);
      expect(u.range).toBeGreaterThan(0);
      expect(u.speed).toBeGreaterThan(0);
    }

    for (const a of ABILITIES) {
      expect(a.radius).toBeGreaterThan(0);
      expect(a.duration).toBeGreaterThan(0);
      expect(a.charges).toBeGreaterThan(0);
    }
  });
});
