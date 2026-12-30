/**
 * Pelagic — 3D Ocean Sailing & Sea Monster Combat
 */

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SeaCanvas, type SeaCanvasHandle } from './components/SeaCanvas';
import { MaritimeHud } from './components/MaritimeHud';
import { LoadingScreen } from './components/LoadingScreen';
import { preloadAllGameAssets, type AssetProgress } from './game/assetPreloader';
import type {
  CameraMode,
  GamePhase,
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

const CAMERA_ORDER: CameraMode[] = ['chase', 'helm', 'wake', 'high'];
const TIME_ORDER: TimeOfDay[] = ['morning', 'noon', 'sunset', 'night'];
const WEATHER_ORDER: WeatherMode[] = ['auto', 'clear', 'breezy', 'fog', 'storm'];

function getInitialPhase(): GamePhase {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'playing';
  } catch {
    // ignore URL errors
  }
  return 'title';
}

function getInitialWeather(): WeatherMode {
  try {
    const w = new URLSearchParams(window.location.search).get('weather');
    if (w && WEATHER_ORDER.includes(w as WeatherMode)) {
      return w as WeatherMode;
    }
  } catch {
    // ignore URL errors
  }
  return 'auto';
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>(getInitialPhase);
  const [seaState, setSeaState] = useState<SeaState>('swell');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('morning');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(getInitialWeather);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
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

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const handleStart = useCallback(() => {
    setPhase('playing');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);

  const handleTogglePause = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleResume = useCallback(() => {
    setPhase('playing');
  }, []);

  const handlePause = useCallback(() => {
    setPhase('paused');
  }, []);

  const handleReturnTitle = useCallback(() => {
    canvasHandleRef.current?.resetBoat();
    setHud(INITIAL_HUD);
    setPhase('title');
  }, []);

  const handleRestart = useCallback(() => {
    canvasHandleRef.current?.resetBoat();
    setHud(INITIAL_HUD);
  }, []);

  const handleHorn = useCallback(() => {
    canvasHandleRef.current?.triggerHorn();
  }, []);

  const handleToggleMonster = useCallback(() => {
    canvasHandleRef.current?.toggleMonster();
  }, []);

  const handleFireShot = useCallback(() => {
    canvasHandleRef.current?.fireShot();
  }, []);

  const handleRepairBoat = useCallback(() => {
    canvasHandleRef.current?.repairBoat();
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => CAMERA_ORDER[(CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length]);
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

  const handleToggleDock = useCallback(() => {
    setDockOpen((prev) => !prev);
  }, []);

  const handleTouchControl = useCallback((throttle: number, steer: number, boost: boolean) => {
    canvasHandleRef.current?.setTouchInput(throttle, steer, boost);
  }, []);

  return (
    <SceneErrorBoundary>
      <main className="relative w-screen h-screen overflow-hidden bg-[#0b1f33]">
        {assetsReady && (
          <SeaCanvas
            phase={phase}
            seaState={seaState}
            timeOfDay={timeOfDay}
            weatherMode={weatherMode}
            cameraMode={cameraMode}
            muted={muted}
            onHudUpdate={setHud}
            onAimLockChange={setAimLocked}
            onSceneReady={handleSceneReady}
            onStartRequest={handleStart}
            onTogglePause={handleTogglePause}
            onCycleCamera={handleCycleCamera}
            onCycleTime={handleCycleTime}
            onCycleWeather={handleCycleWeather}
            onToggleMute={handleToggleMute}
            onToggleDock={handleToggleDock}
            handleRef={canvasHandleRef}
          />
        )}

        {sceneReady && (
          <MaritimeHud
            phase={phase}
            hud={hud}
            seaState={seaState}
            timeOfDay={timeOfDay}
            weatherMode={weatherMode}
            cameraMode={cameraMode}
            muted={muted}
            dockOpen={dockOpen}
            aimLocked={aimLocked}
            onStart={handleStart}
            onResume={handleResume}
            onPause={handlePause}
            onRestart={handleRestart}
            onReturnTitle={handleReturnTitle}
            onHorn={handleHorn}
            onToggleMonster={handleToggleMonster}
            onFireShot={handleFireShot}
            onRepairBoat={handleRepairBoat}
            onSeaStateChange={setSeaState}
            onTimeOfDayChange={setTimeOfDay}
            onWeatherModeChange={setWeatherMode}
            onCameraModeChange={setCameraMode}
            onToggleMute={handleToggleMute}
            onToggleDock={handleToggleDock}
            onTouchControl={handleTouchControl}
          />
        )}

        {!loadingHidden && <LoadingScreen progress={loadProgress} fadingOut={sceneReady} />}
      </main>
    </SceneErrorBoundary>
  );
}
