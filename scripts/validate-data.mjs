import { computePowerGrid } from '../src/game/powerGrid';
import { ABILITIES, BOTS, BUILDINGS, UNITS, getBuildingDef } from '../src/game/registry';
import { GRID_SIZE } from '../src/game/types';

const errors = [];

function checkUniqueIds(items, label) {
  const seen = new Set();
  for (const item of items) {
    if (!item.id) errors.push(`${label}: missing id`);
    if (seen.has(item.id)) errors.push(`${label}: duplicate id "${item.id}"`);
    seen.add(item.id);
  }
}

checkUniqueIds(BUILDINGS, 'buildings.json');
checkUniqueIds(UNITS, 'units.json');
checkUniqueIds(ABILITIES, 'abilities.json');
checkUniqueIds(BOTS, 'bots.json');

for (const bot of BOTS) {
  const occupied = new Set();
  let coreCount = 0;

  for (const b of bot.buildings) {
    if (!getBuildingDef(b.typeId)) {
      errors.push(`bot "${bot.id}": unknown building typeId "${b.typeId}"`);
    }
    if (b.typeId === 'core') coreCount++;
    if (b.x < 1 || b.x >= GRID_SIZE - 1 || b.y < 1 || b.y >= GRID_SIZE - 1) {
      errors.push(`bot "${bot.id}": building "${b.uid}" at (${b.x},${b.y}) is in outer drop zone or out of bounds`);
    }
    const key = `${b.x},${b.y}`;
    if (occupied.has(key)) {
      errors.push(`bot "${bot.id}": overlapping buildings at (${b.x},${b.y})`);
    }
    occupied.add(key);
  }

  if (coreCount !== 1) {
    errors.push(`bot "${bot.id}": expected 1 core, found ${coreCount}`);
  }

  const grid = computePowerGrid(bot.buildings);
  if (grid.unpoweredTurretUids.size > 0) {
    errors.push(
      `bot "${bot.id}": ${grid.unpoweredTurretUids.size} unpowered turret(s): ${[...grid.unpoweredTurretUids].join(', ')}`
    );
  }
}

if (errors.length > 0) {
  console.error('Data validation failed:');
  for (const err of errors) console.error('  -', err);
  process.exit(1);
}

console.log(
  `Data validation passed: ${BUILDINGS.length} buildings, ${UNITS.length} units, ${ABILITIES.length} abilities, ${BOTS.length} bots.`
);
