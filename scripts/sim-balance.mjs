import { BattleEngine } from '../src/game/engine';
import { BOTS, getBotBase, getBuildingDef } from '../src/game/registry';
import { GRID_SIZE } from '../src/game/types';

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

function nearestDropPoint(x, y) {
  const candidates = [
    { x: 0, y },
    { x: GRID_SIZE - 1, y },
    { x, y: 0 },
    { x, y: GRID_SIZE - 1 },
  ];
  let best = candidates[0];
  let bestD = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

const args = parseArgs(process.argv.slice(2));
const botId = args.bot ?? 'fortress';
const runs = Math.max(1, Number(args.runs ?? 50));
const bot = getBotBase(botId) ?? BOTS[0];

let totalDestruction = 0;
let totalStars = 0;
let wins = 0;
let totalDeployed = 0;
let totalSurvived = 0;

for (let i = 0; i < runs; i++) {
  const engine = new BattleEngine(bot, {
    rewardAlloy: bot.rewardAlloy,
    rewardCrystal: bot.rewardCrystal,
    targetTrophies: bot.trophies,
  });

  // Pick a target relay (or core) to focus our tactical breach
  const relays = engine.buildings.filter((b) => b.typeId === 'relay');
  const focusBuilding = relays.length > 0 ? relays[i % relays.length] : engine.buildings[0];
  const entry = focusBuilding ? nearestDropPoint(focusBuilding.x, focusBuilding.y) : { x: 0, y: 5 };

  // Tactical squad: 2 Tanks (8), 2 Sappers (4), 2 Drones (6), 2 Troopers (2) = 20 slots
  const squad = [
    'tank', 'tank',
    'sapper', 'sapper',
    'drone', 'drone',
    'trooper', 'trooper',
  ];

  squad.forEach((unitId, idx) => {
    const jitter = (idx % 3) - 1;
    const dx = entry.x === 0 || entry.x === GRID_SIZE - 1 ? entry.x : Math.max(0, Math.min(GRID_SIZE - 1, entry.x + jitter));
    const dy = entry.y === 0 || entry.y === GRID_SIZE - 1 ? entry.y : Math.max(0, Math.min(GRID_SIZE - 1, entry.y + jitter));
    engine.deployUnit(unitId, dx, dy);
  });

  let empUsed = false;
  let smokeUsed = false;
  const dt = 0.05;

  while (!engine.finished) {
    engine.step(dt);

    // Use EMP on the densest cluster of active powered turrets once units engage
    if (!empUsed && engine.elapsed >= 3.0) {
      const activeTurrets = engine.buildings.filter(
        (b) => !b.destroyed && b.powered && getBuildingDef(b.typeId)?.category === 'turret'
      );
      if (activeTurrets.length > 0) {
        let bestTarget = activeTurrets[0];
        let bestNeighbors = -1;
        for (const t of activeTurrets) {
          const count = activeTurrets.filter((o) => Math.hypot(o.x - t.x, o.y - t.y) <= 2.2).length;
          if (count > bestNeighbors) {
            bestNeighbors = count;
            bestTarget = t;
          }
        }
        engine.useAbility('emp', bestTarget.x, bestTarget.y);
        empUsed = true;
      }
    }

    // Use Smoke on the main group of surviving units
    if (!smokeUsed && engine.elapsed >= 5.5 && engine.units.length > 0) {
      const avgX = engine.units.reduce((s, u) => s + u.x, 0) / engine.units.length;
      const avgY = engine.units.reduce((s, u) => s + u.y, 0) / engine.units.length;
      engine.useAbility('smoke', Math.round(avgX), Math.round(avgY));
      smokeUsed = true;
    }
  }

  const res = engine.getResult();
  totalDestruction += res.destructionPct;
  totalStars += res.stars;
  if (res.stars > 0) wins++;
  totalDeployed += res.unitsDeployed;
  totalSurvived += res.unitsSurvived;
}

console.log(`=== Balance Simulation: ${bot.name} (${bot.id}) | ${runs} runs ===`);
console.log(`Avg Destruction : ${(totalDestruction / runs).toFixed(1)}%`);
console.log(`Avg Stars       : ${(totalStars / runs).toFixed(2)}★`);
console.log(`Win Rate (1★+)  : ${((wins / runs) * 100).toFixed(1)}%`);
console.log(`Unit Survival   : ${((totalSurvived / Math.max(1, totalDeployed)) * 100).toFixed(1)}%`);
