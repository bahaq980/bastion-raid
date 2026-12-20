import { computePowerGrid } from './powerGrid';
import { findPath } from './pathfinding';
import {
  FEATURE_FLAGS,
  getAbilityDef,
  getBuildingDef,
  getBuildingStatsAtLevel,
  getUnitDef,
} from './registry';
import {
  GRID_SIZE,
  type BaseSnapshot,
  type BattleEventKind,
  type BattleResult,
  type PowerEdge,
  type SimBuilding,
  type SimEffect,
  type SimProjectile,
  type SimUnit,
  type TargetCategory,
} from './types';

export interface EngineCallbacks {
  onEvent?: (kind: BattleEventKind) => void;
  onScreenShake?: (intensity: number) => void;
}

export class BattleEngine {
  public buildings: SimBuilding[] = [];
  public units: SimUnit[] = [];
  public projectiles: SimProjectile[] = [];
  public effects: SimEffect[] = [];
  public powerEdges: PowerEdge[] = [];

  public elapsed = 0;
  public duration = FEATURE_FLAGS.raidDurationSec;
  public remainingSlots = FEATURE_FLAGS.maxUnitSlots;
  public unitsDeployed = 0;
  public abilityCharges: Record<string, number> = { emp: 1, smoke: 1 };

  public finished = false;
  public surrendered = false;

  private baseRewardAlloy: number;
  private baseRewardCrystal: number;
  private targetTrophies: number;
  private uidCounter = 0;
  private gridVersion = 0;
  private callbacks?: EngineCallbacks;

  constructor(
    base: BaseSnapshot,
    options?: {
      rewardAlloy?: number;
      rewardCrystal?: number;
      targetTrophies?: number;
      callbacks?: EngineCallbacks;
    }
  ) {
    this.baseRewardAlloy = options?.rewardAlloy ?? 200;
    this.baseRewardCrystal = options?.rewardCrystal ?? 70;
    this.targetTrophies = options?.targetTrophies ?? 200;
    this.callbacks = options?.callbacks;

    this.buildings = base.buildings.map((b) => {
      const stats = getBuildingStatsAtLevel(b.typeId, b.level);
      return {
        ...b,
        hp: stats.hp,
        maxHp: stats.hp,
        powered: false,
        empTimer: 0,
        fireCooldown: 0,
        triggered: false,
        destroyed: false,
      };
    });

    this.recomputePower();
  }

  private nextUid(prefix: string): string {
    this.uidCounter += 1;
    return `${prefix}_${this.uidCounter}`;
  }

  public isDropZone(x: number, y: number): boolean {
    return x === 0 || x === GRID_SIZE - 1 || y === 0 || y === GRID_SIZE - 1;
  }

  public canDeployUnit(typeId: string, x: number, y: number): boolean {
    if (this.finished) return false;
    if (!this.isDropZone(x, y)) return false;
    const def = getUnitDef(typeId);
    if (!def) return false;
    return this.remainingSlots >= def.cost;
  }

  public deployUnit(typeId: string, x: number, y: number): boolean {
    if (!this.canDeployUnit(typeId, x, y)) return false;
    const def = getUnitDef(typeId)!;
    this.remainingSlots -= def.cost;
    this.unitsDeployed += 1;

    this.units.push({
      uid: this.nextUid('u'),
      typeId,
      x,
      y,
      hp: def.hp,
      maxHp: def.hp,
      stunTimer: 0,
      smokeTimer: 0,
      attackCooldown: 0,
      targetUid: null,
      path: [],
      repathTimer: 0,
      manualTargetUid: null,
      facingAngle: 0,
      state: 'idle',
      stuckTimer: 0,
    });
    return true;
  }

  public setManualTarget(unitUids: string[], targetUid: string | null): void {
    const idSet = new Set(unitUids);
    for (const u of this.units) {
      if (u.hp <= 0 || !idSet.has(u.uid)) continue;
      u.manualTargetUid = targetUid;
      if (targetUid) {
        u.targetCategories = undefined;
      }
      u.targetUid = targetUid;
      u.path = [];
      u.repathTimer = 0;
      u.stuckTimer = 0;
    }
  }

  public setTargetCategories(unitUids: string[], categories: TargetCategory[]): void {
    const idSet = new Set(unitUids);
    const cleaned = categories.length > 0 ? [...categories] : undefined;
    for (const u of this.units) {
      if (u.hp <= 0 || !idSet.has(u.uid)) continue;
      u.targetCategories = cleaned;
      u.manualTargetUid = null;
      u.targetUid = null;
      u.path = [];
      u.repathTimer = 0;
      u.stuckTimer = 0;
    }
  }

  public useAbility(abilityId: string, x: number, y: number): boolean {
    if (this.finished) return false;
    const charges = this.abilityCharges[abilityId] ?? 0;
    if (charges <= 0) return false;
    const def = getAbilityDef(abilityId);
    if (!def) return false;

    this.abilityCharges[abilityId] = charges - 1;

    if (abilityId === 'emp') {
      let hitPowerNode = false;
      for (const b of this.buildings) {
        if (b.destroyed) continue;
        if (Math.hypot(b.x - x, b.y - y) <= def.radius) {
          b.empTimer = Math.max(b.empTimer, def.duration);
          if (b.typeId === 'core' || b.typeId === 'relay') {
            hitPowerNode = true;
          }
        }
      }
      if (hitPowerNode) {
        this.recomputePower(true);
      }
      this.effects.push({
        uid: this.nextUid('fx'),
        kind: 'emp',
        x,
        y,
        radius: def.radius,
        ttl: 0.6,
        maxTtl: 0.6,
        color: def.color,
      });
      this.callbacks?.onEvent?.('emp');
      this.callbacks?.onScreenShake?.(4);
    } else if (abilityId === 'smoke') {
      for (const u of this.units) {
        if (u.hp <= 0) continue;
        if (Math.hypot(u.x - x, u.y - y) <= def.radius) {
          u.smokeTimer = Math.max(u.smokeTimer, def.duration);
        }
      }
      this.effects.push({
        uid: this.nextUid('fx'),
        kind: 'smoke',
        x,
        y,
        radius: def.radius,
        ttl: def.duration,
        maxTtl: def.duration,
        color: def.color,
      });
      this.callbacks?.onEvent?.('smoke');
    }

    return true;
  }

  public surrender(): void {
    this.surrendered = true;
    this.finished = true;
  }

  private recomputePower(notifyPowerLoss = false): void {
    // Destroyed buildings AND EMP-stunned core/relay nodes cannot generate or transmit power
    const activeForGrid = this.buildings.filter((b) => {
      if (b.destroyed) return false;
      if ((b.typeId === 'core' || b.typeId === 'relay') && b.empTimer > 0) {
        return false;
      }
      return true;
    });
    const grid = computePowerGrid(activeForGrid);
    this.powerEdges = grid.edges;
    let lostTurretPower = false;
    for (const b of this.buildings) {
      const wasPowered = b.powered;
      const nowPowered = !b.destroyed && grid.poweredUids.has(b.uid);
      b.powered = nowPowered;
      if (notifyPowerLoss && wasPowered && !nowPowered && !b.destroyed) {
        const def = getBuildingDef(b.typeId);
        if (def?.category === 'turret') {
          lostTurretPower = true;
          this.effects.push({
            uid: this.nextUid('fx'),
            kind: 'floating_text',
            x: b.x,
            y: b.y - 0.35,
            radius: 0,
            ttl: 1.1,
            maxTtl: 1.1,
            color: '#f43f5e',
            text: '⚡ ОТКЛЮЧЕНО',
          });
        }
      }
    }
    if (lostTurretPower) {
      this.callbacks?.onEvent?.('power_down');
    }
  }

  public step(rawDt: number): void {
    if (this.finished) return;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.elapsed += dt;

    if (this.elapsed >= this.duration) {
      this.elapsed = this.duration;
      this.finished = true;
      return;
    }

    this.updateUnits(dt);
    this.updateBuildings(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);

    // Cleanup dead units
    this.units = this.units.filter((u) => u.hp > 0);

    // Check win/loss conditions
    const targetBuildings = this.buildings.filter((b) => b.typeId !== 'mine');
    const allDestroyed = targetBuildings.length > 0 && targetBuildings.every((b) => b.destroyed);
    if (allDestroyed) {
      this.finished = true;
      return;
    }

    if (this.unitsDeployed > 0 && this.units.length === 0 && this.remainingSlots <= 0) {
      this.finished = true;
    }
  }

  private updateUnits(dt: number): void {
    const blockedSet = new Set<number>();
    for (const b of this.buildings) {
      if (b.destroyed) continue;
      if (b.typeId === 'wall') {
        blockedSet.add(b.y * GRID_SIZE + b.x);
      }
    }

    for (const u of this.units) {
      if (u.hp <= 0) continue;
      if (u.smokeTimer > 0) u.smokeTimer = Math.max(0, u.smokeTimer - dt);
      for (const fx of this.effects) {
        if (fx.kind === 'smoke' && Math.hypot(u.x - fx.x, u.y - fx.y) <= fx.radius) {
          u.smokeTimer = Math.max(u.smokeTimer, fx.ttl);
        }
      }
      if (u.stunTimer > 0) {
        u.stunTimer = Math.max(0, u.stunTimer - dt);
        u.state = 'stunned';
        continue;
      }
      if (u.attackCooldown > 0) u.attackCooldown = Math.max(0, u.attackCooldown - dt);
      if (u.repathTimer > 0) u.repathTimer = Math.max(0, u.repathTimer - dt);

      const def = getUnitDef(u.typeId);
      if (!def) continue;

      const target = this.selectUnitTarget(u, def.priority, def.flying, blockedSet);
      if (!target) {
        u.state = 'idle';
        continue;
      }

      const dist = Math.hypot(target.x - u.x, target.y - u.y);
      if (dist <= def.range) {
        u.state = 'attacking';
        u.stuckTimer = 0;
        u.facingAngle = Math.atan2(target.y - u.y, target.x - u.x);
        if (u.attackCooldown <= 0) {
          u.attackCooldown = def.attackInterval;
          const isBonus = def.bonusVsTags.includes(target.typeId);
          const dmg = Math.round(def.damage * (isBonus ? def.bonusMultiplier : 1));
          this.damageBuilding(target, dmg);
          this.effects.push({
            uid: this.nextUid('fx'),
            kind: 'hit',
            x: target.x,
            y: target.y,
            radius: 0.35,
            ttl: 0.18,
            maxTtl: 0.18,
            color: def.color,
          });
        }
      } else {
        u.state = 'moving';
        this.updateUnitMovement(u, target, def.speed, def.flying, def.range, dt, blockedSet);
      }
    }
  }

  private selectUnitTarget(
    u: SimUnit,
    priority: string,
    flying: boolean,
    blockedSet: Set<number>
  ): SimBuilding | undefined {
    if (u.manualTargetUid) {
      const manual = this.buildings.find((b) => b.uid === u.manualTargetUid && !b.destroyed);
      if (manual) {
        u.targetUid = manual.uid;
        return manual;
      }
      u.manualTargetUid = null;
      u.targetUid = null;
      u.path = [];
    }

    let target = this.buildings.find((b) => b.uid === u.targetUid && !b.destroyed);
    if (!target) {
      target = this.pickUnitTarget(u, priority, flying, blockedSet);
      u.targetUid = target?.uid ?? null;
      u.path = [];
    }
    return target;
  }

  private updateUnitMovement(
    u: SimUnit,
    target: SimBuilding,
    speed: number,
    flying: boolean,
    range: number,
    dt: number,
    blockedSet: Set<number>
  ): void {
    if (u.path.length === 0 || u.pathGridVersion !== this.gridVersion) {
      u.pathGridVersion = this.gridVersion;
      const computed = findPath(
        { x: u.x, y: u.y },
        { x: target.x, y: target.y },
        blockedSet,
        flying
      );
      if (computed && computed.length > 0) {
        u.path = computed;
      } else if (!flying) {
        const nearestWall = this.findNearestBuilding(u.x, u.y, (b) => b.typeId === 'wall');
        if (nearestWall) {
          u.targetUid = nearestWall.uid;
          u.path = [{ x: nearestWall.x, y: nearestWall.y }];
        }
      }
    }

    const nextWp = u.path[0] ?? { x: target.x, y: target.y };
    const dx = nextWp.x - u.x;
    const dy = nextWp.y - u.y;
    const stepDist = Math.hypot(dx, dy);
    const move = speed * dt;

    const prevX = u.x;
    const prevY = u.y;

    if (stepDist <= move) {
      u.x = nextWp.x;
      u.y = nextWp.y;
      u.path.shift();
    } else if (stepDist > 0.001) {
      let vx = (dx / stepDist) * move;
      let vy = (dy / stepDist) * move;

      // Separation steering from nearby same-layer allies
      for (const other of this.units) {
        if (other.uid === u.uid || other.hp <= 0) continue;
        const otherDef = getUnitDef(other.typeId);
        if (!otherDef || otherDef.flying !== flying) continue;
        const ox = u.x - other.x;
        const oy = u.y - other.y;
        const od = Math.hypot(ox, oy);
        if (od > 0.001 && od < 0.45) {
          const push = ((0.45 - od) / 0.45) * move * 0.45;
          vx += (ox / od) * push;
          vy += (oy / od) * push;
        }
      }

      const nextX = Math.max(0, Math.min(GRID_SIZE - 1, u.x + vx));
      const nextY = Math.max(0, Math.min(GRID_SIZE - 1, u.y + vy));
      if (Math.hypot(target.x - nextX, target.y - nextY) >= Math.max(0.35, range - 0.15)) {
        u.x = nextX;
        u.y = nextY;
      }
    }

    const moved = Math.hypot(u.x - prevX, u.y - prevY);
    if (moved > 0.002) {
      u.facingAngle = Math.atan2(u.y - prevY, u.x - prevX);
      u.stuckTimer = 0;
    } else {
      u.stuckTimer = (u.stuckTimer ?? 0) + dt;
      if (u.stuckTimer >= 0.6) {
        u.stuckTimer = 0;
        u.path = [];
        if (!flying) {
          const nearestWall = this.findNearestBuilding(u.x, u.y, (b) => b.typeId === 'wall');
          if (nearestWall && Math.hypot(nearestWall.x - u.x, nearestWall.y - u.y) <= 2.2) {
            u.targetUid = nearestWall.uid;
            u.path = [{ x: nearestWall.x, y: nearestWall.y }];
          }
        }
      }
    }
  }

  private matchesTargetCategories(b: SimBuilding, categories: TargetCategory[]): boolean {
    for (const cat of categories) {
      if (cat === 'power' && (b.typeId === 'core' || b.typeId === 'relay')) return true;
      if (cat === 'turret' && (b.typeId === 'turret' || b.typeId === 'mortar' || b.typeId === 'laser')) {
        return true;
      }
      if (cat === 'wall' && b.typeId === 'wall') return true;
    }
    return false;
  }

  private findAllyFocusedWall(
    u: SimUnit,
    maxDist: number
  ): SimBuilding | undefined {
    const wallScores = new Map<string, { building: SimBuilding; score: number }>();
    for (const ally of this.units) {
      if (ally.uid === u.uid || ally.hp <= 0 || !ally.targetUid) continue;
      const b = this.buildings.find((item) => item.uid === ally.targetUid && !item.destroyed && item.typeId === 'wall');
      if (!b) continue;
      const distToUnit = Math.hypot(b.x - u.x, b.y - u.y);
      if (distToUnit > maxDist) continue;
      const weight = ally.typeId === 'tank' ? 3 : ally.state === 'attacking' ? 2 : 1;
      const existing = wallScores.get(b.uid);
      if (existing) {
        existing.score += weight;
      } else {
        wallScores.set(b.uid, { building: b, score: weight });
      }
    }

    let best: { building: SimBuilding; score: number } | undefined;
    for (const entry of wallScores.values()) {
      if (!best || entry.score > best.score) {
        best = entry;
      } else if (entry.score === best.score) {
        const dNew = Math.hypot(entry.building.x - u.x, entry.building.y - u.y);
        const dOld = Math.hypot(best.building.x - u.x, best.building.y - u.y);
        if (dNew < dOld) best = entry;
      }
    }
    return best?.building;
  }

  private pickUnitTarget(
    u: SimUnit,
    priority: string,
    flying: boolean,
    blockedSet: Set<number>
  ): SimBuilding | undefined {
    const candidates = this.buildings.filter((b) => !b.destroyed && b.typeId !== 'mine');
    if (candidates.length === 0) return undefined;

    // 1. User-selected quick command categories (multi-choice)
    if (u.targetCategories && u.targetCategories.length > 0) {
      const matched = candidates.filter((b) => this.matchesTargetCategories(b, u.targetCategories!));
      if (matched.length > 0) {
        if (u.targetCategories.includes('wall')) {
          const allyWall = this.findAllyFocusedWall(u, 7.0);
          if (allyWall && matched.some((m) => m.uid === allyWall.uid)) {
            return allyWall;
          }
        }
        return this.findNearestFromList(u.x, u.y, matched);
      }
    }

    // 2. Squad-aware priority logic
    if (priority === 'wall_relay') {
      // First check for open, directly reachable power buildings (relay, then nearby core)
      const openRelays = candidates.filter((b) => b.typeId === 'relay');
      const nearestRelay = this.findNearestFromList(u.x, u.y, openRelays);
      if (nearestRelay) {
        const relayPath = findPath(
          { x: u.x, y: u.y },
          { x: nearestRelay.x, y: nearestRelay.y },
          blockedSet,
          false
        );
        const directDist = Math.hypot(nearestRelay.x - u.x, nearestRelay.y - u.y);
        if (relayPath && relayPath.length <= directDist + 5) {
          return nearestRelay;
        }
      }

      const openCore = candidates.find((b) => b.typeId === 'core');
      if (openCore) {
        const coreDist = Math.hypot(openCore.x - u.x, openCore.y - u.y);
        if (coreDist <= 5.5) {
          const corePath = findPath(
            { x: u.x, y: u.y },
            { x: openCore.x, y: openCore.y },
            blockedSet,
            false
          );
          if (corePath && corePath.length <= coreDist + 4) {
            return openCore;
          }
        }
      }

      // If no open generator is right there, exploit a freshly opened breach against nearby open turrets/storage
      const localTargets = candidates.filter(
        (b) =>
          (b.typeId === 'turret' ||
            b.typeId === 'mortar' ||
            b.typeId === 'laser' ||
            b.typeId === 'storage') &&
          Math.hypot(b.x - u.x, b.y - u.y) <= 3.8
      );
      const nearestLocal = this.findNearestFromList(u.x, u.y, localTargets);
      if (nearestLocal) {
        const localPath = findPath(
          { x: u.x, y: u.y },
          { x: nearestLocal.x, y: nearestLocal.y },
          blockedSet,
          false
        );
        const localDist = Math.hypot(nearestLocal.x - u.x, nearestLocal.y - u.y);
        if (localPath && localPath.length <= localDist + 3) {
          return nearestLocal;
        }
      }

      // Only assist tanks/allies breaking a wall on the SAME flank (not across the whole map)
      const allyWall = this.findAllyFocusedWall(u, 3.8);
      if (allyWall) return allyWall;

      const preferred = candidates.filter((b) => b.typeId === 'wall' || b.typeId === 'relay');
      if (preferred.length > 0) {
        return this.findNearestFromList(u.x, u.y, preferred);
      }
    } else if (priority === 'relay_core') {
      const preferred = candidates.filter((b) => b.typeId === 'relay' || b.typeId === 'core');
      if (preferred.length > 0) {
        return this.findNearestFromList(u.x, u.y, preferred);
      }
    }

    // 3. For ground units, prefer reachable non-wall targets; otherwise assist ally on same wall
    if (!flying) {
      const nonWalls = candidates.filter((b) => b.typeId !== 'wall');
      const nearestNonWall = this.findNearestFromList(u.x, u.y, nonWalls);
      if (nearestNonWall) {
        const path = findPath({ x: u.x, y: u.y }, { x: nearestNonWall.x, y: nearestNonWall.y }, blockedSet, false);
        if (path) return nearestNonWall;
      }
      const allyWall = this.findAllyFocusedWall(u, 3.8);
      if (allyWall) return allyWall;
    }

    return this.findNearestFromList(u.x, u.y, candidates);
  }

  private findNearestBuilding(
    x: number,
    y: number,
    predicate: (b: SimBuilding) => boolean
  ): SimBuilding | undefined {
    return this.findNearestFromList(
      x,
      y,
      this.buildings.filter((b) => !b.destroyed && predicate(b))
    );
  }

  private findNearestFromList(x: number, y: number, list: SimBuilding[]): SimBuilding | undefined {
    let best: SimBuilding | undefined;
    let bestDist = Infinity;
    for (const b of list) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best;
  }

  private updateBuildings(dt: number): void {
    let powerTopologyChanged = false;
    for (const b of this.buildings) {
      if (b.destroyed) continue;
      if (b.empTimer > 0) {
        b.empTimer = Math.max(0, b.empTimer - dt);
        if (b.empTimer === 0 && (b.typeId === 'core' || b.typeId === 'relay')) {
          powerTopologyChanged = true;
        }
      }
      if (b.fireCooldown > 0) b.fireCooldown = Math.max(0, b.fireCooldown - dt);

      const def = getBuildingDef(b.typeId);
      if (!def) continue;

      // Mine trigger (ground units only)
      if (b.typeId === 'mine' && !b.triggered) {
        const triggerRadius = def.triggerRadius ?? 1.2;
        const stunDuration = def.stunDuration ?? 2.5;
        const triggeredBy = this.units.find((u) => {
          if (u.hp <= 0) return false;
          const uDef = getUnitDef(u.typeId);
          if (uDef?.flying) return false;
          return Math.hypot(u.x - b.x, u.y - b.y) <= triggerRadius;
        });
        if (triggeredBy) {
          b.triggered = true;
          b.destroyed = true;
          for (const u of this.units) {
            const uDef = getUnitDef(u.typeId);
            if (uDef?.flying) continue;
            if (Math.hypot(u.x - b.x, u.y - b.y) <= triggerRadius + 0.6) {
              u.stunTimer = Math.max(u.stunTimer, stunDuration);
            }
          }
          this.effects.push({
            uid: this.nextUid('fx'),
            kind: 'emp',
            x: b.x,
            y: b.y,
            radius: triggerRadius + 0.5,
            ttl: 0.5,
            maxTtl: 0.5,
            color: '#a855f7',
          });
          this.callbacks?.onEvent?.('emp');
          this.callbacks?.onScreenShake?.(3);
        }
        continue;
      }

      if (def.category !== 'turret') continue;
      if (!b.powered || b.empTimer > 0) continue;
      if (b.fireCooldown > 0) continue;
      const inSmoke = this.effects.some(
        (fx) => fx.kind === 'smoke' && Math.hypot(b.x - fx.x, b.y - fx.y) <= fx.radius
      );
      if (inSmoke) continue;

      const minRange = def.minRange ?? 0;
      const maxRange = def.attackRange ?? 3.5;
      const visibleUnits = this.units.filter((u) => {
        if (u.hp <= 0 || u.smokeTimer > 0) return false;
        const d = Math.hypot(u.x - b.x, u.y - b.y);
        return d >= minRange && d <= maxRange;
      });

      if (visibleUnits.length === 0) continue;

      let target: SimUnit = visibleUnits[0];
      if (def.targeting === 'highest_hp') {
        for (const u of visibleUnits) {
          if (u.hp > target.hp) target = u;
        }
      } else {
        let bestDist = Math.hypot(target.x - b.x, target.y - b.y);
        for (const u of visibleUnits) {
          const d = Math.hypot(u.x - b.x, u.y - b.y);
          if (d < bestDist) {
            bestDist = d;
            target = u;
          }
        }
      }

      const stats = getBuildingStatsAtLevel(b.typeId, b.level);
      b.fireCooldown = def.fireInterval ?? 1.0;

      if (b.typeId === 'mortar') {
        this.projectiles.push({
          uid: this.nextUid('p'),
          kind: 'mortar',
          fromX: b.x,
          fromY: b.y,
          toX: target.x,
          toY: target.y,
          x: b.x,
          y: b.y,
          progress: 0,
          duration: 0.65,
          damage: stats.damage,
          splashRadius: def.splashRadius ?? 1.2,
          color: def.color,
        });
        this.callbacks?.onEvent?.('mortar');
      } else if (b.typeId === 'laser') {
        this.projectiles.push({
          uid: this.nextUid('p'),
          kind: 'laser',
          fromX: b.x,
          fromY: b.y,
          toX: target.x,
          toY: target.y,
          x: target.x,
          y: target.y,
          progress: 0,
          duration: 0.18,
          damage: stats.damage,
          targetUnitUid: target.uid,
          color: def.color,
        });
        this.damageUnit(target, stats.damage);
        this.callbacks?.onEvent?.('laser');
      } else {
        this.projectiles.push({
          uid: this.nextUid('p'),
          kind: 'bullet',
          fromX: b.x,
          fromY: b.y,
          toX: target.x,
          toY: target.y,
          x: b.x,
          y: b.y,
          progress: 0,
          duration: 0.16,
          damage: stats.damage,
          targetUnitUid: target.uid,
          color: def.color,
        });
        this.callbacks?.onEvent?.('shoot');
      }
    }

    if (powerTopologyChanged) {
      this.recomputePower(false);
    }
  }

  private updateProjectiles(dt: number): void {
    const remaining: SimProjectile[] = [];
    for (const p of this.projectiles) {
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        if (p.kind === 'mortar') {
          const splash = p.splashRadius ?? 1.2;
          for (const u of this.units) {
            if (u.hp > 0 && Math.hypot(u.x - p.toX, u.y - p.toY) <= splash) {
              this.damageUnit(u, p.damage);
            }
          }
          this.effects.push({
            uid: this.nextUid('fx'),
            kind: 'explosion',
            x: p.toX,
            y: p.toY,
            radius: splash,
            ttl: 0.4,
            maxTtl: 0.4,
            color: p.color,
          });
          this.callbacks?.onEvent?.('explosion');
          this.callbacks?.onScreenShake?.(3.5);
        } else if (p.kind === 'bullet' && p.targetUnitUid) {
          const u = this.units.find((unit) => unit.uid === p.targetUnitUid && unit.hp > 0);
          if (u) this.damageUnit(u, p.damage);
        }
      } else {
        p.x = p.fromX + (p.toX - p.fromX) * p.progress;
        p.y = p.fromY + (p.toY - p.fromY) * p.progress;
        remaining.push(p);
      }
    }
    this.projectiles = remaining;
  }

  private updateEffects(dt: number): void {
    for (const fx of this.effects) {
      fx.ttl -= dt;
    }
    this.effects = this.effects.filter((fx) => fx.ttl > 0);
    if (this.effects.length > 80) {
      this.effects = this.effects.slice(-80);
    }
  }

  private damageUnit(u: SimUnit, amount: number): void {
    u.hp = Math.max(0, u.hp - amount);
    this.effects.push({
      uid: this.nextUid('fx'),
      kind: 'floating_text',
      x: u.x,
      y: u.y - 0.3,
      radius: 0,
      ttl: 0.55,
      maxTtl: 0.55,
      color: '#ef4444',
      text: `-${amount}`,
    });
  }

  private damageBuilding(b: SimBuilding, amount: number): void {
    if (b.destroyed) return;
    b.hp = Math.max(0, b.hp - amount);
    this.effects.push({
      uid: this.nextUid('fx'),
      kind: 'floating_text',
      x: b.x,
      y: b.y - 0.3,
      radius: 0,
      ttl: 0.55,
      maxTtl: 0.55,
      color: '#f59e0b',
      text: `-${amount}`,
    });

    if (b.hp <= 0) {
      b.destroyed = true;
      this.effects.push({
        uid: this.nextUid('fx'),
        kind: 'explosion',
        x: b.x,
        y: b.y,
        radius: 0.9,
        ttl: 0.45,
        maxTtl: 0.45,
        color: '#ef4444',
      });
      this.callbacks?.onEvent?.('explosion');
      this.callbacks?.onScreenShake?.(b.typeId === 'core' ? 8 : 3);
      if (b.typeId === 'wall') {
        this.gridVersion += 1;
        for (const u of this.units) {
          if (u.hp > 0 && u.targetUid === b.uid) {
            u.targetUid = null;
            u.path = [];
            u.repathTimer = 0;
          }
        }
      }
      if (b.typeId === 'relay' || b.typeId === 'core') {
        this.gridVersion += 1;
        this.recomputePower(true);
      }
    }
  }

  public getResult(): BattleResult {
    const countable = this.buildings.filter((b) => b.typeId !== 'mine');
    const destroyedCount = countable.filter((b) => b.destroyed).length;
    const destructionPct =
      countable.length > 0 ? Math.round((destroyedCount / countable.length) * 100) : 0;
    const coreDestroyed = this.buildings.some((b) => b.typeId === 'core' && b.destroyed);

    let stars: 0 | 1 | 2 | 3 = 0;
    if (destructionPct === 100) {
      stars = 3;
    } else if (destructionPct >= 75 || coreDestroyed) {
      stars = 2;
    } else if (destructionPct >= 50) {
      stars = 1;
    }

    const storageBonusAlloy = this.buildings
      .filter((b) => b.typeId === 'storage' && b.destroyed)
      .reduce((acc, b) => {
        const base = getBuildingDef(b.typeId)?.lootBonusAlloy ?? 80;
        const mult = 1 + (b.level - 1) * 0.45;
        return acc + Math.round(base * mult);
      }, 0);
    const storageBonusCrystal = this.buildings
      .filter((b) => b.typeId === 'storage' && b.destroyed)
      .reduce((acc, b) => {
        const base = getBuildingDef(b.typeId)?.lootBonusCrystal ?? 30;
        const mult = 1 + (b.level - 1) * 0.45;
        return acc + Math.round(base * mult);
      }, 0);

    const ratio = stars === 3 ? 1 : stars === 2 ? 0.75 : stars === 1 ? 0.45 : 0.1;
    const lootAlloy = Math.round(this.baseRewardAlloy * ratio) + storageBonusAlloy;
    const lootCrystal = Math.round(this.baseRewardCrystal * ratio) + storageBonusCrystal;

    const trophyDelta =
      stars === 3 ? 25 : stars === 2 ? 16 : stars === 1 ? 8 : -Math.min(12, Math.round(this.targetTrophies * 0.03));

    return {
      destructionPct,
      stars,
      coreDestroyed,
      lootAlloy,
      lootCrystal,
      trophyDelta,
      durationSec: Math.round(this.elapsed * 10) / 10,
      unitsDeployed: this.unitsDeployed,
      unitsSurvived: this.units.filter((u) => u.hp > 0).length,
    };
  }
}
