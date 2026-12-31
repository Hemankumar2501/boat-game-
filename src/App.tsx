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
  const requestedCineIdRef = useRef<string | null>(getRequestedCineId());
  const cutscenePlayerRef = useRef(createCutscenePlayer(loadSeenCutscenes()));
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

  const handleCutsceneGameEvents = useCallback(
    (events: GameEvent[]) => {
      let endHandover = false;
      for (const ev of events) {
        if (ev.type === 'mark_seen' && typeof ev.data?.id === 'string') {
          cutscenePlayerRef.current.seenIds.add(ev.data.id);
          saveSeenCutscenes(cutscenePlayerRef.current.seenIds);
        } else if (ev.type === 'set_time' && typeof ev.data?.time === 'string') {
          const t = ev.data.time as TimeOfDay;
          if (TIME_ORDER.includes(t)) setTimeOfDay(t);
        } else if (ev.type === 'set_weather' && typeof ev.data?.weather === 'string') {
          const w = ev.data.weather as WeatherMode;
          if (WEATHER_ORDER.includes(w)) setWeatherMode(w);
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
    [dispatchState],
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
    setSceneReady(true);
  }, []);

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
            onHudUpdate={setHud}
            onCutsceneSnapshot={setCineSnapshot}
            onCutsceneGameEvents={handleCutsceneGameEvents}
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
            onTouchControl={handleTouchControl}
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

        {sceneReady && devMode && gameState !== 'cutscene' && (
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
