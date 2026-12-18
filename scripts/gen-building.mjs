import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (const arg of argv) {
    if (arg.startsWith('--')) {
      const [k, v] = arg.slice(2).split('=');
      args[k] = v ?? 'true';
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.id || !args.name) {
  console.error('Usage: npm run gen:building -- --id=... --name=... [--hp=400] [--category=turret]');
  process.exit(1);
}

const filePath = path.resolve('src/data/buildings.json');
const buildings = JSON.parse(fs.readFileSync(filePath, 'utf8'));

if (buildings.some((b) => b.id === args.id)) {
  console.error(`Building with id "${args.id}" already exists.`);
  process.exit(1);
}

const hp = Number(args.hp ?? 400);
const category = args.category ?? 'turret';

const newBuilding = {
  id: args.id,
  name: args.name,
  category,
  description: args.desc ?? `Здание ${args.name}`,
  hp,
  costAlloy: Number(args.alloy ?? 90),
  costCrystal: Number(args.crystal ?? 25),
  requiresPower: category === 'turret',
  attackRange: category === 'turret' ? Number(args.range ?? 3.5) : undefined,
  damage: category === 'turret' ? Number(args.dmg ?? 25) : undefined,
  fireInterval: category === 'turret' ? 1.0 : undefined,
  targeting: category === 'turret' ? 'nearest' : undefined,
  maxCount: 8,
  deletable: true,
  color: args.color ?? '#10b981',
  levels: [
    { level: 1, hp, upgradeAlloy: 100, upgradeCrystal: 30 },
    { level: 2, hp: Math.round(hp * 1.3), upgradeAlloy: 180, upgradeCrystal: 60 },
    { level: 3, hp: Math.round(hp * 1.65), upgradeAlloy: 280, upgradeCrystal: 100 },
  ],
};

buildings.push(newBuilding);
fs.writeFileSync(filePath, JSON.stringify(buildings, null, 2) + '\n');
console.log(`Added building "${newBuilding.id}" (${newBuilding.name}) to src/data/buildings.json`);
