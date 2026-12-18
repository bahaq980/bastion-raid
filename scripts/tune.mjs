import fs from 'node:fs';
import path from 'node:path';

const FILES = {
  unit: path.resolve('src/data/units.json'),
  building: path.resolve('src/data/buildings.json'),
  ability: path.resolve('src/data/abilities.json'),
};

const ALIASES = {
  dmg: 'damage',
  range: 'attackRange',
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function listAll() {
  for (const [kind, file] of Object.entries(FILES)) {
    const items = readJson(file);
    console.log(`\n[${kind.toUpperCase()}] (${items.length})`);
    for (const item of items) {
      if (kind === 'unit') {
        console.log(
          `  ${item.id.padEnd(10)} | ${item.name} | cost=${item.cost} hp=${item.hp} dmg=${item.damage} range=${item.range} speed=${item.speed}`
        );
      } else if (kind === 'building') {
        console.log(
          `  ${item.id.padEnd(10)} | ${item.name} | hp=${item.hp} alloy=${item.costAlloy} crystal=${item.costCrystal}` +
            (item.damage ? ` dmg=${item.damage}` : '') +
            (item.attackRange ? ` range=${item.attackRange}` : '')
        );
      } else {
        console.log(
          `  ${item.id.padEnd(10)} | ${item.name} | radius=${item.radius} duration=${item.duration} charges=${item.charges}`
        );
      }
    }
  }
}

function setNested(obj, keyPath, rawValue) {
  const parts = keyPath.split('.');
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    if (curr[p] === undefined || typeof curr[p] !== 'object') {
      throw new Error(`Invalid path "${keyPath}" at "${parts[i]}"`);
    }
    curr = curr[p];
  }
  const lastKey = /^\d+$/.test(parts[parts.length - 1])
    ? Number(parts[parts.length - 1])
    : ALIASES[parts[parts.length - 1]] ?? parts[parts.length - 1];

  const prev = curr[lastKey];
  let next = rawValue;
  if (typeof prev === 'number') {
    next = Number(rawValue);
    if (Number.isNaN(next)) throw new Error(`Expected number for "${keyPath}", got "${rawValue}"`);
  } else if (typeof prev === 'boolean') {
    next = rawValue === 'true';
  } else if (rawValue !== '' && !Number.isNaN(Number(rawValue)) && prev === undefined) {
    next = Number(rawValue);
  }

  curr[lastKey] = next;
  return { key: lastKey, prev, next };
}

const args = process.argv.slice(2);
if (args.includes('--list') || args.length === 0) {
  listAll();
  process.exit(0);
}

const [kind, id, ...updates] = args;
const file = FILES[kind];
if (!file || !id || updates.length === 0) {
  console.error('Usage: npm run tune -- <unit|building|ability> <id> <key=value> [...]');
  console.error('   or: npm run list:data');
  process.exit(1);
}

const items = readJson(file);
const target = items.find((item) => item.id === id);
if (!target) {
  console.error(`Entity "${id}" not found in ${kind}.`);
  process.exit(1);
}

for (const pair of updates) {
  const eqIdx = pair.indexOf('=');
  if (eqIdx === -1) {
    console.error(`Invalid assignment "${pair}", expected key=value`);
    process.exit(1);
  }
  const keyPath = pair.slice(0, eqIdx);
  const rawVal = pair.slice(eqIdx + 1);
  const { prev, next } = setNested(target, keyPath, rawVal);
  console.log(`${kind}.${id}.${keyPath}: ${prev} → ${next}`);
}

fs.writeFileSync(file, JSON.stringify(items, null, 2) + '\n');
