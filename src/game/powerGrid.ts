import { getBuildingDef } from './registry';
import type { PlacedBuilding, PowerEdge, PowerGridResult } from './types';

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes the power grid graph using BFS from active `core` nodes through `relay` nodes.
 * - `core` is always powered and supplies power within `powerRadius` (default 3).
 * - `relay` is powered if within `powerRadius` of `core` or another powered `relay`.
 * - Turrets (`category === 'turret'` or `requiresPower === true`) are powered if within `powerRadius` of any active `core` or `relay`.
 */
export function computePowerGrid(buildings: PlacedBuilding[]): PowerGridResult {
  const poweredUids = new Set<string>();
  const unpoweredTurretUids = new Set<string>();
  const edges: PowerEdge[] = [];

  const cores = buildings.filter((b) => b.typeId === 'core');
  const relays = buildings.filter((b) => b.typeId === 'relay');
  const queue: PlacedBuilding[] = [];

  for (const core of cores) {
    poweredUids.add(core.uid);
    queue.push(core);
  }

  // BFS through relays
  while (queue.length > 0) {
    const source = queue.shift()!;
    const sourceDef = getBuildingDef(source.typeId);
    const radius = sourceDef?.powerRadius ?? 3;

    for (const relay of relays) {
      if (poweredUids.has(relay.uid)) continue;
      if (distance(source, relay) <= radius) {
        poweredUids.add(relay.uid);
        edges.push({
          fromUid: source.uid,
          toUid: relay.uid,
          fromX: source.x,
          fromY: source.y,
          toX: relay.x,
          toY: relay.y,
        });
        queue.push(relay);
      }
    }
  }

  // Connect powered consumers (turrets, etc.) to nearest active power source
  const activeSources = buildings.filter(
    (b) => (b.typeId === 'core' || b.typeId === 'relay') && poweredUids.has(b.uid)
  );

  let totalTurrets = 0;
  let poweredTurrets = 0;

  for (const b of buildings) {
    const def = getBuildingDef(b.typeId);
    if (!def) continue;
    const isTurret = def.category === 'turret';
    if (isTurret) totalTurrets++;

    if (!def.requiresPower || b.typeId === 'relay') continue;

    let bestSource: PlacedBuilding | null = null;
    let bestDist = Infinity;

    for (const src of activeSources) {
      const srcRadius = getBuildingDef(src.typeId)?.powerRadius ?? 3;
      const d = distance(src, b);
      if (d <= srcRadius && d < bestDist) {
        bestDist = d;
        bestSource = src;
      }
    }

    if (bestSource) {
      poweredUids.add(b.uid);
      edges.push({
        fromUid: bestSource.uid,
        toUid: b.uid,
        fromX: bestSource.x,
        fromY: bestSource.y,
        toX: b.x,
        toY: b.y,
      });
      if (isTurret) poweredTurrets++;
    } else if (isTurret) {
      unpoweredTurretUids.add(b.uid);
    }
  }

  return {
    poweredUids,
    unpoweredTurretUids,
    edges,
    totalTurrets,
    poweredTurrets,
  };
}
