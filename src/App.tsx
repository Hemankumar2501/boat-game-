/**
 * Pelagic — 3D Ocean Sailing & Sea Monster Combat
 */

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SeaCanvas, type SeaCanvasHandle } from './components/SeaCanvas';
import { MaritimeHud } from './components/MaritimeHud';
import { LoadingScreen } from './components/LoadingScreen';
import { CutsceneOverlay } from './cinematics/engine/CutsceneOverlay';
import {
  advanceCutsceneShot,
  buildCutsceneSnapshot,
  createCutscenePlayer,
  jumpToShot,
  seekCutsceneTime,
  skipCutscene,
  startCutscene,
} from './cinematics/engine/cutsceneEngine';
import type { CutsceneSnapshot, GameEvent } from './cinematics/engine/types';
import { getCutsceneById, OPENING_BELL_CUTSCENE } from './cinematics/shots';
import { CineViewer } from './dev/CineViewer';
import { DevPanel } from './dev/DevPanel';
import { ChartModal } from './ui/ChartModal';
import { FinaleCredits } from './ui/FinaleCredits';
import { PortScreen } from './ui/PortScreen';
import { BOUNTY_CONTRACTS, type FishSpecies } from './game/progression/activities';
import {
  getDamageMultiplierFromSave,
  getMaxHullFromUpgrades,
  getReloadMultiplierFromSave,
  getUpgradeCost,
  loadGameFromSlot,
  saveGameToSlot,
  type MealBuffId,
  type SaveDataV1,
  type SaveWaypoint,
} from './game/save/saveSystem';
import type { EventRewardOutcome } from './game/events/eventDirector';
import { SHIVERGLASS_ISLANDS } from './game/world/shiverglassReach';
import { getRegionById, REGIONS, type RegionId } from './game/world/regions';
import { preloadAllGameAssets, type AssetProgress } from './game/assetPreloader';
import { createInputRouter, type InputAction, type InputRouter } from './game/core/inputRouter';
import type { PerfSnapshot } from './game/core/perfMonitor';
import {
  createStateMachine,
  transitionGameState,
  type GameState,
  type GameStateEvent,
} from './game/core/stateMachine';
import type {
  CameraMode,
  HudSnapshot,
  SeaState,
  TimeOfDay,
  WeatherMode,
} from './game/types';

class SceneErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Error handled cleanly via fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="fixed inset-0 flex items-center justify-center bg-[#0b1f33] text-white p-6 text-center">
          <div className="max-w-sm">
            <h1 className="font-display text-3xl mb-2">Something went wrong</h1>
            <p className="text-white/75 text-sm mb-5">
              Unable to display the ocean scene. Please reload the page to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-md bg-[#f4d498] text-[#0a2239] text-sm font-semibold cursor-pointer hover:bg-[#fae2b3] transition-colors"
            >
              Reload
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

const INITIAL_HUD: HudSnapshot = {
  speedKnots: 0,
  headingDeg: 0,
  cardinal: 'N',
  distanceNm: 0,
  throttlePct: 0,
  boostActive: false,
  windKnots: 6,
  windDeg: 35,
  weatherLabel: 'Clear',
  visibilityMeters: 2400,
  isFogOrStorm: false,
};

const INITIAL_PERF: PerfSnapshot = {
  fps: 0,
  frameMs: 0,
  minFps: 0,
  drawCalls: 0,
  triangles: 0,
  rendererLabel: '--',
};

const CAMERA_ORDER: CameraMode[] = ['chase', 'helm', 'wake', 'high'];
const TIME_ORDER: TimeOfDay[] = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_ORDER: WeatherMode[] = ['auto', 'clear', 'breezy', 'fog', 'storm'];

function getQueryParam(key: string): string | null {
  try {
    return new URLSearchParams(window.location.search).get(key);
  } catch {
    return null;
  }
}

function getInitialGameState(): GameState {
  return getQueryParam('autostart') === '1' ? 'sailing' : 'title';
}

function getInitialWeather(): WeatherMode {
  const w = getQueryParam('weather');
  if (w && WEATHER_ORDER.includes(w as WeatherMode)) {
    return w as WeatherMode;
  }
  return 'auto';
}

function isDevModeEnabled(): boolean {
  return getQueryParam('dev') === '1';
}

const SEEN_CUTSCENES_KEY = 'pelagic_seen_cutscenes_v1';

function loadSeenCutscenes(): string[] {
  try {
    const raw = window.localStorage.getItem(SEEN_CUTSCENES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeenCutscenes(ids: Iterable<string>): void {
  try {
    window.localStorage.setItem(SEEN_CUTSCENES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function getRequestedCineId(): string | null {
  const id = getQueryParam('cine');
  if (!id) return null;
  return getCutsceneById(id) ? id : null;
}

export default function App() {
  const [saveData, setSaveData] = useState<SaveDataV1>(() => loadGameFromSlot(0));
  const [activePortId, setActivePortId] = useState<string | null>(null);
  const [activeRegionId, setActiveRegionId] = useState<RegionId>('shiverglass');
  const [chartOpen, setChartOpen] = useState(false);
  const [showFinaleCredits, setShowFinaleCredits] = useState(false);
  const saveRef = useRef(saveData);
  useEffect(() => {
    saveRef.current = saveData;
    saveGameToSlot(saveData, 0);
  }, [saveData]);

  const requestedCineIdRef = useRef<string | null>(getRequestedCineId());
  const cutscenePlayerRef = useRef(createCutscenePlayer([...loadSeenCutscenes(), ...saveData.seenCutscenes]));
  const cutsceneSkipHoldRef = useRef(false);
  const [cineViewerActive, setCineViewerActive] = useState<boolean>(requestedCineIdRef.current !== null);
  const [cineSnapshot, setCineSnapshot] = useState<CutsceneSnapshot>(() =>
    buildCutsceneSnapshot(cutscenePlayerRef.current),
  );

  const smRef = useRef(
    createStateMachine(requestedCineIdRef.current ? 'cutscene' : getInitialGameState()),
  );
  const [gameState, setGameState] = useState<GameState>(smRef.current.state);
  const [devMode] = useState<boolean>(isDevModeEnabled);
  const [seaState, setSeaState] = useState<SeaState>('swell');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(getInitialWeather);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState(false);
  const [shakeScale, setShakeScale] = useState(1.0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [perf, setPerf] = useState<PerfSnapshot>(INITIAL_PERF);
  const [aimLocked, setAimLocked] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingHidden, setLoadingHidden] = useState(false);
  const [loadProgress, setLoadProgress] = useState<AssetProgress>({
    shipLoaded: 0,
    shipTotal: 1,
    monsterLoaded: 0,
    monsterTotal: 1,
    overallPct: 0,
    stageLabel: 'Initializing...',
  });

  const canvasHandleRef = useRef<SeaCanvasHandle | null>(null);
  const inputRouterRef = useRef<InputRouter | null>(null);

  const dispatchState = useCallback((event: GameStateEvent) => {
    const next = transitionGameState(smRef.current, event);
    setGameState(next);
    if (next !== 'sailing' && next !== 'combat') {
      inputRouterRef.current?.clear();
    }
    return next;
  }, []);

  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // If ?cine=<id> was requested, start that cutscene right away for inspection
  useEffect(() => {
    const id = requestedCineIdRef.current;
    if (!id) return;
    const cs = getCutsceneById(id);
    if (!cs) return;
    startCutscene(cutscenePlayerRef.current, cs, 0);
    setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
  }, []);

  const syncSaveToCombat = useCallback((next: SaveDataV1, restoreFullHp = false) => {
    canvasHandleRef.current?.syncProgression({
      maxHp: getMaxHullFromUpgrades(next.upgrades),
      reloadMul: getReloadMultiplierFromSave(next),
      damageMul: getDamageMultiplierFromSave(next),
      lampLevel: next.upgrades.lampLevel,
      restoreFullHp,
    });
  }, []);

  const appendLog = useCallback((entry: string) => {
    setSaveData((prev) => ({
      ...prev,
      logEntries: [...prev.logEntries.slice(-23), entry],
    }));
  }, []);

  const handleCutsceneGameEvents = useCallback(
    (events: GameEvent[]) => {
      let endHandover = false;
      for (const ev of events) {
        if (ev.type === 'mark_seen' && typeof ev.data?.id === 'string') {
          const seenId = ev.data.id;
          cutscenePlayerRef.current.seenIds.add(seenId);
          saveSeenCutscenes(cutscenePlayerRef.current.seenIds);
          setSaveData((prev) =>
            prev.seenCutscenes.includes(seenId)
              ? prev
              : { ...prev, seenCutscenes: [...prev.seenCutscenes, seenId] },
          );
        } else if (ev.type === 'set_time' && typeof ev.data?.time === 'string') {
          const t = ev.data.time as TimeOfDay;
          if (TIME_ORDER.includes(t)) setTimeOfDay(t);
        } else if (ev.type === 'set_weather' && typeof ev.data?.weather === 'string') {
          const w = ev.data.weather as WeatherMode;
          if (WEATHER_ORDER.includes(w)) setWeatherMode(w);
        } else if (ev.type === 'spawn_hoarfather') {
          endHandover = true;
          window.setTimeout(() => canvasHandleRef.current?.toggleMonster(), 120);
        } else if (ev.type === 'recruit_bran') {
          setSaveData((prev) => {
            if (prev.crewJoined.includes('bran')) return prev;
            const next: SaveDataV1 = {
              ...prev,
              crewJoined: [...prev.crewJoined, 'bran'],
              currencies: { ...prev.currencies, stories: prev.currencies.stories + 1 },
              renown: prev.renown + 25,
              logEntries: [...prev.logEntries.slice(-23), 'Bran Tull left Beaconhold and joined as gunner.'],
            };
            syncSaveToCombat(next, false);
            return next;
          });
        } else if (ev.type === 'recruit_ilse') {
          setSaveData((prev) => {
            if (prev.crewJoined.includes('ilse')) return prev;
            const next: SaveDataV1 = {
              ...prev,
              crewJoined: [...prev.crewJoined, 'ilse'],
              currencies: { ...prev.currencies, stories: prev.currencies.stories + 1 },
              renown: prev.renown + 25,
              logEntries: [...prev.logEntries.slice(-23), 'Ilse Quill stepped onto solid ground and joined as navigator.'],
            };
            syncSaveToCombat(next, false);
            return next;
          });
        } else if (ev.type === 'recruit_pym') {
          setSaveData((prev) => {
            if (prev.crewJoined.includes('pym')) return prev;
            const next: SaveDataV1 = {
              ...prev,
              crewJoined: [...prev.crewJoined, 'pym'],
              currencies: { ...prev.currencies, stories: prev.currencies.stories + 1 },
              renown: prev.renown + 25,
              logEntries: [...prev.logEntries.slice(-23), 'Mother Pym claimed the galley stove as her own.'],
            };
            syncSaveToCombat(next, false);
            return next;
          });
        } else if (ev.type === 'unlock_frost_bell') {
          setSaveData((prev) => {
            const next: SaveDataV1 = {
              ...prev,
              hoarfatherFreed: true,
              bellsRung: prev.bellsRung.includes('frost')
                ? prev.bellsRung
                : [...prev.bellsRung, 'frost'],
              currencies: {
                shells: prev.currencies.shells + 100,
                starIron: prev.currencies.starIron + 3,
                stories: prev.currencies.stories + 1,
              },
              renown: prev.renown + 50,
              logEntries: [...prev.logEntries.slice(-23), 'Freed The Hoarfather and rang the Frost Bell.'],
            };
            syncSaveToCombat(next, false);
            return next;
          });
        } else if (ev.type === 'complete_story') {
          setSaveData((prev) => ({
            ...prev,
            storyComplete: true,
            logEntries: [...prev.logEntries.slice(-23), 'All seven bells answered. Reached the First Shore.'],
          }));
          setShowFinaleCredits(true);
        } else if (ev.type === 'handover_sailing') {
          endHandover = true;
        }
      }
      if (endHandover) {
        cutsceneSkipHoldRef.current = false;
        setCineViewerActive(false);
        dispatchState('END_CUTSCENE');
      }
    },
    [dispatchState, syncSaveToCombat],
  );

  const handleWorldReward = useCallback(
    (outcome: EventRewardOutcome, meta?: { kind?: 'floe' | 'event' }) => {
      if (
        outcome.shells === 0 &&
        outcome.starIron === 0 &&
        outcome.stories === 0 &&
        outcome.renown === 0 &&
        !meta?.kind
      ) {
        return;
      }
      setSaveData((prev) => ({
        ...prev,
        currencies: {
          shells: prev.currencies.shells + outcome.shells,
          starIron: prev.currencies.starIron + outcome.starIron,
          stories: prev.currencies.stories + outcome.stories,
        },
        renown: prev.renown + outcome.renown,
        stats: {
          ...prev.stats,
          floesShattered: prev.stats.floesShattered + (meta?.kind === 'floe' ? 1 : 0),
          eventsCompleted: prev.stats.eventsCompleted + (meta?.kind === 'event' ? 1 : 0),
        },
      }));
    },
    [],
  );

  const handleCombatStat = useCallback((stat: 'perfect_dodge' | 'ram' | 'hit_taken') => {
    setSaveData((prev) => ({
      ...prev,
      stats: {
        ...prev.stats,
        perfectDodges: prev.stats.perfectDodges + (stat === 'perfect_dodge' ? 1 : 0),
        ramsLanded: prev.stats.ramsLanded + (stat === 'ram' ? 1 : 0),
        hitsTaken: prev.stats.hitsTaken + (stat === 'hit_taken' ? 1 : 0),
      },
    }));
  }, []);

  const handleDockPort = useCallback(
    (islandId: string) => {
      setChartOpen(false);
      setActivePortId(islandId);
      setSaveData((prev) => ({
        ...prev,
        lastPortId: islandId,
        discoveredIslands: prev.discoveredIslands.includes(islandId)
          ? prev.discoveredIslands
          : [...prev.discoveredIslands, islandId],
      }));
      dispatchState('OPEN_PORT');
    },
    [dispatchState],
  );

  const handleLeavePort = useCallback(() => {
    setActivePortId(null);
    dispatchState('LEAVE_PORT');
  }, [dispatchState]);

  const handleRestAndMeal = useCallback(
    (mealId: MealBuffId = 'warm_broth', shellsCost = 0) => {
      setSaveData((prev) => {
        if (prev.currencies.shells < shellsCost) return prev;
        const next: SaveDataV1 = {
          ...prev,
          currencies: { ...prev.currencies, shells: prev.currencies.shells - shellsCost },
          mealBuff: mealId,
        };
        syncSaveToCombat(next, true);
        return next;
      });
    },
    [syncSaveToCombat],
  );

  const handleBuyUpgrade = useCallback(
    (kind: 'hull' | 'gun' | 'lamp') => {
      setSaveData((prev) => {
        const curLevel =
          kind === 'hull'
            ? prev.upgrades.hullLevel
            : kind === 'gun'
              ? prev.upgrades.gunLevel
              : prev.upgrades.lampLevel;
        const cost = getUpgradeCost(kind, curLevel);
        if (!cost || prev.currencies.shells < cost.shells || prev.currencies.starIron < cost.starIron) {
          return prev;
        }
        const next: SaveDataV1 = {
          ...prev,
          currencies: {
            ...prev.currencies,
            shells: prev.currencies.shells - cost.shells,
            starIron: prev.currencies.starIron - cost.starIron,
          },
          upgrades: {
            ...prev.upgrades,
            hullLevel: kind === 'hull' ? curLevel + 1 : prev.upgrades.hullLevel,
            gunLevel: kind === 'gun' ? curLevel + 1 : prev.upgrades.gunLevel,
            lampLevel: kind === 'lamp' ? curLevel + 1 : prev.upgrades.lampLevel,
          },
        };
        syncSaveToCombat(next, kind === 'hull');
        return next;
      });
    },
    [syncSaveToCombat],
  );

  const launchCutscene = useCallback(
    (id: string, openViewer = false) => {
      const cs = getCutsceneById(id);
      if (!cs) return;
      startCutscene(cutscenePlayerRef.current, cs, 0);
      setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
      setCineViewerActive(openViewer);
      dispatchState('START_CUTSCENE');
      canvasHandleRef.current?.unlockAudio();
    },
    [dispatchState],
  );

  const handleTriggerOddity = useCallback(() => {
    if (!activePortId) return;
    if (activePortId === 'beaconhold' && !saveRef.current.crewJoined.includes('bran')) {
      setActivePortId(null);
      dispatchState('LEAVE_PORT');
      launchCutscene('bran_joins', false);
      return;
    }
    if (activePortId === 'keelhaven' && !saveRef.current.visitedOddities.includes('keelhaven')) {
      setSaveData((prev) => ({
        ...prev,
        visitedOddities: [...prev.visitedOddities, 'keelhaven'],
        currencies: {
          ...prev.currencies,
          shells: prev.currencies.shells + 20,
          stories: prev.currencies.stories + 1,
        },
        renown: prev.renown + 15,
      }));
      return;
    }
    // Phase 5 & 6: Seas 2-7 Bell Shrines unlock Lamp / Root / Storm / Glass / Forge / Tide Bells!
    for (const reg of REGIONS) {
      const lm = reg.landmarks.find((l) => l.id === activePortId);
      if (lm?.bellShrine === 'tide') {
        setActivePortId(null);
        dispatchState('LEAVE_PORT');
        setSaveData((prev) => ({
          ...prev,
          bellsRung: prev.bellsRung.includes('tide') ? prev.bellsRung : [...prev.bellsRung, 'tide'],
          equippedBell: 'tide',
        }));
        launchCutscene('first_shore', false);
        return;
      }
      if (lm?.bellShrine && !saveRef.current.bellsRung.includes(lm.bellShrine)) {
        const bell = lm.bellShrine;
        setSaveData((prev) => ({
          ...prev,
          bellsRung: [...prev.bellsRung, bell],
          equippedBell: bell,
          currencies: {
            shells: prev.currencies.shells + 60,
            starIron: prev.currencies.starIron + 1,
            stories: prev.currencies.stories + 1,
          },
          renown: prev.renown + 35,
          logEntries: [...prev.logEntries.slice(-23), `Rang the ${reg.bellName} in ${reg.name}.`],
        }));
      }
    }
  }, [activePortId, dispatchState, launchCutscene]);

  const handleRegionChange = useCallback((regionId: RegionId) => {
    const reg = getRegionById(regionId);
    setActiveRegionId(regionId);
    setTimeOfDay(reg.defaultTime);
    setWeatherMode(reg.defaultWeather);
    setSeaState(reg.defaultSea);
  }, []);

  const handleSailToRegion = useCallback((regionId: RegionId) => {
    setActiveRegionId(regionId);
    canvasHandleRef.current?.sailToRegion(regionId);
  }, []);

  const handleEquipBell = useCallback((bellId: SaveDataV1['equippedBell']) => {
    setSaveData((prev) => ({ ...prev, equippedBell: bellId }));
  }, []);

  const handleRecruitCrew = useCallback(
    (crewId: 'ilse' | 'pym') => {
      setActivePortId(null);
      dispatchState('LEAVE_PORT');
      launchCutscene(crewId === 'ilse' ? 'ilse_joins' : 'pym_joins', false);
    },
    [dispatchState, launchCutscene],
  );

  const handleSetWaypoint = useCallback((wp: SaveWaypoint | null) => {
    setSaveData((prev) => ({ ...prev, waypoint: wp }));
  }, []);

  const handleSelectBounty = useCallback((bountyId: string) => {
    setSaveData((prev) => ({ ...prev, activeBountyId: bountyId }));
  }, []);

  const handleClaimBounty = useCallback(
    (bountyId: string) => {
      const def = BOUNTY_CONTRACTS.find((b) => b.id === bountyId);
      if (!def) return;
      setSaveData((prev) => {
        if (prev.completedBounties.includes(bountyId)) return prev;
        return {
          ...prev,
          completedBounties: [...prev.completedBounties, bountyId],
          currencies: {
            ...prev.currencies,
            shells: prev.currencies.shells + def.rewardShells,
            starIron: prev.currencies.starIron + def.rewardStarIron,
          },
          renown: prev.renown + def.rewardRenown,
          logEntries: [...prev.logEntries.slice(-23), `Completed bounty: ${def.title}.`],
        };
      });
    },
    [],
  );

  const handleFishCaught = useCallback((fish: FishSpecies) => {
    setSaveData((prev) => {
      const isNew = !prev.fishLog.includes(fish.id);
      return {
        ...prev,
        currencies: { ...prev.currencies, shells: prev.currencies.shells + fish.shells },
        fishLog: isNew ? [...prev.fishLog, fish.id] : prev.fishLog,
        stats: { ...prev.stats, fishCaught: prev.stats.fishCaught + 1 },
        logEntries:
          isNew && fish.rarity !== 'common'
            ? [...prev.logEntries.slice(-23), `Caught rare ${fish.name}!`]
            : prev.logEntries,
      };
    });
  }, []);

  const handleToggleChart = useCallback(() => {
    setChartOpen((v) => !v);
  }, []);

  const handleImportSave = useCallback(
    (imported: SaveDataV1) => {
      setSaveData(imported);
      syncSaveToCombat(imported, true);
      appendLog('Restored voyage from save code.');
    },
    [appendLog, syncSaveToCombat],
  );

  const handleReplayOpening = useCallback(() => {
    launchCutscene(OPENING_BELL_CUTSCENE.id, false);
  }, [launchCutscene]);

  const handleCutsceneAdvance = useCallback(() => {
    advanceCutsceneShot(cutscenePlayerRef.current);
    setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
  }, []);

  const handleCutsceneSkipExit = useCallback(() => {
    const evs = skipCutscene(cutscenePlayerRef.current);
    setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
    if (evs.length > 0) handleCutsceneGameEvents(evs);
    else {
      setCineViewerActive(false);
      dispatchState('END_CUTSCENE');
    }
  }, [dispatchState, handleCutsceneGameEvents]);

  useEffect(() => {
    let cancelled = false;
    void preloadAllGameAssets((progress) => {
      if (!cancelled) setLoadProgress(progress);
    }).then(() => {
      if (!cancelled) setAssetsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSceneReady = useCallback(() => {
    setLoadProgress((prev) => ({
      ...prev,
      overallPct: 100,
      stageLabel: 'Ready to set sail!',
    }));
    syncSaveToCombat(saveRef.current, false);
    setSceneReady(true);
  }, [syncSaveToCombat]);

  useEffect(() => {
    if (!sceneReady) return;
    const t = window.setTimeout(() => setLoadingHidden(true), 520);
    return () => window.clearTimeout(t);
  }, [sceneReady]);

  const handleStart = useCallback(() => {
    canvasHandleRef.current?.unlockAudio();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (!cutscenePlayerRef.current.seenIds.has(OPENING_BELL_CUTSCENE.id)) {
      launchCutscene(OPENING_BELL_CUTSCENE.id, false);
    } else {
      dispatchState('START_VOYAGE');
    }
  }, [dispatchState, launchCutscene]);

  const handleTogglePause = useCallback(() => {
    if (smRef.current.state === 'paused') {
      dispatchState('RESUME');
    } else {
      dispatchState('PAUSE');
    }
  }, [dispatchState]);

  const handleResume = useCallback(() => {
    dispatchState('RESUME');
  }, [dispatchState]);

  const handlePause = useCallback(() => {
    dispatchState('PAUSE');
  }, [dispatchState]);

  const handleReturnTitle = useCallback(() => {
    canvasHandleRef.current?.resetBoat();
    setHud(INITIAL_HUD);
    setSettingsOpen(false);
    dispatchState('RETURN_TITLE');
  }, [dispatchState]);

  const handleRestart = useCallback(() => {
    canvasHandleRef.current?.resetBoat();
    setHud(INITIAL_HUD);
    if (smRef.current.state === 'gameover') {
      dispatchState('EXIT_COMBAT');
      dispatchState('REPAIR_AND_RETRY');
    }
  }, [dispatchState]);

  const handleHorn = useCallback(() => {
    canvasHandleRef.current?.triggerHorn();
  }, []);

  const handleToggleMonster = useCallback(() => {
    if (smRef.current.state === 'title') {
      dispatchState('START_VOYAGE');
    }
    canvasHandleRef.current?.toggleMonster();
  }, [dispatchState]);

  const handleFireShot = useCallback(() => {
    canvasHandleRef.current?.fireShot();
  }, []);

  const handleBeginBowCharge = useCallback(() => {
    canvasHandleRef.current?.beginBowCharge();
  }, []);

  const handleReleaseBowCharge = useCallback(() => {
    canvasHandleRef.current?.releaseBowCharge();
  }, []);

  const handleFirePort = useCallback(() => {
    canvasHandleRef.current?.firePort();
  }, []);

  const handleFireStarboard = useCallback(() => {
    canvasHandleRef.current?.fireStarboard();
  }, []);

  const handleSetTouchRepair = useCallback((holding: boolean) => {
    canvasHandleRef.current?.setTouchRepair(holding);
  }, []);

  const handleFillResolve = useCallback(() => {
    canvasHandleRef.current?.fillResolve();
  }, []);

  const handleRepairBoat = useCallback(() => {
    canvasHandleRef.current?.repairBoat();
    dispatchState('REPAIR_AND_RETRY');
  }, [dispatchState]);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => CAMERA_ORDER[(CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length]);
    canvasHandleRef.current?.resetOrbit();
  }, []);

  const handleCycleTime = useCallback(() => {
    setTimeOfDay((prev) => TIME_ORDER[(TIME_ORDER.indexOf(prev) + 1) % TIME_ORDER.length]);
  }, []);

  const handleCycleWeather = useCallback(() => {
    setWeatherMode((prev) => WEATHER_ORDER[(WEATHER_ORDER.indexOf(prev) + 1) % WEATHER_ORDER.length]);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const handleToggleSettings = useCallback(() => {
    setSettingsOpen((prev) => !prev);
  }, []);

  const handleTouchControl = useCallback((throttle: number, steer: number, boost: boolean, brace = false) => {
    inputRouterRef.current?.setTouch(throttle, steer, boost, brace);
  }, []);

  const handleCombatStateChange = useCallback(
    (monsterActive: boolean, boatSunk: boolean) => {
      if (boatSunk) {
        dispatchState('PLAYER_SUNK');
      } else if (monsterActive) {
        dispatchState('ENTER_COMBAT');
      } else {
        dispatchState('EXIT_COMBAT');
      }
    },
    [dispatchState],
  );

  // Mount the app's single global keyboard router
  const actionHandlersRef = useRef({
    handleStart,
    handleTogglePause,
    handleToggleMute,
    handleToggleSettings,
    handleToggleChart,
    handleCycleCamera,
    handleCycleTime,
    handleCycleWeather,
    handleHorn,
    handleFireShot,
    handleBeginBowCharge,
    handleReleaseBowCharge,
    handleFirePort,
    handleFireStarboard,
    handleRestart,
    handleRepairBoat,
  });

  useEffect(() => {
    actionHandlersRef.current = {
      handleStart,
      handleTogglePause,
      handleToggleMute,
      handleToggleSettings,
      handleToggleChart,
      handleCycleCamera,
      handleCycleTime,
      handleCycleWeather,
      handleHorn,
      handleFireShot,
      handleBeginBowCharge,
      handleReleaseBowCharge,
      handleFirePort,
      handleFireStarboard,
      handleRestart,
      handleRepairBoat,
    };
  });

  useEffect(() => {
    const router = createInputRouter({
      getState: () => smRef.current.state,
      onUserInteract: () => canvasHandleRef.current?.unlockAudio(),
      onKeyUp: (code: string) => {
        if (code === 'KeyF') {
          actionHandlersRef.current.handleReleaseBowCharge();
        }
      },
      onAction: (action: InputAction) => {
        const h = actionHandlersRef.current;
        switch (action) {
          case 'start':
            h.handleStart();
            break;
          case 'toggle_pause':
            h.handleTogglePause();
            break;
          case 'toggle_mute':
            h.handleToggleMute();
            break;
          case 'toggle_settings':
            h.handleToggleSettings();
            break;
          case 'toggle_chart':
            h.handleToggleChart();
            break;
          case 'cycle_camera':
            h.handleCycleCamera();
            break;
          case 'cycle_time':
            h.handleCycleTime();
            break;
          case 'cycle_weather':
            h.handleCycleWeather();
            break;
          case 'horn':
            h.handleHorn();
            break;
          case 'fire':
            h.handleBeginBowCharge();
            break;
          case 'fire_port':
            h.handleFirePort();
            break;
          case 'fire_starboard':
            h.handleFireStarboard();
            break;
          case 'cine_advance':
            handleCutsceneAdvance();
            break;
          case 'reset':
            h.handleRestart();
            break;
          case 'repair':
            h.handleRepairBoat();
            break;
        }
      },
    });
    inputRouterRef.current = router;
    return () => {
      router.dispose();
      inputRouterRef.current = null;
    };
  }, []);

  const monsterActive =
    hud.combat !== undefined &&
    (hud.combat.monsterPhase === 'spawning' || hud.combat.monsterPhase === 'active');

  return (
    <SceneErrorBoundary>
      <main className="relative w-screen h-screen overflow-hidden bg-[#0b1f33]">
        {assetsReady && (
          <SeaCanvas
            gameState={gameState}
            seaState={seaState}
            timeOfDay={timeOfDay}
            weatherMode={weatherMode}
            cameraMode={cameraMode}
            muted={muted}
            shakeScale={shakeScale}
            inputRouterRef={inputRouterRef}
            cutscenePlayerRef={cutscenePlayerRef}
            cutsceneSkipHoldRef={cutsceneSkipHoldRef}
            hoarfatherFreed={saveData.hoarfatherFreed}
            waypoint={saveData.waypoint}
            onHudUpdate={setHud}
            onCutsceneSnapshot={setCineSnapshot}
            onCutsceneGameEvents={handleCutsceneGameEvents}
            onWorldReward={handleWorldReward}
            onCombatStat={handleCombatStat}
            onRegionChange={handleRegionChange}
            onRequestCutscene={(id) => launchCutscene(id, false)}
            onAimLockChange={setAimLocked}
            onCombatStateChange={handleCombatStateChange}
            onPerfUpdate={devMode ? setPerf : undefined}
            onSceneReady={handleSceneReady}
            handleRef={canvasHandleRef}
          />
        )}

        {sceneReady && (
          <MaritimeHud
            gameState={gameState}
            hud={hud}
            seaState={seaState}
            timeOfDay={timeOfDay}
            weatherMode={weatherMode}
            cameraMode={cameraMode}
            muted={muted}
            shakeScale={shakeScale}
            settingsOpen={settingsOpen}
            aimLocked={aimLocked}
            onStart={handleStart}
            onResume={handleResume}
            onPause={handlePause}
            onRestart={handleRestart}
            onReturnTitle={handleReturnTitle}
            onHorn={handleHorn}
            onToggleMonster={handleToggleMonster}
            onFireShot={handleFireShot}
            onFirePort={handleFirePort}
            onFireStarboard={handleFireStarboard}
            onSetTouchRepair={handleSetTouchRepair}
            onRepairBoat={handleRepairBoat}
            onShakeScaleChange={setShakeScale}
            onSeaStateChange={setSeaState}
            onTimeOfDayChange={setTimeOfDay}
            onWeatherModeChange={setWeatherMode}
            onCameraModeChange={(c) => {
              setCameraMode(c);
              canvasHandleRef.current?.resetOrbit();
            }}
            onToggleMute={handleToggleMute}
            onToggleSettings={handleToggleSettings}
            onReplayOpening={handleReplayOpening}
            onDockPort={handleDockPort}
            onOpenChart={handleToggleChart}
            onTouchControl={handleTouchControl}
          />
        )}

        {sceneReady && chartOpen && (gameState === 'sailing' || gameState === 'combat') && (
          <ChartModal
            save={saveData}
            activeRegionId={activeRegionId}
            playerX={hud.world?.playerX ?? 0}
            playerZ={hud.world?.playerZ ?? 0}
            playerHeadingDeg={hud.headingDeg}
            activeEventPos={hud.world?.activeEventPos ?? null}
            onClose={() => setChartOpen(false)}
            onSetWaypoint={handleSetWaypoint}
            onSailToRegion={handleSailToRegion}
            onEquipBell={handleEquipBell}
            onClaimBounty={handleClaimBounty}
            onSelectBounty={handleSelectBounty}
            onFishCaught={handleFishCaught}
            onReplayCutscene={(id) => launchCutscene(id, false)}
          />
        )}

        {sceneReady && gameState === 'port' && activePortId && (
          <PortScreen
            island={
              SHIVERGLASS_ISLANDS.find((i) => i.id === activePortId) ??
              REGIONS.flatMap((r) => r.landmarks)
                .filter((l) => l.id === activePortId)
                .map((l) => ({
                  id: l.id as 'beaconhold',
                  name: l.name,
                  subtitle: l.subtitle,
                  x: l.x,
                  z: l.z,
                  dockRadius: l.dockRadius,
                  hasPort: l.hasPort,
                  kind: 'hull_town' as const,
                  colorHex: '#f4d498',
                  oddityTitle: l.oddityTitle,
                  oddityBody: l.oddityBody,
                }))[0] ??
              SHIVERGLASS_ISLANDS[0]
            }
            save={saveData}
            onLeave={handleLeavePort}
            onRestAndMeal={handleRestAndMeal}
            onBuyUpgrade={handleBuyUpgrade}
            onTriggerOddity={handleTriggerOddity}
            onRecruitCrew={handleRecruitCrew}
            onImportSave={handleImportSave}
          />
        )}

        {sceneReady && (
          <CutsceneOverlay
            snapshot={cineSnapshot}
            reducedMotion={shakeScale <= 0.01}
            viewerActive={cineViewerActive}
            onAdvance={handleCutsceneAdvance}
            onSkipHoldChange={(holding) => {
              cutsceneSkipHoldRef.current = holding;
            }}
          />
        )}

        {sceneReady && cineViewerActive && cineSnapshot.active && (
          <CineViewer
            snapshot={cineSnapshot}
            onTogglePause={() => {
              cutscenePlayerRef.current.paused = !cutscenePlayerRef.current.paused;
              setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
            }}
            onPrevShot={() => {
              jumpToShot(
                cutscenePlayerRef.current,
                Math.max(0, cutscenePlayerRef.current.shotIndex - 1),
              );
              setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
            }}
            onNextShot={() => {
              jumpToShot(
                cutscenePlayerRef.current,
                Math.min(
                  (cutscenePlayerRef.current.cutscene?.shots.length ?? 1) - 1,
                  cutscenePlayerRef.current.shotIndex + 1,
                ),
              );
              setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
            }}
            onSeek={(t) => {
              seekCutsceneTime(cutscenePlayerRef.current, t);
              setCineSnapshot(buildCutsceneSnapshot(cutscenePlayerRef.current));
            }}
            onSkipExit={handleCutsceneSkipExit}
          />
        )}

        {sceneReady && showFinaleCredits && (
          <FinaleCredits
            save={saveData}
            onContinue={() => setShowFinaleCredits(false)}
          />
        )}

        {sceneReady && devMode && !chartOpen && !showFinaleCredits && gameState !== 'cutscene' && gameState !== 'port' && (
          <DevPanel
            gameState={gameState}
            perf={perf}
            monsterActive={monsterActive}
            seaState={seaState}
            timeOfDay={timeOfDay}
            weatherMode={weatherMode}
            cameraMode={cameraMode}
            onToggleMonster={handleToggleMonster}
            onFillResolve={handleFillResolve}
            onTriggerEvent={() => canvasHandleRef.current?.triggerNextEvent()}
            onDockBeaconhold={() => handleDockPort('beaconhold')}
            onSeaStateChange={setSeaState}
            onTimeOfDayChange={setTimeOfDay}
            onWeatherModeChange={setWeatherMode}
            onCameraModeChange={(c) => {
              setCameraMode(c);
              canvasHandleRef.current?.resetOrbit();
            }}
          />
        )}

        {!loadingHidden && <LoadingScreen progress={loadProgress} fadingOut={sceneReady} />}
      </main>
    </SceneErrorBoundary>
  );
}
