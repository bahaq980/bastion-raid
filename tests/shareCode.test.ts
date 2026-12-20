import { describe, expect, it } from 'vitest';
import { decodeBaseCode, encodeBaseCode } from '../src/game/shareCode';
import type { PlacedBuilding } from '../src/game/types';

function encodeRawPayload(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `BR1:${b64}`;
}

describe('Share Code Encoding & Validation', () => {
  it('round-trips a valid base code cleanly', () => {
    const buildings: PlacedBuilding[] = [
      { uid: 'c', typeId: 'core', x: 5, y: 5, level: 2 },
      { uid: 't', typeId: 'turret', x: 5, y: 4, level: 1 },
    ];
    const code = encodeBaseCode('Тест', buildings);
    const res = decodeBaseCode(code);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.bot.buildings.length).toBe(2);
      expect(res.bot.name).toContain('Тест');
    }
  });

  it('rejects codes exceeding building maxCount limits', () => {
    const spamLasers = Array.from({ length: 10 }, (_, i) => ({
      type: 'laser',
      x: 1 + (i % 8),
      y: 2 + Math.floor(i / 8),
      level: 3,
    }));
    const code = encodeRawPayload({
      name: 'Cheat',
      buildings: [{ type: 'core', x: 5, y: 5, level: 1 }, ...spamLasers],
    });
    const res = decodeBaseCode(code);
    expect(res.ok).toBe(false);
  });

  it('floors float levels and scales rewards by defense strength', () => {
    const weakCode = encodeRawPayload({
      name: 'Weak',
      buildings: [{ type: 'core', x: 5, y: 5, level: 1.9 }],
    });
    const strongCode = encodeRawPayload({
      name: 'Strong',
      buildings: [
        { type: 'core', x: 5, y: 5, level: 3 },
        { type: 'laser', x: 4, y: 5, level: 3 },
        { type: 'laser', x: 6, y: 5, level: 3 },
        { type: 'mortar', x: 5, y: 4, level: 3 },
      ],
    });

    const weak = decodeBaseCode(weakCode);
    const strong = decodeBaseCode(strongCode);
    expect(weak.ok).toBe(true);
    expect(strong.ok).toBe(true);
    if (weak.ok && strong.ok) {
      expect(weak.bot.buildings[0].level).toBe(1);
      expect(strong.bot.rewardAlloy).toBeGreaterThan(weak.bot.rewardAlloy);
      expect(strong.bot.trophies).toBeGreaterThan(weak.bot.trophies);
    }
  });
});
