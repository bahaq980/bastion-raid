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
  console.error('Usage: npm run gen:unit -- --id=... --name=... [--cost=2] [--hp=150] [--dmg=20] [--range=1.5]');
  process.exit(1);
}

const filePath = path.resolve('src/data/units.json');
const units = JSON.parse(fs.readFileSync(filePath, 'utf8'));

if (units.some((u) => u.id === args.id)) {
  console.error(`Unit with id "${args.id}" already exists.`);
  process.exit(1);
}

const newUnit = {
  id: args.id,
  name: args.name,
  description: args.desc ?? `Юнит ${args.name}`,
  cost: Number(args.cost ?? 2),
  hp: Number(args.hp ?? 150),
  damage: Number(args.dmg ?? 20),
  attackInterval: Number(args.interval ?? 1.0),
  range: Number(args.range ?? 1.5),
  speed: Number(args.speed ?? 2.0),
  flying: args.flying === 'true',
  priority: args.priority ?? 'nearest',
  bonusVsTags: [],
  bonusMultiplier: 1,
  color: args.color ?? '#38bdf8',
};

units.push(newUnit);
fs.writeFileSync(filePath, JSON.stringify(units, null, 2) + '\n');
console.log(`Added unit "${newUnit.id}" (${newUnit.name}) to src/data/units.json`);
