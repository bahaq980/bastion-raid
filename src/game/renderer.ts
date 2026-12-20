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
  selectedUids?: Set<string>;
  selectedUnitUids?: Set<string>;
  selectionBox?: { startX: number; startY: number; endX: number; endY: number } | null;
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

  // Deep tactical slate-navy gradient backdrop
  const bgGrad = octx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    cellSize * 0.8,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  bgGrad.addColorStop(0, '#131d31');
  bgGrad.addColorStop(0.62, '#0c1322');
  bgGrad.addColorStop(1, '#070b14');
  octx.fillStyle = bgGrad;
  octx.fillRect(0, 0, width, height);

  octx.save();
  octx.translate(offsetX, offsetY);

  // Checkerboard tactical terrain tiles
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const isOuter = x === 0 || x === GRID_SIZE - 1 || y === 0 || y === GRID_SIZE - 1;
      const alt = (x + y) % 2 === 0;
      const px = x * cellSize;
      const py = y * cellSize;

      if (isOuter) {
        octx.fillStyle = showDropZone
          ? alt
            ? 'rgba(225, 29, 72, 0.16)'
            : 'rgba(190, 18, 60, 0.11)'
          : alt
          ? 'rgba(30, 41, 59, 0.34)'
          : 'rgba(15, 23, 42, 0.34)';
        octx.fillRect(px, py, cellSize, cellSize);

        if (showDropZone) {
          octx.save();
          octx.strokeStyle = 'rgba(251, 113, 133, 0.14)';
          octx.lineWidth = 1;
          octx.beginPath();
          octx.moveTo(px + 2, py + cellSize - 2);
          octx.lineTo(px + cellSize - 2, py + 2);
          octx.stroke();
          octx.restore();
        }
      } else {
        octx.fillStyle = alt ? 'rgba(30, 41, 59, 0.24)' : 'rgba(15, 23, 42, 0.2)';
        octx.fillRect(px, py, cellSize, cellSize);
      }
    }
  }

  // Subtle grid lines
  octx.strokeStyle = 'rgba(71, 85, 105, 0.32)';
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

  // Inner base perimeter highlight frame (separates drop-zone from buildable base)
  octx.strokeStyle = showDropZone ? 'rgba(251, 113, 133, 0.45)' : 'rgba(56, 189, 248, 0.28)';
  octx.lineWidth = 1.6;
  octx.strokeRect(cellSize, cellSize, (GRID_SIZE - 2) * cellSize, (GRID_SIZE - 2) * cellSize);

  // Subtle tactical crosshairs at inner grid intersections
  octx.fillStyle = 'rgba(148, 163, 184, 0.2)';
  for (let y = 1; y < GRID_SIZE; y++) {
    for (let x = 1; x < GRID_SIZE; x++) {
      octx.fillRect(x * cellSize - 1, y * cellSize - 1, 2, 2);
    }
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

  // Relay hover/select dependency preview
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

  // Scout mode: automatically highlight the most vulnerable relay (weak point!)
  let weakPointRelayUid: string | null = null;
  let weakPointCount = 0;
  if (state.mode === 'scout') {
    for (const cand of aliveBuildings) {
      if (cand.typeId !== 'relay') continue;
      const withoutCand = aliveBuildings.filter((b) => b.uid !== cand.uid);
      const sim = computePowerGrid(withoutCand);
      let drops = 0;
      for (const uid of sim.unpoweredTurretUids) {
        if (state.poweredUids.has(uid)) drops++;
      }
      if (drops > weakPointCount) {
        weakPointCount = drops;
        weakPointRelayUid = cand.uid;
      }
    }
  }

  // Animated power conduits with glowing aura & traveling energy pulse
  const pulse = 0.55 + 0.3 * Math.sin(state.timeSec * 4.5);
  for (const edge of state.powerEdges) {
    const fx = (edge.fromX + 0.5) * cellSize;
    const fy = (edge.fromY + 0.5) * cellSize;
    const tx = (edge.toX + 0.5) * cellSize;
    const ty = (edge.toY + 0.5) * cellSize;

    ctx.save();
    // Outer warm energy glow
    ctx.strokeStyle = `rgba(245, 158, 11, ${pulse * 0.28})`;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Inner bright conduit wire
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.65 + 0.25 * Math.sin(state.timeSec * 4.5)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Traveling energy packet dot
    const flowT = (state.timeSec * 1.15 + edge.fromX * 0.17 + edge.fromY * 0.23) % 1;
    const px = fx + (tx - fx) * flowT;
    const py = fy + (ty - fy) * flowT;
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(px, py, 2.6, 0, Math.PI * 2);
    ctx.fill();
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
    const isSelected = state.selectedUid === b.uid || (state.selectedUids?.has(b.uid) ?? false);
    const isDependent = dependentTurretUids.has(b.uid);

    // Soft ground contact shadow under every building
    if (b.typeId !== 'mine') {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx + 1.5, cy + cellSize * 0.14, cellSize * 0.37, cellSize * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (isUnpoweredTurret || isEmped || isSmoked) {
      ctx.globalAlpha = 0.4;
    }

    const r = cellSize * 0.38;

    if (b.typeId === 'core') {
      const lowCore =
        state.mode === 'raid' &&
        typeof simB.hp === 'number' &&
        typeof simB.maxHp === 'number' &&
        simB.maxHp > 0 &&
        simB.hp / simB.maxHp < 0.5;
      // Ambient reactor aura (pulses crimson-amber when Core drops below 50% HP)
      const aura = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * (lowCore ? 1.7 : 1.45));
      if (lowCore) {
        const danger = 0.35 + 0.28 * Math.sin(state.timeSec * 9);
        aura.addColorStop(0, `rgba(244, 63, 94, ${danger})`);
        aura.addColorStop(0.6, 'rgba(245, 158, 11, 0.16)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        aura.addColorStop(0, 'rgba(245, 158, 11, 0.36)');
        aura.addColorStop(0.6, 'rgba(16, 185, 129, 0.1)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Armored octagonal reactor base with bevel
      drawPolygon(ctx, cx, cy, r * 1.08, 8, Math.PI / 8, '#0f172a', '#d97706', 2.4);
      drawPolygon(ctx, cx, cy, r * 0.88, 8, Math.PI / 8, '#1e293b', 'rgba(251,191,36,0.45)', 1.2);

      // Rotating segmented containment ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.timeSec * 0.85);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Glowing plasma core
      const coreGrad = ctx.createRadialGradient(cx - r * 0.08, cy - r * 0.08, r * 0.05, cx, cy, r * 0.38);
      coreGrad.addColorStop(0, '#fef3c7');
      coreGrad.addColorStop(0.45, '#fbbf24');
      coreGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.34 + 0.04 * Math.sin(state.timeSec * 5)), 0, Math.PI * 2);
      ctx.fill();
    } else if (b.typeId === 'relay') {
      // Soft halo when powered
      if (isPowered) {
        const rg = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.2);
        rg.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cross insulator arms
      ctx.strokeStyle = isPowered ? '#fbbf24' : '#475569';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.86, cy);
      ctx.lineTo(cx + r * 0.86, cy);
      ctx.moveTo(cx, cy - r * 0.86);
      ctx.lineTo(cx, cy + r * 0.86);
      ctx.stroke();

      // Transformer body
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isPowered ? '#f59e0b' : '#64748b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner copper ring
      ctx.strokeStyle = isPowered ? 'rgba(253, 230, 138, 0.6)' : '#334155';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();

      // Pulsing core diode
      ctx.fillStyle = isPowered ? '#34d399' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.24 + 0.06 * Math.sin(state.timeSec * 5.5)), 0, Math.PI * 2);
      ctx.fill();

      // Scout mode: weak-point reticle on the relay that shuts down the most turrets
      if (state.mode === 'scout' && weakPointRelayUid === b.uid && weakPointCount > 0) {
        const wpPulse = 0.55 + 0.4 * Math.sin(state.timeSec * 6);
        ctx.save();
        ctx.strokeStyle = `rgba(244, 63, 94, ${wpPulse})`;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        drawTimerBadge(ctx, cx, cy - cellSize * 0.48, `-${weakPointCount} ⚡`, '#fb7185');
      }
    } else if (b.typeId === 'wall') {
      const half = cellSize * 0.37;
      // Seamless neighbor bridges first
      ctx.fillStyle = '#334155';
      if (wallSet.has(`${b.x + 1},${b.y}`)) ctx.fillRect(cx + half - 1, cy - half * 0.64, cellSize * 0.16, half * 1.28);
      if (wallSet.has(`${b.x - 1},${b.y}`)) ctx.fillRect(cx - half - cellSize * 0.16 + 1, cy - half * 0.64, cellSize * 0.16, half * 1.28);
      if (wallSet.has(`${b.x},${b.y + 1}`)) ctx.fillRect(cx - half * 0.64, cy + half - 1, half * 1.28, cellSize * 0.16);
      if (wallSet.has(`${b.x},${b.y - 1}`)) ctx.fillRect(cx - half * 0.64, cy - half - cellSize * 0.16 + 1, half * 1.28, cellSize * 0.16);

      // Metallic beveled armor block
      const wallGrad = ctx.createLinearGradient(cx - half, cy - half, cx + half, cy + half);
      wallGrad.addColorStop(0, '#475569');
      wallGrad.addColorStop(0.5, '#334155');
      wallGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = wallGrad;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - half, cy - half, half * 2, half * 2, 3);
      ctx.fill();
      ctx.stroke();

      // Inner recessed plate
      const inner = half * 0.62;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(cx - inner, cy - inner, inner * 2, inner * 2);

      // Top highlight edge
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fillRect(cx - half + 2, cy - half + 1.5, half * 2 - 4, 2);

      // Corner rivets
      ctx.fillStyle = '#cbd5e1';
      const rv = half * 0.72;
      for (const [rx, ry] of [[-rv, -rv], [rv, -rv], [-rv, rv], [rv, rv]]) {
        ctx.beginPath();
        ctx.arc(cx + rx, cy + ry, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.typeId === 'turret') {
      // Octagonal reinforced pedestal
      drawPolygon(ctx, cx, cy, r * 0.96, 8, Math.PI / 8, '#0f172a', isUnpoweredTurret ? '#ef4444' : '#10b981', 2);
      drawPolygon(ctx, cx, cy, r * 0.72, 8, Math.PI / 8, '#1e293b', 'rgba(52,211,153,0.35)', 1);

      const angle = getAimAngle(b, state.units, state.timeSec, 0.6);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Twin brushed-steel barrels
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, -r * 0.29, r * 0.96, r * 0.19);
      ctx.fillRect(0, r * 0.1, r * 0.96, r * 0.19);
      // Emerald muzzle tips
      ctx.fillStyle = '#34d399';
      ctx.fillRect(r * 0.76, -r * 0.29, r * 0.22, r * 0.19);
      ctx.fillRect(r * 0.76, r * 0.1, r * 0.22, r * 0.19);
      // Swivel dome
      const domeGrad = ctx.createRadialGradient(-r * 0.1, -r * 0.1, 1, 0, 0, r * 0.44);
      domeGrad.addColorStop(0, '#6ee7b7');
      domeGrad.addColorStop(0.55, '#10b981');
      domeGrad.addColorStop(1, '#047857');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath();
      ctx.arc(r * 0.14, 0, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.typeId === 'mortar') {
      // Concrete bunker pit
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isUnpoweredTurret ? '#ef4444' : '#f97316';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      const angle = getAimAngle(b, state.units, state.timeSec, 0.3);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Heavy siege barrel
      ctx.fillStyle = '#475569';
      ctx.fillRect(-r * 0.3, -r * 0.3, r * 0.95, r * 0.6);
      // Orange cooling bands
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-r * 0.18, -r * 0.32, r * 0.2, r * 0.64);
      ctx.fillRect(r * 0.16, -r * 0.32, r * 0.2, r * 0.64);
      // Deep bore
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(r * 0.56, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    } else if (b.typeId === 'laser') {
      const angle = getAimAngle(b, state.units, state.timeSec, 0.5);
      // Base mount
      drawPolygon(ctx, cx, cy, r * 0.85, 6, 0, '#0f172a', 'rgba(236,72,153,0.4)', 1.2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // Sleek railgun wings
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = isUnpoweredTurret ? '#ef4444' : '#ec4899';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 1.08, 0);
      ctx.lineTo(-r * 0.65, -r * 0.68);
      ctx.lineTo(-r * 0.42, 0);
      ctx.lineTo(-r * 0.65, r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dual glowing accelerator rails
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.16);
      ctx.lineTo(r * 0.9, -r * 0.08);
      ctx.moveTo(-r * 0.1, r * 0.16);
      ctx.lineTo(r * 0.9, r * 0.08);
      ctx.stroke();

      // Capacitor prism
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(-r * 0.08, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.typeId === 'mine') {
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = `bold ${Math.max(10, Math.round(cellSize * 0.28))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡', cx, cy + cellSize * 0.1);
    } else if (b.typeId === 'storage') {
      const w = r * 0.72;
      const h = r * 1.38;
      // Left tank (Alloy - amber liquid)
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cx - w - 1.5, cy - h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(cx - w, cy - h * 0.12, w - 3, h * 0.56);

      // Right tank (Crystal - sky liquid)
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(cx + 1.5, cy - h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx + 3, cy - h * 0.22, w - 3, h * 0.66);

      // Connecting steel band
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - w - 1, cy - 2, w * 2 + 2, 4);
    }

    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(b.x * cellSize + 2, b.y * cellSize + 2, cellSize - 4, cellSize - 4);
    }

    if (isDependent) {
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(b.x * cellSize + 3, b.y * cellSize + 3, cellSize - 6, cellSize - 6);
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Level pips in bottom-right corner
    if (b.level > 1) {
      for (let lvl = 0; lvl < b.level; lvl++) {
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc((b.x + 0.85) * cellSize - lvl * 5.5, (b.y + 0.86) * cellSize, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Unpowered crossed-out lightning icon
    if (isUnpoweredTurret) {
      ctx.fillStyle = '#f43f5e';
      ctx.font = `bold ${Math.max(11, Math.round(cellSize * 0.3))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡', cx, cy + cellSize * 0.1);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 7, cy + 7);
      ctx.stroke();
    }

    if (state.mode === 'raid' && typeof simB.hp === 'number' && simB.hp < simB.maxHp) {
      drawHpBar(ctx, b.x * cellSize + 4, b.y * cellSize + 2, cellSize - 8, 4.5, simB.hp / simB.maxHp, '#10b981');
    }

    // EMP stun countdown arc & badge on turrets
    if (state.mode === 'raid' && isEmped && simB.empTimer > 0) {
      const empRatio = Math.max(0, Math.min(1, simB.empTimer / 4));
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.43, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * empRatio);
      ctx.stroke();
      ctx.restore();
      drawTimerBadge(ctx, cx, cy - cellSize * 0.45, `${simB.empTimer.toFixed(1)}с`, '#fbbf24');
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
              ? 'rgba(52, 211, 153, 0.6)'
              : def?.id === 'mine'
              ? 'rgba(192, 132, 252, 0.6)'
              : 'rgba(251, 191, 36, 0.6)';
          ctx.fillStyle =
            def?.category === 'turret'
              ? 'rgba(16, 185, 129, 0.1)'
              : 'rgba(245, 158, 11, 0.1)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc((x + 0.5) * cellSize, (y + 0.5) * cellSize, range * cellSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (def?.minRange) {
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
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
        ctx.fillStyle = `${state.abilityPreview.color}28`;
        ctx.lineWidth = 2.2;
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
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(tx, ty, cellSize * 0.3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Selection ring
      if (isSelectedUnit) {
        ctx.save();
        ctx.strokeStyle = `rgba(34, 211, 238, ${selPulse})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (u.smokeTimer > 0) ctx.globalAlpha = 0.5;

      // Soft contact shadow for ground units
      if (u.typeId !== 'drone') {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
        ctx.beginPath();
        ctx.ellipse(cx + 1, cy + cellSize * 0.14, cellSize * 0.24, cellSize * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (u.typeId === 'drone') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cx + 4, cy + 8, cellSize * 0.23, cellSize * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        const r = cellSize * 0.23;
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - r, cy - r);
        ctx.lineTo(cx + r, cy + r);
        ctx.moveTo(cx + r, cy - r);
        ctx.lineTo(cx - r, cy + r);
        ctx.stroke();

        for (const [rx, ry] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
          ctx.strokeStyle = 'rgba(196, 181, 253, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx + rx, cy + ry, cellSize * 0.1, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ddd6fe';
          ctx.beginPath();
          ctx.arc(cx + rx, cy + ry, cellSize * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#7c3aed';
        ctx.strokeStyle = '#ede9fe';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (u.typeId === 'tank') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(u.facingAngle ?? 0);
        const w = cellSize * 0.58;
        const h = cellSize * 0.46;
        // Treads
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-w / 2, -h / 2 - 2, w, 6);
        ctx.fillRect(-w / 2, h / 2 - 4, w, 6);
        // Armored hull
        const hullGrad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        hullGrad.addColorStop(0, '#60a5fa');
        hullGrad.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = hullGrad;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-w * 0.42, -h * 0.36, w * 0.84, h * 0.72, 3);
        ctx.fill();
        ctx.stroke();
        // Turret & cannon
        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(0, -2.5, w * 0.5, 5);
        ctx.fillStyle = '#93c5fd';
        ctx.beginPath();
        ctx.arc(0, 0, h * 0.24, 0, Math.PI * 2);
        ctx.fill();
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
        // Explosive charge pack
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 0.8;
        ctx.fillRect(-cellSize * 0.25, -cellSize * 0.13, cellSize * 0.15, cellSize * 0.26);
        ctx.strokeRect(-cellSize * 0.25, -cellSize * 0.13, cellSize * 0.15, cellSize * 0.26);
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
        // Visor & rifle
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(2, -2, cellSize * 0.2, 3.5);
        ctx.restore();
      }

      // Stunned rotating blue spark ring
      if (u.stunTimer > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.33, state.timeSec * 6, state.timeSec * 6 + Math.PI * 1.5);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();

      drawHpBar(ctx, cx - cellSize * 0.32, cy - cellSize * 0.42, cellSize * 0.64, 3.8, u.hp / u.maxHp, '#38bdf8');
      if (u.stunTimer > 0) {
        drawTimerBadge(ctx, cx, cy - cellSize * 0.58, `${u.stunTimer.toFixed(1)}с`, '#38bdf8');
      } else if (u.smokeTimer > 0) {
        drawTimerBadge(ctx, cx, cy - cellSize * 0.58, `${u.smokeTimer.toFixed(1)}с`, '#e2e8f0');
      }
    }
  }

  // Projectiles
  if (state.projectiles) {
    for (const p of state.projectiles) {
      if (p.kind === 'laser') {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo((p.fromX + 0.5) * cellSize, (p.fromY + 0.5) * cellSize);
        ctx.lineTo((p.toX + 0.5) * cellSize, (p.toY + 0.5) * cellSize);
        ctx.stroke();

        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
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

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 5.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(gx, gy - arcHeight, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(gx - 1.2, gy - arcHeight - 1.2, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc((p.x + 0.5) * cellSize, (p.y + 0.5) * cellSize, 3.2, 0, Math.PI * 2);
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
        ctx.fillStyle = `${fx.color}38`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'smoke') {
        const smokeRadius = fx.radius * cellSize;
        // Layered billowing smoke cloud
        const sg = ctx.createRadialGradient(cx, cy, smokeRadius * 0.1, cx, cy, smokeRadius);
        sg.addColorStop(0, 'rgba(203, 213, 225, 0.58)');
        sg.addColorStop(0.65, 'rgba(148, 163, 184, 0.45)');
        sg.addColorStop(1, 'rgba(100, 116, 139, 0.18)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle inner puffs
        ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
        const drift = Math.sin(state.timeSec * 1.4) * 4;
        ctx.beginPath();
        ctx.arc(cx - smokeRadius * 0.28 + drift, cy - smokeRadius * 0.18, smokeRadius * 0.42, 0, Math.PI * 2);
        ctx.arc(cx + smokeRadius * 0.25 - drift, cy + smokeRadius * 0.15, smokeRadius * 0.38, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, smokeRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * alpha);
        ctx.stroke();

        ctx.globalAlpha = Math.max(0.55, alpha);
        drawTimerBadge(ctx, cx, cy, `Дым ${fx.ttl.toFixed(1)}с`, '#f1f5f9');
      } else if (fx.kind === 'hit') {
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(cx, cy, fx.radius * cellSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Drag-selection marquee box
  if (state.selectionBox) {
    const { startX, startY, endX, endY } = state.selectionBox;
    const minX = Math.min(startX, endX) * cellSize;
    const minY = Math.min(startY, endY) * cellSize;
    const w = Math.abs(endX - startX) * cellSize;
    const h = Math.abs(endY - startY) * cellSize;
    ctx.save();
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.92)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.roundRect(minX, minY, w, h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
  ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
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
  const padX = 5;
  const w = metrics.width + padX * 2;
  const h = 15;
  const x = cx - w / 2;
  const y = cy - h / 2;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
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
