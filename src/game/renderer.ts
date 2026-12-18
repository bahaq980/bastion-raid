import { computePowerGrid } from './powerGrid';
import { getBuildingDef, getUnitDef } from './registry';
import {
  GRID_SIZE,
  type PlacedBuilding,
  type PowerEdge,
  type SimBuilding,
  type SimEffect,
  type SimProjectile,
  type SimUnit,
} from './types';

export interface RenderState {
  mode: 'build' | 'scout' | 'raid';
  buildings: Array<PlacedBuilding | SimBuilding>;
  powerEdges: PowerEdge[];
  poweredUids: Set<string>;
  unpoweredTurretUids?: Set<string>;
  units?: SimUnit[];
  projectiles?: SimProjectile[];
  effects?: SimEffect[];
  hoverCell?: { x: number; y: number } | null;
  selectedUid?: string | null;
  selectedUnitUids?: Set<string>;
  abilityPreview?: { radius: number; color: string } | null;
  showDropZone?: boolean;
  timeSec: number;
  shakeIntensity?: number;
}

const MAX_RENDER_EFFECTS = 60;

interface GridCache {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  showDropZone: boolean;
}

let gridCache: GridCache | null = null;

function getStaticGridCanvas(width: number, height: number, showDropZone: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (
    gridCache &&
    gridCache.width === width &&
    gridCache.height === height &&
    gridCache.showDropZone === showDropZone
  ) {
    return gridCache.canvas;
  }

  const offscreen = gridCache?.canvas ?? document.createElement('canvas');
  offscreen.width = Math.max(1, Math.floor(width));
  offscreen.height = Math.max(1, Math.floor(height));
  const octx = offscreen.getContext('2d');
  if (!octx) return null;

  const cellSize = Math.min(width, height) / GRID_SIZE;
  const offsetX = (width - cellSize * GRID_SIZE) / 2;
  const offsetY = (height - cellSize * GRID_SIZE) / 2;

  octx.fillStyle = '#0b0f17';
  octx.fillRect(0, 0, width, height);
  octx.save();
  octx.translate(offsetX, offsetY);

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const isOuter = x === 0 || x === GRID_SIZE - 1 || y === 0 || y === GRID_SIZE - 1;
      if (isOuter) {
        octx.fillStyle = showDropZone ? 'rgba(239, 68, 68, 0.14)' : 'rgba(30, 41, 59, 0.25)';
        octx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }

  octx.strokeStyle = '#1e293b';
  octx.lineWidth = 1;
  for (let i = 0; i <= GRID_SIZE; i++) {
    octx.beginPath();
    octx.moveTo(i * cellSize, 0);
    octx.lineTo(i * cellSize, GRID_SIZE * cellSize);
    octx.stroke();

    octx.beginPath();
    octx.moveTo(0, i * cellSize);
    octx.lineTo(GRID_SIZE * cellSize, i * cellSize);
    octx.stroke();
  }
  octx.restore();

  gridCache = { canvas: offscreen, width, height, showDropZone };
  return offscreen;
}

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
): void {
  const cellSize = Math.min(width, height) / GRID_SIZE;
  const offsetX = (width - cellSize * GRID_SIZE) / 2;
  const offsetY = (height - cellSize * GRID_SIZE) / 2;

  ctx.save();
  const cachedGrid = getStaticGridCanvas(width, height, Boolean(state.showDropZone));
  if (cachedGrid) {
    ctx.drawImage(cachedGrid, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(0, 0, width, height);
  }

  if (state.shakeIntensity && state.shakeIntensity > 0.1) {
    const sx = (Math.random() - 0.5) * state.shakeIntensity * 2;
    const sy = (Math.random() - 0.5) * state.shakeIntensity * 2;
    ctx.translate(sx, sy);
  }

  ctx.translate(offsetX, offsetY);

  // Build wall lookup for seamless wall connections
  const aliveBuildings = state.buildings.filter((b) => !(b as SimBuilding).destroyed);
  const wallSet = new Set<string>();
  for (const b of aliveBuildings) {
    if (b.typeId === 'wall') wallSet.add(`${b.x},${b.y}`);
  }

  // Check if a relay is hovered or selected to highlight dependent turrets
  const hoveredB = state.hoverCell
    ? aliveBuildings.find((b) => b.x === state.hoverCell!.x && b.y === state.hoverCell!.y)
    : undefined;
  const selectedB = state.selectedUid
    ? aliveBuildings.find((b) => b.uid === state.selectedUid)
    : undefined;
  const inspectedRelay =
    hoveredB?.typeId === 'relay' ? hoveredB : selectedB?.typeId === 'relay' ? selectedB : null;

  const dependentTurretUids = new Set<string>();
  if (inspectedRelay) {
    const withoutRelay = aliveBuildings.filter((b) => b.uid !== inspectedRelay.uid);
    const simulatedGrid = computePowerGrid(withoutRelay);
    for (const uid of simulatedGrid.unpoweredTurretUids) {
      if (state.poweredUids.has(uid)) {
        dependentTurretUids.add(uid);
      }
    }
  }

  // Pulsing power edges
  const pulse = 0.55 + 0.35 * Math.sin(state.timeSec * 4);
  for (const edge of state.powerEdges) {
    ctx.save();
    ctx.strokeStyle = `rgba(245, 158, 11, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo((edge.fromX + 0.5) * cellSize, (edge.fromY + 0.5) * cellSize);
    ctx.lineTo((edge.toX + 0.5) * cellSize, (edge.toY + 0.5) * cellSize);
    ctx.stroke();
    ctx.restore();
  }

  // Buildings
  for (const b of aliveBuildings) {
    const simB = b as SimBuilding;
    const def = getBuildingDef(b.typeId);
    if (!def) continue;

    if ((state.mode === 'scout' || state.mode === 'raid') && def.hiddenUntilTriggered && !simB.triggered) {
      continue;
    }

    const cx = (b.x + 0.5) * cellSize;
    const cy = (b.y + 0.5) * cellSize;
    const isPowered = state.poweredUids.has(b.uid);
    const isUnpoweredTurret =
      state.unpoweredTurretUids?.has(b.uid) || (def.category === 'turret' && !isPowered);
    const isEmped = (simB.empTimer ?? 0) > 0;
    const isSmoked =
      def.category === 'turret' &&
      (state.effects?.some(
        (fx) => fx.kind === 'smoke' && Math.hypot(b.x - fx.x, b.y - fx.y) <= fx.radius
      ) ?? false);
    const isSelected = state.selectedUid === b.uid;
    const isDependent = dependentTurretUids.has(b.uid);

    ctx.save();
    if (isUnpoweredTurret || isEmped || isSmoked) {
      ctx.globalAlpha = 0.4;
    }

    const r = cellSize * 0.38;

    if (b.typeId === 'core') {
      // Octagonal reactor with rotating ring
      drawPolygon(ctx, cx, cy, r * 1.05, 8, Math.PI / 8, '#111827', '#f59e0b', 2.2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.timeSec * 0.7);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.typeId === 'relay') {
      // Transformer with cross insulators + pulsing node
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isPowered ? '#f59e0b' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = isPowered ? '#fbbf24' : '#475569';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.85, cy);
      ctx.lineTo(cx + r * 0.85, cy);
      ctx.moveTo(cx, cy - r * 0.85);
      ctx.lineTo(cx, cy + r * 0.85);
      ctx.stroke();

      ctx.fillStyle = isPowered ? '#10b981' : '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.24 + 0.06 * Math.sin(state.timeSec * 5)), 0, Math.PI * 2);
      ctx.fill();
    } else if (b.typeId === 'wall') {
      // Beveled barrier + seamless connections to adjacent walls
      const half = cellSize * 0.36;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
      ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);

      // Connect to neighbors
      ctx.fillStyle = '#475569';
      if (wallSet.has(`${b.x + 1},${b.y}`)) ctx.fillRect(cx + half - 1, cy - half * 0.6, cellSize * 0.16, half * 1.2);
      if (wallSet.has(`${b.x - 1},${b.y}`)) ctx.fillRect(cx - half - cellSize * 0.16 + 1, cy - half * 0.6, cellSize * 0.16, half * 1.2);
      if (wallSet.has(`${b.x},${b.y + 1}`)) ctx.fillRect(cx - half * 0.6, cy + half - 1, half * 1.2, cellSize * 0.16);
      if (wallSet.has(`${b.x},${b.y - 1}`)) ctx.fillRect(cx - half * 0.6, cy - half - cellSize * 0.16 + 1, half * 1.2, cellSize * 0.16);

      // Rivets
      ctx.fillStyle = '#94a3b8';
      const rv = half * 0.58;
      for (const [rx, ry] of [[-rv, -rv], [rv, -rv], [-rv, rv], [rv, rv]]) {
        ctx.fillRect(cx + rx - 1, cy + ry - 1, 2, 2);
      }
    } else if (b.typeId === 'turret') {
      // Square pedestal + rotating dual-barrel turret
      const pad = r * 0.85;
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = isUnpoweredTurret ? '#ef4444' : '#10b981';
      ctx.lineWidth = 1.8;
      ctx.fillRect(cx - pad, cy - pad, pad * 2, pad * 2);
      ctx.strokeRect(cx - pad, cy - pad, pad * 2, pad * 2);

      const angle = getAimAngle(b, state.units, state.timeSec, 0.6);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, -r * 0.28, r * 0.95, r * 0.18);
      ctx.fillRect(0, r * 0.1, r * 0.95, r * 0.18);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.typeId === 'mortar') {
      // Round concrete platform + thick short barrel
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = isUnpoweredTurret ? '#ef4444' : '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const angle = getAimAngle(b, state.units, state.timeSec, 0.3);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-r * 0.2, -r * 0.26, r * 0.85, r * 0.52);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.52, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.typeId === 'laser') {
      // Angular railgun + capacitor crystal
      const angle = getAimAngle(b, state.units, state.timeSec, 0.5);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = isUnpoweredTurret ? '#ef4444' : '#ec4899';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 1.05, 0);
      ctx.lineTo(-r * 0.7, -r * 0.7);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r * 0.7, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-r * 0.1, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.typeId === 'mine') {
      // Disc with blue lightning
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = `bold ${Math.max(10, Math.round(cellSize * 0.28))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡', cx, cy + cellSize * 0.1);
    } else if (b.typeId === 'storage') {
      // Twin resource tanks with amber/sky stripe
      const w = r * 0.72;
      const h = r * 1.35;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.fillRect(cx - w - 1, cy - h / 2, w, h);
      ctx.strokeRect(cx - w - 1, cy - h / 2, w, h);
      ctx.fillRect(cx + 1, cy - h / 2, w, h);
      ctx.strokeRect(cx + 1, cy - h / 2, w, h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(cx - w, cy - 2, w * 2, 4);
    }

    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x * cellSize + 2, b.y * cellSize + 2, cellSize - 4, cellSize - 4);
    }

    if (isDependent) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(b.x * cellSize + 3, b.y * cellSize + 3, cellSize - 6, cellSize - 6);
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Level dots in bottom-right corner
    if (b.level > 1) {
      for (let lvl = 0; lvl < b.level; lvl++) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc((b.x + 0.85) * cellSize - lvl * 5, (b.y + 0.86) * cellSize, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Unpowered crossed-out lightning icon
    if (isUnpoweredTurret) {
      ctx.fillStyle = '#ef4444';
      ctx.font = `bold ${Math.max(11, Math.round(cellSize * 0.3))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡', cx, cy + cellSize * 0.1);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 7, cy + 7);
      ctx.stroke();
    }

    if (state.mode === 'raid' && typeof simB.hp === 'number' && simB.hp < simB.maxHp) {
      drawHpBar(ctx, b.x * cellSize + 4, b.y * cellSize + 2, cellSize - 8, 4, simB.hp / simB.maxHp, '#10b981');
    }

    // EMP stun countdown arc & badge on turrets
    if (state.mode === 'raid' && isEmped && simB.empTimer > 0) {
      const empRatio = Math.max(0, Math.min(1, simB.empTimer / 4));
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * empRatio);
      ctx.stroke();
      ctx.restore();
      drawTimerBadge(ctx, cx, cy - cellSize * 0.44, `${simB.empTimer.toFixed(1)}с`, '#f59e0b');
    }
  }

  // Hover range preview (including mortar dead-zone & mine trigger radius)
  if (state.hoverCell) {
    const { x, y } = state.hoverCell;
    if (x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE) {
      const hovered = aliveBuildings.find((b) => b.x === x && b.y === y);
      if (hovered) {
        const def = getBuildingDef(hovered.typeId);
        const range = def?.attackRange ?? def?.powerRadius ?? def?.triggerRadius;
        if (range) {
          ctx.save();
          ctx.strokeStyle =
            def?.category === 'turret'
              ? 'rgba(16, 185, 129, 0.5)'
              : def?.id === 'mine'
              ? 'rgba(168, 85, 247, 0.55)'
              : 'rgba(245, 158, 11, 0.5)';
          ctx.fillStyle =
            def?.category === 'turret'
              ? 'rgba(16, 185, 129, 0.08)'
              : 'rgba(245, 158, 11, 0.08)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc((x + 0.5) * cellSize, (y + 0.5) * cellSize, range * cellSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (def?.minRange) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc((x + 0.5) * cellSize, (y + 0.5) * cellSize, def.minRange * cellSize, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      if (state.abilityPreview) {
        ctx.save();
        ctx.strokeStyle = state.abilityPreview.color;
        ctx.fillStyle = `${state.abilityPreview.color}22`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc((x + 0.5) * cellSize, (y + 0.5) * cellSize, state.abilityPreview.radius * cellSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Units
  if (state.units) {
    const selPulse = 0.65 + 0.35 * Math.sin(state.timeSec * 6);
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      const def = getUnitDef(u.typeId);
      if (!def) continue;
      const cx = (u.x + 0.5) * cellSize;
      const cy = (u.y + 0.5) * cellSize;
      const isSelectedUnit = state.selectedUnitUids?.has(u.uid) ?? false;

      // Dashed line + crosshair to manualTargetUid
      if (isSelectedUnit && u.manualTargetUid) {
        const tgt = aliveBuildings.find((b) => b.uid === u.manualTargetUid);
        if (tgt) {
          const tx = (tgt.x + 0.5) * cellSize;
          const ty = (tgt.y + 0.5) * cellSize;
          ctx.save();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(tx, ty, cellSize * 0.28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Selection ring
      if (isSelectedUnit) {
        ctx.save();
        ctx.strokeStyle = `rgba(34, 211, 238, ${selPulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (u.smokeTimer > 0) ctx.globalAlpha = 0.5;

      if (u.typeId === 'drone') {
        // Offset ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cx + 4, cy + 7, cellSize * 0.22, cellSize * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Quadcopter body + spinning rotors
        const r = cellSize * 0.22;
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - r, cy - r);
        ctx.lineTo(cx + r, cy + r);
        ctx.moveTo(cx + r, cy - r);
        ctx.lineTo(cx - r, cy + r);
        ctx.stroke();

        ctx.fillStyle = '#c4b5fd';
        for (const [rx, ry] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
          ctx.beginPath();
          ctx.arc(cx + rx, cy + ry, cellSize * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.12, 0, Math.PI * 2);
        ctx.fill();
      } else if (u.typeId === 'tank') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(u.facingAngle ?? 0);
        const w = cellSize * 0.56;
        const h = cellSize * 0.44;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-w / 2, -h / 2 - 2, w, 5);
        ctx.fillRect(-w / 2, h / 2 - 3, w, 5);
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-w * 0.4, -h * 0.35, w * 0.8, h * 0.7);
        ctx.strokeRect(-w * 0.4, -h * 0.35, w * 0.8, h * 0.7);
        ctx.fillStyle = '#93c5fd';
        ctx.fillRect(0, -2, w * 0.45, 4);
        ctx.restore();
      } else if (u.typeId === 'sapper') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(u.facingAngle ?? 0);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, cellSize * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-cellSize * 0.24, -cellSize * 0.12, cellSize * 0.14, cellSize * 0.24);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(u.facingAngle ?? 0);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, cellSize * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(2, -2, cellSize * 0.18, 3);
        ctx.restore();
      }

      // Stunned rotating blue spark ring
      if (u.stunTimer > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.32, state.timeSec * 6, state.timeSec * 6 + Math.PI * 1.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();

      drawHpBar(ctx, cx - cellSize * 0.32, cy - cellSize * 0.4, cellSize * 0.64, 3.5, u.hp / u.maxHp, '#38bdf8');
      if (u.stunTimer > 0) {
        drawTimerBadge(ctx, cx, cy - cellSize * 0.56, `${u.stunTimer.toFixed(1)}с`, '#38bdf8');
      } else if (u.smokeTimer > 0) {
        drawTimerBadge(ctx, cx, cy - cellSize * 0.56, `${u.smokeTimer.toFixed(1)}с`, '#cbd5e1');
      }
    }
  }

  // Projectiles
  if (state.projectiles) {
    for (const p of state.projectiles) {
      if (p.kind === 'laser') {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo((p.fromX + 0.5) * cellSize, (p.fromY + 0.5) * cellSize);
        ctx.lineTo((p.toX + 0.5) * cellSize, (p.toY + 0.5) * cellSize);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'mortar') {
        const sx = (p.fromX + 0.5) * cellSize;
        const sy = (p.fromY + 0.5) * cellSize;
        const ex = (p.toX + 0.5) * cellSize;
        const ey = (p.toY + 0.5) * cellSize;
        const gx = sx + (ex - sx) * p.progress;
        const gy = sy + (ey - sy) * p.progress;
        const arcHeight = Math.sin(p.progress * Math.PI) * cellSize * 1.4;

        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(gx, gy - arcHeight, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc((p.x + 0.5) * cellSize, (p.y + 0.5) * cellSize, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Effects (capped)
  if (state.effects) {
    const effects =
      state.effects.length > MAX_RENDER_EFFECTS
        ? state.effects.slice(-MAX_RENDER_EFFECTS)
        : state.effects;
    for (const fx of effects) {
      const alpha = Math.max(0, fx.ttl / fx.maxTtl);
      const cx = (fx.x + 0.5) * cellSize;
      const cy = (fx.y + 0.5) * cellSize;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.kind === 'floating_text' && fx.text) {
        ctx.fillStyle = fx.color;
        ctx.font = `bold ${Math.max(11, Math.round(cellSize * 0.28))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(fx.text, cx, cy - (1 - alpha) * 14);
      } else if (fx.kind === 'emp' || fx.kind === 'explosion') {
        const r = fx.radius * cellSize * (1 - alpha * 0.35);
        ctx.strokeStyle = fx.color;
        ctx.fillStyle = `${fx.color}33`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (fx.kind === 'smoke') {
        const smokeRadius = fx.radius * cellSize;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * alpha);
        ctx.stroke();

        ctx.globalAlpha = Math.max(0.45, alpha);
        drawTimerBadge(ctx, cx, cy, `Дым ${fx.ttl.toFixed(1)}с`, '#e2e8f0');
      } else if (fx.kind === 'hit') {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(cx, cy, fx.radius * cellSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation: number,
  fill: string,
  stroke: string,
  lineWidth: number
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const ang = ((Math.PI * 2) / sides) * i + rotation;
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function getAimAngle(
  b: PlacedBuilding | SimBuilding,
  units: SimUnit[] | undefined,
  timeSec: number,
  scanSpeed: number
): number {
  if (units && units.length > 0) {
    let best: SimUnit | null = null;
    let bestDist = Infinity;
    for (const u of units) {
      if (u.hp <= 0 || u.smokeTimer > 0) continue;
      const d = Math.hypot(u.x - b.x, u.y - b.y);
      if (d < bestDist) {
        bestDist = d;
        best = u;
      }
    }
    if (best) return Math.atan2(best.y - b.y, best.x - b.x);
  }
  return Math.sin(timeSec * scanSpeed + b.x + b.y) * 0.8 - Math.PI / 2;
}

function drawHpBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string
): void {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), h);
}

function drawTimerBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  color: string
): void {
  ctx.save();
  ctx.font = 'bold 10px sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 4;
  const w = metrics.width + padX * 2;
  const h = 14;
  const x = cx - w / 2;
  const y = cy - h / 2;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}
