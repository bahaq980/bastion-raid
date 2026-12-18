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
const name = args.name ?? 'Авто-база';
const difficulty = ['easy', 'medium', 'hard'].includes(args.difficulty) ? args.difficulty : 'medium';
const id = args.id ?? `bot_${Date.now()}`;

const filePath = path.resolve('src/data/bots.json');
const bots = JSON.parse(fs.readFileSync(filePath, 'utf8'));

const buildings = [
  { uid: `${id}_core`, typeId: 'core', x: 5, y: 5, level: difficulty === 'hard' ? 2 : 1 },
  { uid: `${id}_r1`, typeId: 'relay', x: 3, y: 5, level: 1 },
  { uid: `${id}_r2`, typeId: 'relay', x: 7, y: 5, level: 1 },
  { uid: `${id}_t1`, typeId: 'turret', x: 3, y: 4, level: 1 },
  { uid: `${id}_t2`, typeId: 'turret', x: 7, y: 4, level: 1 },
  { uid: `${id}_s1`, typeId: 'storage', x: 5, y: 3, level: 1 },
];

if (difficulty !== 'easy') {
  buildings.push(
    { uid: `${id}_m1`, typeId: 'mortar', x: 5, y: 7, level: 1 },
    { uid: `${id}_w1`, typeId: 'wall', x: 4, y: 3, level: 1 },
    { uid: `${id}_w2`, typeId: 'wall', x: 6, y: 3, level: 1 }
  );
}

const newBot = {
  id,
  name,
  difficulty,
  trophies: difficulty === 'hard' ? 500 : difficulty === 'medium' ? 300 : 120,
  rewardAlloy: difficulty === 'hard' ? 450 : difficulty === 'medium' ? 300 : 180,
  rewardCrystal: difficulty === 'hard' ? 160 : difficulty === 'medium' ? 100 : 60,
  schemaVersion: 1,
  buildings,
};

bots.push(newBot);
fs.writeFileSync(filePath, JSON.stringify(bots, null, 2) + '\n');
console.log(`Added bot "${newBot.id}" (${newBot.name}, ${difficulty}) to src/data/bots.json`);
