import { describe, expect, it } from 'vitest';
import { computePowerGrid } from '../src/game/powerGrid';
import { generateRandomBase } from '../src/game/raidGenerator';
import { RAID_TEMPLATES } from '../src/game/raidTemplates';

const ALLOWED_SYMBOLS = new Set(['.', '#', 'C', 'R', 'T', 'M', 'L', 'S', 'E']);

describe('Raid Templates & Generator', () => {
  it('has at least 24 valid 10x10 templates with exactly one core each', () => {
    expect(RAID_TEMPLATES.length).toBeGreaterThanOrEqual(24);
    const ids = new Set<string>();

    for (const tpl of RAID_TEMPLATES) {
      expect(ids.has(tpl.id), `duplicate template id: ${tpl.id}`).toBe(false);
      ids.add(tpl.id);
      expect(tpl.rows.length, `${tpl.id} row count`).toBe(10);

      let coreCount = 0;
      for (const row of tpl.rows) {
        expect(row.length, `${tpl.id} row width`).toBe(10);
        for (const ch of row) {
          expect(ALLOWED_SYMBOLS.has(ch), `${tpl.id} invalid symbol ${ch}`).toBe(true);
          if (ch === 'C') coreCount++;
        }
      }
      expect(coreCount, `${tpl.id} core count`).toBe(1);
    }
  });

  it('generates powered bases and excludes the previous templateId', () => {
    const first = generateRandomBase(3, { difficulty: 'medium' });
    const firstGrid = computePowerGrid(first.buildings);
    expect(firstGrid.unpoweredTurretUids.size).toBe(0);

    const second = generateRandomBase(3, {
      difficulty: 'medium',
      excludeTemplateId: first.templateId,
    });
    expect(second.templateId).not.toBe(first.templateId);
    const secondGrid = computePowerGrid(second.buildings);
    expect(secondGrid.unpoweredTurretUids.size).toBe(0);
  });
});
