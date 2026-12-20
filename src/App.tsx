import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Save,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Music,
  Zap,
  ArrowUpCircle,
  Move,
  Trash2,
  Flag,
  FastForward,
  HelpCircle,
  Home,
  Share2,
  Shuffle,
  Star,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  Undo2,
} from 'lucide-react';
import { EntityIcon } from './components/EntityIcon';
import { GameCanvas } from './components/GameCanvas';
import { LegendModal } from './components/LegendModal';
import { MainMenu } from './components/MainMenu';
import { ResultModal } from './components/ResultModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { BattleEngine } from './game/engine';
import { computePowerGrid } from './game/powerGrid';
import {
  ABILITIES,
  BOTS,
  BUILDINGS,
  FEATURE_FLAGS,
  UNITS,
  getAbilityDef,
  getBuildingDef,
  getBuildingStatsAtLevel,
} from './game/registry';
import type { RenderState } from './game/renderer';
import { sound } from './game/sound';
import { createDefaultProfile, storage } from './game/storage';
import {
  DIFFICULTY_LABELS,
  generateRandomBase,
  getHighestUnlockedLevel,
  loadRaidDifficulty,
  loadRaidLevel,
  loadRaidProgress,
  recordRaidLevelWin,
  saveRaidDifficulty,
  saveRaidLevel,
  type GeneratedRaidBase,
  type RaidDifficultyChoice,
  type RaidProgressMap,
} from './game/raidGenerator';
import { buildShareUrl, decodeBaseCode, encodeBaseCode } from './game/shareCode';
import { TUTORIAL_BOT } from './game/tutorialLevel';
import {
  GRID_SIZE,
  type BattleResult,
  type BotBase,
  type PlacedBuilding,
  type PlayerProfile,
  type TargetCategory,
} from './game/types';

type ScreenMode = 'menu' | 'build' | 'scout' | 'raid';
const TUTORIAL_DONE_KEY = 'bastion_raid_tutorial_done';

const BUILDING_ROLES: Record<string, string> = {
  core: 'Главный узел',
  relay: 'Передаёт ток',
  wall: 'Блокирует путь',
  turret: 'Против пехоты',
  mortar: 'AoE-обстрел',
  laser: 'По макс. HP',
  mine: 'Скрытый стан',
  storage: 'Бонусный лут',
};

const UNIT_ROLES: Record<string, string> = {
  trooper: 'Быстрый боец',
  sapper: '×3 по стенам',
  tank: 'Живой щит',
  drone: 'Летит к реле',
};

export function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => createDefaultProfile());
  const [opponents, setOpponents] = useState<BotBase[]>(BOTS);
  const [mode, setMode] = useState<ScreenMode>('menu');
  const [soundOn, setSoundOn] = useState(FEATURE_FLAGS.enableSound);
  const [musicOn, setMusicOn] = useState(() => {
    try {
      return localStorage.getItem('bastion_raid_music') !== '0';
    } catch {
      return true;
    }
  });
  const [showLegend, setShowLegend] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [scoutCodeInput, setScoutCodeInput] = useState('');
  const [scoutCodeError, setScoutCodeError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Build mode state
  const [buildToolType, setBuildToolType] = useState<string | null>('turret');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const selectedUid = selectedUids.length === 1 ? selectedUids[0] : null;
  const setSelectedUid = useCallback((uid: string | null) => {setSelectedUids(uid ? [uid] : []);}, []);
  const [movingUid, setMovingUid] = useState<string | null>(null);
  const [movingGroup, setMovingGroup] = useState(false);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [historyCount, setHistoryCount] = useState(0);

  // Scout & Raid state
  const [raidLevel, setRaidLevel] = useState<number>(() => loadRaidLevel());
  const [raidDifficulty, setRaidDifficulty] = useState<RaidDifficultyChoice>(() => loadRaidDifficulty());
  const [raidProgress, setRaidProgress] = useState<RaidProgressMap>(() => loadRaidProgress());
  const [showLevelMap, setShowLevelMap] = useState(false);
  const [randomBot, setRandomBot] = useState<GeneratedRaidBase>(() =>
    generateRandomBase(loadRaidLevel(), { difficulty: loadRaidDifficulty() })
  );
  const [selectedBot, setSelectedBot] = useState<BotBase>(() => randomBot);
  const [scoutTimer, setScoutTimer] = useState(FEATURE_FLAGS.scoutDurationSec);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(UNITS[0].id);
  const [selectedAbilityId, setSelectedAbilityId] = useState<string | null>(null);
  const [selectedUnitUids, setSelectedUnitUids] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [unitGroups, setUnitGroups] = useState<{ G1: string[]; G2: string[] }>({ G1: [], G2: [] });
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [isPracticeRaid, setIsPracticeRaid] = useState(false);
  const [raidTick, setRaidTick] = useState(0);
  const [battleResult, setBattleResult] = useState<BattleResult | null>(null);

  const engineRef = useRef<BattleEngine | null>(null);
  const shakeRef = useRef(0);
  const draggingUidRef = useRef<string | null>(null);
  const dragAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const dragHistoryPushedRef = useRef(false);
  const buildHistoryRef = useRef<Array<{ buildings: PlacedBuilding[]; alloy: number; crystal: number }>>([]);
  const buildMarqueeDownRef = useRef<{ gx: number; gy: number; cellX: number; cellY: number } | null>(null);
  const hasLoadedProfileRef = useRef(false);
  const selectionBoxRef = useRef<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  } | null>(null);
  const raidDownRef = useRef<{ gx: number; gy: number; cellX: number; cellY: number } | null>(null);

  useEffect(() => {
    void storage.loadProfile().then((loaded) => {
      hasLoadedProfileRef.current = true;
      setProfile(loaded);
    });
    void storage.listOpponents().then(setOpponents);
    const params = new URLSearchParams(window.location.search);
    const baseParam = params.get('base');
    if (baseParam) {
      const res = decodeBaseCode(baseParam);
      if (res.ok) {
        setSelectedBot(res.bot);
        setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
        setMode('scout');
      }
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedProfileRef.current) return;
    void storage.saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    if (mode !== 'raid') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setSelectedUnitUids([]);
        setSelectedAbilityId(null);
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const u = UNITS[Number(e.key) - 1];
        if (u) {
          setSelectedUnitId(u.id);
          setSelectedAbilityId(null);
        }
      } else if (e.key.toLowerCase() === 'q') {
        const emp = ABILITIES[0];
        if (emp && (engineRef.current?.abilityCharges[emp.id] ?? 0) > 0) {
          setSelectedAbilityId((prev) => (prev === emp.id ? null : emp.id));
        }
      } else if (e.key.toLowerCase() === 'e') {
        const smoke = ABILITIES[1];
        if (smoke && (engineRef.current?.abilityCharges[smoke.id] ?? 0) > 0) {
          setSelectedAbilityId((prev) => (prev === smoke.id ? null : smoke.id));
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        setSpeedMultiplier((s) => (s === 1 ? 2 : 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const notify = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const pushBuildHistory = useCallback((snapshot: { buildings: PlacedBuilding[]; alloy: number; crystal: number }) => {
    buildHistoryRef.current.push({
      buildings: snapshot.buildings.map((b) => ({ ...b })),
      alloy: snapshot.alloy,
      crystal: snapshot.crystal,
    });
    if (buildHistoryRef.current.length > 50) {
      buildHistoryRef.current.shift();
    }
    setHistoryCount(buildHistoryRef.current.length);
  }, []);

  const handleUndoBuild = useCallback(() => {
    const prevSnap = buildHistoryRef.current.pop();
    if (!prevSnap) {
      notify('Нечего отменять');
      return;
    }
    setHistoryCount(buildHistoryRef.current.length);
    setProfile((prev) => ({
      ...prev,
      alloy: prevSnap.alloy,
      crystal: prevSnap.crystal,
      base: {
        ...prev.base,
        buildings: prevSnap.buildings,
      },
    }));
    setMovingUid(null);
    setMovingGroup(false);
    setSelectedUids((uids) => uids.filter((id) => prevSnap.buildings.some((b) => b.uid === id)));
    notify('Действие отменено');
  }, [notify]);

  useEffect(() => {
    if (mode !== 'build') return;
    const onBuildKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndoBuild();
      } else if (e.key === 'Escape') {
        setMovingUid(null);
        setMovingGroup(false);
        setSelectedUids([]);
        setBuildToolType(null);
      }
    };
    window.addEventListener('keydown', onBuildKeyDown);
    return () => window.removeEventListener('keydown', onBuildKeyDown);
  }, [mode, handleUndoBuild]);

  const openRandomScout = useCallback(
    (targetLevel?: number, diffOverride?: RaidDifficultyChoice) => {
      const lvl = targetLevel ?? raidLevel;
      const diff = diffOverride ?? raidDifficulty;
      const generated = generateRandomBase(lvl, {
        difficulty: diff,
        excludeTemplateId: randomBot.templateId,
      });
      setIsPracticeRaid(false);
      setRaidLevel(lvl);
      saveRaidLevel(lvl);
      setRandomBot(generated);
      setSelectedBot(generated);
      setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
      setMode('scout');
    },
    [raidLevel, raidDifficulty, randomBot.templateId]
  );

  const rerollRandomBot = useCallback(() => {
    const generated = generateRandomBase(raidLevel, {
      difficulty: raidDifficulty,
      excludeTemplateId: randomBot.templateId,
    });
    setRandomBot(generated);
    setSelectedBot(generated);
    setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
  }, [raidLevel, raidDifficulty, randomBot.templateId]);

  const changeRaidDifficulty = useCallback(
    (choice: RaidDifficultyChoice) => {
      setRaidDifficulty(choice);
      saveRaidDifficulty(choice);
      const generated = generateRandomBase(raidLevel, {
        difficulty: choice,
        excludeTemplateId: randomBot.templateId,
      });
      setRandomBot(generated);
      setSelectedBot(generated);
      setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
    },
    [raidLevel, randomBot.templateId]
  );

  const powerGrid = useMemo(() => computePowerGrid(profile.base.buildings), [profile.base.buildings]);

  // Scout countdown
  useEffect(() => {
    if (mode !== 'scout') return;
    const id = setInterval(() => {
      setScoutTimer((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [mode]);

  useEffect(() => {
    sound.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    sound.setMusicEnabled(musicOn);
    try {
      localStorage.setItem('bastion_raid_music', musicOn ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [musicOn]);

  useEffect(() => {
    sound.setMusicMode(mode === 'raid' ? 'raid' : 'menu');
  }, [mode]);

  useEffect(() => {
    const events = ['pointerdown', 'click', 'touchstart', 'keydown'] as const;
    const unlock = () => {
      sound.unlockAndStartMusic();
      if (sound.isRunning()) {
        events.forEach((ev) => window.removeEventListener(ev, unlock, true));
      }
    };
    events.forEach((ev) => window.addEventListener(ev, unlock, true));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, unlock, true));
    };
  }, []);

  const startRaid = useCallback(
    (bot: BotBase, practice = false) => {
      setIsPracticeRaid(practice);
      setSelectedBot(bot);
      setBattleResult(null);
      setSelectedAbilityId(null);
      setSelectedUnitUids([]);
      setUnitGroups({ G1: [], G2: [] });
      setSpeedMultiplier(1);
      engineRef.current = new BattleEngine(bot, {
        rewardAlloy: bot.rewardAlloy,
        rewardCrystal: bot.rewardCrystal,
        targetTrophies: bot.trophies,
        callbacks: {
          onEvent: (kind) => sound.play(kind),
          onScreenShake: (intensity) => {
            shakeRef.current = Math.max(shakeRef.current, intensity);
          },
        },
      });
      setMode('raid');
    },
    []
  );

  // Auto-start raid when scout timer hits 0
  useEffect(() => {
    if (mode === 'scout' && scoutTimer === 0) {
      startRaid(selectedBot);
    }
  }, [mode, scoutTimer, selectedBot, startRaid]);

  // Fixed-timestep simulation loop in raid mode (throttled HUD sync ~8 Hz + visibilitychange guard)
  useEffect(() => {
    if (mode !== 'raid') return;
    let last = performance.now();
    let lastHudSync = last;
    let rafId = 0;

    const onVisibilityChange = () => {
      if (!document.hidden) {
        last = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const engine = engineRef.current;
      if (engine && !engine.finished) {
        for (let i = 0; i < speedMultiplier; i++) {
          engine.step(rawDt);
        }
        shakeRef.current = Math.max(0, shakeRef.current - rawDt * 18);

        if (now - lastHudSync >= 125 || engine.finished) {
          lastHudSync = now;
          setRaidTick((t) => (t + 1) % 100000);
        }

        if (engine.finished) {
          const rawRes = engine.getResult();
          const res: BattleResult = isPracticeRaid
            ? { ...rawRes, trophyDelta: 0 }
            : rawRes;
          setBattleResult(res);
          if (res.stars >= 1) {
            sound.play('victory');
          }
          if (!isPracticeRaid && selectedBot.id.startsWith('random_lvl_') && res.stars >= 1) {
            const playedDiff =
              'raidDifficulty' in selectedBot
                ? (selectedBot as GeneratedRaidBase).raidDifficulty
                : randomBot.raidDifficulty;
            const winStars = Math.min(3, Math.max(1, res.stars)) as 1 | 2 | 3;
            setRaidProgress((prev) => {
              const updated = recordRaidLevelWin(prev, raidLevel, winStars, playedDiff);
              const highest = getHighestUnlockedLevel(updated, raidLevel + 1);
              setRaidLevel(highest);
              saveRaidLevel(highest);
              return updated;
            });
            notify(`Уровень ${raidLevel} пройден (${winStars}★)!`);
          }
          setProfile((prev) => {
            const updated: PlayerProfile = {
              ...prev,
              alloy: prev.alloy + res.lootAlloy,
              crystal: prev.crystal + res.lootCrystal,
              trophies: isPracticeRaid ? prev.trophies : Math.max(0, prev.trophies + res.trophyDelta),
            };
            void storage.saveProfile(updated);
            return updated;
          });
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [mode, speedMultiplier, isPracticeRaid, raidLevel, selectedBot.id, notify]);

  const handleBuildCellClick = (x: number, y: number) => {
    const isOuter = x === 0 || x === GRID_SIZE - 1 || y === 0 || y === GRID_SIZE - 1;
    if (isOuter) {
      notify('Внешнее кольцо — зона высадки атакующих');
      return;
    }

    const existing = profile.base.buildings.find((b) => b.x === x && b.y === y);

    if (movingGroup && selectedUids.length > 0) {
      const group = profile.base.buildings.filter((b) => selectedUids.includes(b.uid));
      if (group.length === 0) {
        setMovingGroup(false);
        return;
      }
      const anchor = group[0];
      const dx = x - anchor.x;
      const dy = y - anchor.y;
      if (dx === 0 && dy === 0) {
        setMovingGroup(false);
        return;
      }
      const selectedSet = new Set(selectedUids);
      const valid = group.every((b) => {
        const nx = b.x + dx;
        const ny = b.y + dy;
        if (nx <= 0 || nx >= GRID_SIZE - 1 || ny <= 0 || ny >= GRID_SIZE - 1) return false;
        return !profile.base.buildings.some((o) => !selectedSet.has(o.uid) && o.x === nx && o.y === ny);
      });
      if (!valid) {
        notify('Нельзя переместить группу сюда');
        return;
      }
      pushBuildHistory({
        buildings: profile.base.buildings,
        alloy: profile.alloy,
        crystal: profile.crystal,
      });
      setProfile((prev) => ({
        ...prev,
        base: {
          ...prev.base,
          buildings: prev.base.buildings.map((b) =>
            selectedSet.has(b.uid) ? { ...b, x: b.x + dx, y: b.y + dy } : b
          ),
        },
      }));
      setMovingGroup(false);
      notify(`Перемещено объектов: ${group.length}`);
      return;
    }

    if (movingUid) {
      if (existing) {
        notify('Клетка занята');
        return;
      }
      pushBuildHistory({
        buildings: profile.base.buildings,
        alloy: profile.alloy,
        crystal: profile.crystal,
      });
      setProfile((prev) => ({
        ...prev,
        base: {
          ...prev.base,
          buildings: prev.base.buildings.map((b) => (b.uid === movingUid ? { ...b, x, y } : b)),
        },
      }));
      setMovingUid(null);
      return;
    }

    if (existing) {
      setSelectedUid(existing.uid);
      setBuildToolType(null);
      return;
    }

    if (!buildToolType) {
      setSelectedUids([]);
      return;
    }

    const def = getBuildingDef(buildToolType);
    if (!def) return;

    const count = profile.base.buildings.filter((b) => b.typeId === buildToolType).length;
    if (count >= def.maxCount) {
      notify(`Лимит ${def.name}: ${def.maxCount}`);
      return;
    }

    if (profile.alloy < def.costAlloy || profile.crystal < def.costCrystal) {
      notify('Недостаточно ресурсов');
      return;
    }

    const newBuilding: PlacedBuilding = {
      uid: `b_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      typeId: buildToolType,
      x,
      y,
      level: 1,
    };

    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy - def.costAlloy,
      crystal: prev.crystal - def.costCrystal,
      base: {
        ...prev.base,
        buildings: [...prev.base.buildings, newBuilding],
      },
    }));
    setSelectedUid(newBuilding.uid);
  };

  const handleRaidCellClick = (x: number, y: number) => {
    const engine = engineRef.current;
    if (!engine || engine.finished) return;

    if (selectedAbilityId) {
      if (engine.useAbility(selectedAbilityId, x, y)) {
        setSelectedAbilityId(null);
      } else {
        notify('Заряды способности исчерпаны');
      }
      return;
    }

    // 1. Check if clicking an alive unit
    const clickedUnit = engine.units.find(
      (u) => u.hp > 0 && Math.hypot(u.x - x, u.y - y) <= 0.65
    );
    if (clickedUnit) {
      setSelectedUnitUids((prev) => {
        if (multiSelectMode) {
          return prev.includes(clickedUnit.uid)
            ? prev.filter((id) => id !== clickedUnit.uid)
            : [...prev, clickedUnit.uid];
        }
        return prev.length === 1 && prev[0] === clickedUnit.uid ? [] : [clickedUnit.uid];
      });
      return;
    }

    // 2. If units are selected and clicking a visible alive building -> assign manual target
    if (selectedUnitUids.length > 0) {
      const targetBuilding = engine.buildings.find(
        (b) =>
          !b.destroyed &&
          b.x === x &&
          b.y === y &&
          !(getBuildingDef(b.typeId)?.hiddenUntilTriggered && !b.triggered)
      );
      if (targetBuilding) {
        engine.setManualTarget(selectedUnitUids, targetBuilding.uid);
        notify(`Цель: ${getBuildingDef(targetBuilding.typeId)?.name ?? targetBuilding.typeId}`);
        return;
      }
    }

    // 3. Otherwise deploy on drop-zone
    if (!engine.deployUnit(selectedUnitId, x, y)) {
      if (!engine.isDropZone(x, y)) {
        notify('Высаживайте юнитов на красное внешнее кольцо');
      } else {
        notify('Недостаточно слотов высадки');
      }
    }
  };

  const handleClearBase = () => {
    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    let refundAlloy = 0;
    for (const b of profile.base.buildings) {
      if (b.typeId === 'core') continue;
      const def = getBuildingDef(b.typeId);
      if (def?.deletable) {
        refundAlloy += Math.round(def.costAlloy * 0.5);
      }
    }
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy + refundAlloy,
      base: {
        ...prev.base,
        buildings: prev.base.buildings.filter((b) => b.typeId === 'core'),
      },
    }));
    setSelectedUids([]);
    setMovingUid(null);
    setMovingGroup(false);
    setConfirmClear(false);
    notify(`База очищена (+${refundAlloy} Сплава)`);
  };
  const selectedBuildings = profile.base.buildings.filter((b) => selectedUids.includes(b.uid));
  const selectedBuilding = selectedBuildings.length === 1 ? selectedBuildings[0] : null;
  const selectedBuildingDef = selectedBuilding ? getBuildingDef(selectedBuilding.typeId) : null;

  const handleUpgradeSelected = () => {
    if (!selectedBuilding || !selectedBuildingDef) return;
    const nextLvl = selectedBuildingDef.levels.find((l) => l.level === selectedBuilding.level + 1);
    if (!nextLvl) {
      notify('Максимальный уровень');
      return;
    }
    if (profile.alloy < nextLvl.upgradeAlloy || profile.crystal < nextLvl.upgradeCrystal) {
      notify('Недостаточно ресурсов для улучшения');
      return;
    }
    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy - nextLvl.upgradeAlloy,
      crystal: prev.crystal - nextLvl.upgradeCrystal,
      base: {
        ...prev.base,
        buildings: prev.base.buildings.map((b) =>
          b.uid === selectedBuilding.uid ? { ...b, level: b.level + 1 } : b
        ),
      },
    }));
  };

  const handleUpgradeSelectedGroup = () => {
    const upgradable: Array<{ uid: string; alloy: number; crystal: number }> = [];
    let totalAlloy = 0;
    let totalCrystal = 0;
    for (const b of selectedBuildings) {
      const def = getBuildingDef(b.typeId);
      const nextLvl = def?.levels.find((l) => l.level === b.level + 1);
      if (!nextLvl) continue;
      upgradable.push({ uid: b.uid, alloy: nextLvl.upgradeAlloy, crystal: nextLvl.upgradeCrystal });
      totalAlloy += nextLvl.upgradeAlloy;
      totalCrystal += nextLvl.upgradeCrystal;
    }
    if (upgradable.length === 0) {
      notify('Все выбранные объекты максимального уровня');
      return;
    }
    if (profile.alloy < totalAlloy || profile.crystal < totalCrystal) {
      notify(`Недостаточно ресурсов (${totalAlloy} Спл${totalCrystal > 0 ? ` · ${totalCrystal} Кр` : ''})`);
      return;
    }
    const upgradeSet = new Set(upgradable.map((u) => u.uid));
    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy - totalAlloy,
      crystal: prev.crystal - totalCrystal,
      base: {
        ...prev.base,
        buildings: prev.base.buildings.map((b) =>
          upgradeSet.has(b.uid) ? { ...b, level: b.level + 1 } : b
        ),
      },
    }));
    notify(`Улучшено объектов: ${upgradable.length}`);
  };

  const handleDeleteSelected = () => {
    if (!selectedBuilding || !selectedBuildingDef || !selectedBuildingDef.deletable) return;
    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy + Math.round(selectedBuildingDef.costAlloy * 0.5),
      base: {
        ...prev.base,
        buildings: prev.base.buildings.filter((b) => b.uid !== selectedBuilding.uid),
      },
    }));
    setSelectedUids([]);
  };

  const handleDeleteSelectedGroup = () => {
    const deletable = selectedBuildings.filter((b) => getBuildingDef(b.typeId)?.deletable);
    if (deletable.length === 0) return;
    let refundAlloy = 0;
    const delSet = new Set(deletable.map((b) => b.uid));
    for (const b of deletable) {
      const def = getBuildingDef(b.typeId);
      if (def) refundAlloy += Math.round(def.costAlloy * 0.5);
    }
    pushBuildHistory({
      buildings: profile.base.buildings,
      alloy: profile.alloy,
      crystal: profile.crystal,
    });
    setProfile((prev) => ({
      ...prev,
      alloy: prev.alloy + refundAlloy,
      base: {
        ...prev.base,
        buildings: prev.base.buildings.filter((b) => !delSet.has(b.uid)),
      },
    }));
    setSelectedUids([]);
    setMovingGroup(false);
    notify(`Удалено: ${deletable.length} (+${refundAlloy} Сплава)`);
  };

  const getRenderState = useCallback(
    (timeSec: number): RenderState => {
      if (mode === 'build') {
        return {
          mode: 'build',
          buildings: profile.base.buildings,
          powerEdges: powerGrid.edges,
          poweredUids: powerGrid.poweredUids,
          unpoweredTurretUids: powerGrid.unpoweredTurretUids,
          hoverCell,
          selectedUid,
          selectedUids: new Set(selectedUids),
          selectionBox,
          timeSec,
        };
      }
      if (mode === 'scout') {
        const botGrid = computePowerGrid(selectedBot.buildings);
        return {
          mode: 'scout',
          buildings: selectedBot.buildings,
          powerEdges: botGrid.edges,
          poweredUids: botGrid.poweredUids,
          unpoweredTurretUids: botGrid.unpoweredTurretUids,
          hoverCell,
          showDropZone: true,
          timeSec,
        };
      }
      const engine = engineRef.current;
      const abilityDef = selectedAbilityId ? getAbilityDef(selectedAbilityId) : undefined;
      return {
        mode: 'raid',
        buildings: engine?.buildings ?? [],
        powerEdges: engine?.powerEdges ?? [],
        poweredUids: new Set(engine?.buildings.filter((b) => b.powered).map((b) => b.uid) ?? []),
        units: engine?.units ?? [],
        projectiles: engine?.projectiles ?? [],
        effects: engine?.effects ?? [],
        hoverCell,
        selectedUnitUids: new Set(selectedUnitUids),
        selectionBox,
        showDropZone: !selectedAbilityId,
        abilityPreview: abilityDef ? { radius: abilityDef.radius, color: abilityDef.color } : null,
        timeSec,
        shakeIntensity: shakeRef.current,
      };
    },
    [mode, profile.base.buildings, powerGrid, hoverCell, selectedUid, selectedUids, selectedBot, selectedAbilityId, selectedUnitUids, selectionBox]
  );

  const engine = engineRef.current;
  const raidTimeLeft = engine ? Math.max(0, Math.ceil(engine.duration - engine.elapsed)) : 90;
  void raidTick;

  const handlePlayFromMenu = useCallback(() => {
    setMode('build');
    try {
      if (localStorage.getItem(TUTORIAL_DONE_KEY) !== '1') {
        setShowTutorial(true);
      }
    } catch {
      setShowTutorial(true);
    }
  }, []);

  const handleCompleteTutorial = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_DONE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setShowTutorial(false);
  }, []);

  const clearBaseQueryParam = useCallback(() => {
    if (window.location.search.includes('base=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleChallengeCode = useCallback((input: string): string | null => {
    const res = decodeBaseCode(input);
    if (!res.ok) return res.error;
    setIsPracticeRaid(false);
    setSelectedBot(res.bot);
    setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
    setMode('scout');
    return null;
  }, []);

  const startPracticeRaid = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_DONE_KEY, '1');
    } catch {
      // ignore
    }
    setShowTutorial(false);
    startRaid(TUTORIAL_BOT, true);
  }, [startRaid]);

  if (mode === 'menu') {
    return (
      <>
        <MainMenu
          profile={profile}
          onPlay={handlePlayFromMenu}
          onRaid={() => openRandomScout()}
          onPractice={startPracticeRaid}
          onTutorial={() => setShowTutorial(true)}
          onLegend={() => setShowLegend(true)}
          onChallengeCode={handleChallengeCode}
        />
        {showLegend && <LegendModal onClose={() => setShowLegend(false)} />}
        {showTutorial && (
          <TutorialOverlay
            onComplete={handleCompleteTutorial}
            onSkip={handleCompleteTutorial}
            onStartPractice={startPracticeRaid}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      {/* Top HUD */}
      <header className="bastion-panel sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-x-0 border-t-0 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/50 bg-gradient-to-br from-amber-500/30 to-slate-950 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.28)]">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-widest text-white">BASTION RAID</h1>
            <p className="text-xs text-slate-300">
              {mode === 'build' ? 'Редактор базы' : mode === 'scout' ? 'Разведка цели' : `Бой: ${selectedBot.name}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="rounded-full border border-slate-700/60 bg-slate-900/75 px-3 py-1 tabular-nums backdrop-blur-md">
            <span className="text-slate-400">Сплав: </span>
            <span className="font-bold text-amber-400">{profile.alloy}</span>
          </div>
          <div className="rounded-full border border-slate-700/60 bg-slate-900/75 px-3 py-1 tabular-nums backdrop-blur-md">
            <span className="text-slate-400">Кристаллы: </span>
            <span className="font-bold text-sky-400">{profile.crystal}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-slate-700/60 bg-slate-900/75 px-3 py-1 tabular-nums backdrop-blur-md">
            <Trophy className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-bold text-emerald-400">{profile.trophies}</span>
          </div>
          {mode === 'build' && (
            <div className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5">
              <span className="text-slate-400">Защита: </span>
              <span
                className={`font-bold ${
                  powerGrid.poweredTurrets === powerGrid.totalTurrets ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {powerGrid.poweredTurrets}/{powerGrid.totalTurrets} турелей запитано
              </span>
            </div>
          )}
          <button
            onClick={() => setMusicOn((m) => !m)}
            className={`bastion-btn-surface rounded-lg p-2 transition ${
              musicOn ? 'text-sky-300' : 'text-slate-500'
            }`}
            title={musicOn ? 'Выключить музыку' : 'Включить музыку'}
          >
            <Music className="h-4 w-4" />
          </button>
          <button
            onClick={() => setSoundOn((s) => !s)}
            className="bastion-btn-surface rounded-lg p-2 text-slate-200"
            title="Звуковые эффекты"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setShowLegend(true)}
            className="bastion-btn-surface rounded-lg p-2 text-slate-200"
            title="Справочник"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              clearBaseQueryParam();
              setMode('menu');
            }}
            className="bastion-btn-surface flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-100"
            title="В главное меню"
          >
            <Home className="h-3.5 w-3.5" />
            Меню
          </button>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'build' && (
            <>
              <button
                onClick={() => {
                  void storage.saveProfile(profile);
                  notify('База сохранена');
                }}
                className="bastion-btn-surface flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-slate-100"
              >
                <Save className="h-4 w-4 text-sky-400" />
                Сохранить базу
              </button>
              <button
                onClick={() => openRandomScout()}
                className="bastion-btn-rose flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-black uppercase tracking-wide"
              >
                <Swords className="h-4 w-4" />
                В атаку!
              </button>
            </>
          )}
          {mode === 'scout' && (
            <>
              <button
                onClick={() => setMode('build')}
                className="bastion-btn-surface rounded-lg px-3 py-2 text-sm font-bold text-slate-100"
              >
                Назад
              </button>
              <button
                onClick={() => startRaid(selectedBot)}
                className="bastion-btn-amber flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-black"
              >
                <Crosshair className="h-4 w-4" />
                В бой сразу ({scoutTimer}с)
              </button>
            </>
          )}
          {mode === 'raid' && (
            <>
              <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm font-bold text-amber-400">
                {raidTimeLeft}с
              </div>
              {FEATURE_FLAGS.enable2xSpeed && (
                <button
                  onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                  className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                    speedMultiplier === 2
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  <FastForward className="h-4 w-4" />
                  {speedMultiplier}x
                </button>
              )}
              <button
                onClick={() => engineRef.current?.surrender()}
                className="flex items-center gap-1.5 rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-900/60"
              >
                <Flag className="h-4 w-4" />
                Сдаться
              </button>
            </>
          )}
        </div>
      </header>

      {statusMsg && (
        <div className="fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-full border border-amber-500/40 bg-slate-900/95 px-4 py-1.5 text-sm text-amber-300 shadow-lg">
          {statusMsg}
        </div>
      )}

      {/* Step Hint Banner */}
      <div className="border-b border-slate-800/60 bg-slate-900/40 px-4 py-1.5 text-center text-xs text-slate-300">
        {mode === 'build' && 'Соедини турели с Ядром через Реле. Нажми «В атаку!», когда база готова.'}
        {mode === 'scout' && 'Красная рамка — зона высадки. Найди слабое Реле, чтобы отключить турели.'}
        {mode === 'raid' && !isPracticeRaid && 'Выбери юнита и кликай по красной зоне. Зажми мышь на поле, чтобы выделить отряд рамкой.'}
        {mode === 'raid' && isPracticeRaid && (() => {
          const relayDown = engine?.buildings.some((b) => b.typeId === 'relay' && b.destroyed);
          if (relayDown) return 'Тренировка: Реле уничтожено — турели справа отключились! Добей Ядро.';
          if ((engine?.unitsDeployed ?? 0) === 0) {
            return 'Тренировка: Высади Дрона или Подрывника на красной рамке рядом с вынесенным Реле.';
          }
          return 'Тренировка: Попробуй EMP на турелях или Дым для защиты юнитов.';
        })()}
      </div>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 p-3 sm:p-4 lg:flex-row lg:items-start">
        <div className="flex flex-1 items-center justify-center">
          <div className="relative aspect-square w-full max-w-[min(580px,calc(100vh-140px))]">
            <GameCanvas
              getRenderState={getRenderState}
              onCellClick={(x, y) => {
                if (mode === 'build') handleBuildCellClick(x, y);
                else if (mode === 'raid') handleRaidCellClick(x, y);
              }}
              onGridPointerDown={(gx, gy, cellX, cellY) => {
                if (mode === 'raid') {
                  raidDownRef.current = { gx, gy, cellX, cellY };
                  selectionBoxRef.current = null;
                  setSelectionBox(null);
                } else if (mode === 'build') {
                  const existing = profile.base.buildings.find((b) => b.x === cellX && b.y === cellY);
                  if (!existing && !movingUid && !movingGroup) {
                    buildMarqueeDownRef.current = { gx, gy, cellX, cellY };
                    selectionBoxRef.current = null;
                    setSelectionBox(null);
                  } else {
                    buildMarqueeDownRef.current = null;
                  }
                }
              }}
              onGridPointerMove={(gx, gy, _cellX, _cellY, isDragging) => {
                if (mode === 'raid' && raidDownRef.current && isDragging) {
                  const box = {
                    startX: raidDownRef.current.gx,
                    startY: raidDownRef.current.gy,
                    endX: gx,
                    endY: gy,
                  };
                  selectionBoxRef.current = box;
                  setSelectionBox(box);
                } else if (mode === 'build' && buildMarqueeDownRef.current && isDragging && !draggingUidRef.current) {
                  const box = {
                    startX: buildMarqueeDownRef.current.gx,
                    startY: buildMarqueeDownRef.current.gy,
                    endX: gx,
                    endY: gy,
                  };
                  selectionBoxRef.current = box;
                  setSelectionBox(box);
                }
              }}
              onGridPointerUp={(_gx, _gy, _cellX, _cellY, dragged) => {
                if (mode === 'build') {
                  const down = buildMarqueeDownRef.current;
                  const box = selectionBoxRef.current;
                  buildMarqueeDownRef.current = null;
                  selectionBoxRef.current = null;
                  setSelectionBox(null);

                  if (dragged && box) {
                    const minX = Math.min(box.startX, box.endX);
                    const maxX = Math.max(box.startX, box.endX);
                    const minY = Math.min(box.startY, box.endY);
                    const maxY = Math.max(box.startY, box.endY);
                    const picked = profile.base.buildings
                      .filter((b) => {
                        const bx = b.x + 0.5;
                        const by = b.y + 0.5;
                        return bx >= minX - 0.35 && bx <= maxX + 0.35 && by >= minY - 0.35 && by <= maxY + 0.35;
                      })
                      .map((b) => b.uid);
                    if (picked.length > 0) {
                      setSelectedUids(picked);
                      setBuildToolType(null);
                      setMovingUid(null);
                      setMovingGroup(false);
                      notify(`Выделено объектов: ${picked.length}`);
                    } else {
                      setSelectedUids([]);
                    }
                    return;
                  }

                  if (!dragged && down) {
                    handleBuildCellClick(down.cellX, down.cellY);
                  }
                  return;
                }

                if (mode !== 'raid') return;
                const down = raidDownRef.current;
                const box = selectionBoxRef.current;
                raidDownRef.current = null;
                selectionBoxRef.current = null;
                setSelectionBox(null);

                if (dragged && box && engineRef.current) {
                  const minX = Math.min(box.startX, box.endX);
                  const maxX = Math.max(box.startX, box.endX);
                  const minY = Math.min(box.startY, box.endY);
                  const maxY = Math.max(box.startY, box.endY);
                  const picked = engineRef.current.units
                    .filter((u) => {
                      if (u.hp <= 0) return false;
                      const ux = u.x + 0.5;
                      const uy = u.y + 0.5;
                      return (
                        ux >= minX - 0.35 &&
                        ux <= maxX + 0.35 &&
                        uy >= minY - 0.35 &&
                        uy <= maxY + 0.35
                      );
                    })
                    .map((u) => u.uid);
                  if (picked.length > 0) {
                    setSelectedUnitUids(picked);
                    setSelectedAbilityId(null);
                    notify(`Выделено юнитов: ${picked.length}`);
                  } else {
                    setSelectedUnitUids([]);
                  }
                  return;
                }

                if (!dragged && down) {
                  handleRaidCellClick(down.cellX, down.cellY);
                }
              }}
              onCellPointerDown={(x, y) => {
                if (mode === 'build') {
                  if (movingUid || movingGroup) {
                    handleBuildCellClick(x, y);
                    return;
                  }
                  const existing = profile.base.buildings.find((b) => b.x === x && b.y === y);
                  if (existing) {
                    if (!selectedUids.includes(existing.uid)) {
                      setSelectedUid(existing.uid);
                    }
                    setBuildToolType(null);
                    draggingUidRef.current = existing.uid;
                    dragAnchorRef.current = { x, y };
                    dragHistoryPushedRef.current = false;
                  }
                }
              }}
              onCellDragMove={(x, y) => {
                if (mode !== 'build' || !draggingUidRef.current || !dragAnchorRef.current) return;
                const dx = x - dragAnchorRef.current.x;
                const dy = y - dragAnchorRef.current.y;
                if (dx === 0 && dy === 0) return;

                const isGroupDrag =
                  selectedUids.length > 1 && selectedUids.includes(draggingUidRef.current);
                const moveUids = isGroupDrag ? selectedUids : [draggingUidRef.current];
                const moveSet = new Set(moveUids);
                const movingBuildings = profile.base.buildings.filter((b) => moveSet.has(b.uid));

                const valid = movingBuildings.every((b) => {
                  const nx = b.x + dx;
                  const ny = b.y + dy;
                  if (nx <= 0 || nx >= GRID_SIZE - 1 || ny <= 0 || ny >= GRID_SIZE - 1) return false;
                  return !profile.base.buildings.some((o) => !moveSet.has(o.uid) && o.x === nx && o.y === ny);
                });
                if (!valid) return;

                if (!dragHistoryPushedRef.current) {
                  pushBuildHistory({
                    buildings: profile.base.buildings,
                    alloy: profile.alloy,
                    crystal: profile.crystal,
                  });
                  dragHistoryPushedRef.current = true;
                }

                dragAnchorRef.current = { x, y };
                setProfile((prev) => ({
                  ...prev,
                  base: {
                    ...prev.base,
                    buildings: prev.base.buildings.map((b) =>
                      moveSet.has(b.uid) ? { ...b, x: b.x + dx, y: b.y + dy } : b
                    ),
                  },
                }));
              }}
              onCellPointerUp={(dragged) => {
                if (mode === 'build' && draggingUidRef.current) {
                  if (dragged && dragHistoryPushedRef.current) {
                    const count =
                      selectedUids.length > 1 && selectedUids.includes(draggingUidRef.current)
                        ? selectedUids.length
                        : 1;
                    notify(count > 1 ? `Перемещено объектов: ${count}` : 'Здание перемещено');
                  }
                  draggingUidRef.current = null;
                  dragAnchorRef.current = null;
                  dragHistoryPushedRef.current = false;
                }
              }}
              onCellHover={setHoverCell}
            />
          </div>
        </div>

        {/* Side Panel */}
        <aside className="flex w-full flex-col gap-3 lg:w-auto lg:shrink-0 lg:flex-row lg:items-start">
          {mode === 'build' && (
            <div className="bastion-panel flex max-h-[calc(100vh-140px)] w-full shrink-0 flex-col rounded-xl p-3.5 lg:w-[272px]">
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-800/80 pb-2">
                <h3 className="text-sm font-bold text-white">Постройки</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    powerGrid.poweredTurrets === powerGrid.totalTurrets
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {powerGrid.poweredTurrets}/{powerGrid.totalTurrets} запитано
                </span>
              </div>

              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                {BUILDINGS.filter((b) => b.id !== 'core').map((b) => {
                  const canAfford = profile.alloy >= b.costAlloy && profile.crystal >= b.costCrystal;
                  return (
                    <button
                      key={b.id}
                      onClick={() => {
                        setBuildToolType(b.id);
                        setSelectedUid(null);
                        setMovingUid(null);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        buildToolType === b.id
                          ? 'border-amber-500 bg-amber-500/15'
                          : 'border-slate-700/60 bg-slate-950/50 hover:border-slate-600'
                      } ${!canAfford ? 'opacity-60' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <EntityIcon id={b.id} size={22} />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">{b.name}</div>
                          <div className="truncate text-[10px] text-slate-400">{BUILDING_ROLES[b.id] ?? ''}</div>
                        </div>
                      </div>
                      <div
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          canAfford
                            ? 'border-slate-700 bg-slate-950/90'
                            : 'border-rose-500/40 bg-rose-950/60 text-rose-400'
                        }`}
                      >
                        <span className={canAfford ? 'text-amber-400' : 'text-rose-400'}>
                          {b.costAlloy}
                        </span>
                        {b.costCrystal > 0 && (
                          <span className={canAfford ? 'text-sky-400' : 'text-rose-400'}>
                            {' / '}
                            {b.costCrystal}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
                {confirmClear ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 p-2">
                    <span className="text-[11px] font-medium text-rose-200">Удалить всё кроме Ядра?</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={handleClearBase}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500"
                      >
                        Да, очистить
                      </button>
                      <button
                        onClick={() => setConfirmClear(false)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={handleUndoBuild}
                      disabled={historyCount === 0}
                      className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                      title="Отменить действие (Ctrl/Cmd+Z)"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        void storage.saveProfile(profile);
                        notify('База сохранена');
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-700"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Сохранить
                    </button>
                    <button
                      onClick={() => setConfirmClear(true)}
                      className="flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-950/60"
                    >
                      Очистить
                    </button>
                    <button
                      onClick={() => {
                        const code = encodeBaseCode(profile.base.name, profile.base.buildings);
                        const url = buildShareUrl(profile.base.name, profile.base.buildings);
                        setShareCode(code);
                        void navigator.clipboard?.writeText(url);
                        notify('Ссылка скопирована');
                      }}
                      className="flex items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-950/30 px-2.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-950/60"
                      title="Поделиться базой"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => openRandomScout()}
                      className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-rose-950/40 hover:from-rose-500 hover:to-amber-500"
                    >
                      <Swords className="h-4 w-4 shrink-0" />
                      В атаку!
                    </button>
                  </div>
                )}
                {shareCode && (
                  <div className="rounded-xl border border-sky-500/30 bg-slate-950/80 p-2 text-[11px]">
                    <div className="mb-1 truncate font-mono text-sky-300">{shareCode}</div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          const url = buildShareUrl(profile.base.name, profile.base.buildings);
                          void navigator.clipboard?.writeText(url);
                          notify('Ссылка скопирована');
                        }}
                        className="flex-1 rounded-lg bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                      >
                        Копировать ссылку
                      </button>
                      <button
                        onClick={() => {
                          void navigator.clipboard?.writeText(shareCode);
                          notify('Код скопирован');
                        }}
                        className="flex-1 rounded-lg bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                      >
                        Копировать код
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'build' && (() => {
            if (selectedBuildings.length > 1) {
              const typeCounts = new Map<string, number>();
              let upgradableCount = 0;
              let totalAlloy = 0;
              let totalCrystal = 0;
              let deletableCount = 0;
              for (const b of selectedBuildings) {
                typeCounts.set(b.typeId, (typeCounts.get(b.typeId) ?? 0) + 1);
                const def = getBuildingDef(b.typeId);
                if (def?.deletable) deletableCount++;
                const nextLvl = def?.levels.find((l) => l.level === b.level + 1);
                if (nextLvl) {
                  upgradableCount++;
                  totalAlloy += nextLvl.upgradeAlloy;
                  totalCrystal += nextLvl.upgradeCrystal;
                }
              }
              const canAffordAll =
                upgradableCount > 0 && profile.alloy >= totalAlloy && profile.crystal >= totalCrystal;

              return (
                <div className="bastion-panel w-full shrink-0 space-y-2.5 rounded-xl border-cyan-400/50 bg-cyan-950/20 p-3.5 lg:w-[260px]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Выбрано объектов: {selectedBuildings.length}
                    </h3>
                    <button
                      onClick={() => {
                        setSelectedUids([]);
                        setMovingGroup(false);
                      }}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
                      title="Снять выделение (Esc)"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {Array.from(typeCounts.entries()).map(([typeId, count]) => {
                      const def = getBuildingDef(typeId);
                      return (
                        <span
                          key={typeId}
                          className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-200"
                        >
                          <EntityIcon id={typeId} size={13} />
                          {def?.name ?? typeId} ×{count}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    Зажми любой выделенный объект и перетащи всю группу, либо нажми «Переместить».
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FEATURE_FLAGS.enableUpgrades && (
                      <button
                        onClick={handleUpgradeSelectedGroup}
                        disabled={upgradableCount === 0}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                          upgradableCount === 0
                            ? 'bg-slate-800 text-slate-500'
                            : canAffordAll
                            ? 'bg-sky-600 text-white hover:bg-sky-500'
                            : 'border border-rose-500/40 bg-slate-800/80 text-rose-300 opacity-80'
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          <ArrowUpCircle className="h-3.5 w-3.5" />
                          {upgradableCount > 0 ? `Улучшить (${upgradableCount})` : 'Макс. ур.'}
                        </span>
                        {upgradableCount > 0 && (
                          <span
                            className={`rounded bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              canAffordAll ? 'text-amber-300' : 'text-rose-400'
                            }`}
                          >
                            {totalAlloy} Спл
                            {totalCrystal > 0 ? ` · ${totalCrystal} Кр` : ''}
                          </span>
                        )}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setMovingGroup(true);
                        setMovingUid(null);
                        notify('Кликните по новой позиции для группы');
                      }}
                      className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs ${
                        movingGroup
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                      }`}
                    >
                      <Move className="h-3.5 w-3.5" />
                      Переместить
                    </button>
                    {deletableCount > 0 && (
                      <button
                        onClick={handleDeleteSelectedGroup}
                        className="flex items-center justify-center gap-1 rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-xs text-rose-300 hover:bg-rose-900/60"
                        title={`Удалить выбранные (${deletableCount})`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const hoveredB = hoverCell
              ? profile.base.buildings.find((b) => b.x === hoverCell.x && b.y === hoverCell.y)
              : null;
            const activeB = selectedBuilding ?? hoveredB;
            const activeDef = activeB ? getBuildingDef(activeB.typeId) : null;
            if (!activeB || !activeDef) {
              const wallCount = profile.base.buildings.filter((b) => b.typeId === 'wall').length;
              const mineCount = profile.base.buildings.filter((b) => b.typeId === 'mine').length;
              return (
                <div className="bastion-panel w-full shrink-0 space-y-2.5 rounded-xl p-3.5 lg:w-[260px]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Статус базы</h3>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1.5">
                      <div className="text-slate-400">Объектов</div>
                      <div className="font-bold text-white tabular-nums">{profile.base.buildings.length}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1.5">
                      <div className="text-slate-400">Турели</div>
                      <div
                        className={`font-bold tabular-nums ${
                          powerGrid.poweredTurrets === powerGrid.totalTurrets ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {powerGrid.poweredTurrets}/{powerGrid.totalTurrets}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1.5">
                      <div className="text-slate-400">Стен</div>
                      <div className="font-bold text-slate-200 tabular-nums">{wallCount}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1.5">
                      <div className="text-slate-400">ЭМ-мин</div>
                      <div className="font-bold text-purple-300 tabular-nums">{mineCount}</div>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Наведи на здание для инфо или зажми его мышью, чтобы сразу перенести на другую клетку.
                  </p>
                </div>
              );
            }

            const stats = getBuildingStatsAtLevel(activeB.typeId, activeB.level);
            const isPowered = powerGrid.poweredUids.has(activeB.uid);
            const isSelectedActive = selectedBuilding?.uid === activeB.uid;

            return (
              <div className="bastion-panel w-full shrink-0 rounded-xl p-3.5 lg:w-[260px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <EntityIcon id={activeDef.id} size={20} />
                    <h3 className="truncate font-bold text-white">
                      {activeDef.name} (Ур. {activeB.level})
                    </h3>
                  </div>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: activeDef.color }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-400">{activeDef.description}</p>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                  <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-2 py-1">
                    HP: <span className="font-bold text-white">{stats.hp}</span>
                  </div>
                  {stats.damage > 0 && (
                    <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-2 py-1">
                      Урон: <span className="font-bold text-amber-300">{stats.damage}</span>
                    </div>
                  )}
                  {activeDef.attackRange && (
                    <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-2 py-1">
                      Радиус: <span className="font-bold text-sky-300">{activeDef.attackRange} кл.</span>
                    </div>
                  )}
                  {activeDef.requiresPower && (
                    <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-2 py-1">
                      <span className={isPowered ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                        {isPowered ? 'Запитано' : 'Нет тока'}
                      </span>
                    </div>
                  )}
                </div>
                {isSelectedActive && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {FEATURE_FLAGS.enableUpgrades && (() => {
                      const nextLvl = activeDef.levels.find((l) => l.level === activeB.level + 1);
                      const canAffordUpgrade =
                        !!nextLvl &&
                        profile.alloy >= nextLvl.upgradeAlloy &&
                        profile.crystal >= nextLvl.upgradeCrystal;
                      return (
                        <button
                          onClick={handleUpgradeSelected}
                          disabled={!nextLvl}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                            !nextLvl
                              ? 'bg-slate-800 text-slate-500'
                              : canAffordUpgrade
                              ? 'bg-sky-600 text-white hover:bg-sky-500'
                              : 'border border-rose-500/40 bg-slate-800/80 text-rose-300 opacity-80'
                          }`}
                        >
                          <span className="flex items-center gap-1">
                            <ArrowUpCircle className="h-3.5 w-3.5" />
                            {nextLvl ? 'Улучшить' : 'Макс. ур.'}
                          </span>
                          {nextLvl && (
                            <span
                              className={`rounded bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                canAffordUpgrade ? 'text-amber-300' : 'text-rose-400'
                              }`}
                            >
                              {nextLvl.upgradeAlloy} Спл
                              {nextLvl.upgradeCrystal > 0 ? ` · ${nextLvl.upgradeCrystal} Кр` : ''}
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    <button
                      onClick={() => {
                        setMovingUid(activeB.uid);
                        notify('Кликните по свободной клетке');
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs hover:bg-slate-700"
                    >
                      <Move className="h-3.5 w-3.5" />
                      Переместить
                    </button>
                    {activeDef.deletable && (
                      <button
                        onClick={handleDeleteSelected}
                        className="flex items-center justify-center gap-1 rounded-lg border border-rose-800 bg-rose-950/60 px-3 py-2 text-xs text-rose-300 hover:bg-rose-900/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {mode === 'scout' && (
            <>
              <div className="bastion-panel w-full shrink-0 space-y-3 rounded-xl p-4 lg:w-[272px]">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-white">Рейд · Уровень {raidLevel}</h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      randomBot.raidDifficulty === 'easy'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : randomBot.raidDifficulty === 'medium'
                        ? 'bg-amber-500/15 text-amber-300'
                        : randomBot.raidDifficulty === 'hard'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-purple-500/20 text-purple-300'
                    }`}
                  >
                    {DIFFICULTY_LABELS[randomBot.raidDifficulty]}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {(['auto', 'easy', 'medium', 'hard', 'expert'] as RaidDifficultyChoice[]).map((choice) => {
                    const active = raidDifficulty === choice;
                    const label = choice === 'auto' ? 'Авто' : DIFFICULTY_LABELS[choice];
                    return (
                      <button
                        key={choice}
                        onClick={() => changeRaidDifficulty(choice)}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-slate-700/80 bg-slate-950/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => {
                    setSelectedBot(randomBot);
                    setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedBot.id === randomBot.id
                      ? 'border-amber-500 bg-amber-500/15'
                      : 'border-slate-700 bg-slate-950/70 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-white">{randomBot.name}</span>
                    <span className="shrink-0 text-xs text-emerald-400">{randomBot.trophies} 🏆</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-300">
                    Лут: {randomBot.rewardAlloy} Сплава • {randomBot.rewardCrystal} Кристаллов
                  </div>
                </button>

                <button
                  onClick={rerollRandomBot}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Shuffle className="h-3.5 w-3.5 text-amber-400" />
                  Другая случайная база
                </button>
              </div>

              <div className="bastion-panel w-full shrink-0 space-y-3 rounded-xl p-4 lg:w-[264px]">
                {hoverCell && (() => {
                  const hb = selectedBot.buildings.find((b) => b.x === hoverCell.x && b.y === hoverCell.y);
                  if (!hb) return null;
                  const def = getBuildingDef(hb.typeId);
                  if (!def || def.hiddenUntilTriggered) return null;
                  const stats = getBuildingStatsAtLevel(hb.typeId, hb.level);
                  const isPowered = computePowerGrid(selectedBot.buildings).poweredUids.has(hb.uid);
                  return (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-2.5 text-xs">
                      <div className="flex items-center gap-2 font-bold text-white">
                        <EntityIcon id={def.id} size={18} />
                        <span className="truncate">{def.name} (Ур. {hb.level})</span>
                      </div>
                      <div className="mt-1 text-[10px] text-slate-300">{BUILDING_ROLES[def.id] ?? def.description}</div>
                      <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-slate-300">
                        <span>HP: <strong className="text-white">{stats.hp}</strong></span>
                        {stats.damage > 0 && <span>Урон: <strong className="text-amber-300">{stats.damage}</strong></span>}
                        {def.attackRange && <span>Радиус: <strong className="text-sky-300">{def.attackRange}</strong></span>}
                        {def.requiresPower && (
                          <span className={isPowered ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                            {isPowered ? 'Запитано' : 'Нет тока'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
                <div className="rounded-lg border border-slate-800 bg-slate-950/60">
                  <button
                    onClick={() => setShowLevelMap((v) => !v)}
                    className="flex w-full items-center justify-between px-2.5 py-2 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    <span className="flex items-center gap-1.5">
                      <MapIcon className="h-3.5 w-3.5 text-sky-400" />
                      Карта уровней
                    </span>
                    {showLevelMap ? (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>
                  {showLevelMap && (() => {
                    const highestUnlocked = getHighestUnlockedLevel(raidProgress, raidLevel);
                    const maxNode = Math.max(12, highestUnlocked + 2);
                    const nodes = Array.from({ length: maxNode }, (_, idx) => idx + 1);
                    return (
                      <div className="grid grid-cols-4 gap-1.5 border-t border-slate-800/80 p-2">
                        {nodes.map((lvl) => {
                          const entry = raidProgress[lvl];
                          const isCompleted = !!entry && entry.stars >= 1;
                          const isCurrent = lvl === raidLevel;
                          const isUnlocked = lvl <= highestUnlocked;
                          return (
                            <button
                              key={lvl}
                              disabled={!isUnlocked}
                              onClick={() => openRandomScout(lvl)}
                              className={`flex flex-col items-center justify-center rounded-lg border py-1.5 text-[11px] transition disabled:opacity-35 ${
                                isCurrent
                                  ? 'border-amber-400 bg-amber-500/20 text-white ring-1 ring-amber-400/60'
                                  : isCompleted
                                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200 hover:border-emerald-400'
                                  : isUnlocked
                                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                                  : 'border-slate-800/80 bg-slate-950 text-slate-500'
                              }`}
                            >
                              <span className="font-bold leading-none">{lvl}</span>
                              <div className="mt-1 flex items-center gap-0.5">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-2.5 w-2.5 ${
                                      isCompleted && entry.stars >= s
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-600'
                                    }`}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-slate-400">Классические базы</div>
                  <div className="space-y-1.5">
                    {opponents.map((bot) => (
                      <button
                        key={bot.id}
                        onClick={() => {
                          setSelectedBot(bot);
                          setScoutTimer(FEATURE_FLAGS.scoutDurationSec);
                        }}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                          selectedBot.id === bot.id
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{bot.name}</span>
                          <span className="text-[11px] text-emerald-400">{bot.trophies} 🏆</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {bot.rewardAlloy} Спл • {bot.rewardCrystal} Кр
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-3">
                  <div className="mb-1.5 text-[11px] font-medium text-slate-400">Атака по коду / ссылке</div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={scoutCodeInput}
                      onChange={(e) => {
                        setScoutCodeInput(e.target.value);
                        if (scoutCodeError) setScoutCodeError(null);
                      }}
                      placeholder="BR1:... или ?base=..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      onClick={() => setScoutCodeError(handleChallengeCode(scoutCodeInput))}
                      className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      Напасть
                    </button>
                  </div>
                  {scoutCodeError && <div className="mt-1 text-[11px] text-rose-400">{scoutCodeError}</div>}
                </div>
              </div>
            </>
          )}

          {mode === 'raid' && engine && (
            <>
              <div className="bastion-panel w-full shrink-0 rounded-xl p-4 lg:w-[264px]">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-white">Отряд высадки</span>
                  <span className="font-bold text-sky-400">Слоты: {engine.remainingSlots}</span>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  {UNITS.map((u, idx) => {
                    const canAfford = engine.remainingSlots >= u.cost;
                    return (
                      <button
                        key={u.id}
                        onClick={() => {
                          setSelectedUnitId(u.id);
                          setSelectedAbilityId(null);
                        }}
                        className={`flex flex-col justify-between gap-1.5 rounded-xl border p-2.5 text-left transition ${
                          selectedUnitId === u.id && !selectedAbilityId
                            ? 'border-sky-400 bg-sky-500/15'
                            : 'border-slate-700/70 bg-slate-950/60 hover:border-slate-600'
                        } ${!canAfford ? 'opacity-55' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <EntityIcon id={u.id} size={22} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 truncate text-xs font-bold text-white">
                                <span>{u.name}</span>
                                <span className="hidden rounded border border-slate-700 bg-slate-900 px-1 text-[9px] text-slate-400 lg:inline">
                                  {idx + 1}
                                </span>
                              </div>
                              <div className="truncate text-[10px] text-sky-300/90">
                                {UNIT_ROLES[u.id] ?? ''}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                              canAfford
                                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                : 'border-rose-500/40 bg-rose-950/60 text-rose-400'
                            }`}
                          >
                            {u.cost} сл.
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1 text-[10px] text-slate-300 tabular-nums">
                          <span>HP {u.hp}</span>
                          <span>УРН {u.damage}</span>
                          <span>ДАЛЬН {u.range}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bastion-panel w-full shrink-0 space-y-3 rounded-xl p-4 lg:w-[268px]">
                {/* Live Destruction & Stars Progress */}
                {(() => {
                  const countable = engine.buildings.filter((b) => b.typeId !== 'mine');
                  const destroyedCount = countable.filter((b) => b.destroyed).length;
                  const pct = countable.length > 0 ? Math.round((destroyedCount / countable.length) * 100) : 0;
                  const coreDown = engine.buildings.some((b) => b.typeId === 'core' && b.destroyed);
                  const liveStars = pct === 100 ? 3 : pct >= 75 || coreDown ? 2 : pct >= 50 ? 1 : 0;
                  return (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/65 p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-white tabular-nums">Разрушение: {pct}%</span>
                        <span className="flex items-center gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`h-3 w-3 ${
                                liveStars >= s ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                              }`}
                            />
                          ))}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-150"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{destroyedCount}/{countable.length} зданий</span>
                        <span className={coreDown ? 'font-bold text-emerald-400' : ''}>
                          {coreDown ? 'Ядро снесено!' : 'Ядро целое'}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Live Hovered Building Inspector */}
                {hoverCell && (() => {
                  const hb = engine.buildings.find((b) => !b.destroyed && b.x === hoverCell.x && b.y === hoverCell.y);
                  if (!hb) return null;
                  const def = getBuildingDef(hb.typeId);
                  if (!def || (def.hiddenUntilTriggered && !hb.triggered)) return null;
                  const stats = getBuildingStatsAtLevel(hb.typeId, hb.level);
                  const hpPct = hb.maxHp > 0 ? Math.max(0, Math.min(100, (hb.hp / hb.maxHp) * 100)) : 0;
                  return (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5 font-bold text-white">
                          <EntityIcon id={def.id} size={17} />
                          <span className="truncate">{def.name} (Ур.{hb.level})</span>
                        </div>
                        {hb.empTimer > 0 && (
                          <span className="shrink-0 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                            EMP {hb.empTimer.toFixed(1)}с
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                        <div className="h-full bg-emerald-400 transition-all" style={{ width: `${hpPct}%` }} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-slate-300">
                        <span>HP: <strong className="text-white">{Math.ceil(hb.hp)}/{hb.maxHp}</strong></span>
                        {stats.damage > 0 && <span>Урн: <strong className="text-amber-300">{stats.damage}</strong></span>}
                        {def.attackRange && <span>Рад: <strong className="text-sky-300">{def.attackRange}</strong></span>}
                        {def.requiresPower && (
                          <span className={hb.powered ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                            {hb.powered ? 'Запитано' : 'Нет тока'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {(() => {
                  const aliveUnits = engine.units.filter((u) => u.hp > 0);
                  const selectedAlive = aliveUnits.filter((u) => selectedUnitUids.includes(u.uid));
                  if (selectedAlive.length === 0) {
                    if (aliveUnits.length === 0) {
                      return (
                        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[11px] text-slate-400">
                          Высади юнитов и зажми мышь на поле, чтобы выделить отряд рамкой.
                        </div>
                      );
                    }
                    return (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[11px]">
                        <span className="text-slate-400">Нажми или выдели рамкой</span>
                        <button
                          onClick={() => setSelectedUnitUids(aliveUnits.map((u) => u.uid))}
                          className="shrink-0 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300 hover:bg-cyan-500/25"
                        >
                          Все ({aliveUnits.length})
                        </button>
                      </div>
                    );
                  }

                  const manualTargetUid = selectedAlive.find((u) => u.manualTargetUid)?.manualTargetUid;
                  const manualTargetBuilding = manualTargetUid
                    ? engine.buildings.find((b) => b.uid === manualTargetUid && !b.destroyed)
                    : undefined;
                  const targetLabel = manualTargetBuilding
                    ? getBuildingDef(manualTargetBuilding.typeId)?.name ?? manualTargetBuilding.typeId
                    : 'Авто';

                  return (
                    <div className="rounded-xl border border-cyan-400/60 bg-cyan-950/25 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-cyan-300">
                            Выбран отряд ({selectedAlive.length})
                          </div>
                          <div className="text-[10px] text-slate-300">
                            Цель: <span className="font-semibold text-white">{targetLabel}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedUnitUids([]);
                            setMultiSelectMode(false);
                          }}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:text-white"
                          title="Снять выделение"
                        >
                          ✕
                        </button>
                      </div>

                      <div className="mt-2 rounded-lg bg-cyan-500/15 px-2 py-1 text-[10px] font-medium text-cyan-100">
                        Нажми на здание на поле, чтобы атаковать его
                      </div>

                      <div className="mt-2">
                        <div className="mb-1 text-[10px] font-semibold text-slate-400">
                          Быстрые команды (можно несколько):
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {([
                            { id: 'power', label: 'Питающие' },
                            { id: 'turret', label: 'Атакующие' },
                            { id: 'wall', label: 'Стены' },
                          ] as Array<{ id: TargetCategory; label: string }>).map((cat) => {
                            const currentCats = selectedAlive[0]?.targetCategories ?? [];
                            const active = currentCats.includes(cat.id);
                            return (
                              <button
                                key={cat.id}
                                onClick={() => {
                                  const next = active
                                    ? currentCats.filter((c) => c !== cat.id)
                                    : [...currentCats, cat.id];
                                  engine.setTargetCategories(
                                    selectedAlive.map((u) => u.uid),
                                    next
                                  );
                                  notify(
                                    next.length > 0
                                      ? `Команда: ${next
                                          .map((c) =>
                                            c === 'power'
                                              ? 'Питающие'
                                              : c === 'turret'
                                              ? 'Атакующие'
                                              : 'Стены'
                                          )
                                          .join(', ')}`
                                      : 'Авто-выбор цели'
                                  );
                                }}
                                className={`rounded-md border px-2 py-1 text-[10px] font-bold transition ${
                                  active
                                    ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                                    : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                {cat.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        <button
                          onClick={() => setMultiSelectMode((m) => !m)}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold transition ${
                            multiSelectMode
                              ? 'border border-cyan-400/60 bg-cyan-500/25 text-cyan-200'
                              : 'border border-slate-700 bg-slate-900 text-slate-300'
                          }`}
                        >
                          + Группа
                        </button>
                        <button
                          onClick={() => {
                            engine.setManualTarget(selectedAlive.map((u) => u.uid), null);
                            notify('Авто-выбор цели');
                          }}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-800"
                        >
                          Авто
                        </button>
                        <button
                          onClick={() => setSelectedUnitUids(aliveUnits.map((u) => u.uid))}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200 hover:border-cyan-400/60"
                        >
                          Все ({aliveUnits.length})
                        </button>
                        {UNITS.map((u) => {
                          const ofType = aliveUnits.filter((su) => su.typeId === u.id);
                          if (ofType.length === 0) return null;
                          return (
                            <button
                              key={u.id}
                              onClick={() => setSelectedUnitUids(ofType.map((su) => su.uid))}
                              className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400/60"
                            >
                              {u.name.slice(0, 4)}. ({ofType.length})
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2 flex gap-1.5">
                        {(['G1', 'G2'] as const).map((gKey) => (
                          <div key={gKey} className="flex flex-1 overflow-hidden rounded-lg border border-slate-700 bg-slate-950/70">
                            <button
                              onClick={() =>
                                setSelectedUnitUids(
                                  unitGroups[gKey].filter((id) => aliveUnits.some((u) => u.uid === id))
                                )
                              }
                              className="flex-1 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:bg-slate-800"
                            >
                              {gKey} ({unitGroups[gKey].filter((id) => aliveUnits.some((u) => u.uid === id)).length})
                            </button>
                            <button
                              onClick={() => {
                                setUnitGroups((prev) => ({
                                  ...prev,
                                  [gKey]: selectedAlive.map((u) => u.uid),
                                }));
                                notify(`Сохранено в ${gKey}`);
                              }}
                              className="border-l border-slate-700 px-2 py-1 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-white"
                              title={`Сохранить выделение в ${gKey}`}
                            >
                              +
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <div className="text-sm font-semibold text-white">Способности</div>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    {ABILITIES.map((a) => {
                      const charges = engine.abilityCharges[a.id] ?? 0;
                      return (
                        <button
                          key={a.id}
                          disabled={charges <= 0}
                          onClick={() => setSelectedAbilityId((prev) => (prev === a.id ? null : a.id))}
                          className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs transition disabled:opacity-40 ${
                            selectedAbilityId === a.id
                              ? 'border-amber-400 bg-amber-500/20'
                              : 'border-slate-700/70 bg-slate-950/60 hover:border-slate-600'
                          }`}
                        >
                          <EntityIcon id={a.id} size={22} />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-white">{a.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {a.duration}с · Зарядов: {charges}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </aside>
      </main>

      {showLegend && <LegendModal onClose={() => setShowLegend(false)} />}
      {showTutorial && (
        <TutorialOverlay
          onComplete={handleCompleteTutorial}
          onSkip={handleCompleteTutorial}
          onStartPractice={startPracticeRaid}
        />
      )}

      {battleResult && (
        <ResultModal
          result={battleResult}
          onReturnBase={() => {
            clearBaseQueryParam();
            setBattleResult(null);
            setMode('build');
          }}
          onNewRaid={() => {
            setBattleResult(null);
            openRandomScout();
          }}
        />
      )}
    </div>
  );
}

export default App;
