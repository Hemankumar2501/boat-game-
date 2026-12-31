import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { playCombatEventsAudio } from '../audio/combatAudioBridge';
import {
  applyEase,
  buildCutsceneSnapshot,
  clampCameraSafe,
  drainCineEvents,
  drainGameEvents,
  sampleCutsceneCamera,
  stepCutscene,
  TYPEWRITER_CHARS_PER_SEC,
  updateSkipHold,
} from '../cinematics/engine/cutsceneEngine';
import type {
  CameraSample,
  CutscenePlayer,
  CutsceneSnapshot,
  GameEvent,
} from '../cinematics/engine/types';
import {
  ATMOSPHERE_PRESETS,
  computeSunDirection,
  createSkySystem,
} from '../game/atmosphere';
import { createBoatModel } from '../game/boatModel';
import {
  computeHudSnapshot,
  createInitialBoatState,
  stepBoatPhysics,
} from '../game/boatPhysics';
import { advanceFixedStep, createFixedStepClock, resetFixedStepClock } from '../game/core/fixedStep';
import { createGamepadPoller } from '../game/core/gamepad';
import { sampleHeldControls, type InputRouter } from '../game/core/inputRouter';
import { createPerfMonitor, type PerfSnapshot } from '../game/core/perfMonitor';
import { isPlayableState, type GameState } from '../game/core/stateMachine';
import { COMBAT_CONFIG } from '../game/combat/combatConfig';
import {
  applyProgressionToCombat,
  attemptPerfectReload,
  buildCombatHudSnapshot,
  createInitialCombatState,
  fireBowChaser,
  fireBroadside,
  getMonsterHitCenter,
  getReloadProgress,
  repairBoat as repairCombatBoat,
  resetCombatState,
  stepCombat,
  toggleMonsterSpawner,
  triggerBellOrHorn,
} from '../game/combat/combatEngine';
import {
  createEventDirector,
  pickNextEventId,
  spawnWorldEvent,
  stepEventDirector,
  type EventRewardOutcome,
} from '../game/events/eventDirector';
import {
  computeCompassMarker,
  createShiverglassFloes,
  SHIVERGLASS_ISLANDS,
} from '../game/world/shiverglassReach';
import {
  createGallowgreenKelp,
  createLanternfallLamps,
  createThunderstairSpouts,
  evaluateRegionSailingTwist,
  getActiveRegion,
  getRegionById,
  REGIONS,
  type RegionId,
} from '../game/world/regions';
import { createSeas2to4Scene } from '../render/world/seas2to4Scene';
import { createSeas5to7Scene } from '../render/world/seas5to7Scene';
import { createShiverglassScene } from '../render/world/shiverglassScene';
import { loadIceCreatureModel } from '../game/iceCreatureLoader';
import { createBoatCannon, createMonsterVisualSystem } from '../game/monsterModel';
import { loadVocShipModel, VOC_SHIP_CONFIG, type VocShipRig } from '../game/vocShipLoader';
import { createOceanSystem } from '../game/oceanMesh';
import { createSpraySystem } from '../game/wakeAndSpray';
import { createRainSystem } from '../game/weatherEffects';
import {
  createInitialWeatherState,
  setWeatherMode,
  stepWeatherState,
  WEATHER_PRESETS,
  windAngleToDegrees,
} from '../game/weather';
import { SeaAudioEngine } from '../game/audio';
import {
  SEA_PRESETS,
  type BoatInput,
  type CameraMode,
  type HudSnapshot,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';

// Lazy-loaded so WebGL browsers never pull the 2D fallback renderer into the main chunk
const OceanCanvas2D = lazy(() =>
  import('./OceanCanvas2D').then((m) => ({ default: m.OceanCanvas2D })),
);

export interface SeaCanvasHandle {
  triggerHorn: () => void;
  resetBoat: () => void;
  toggleMonster: () => void;
  fireShot: () => void;
  beginBowCharge: () => void;
  releaseBowCharge: () => void;
  firePort: () => void;
  fireStarboard: () => void;
  setTouchRepair: (holding: boolean) => void;
  fillResolve: () => void;
  triggerNextEvent: () => void;
  sailToRegion: (regionId: RegionId) => void;
  syncProgression: (opts: {
    maxHp: number;
    reloadMul: number;
    damageMul: number;
    lampLevel?: number;
    restoreFullHp?: boolean;
  }) => void;
  repairBoat: () => void;
  resetOrbit: () => void;
  unlockAudio: () => void;
}

export interface SeaCanvasProps {
  gameState: GameState;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  shakeScale: number;
  inputRouterRef: React.MutableRefObject<InputRouter | null>;
  cutscenePlayerRef?: React.MutableRefObject<CutscenePlayer>;
  cutsceneSkipHoldRef?: React.MutableRefObject<boolean>;
  hoarfatherFreed?: boolean;
  waypoint?: { x: number; z: number; label: string } | null;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCutsceneSnapshot?: (snapshot: CutsceneSnapshot) => void;
  onCutsceneGameEvents?: (events: GameEvent[]) => void;
  onWorldReward?: (outcome: EventRewardOutcome, meta?: { kind?: 'floe' | 'event' }) => void;
  onCombatStat?: (stat: 'perfect_dodge' | 'ram' | 'hit_taken') => void;
  onRegionChange?: (regionId: RegionId) => void;
  onRequestCutscene?: (id: string) => void;
  onAimLockChange?: (locked: boolean) => void;
  onCombatStateChange?: (monsterActive: boolean, boatSunk: boolean) => void;
  onPerfUpdate?: (snapshot: PerfSnapshot) => void;
  onSceneReady?: () => void;
  handleRef: React.MutableRefObject<SeaCanvasHandle | null>;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _currentCamPos = new THREE.Vector3();
const _tmpSunDir = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _tmpWeatherColor = new THREE.Color();
const _stormSkyColor = new THREE.Color('#1c2633');
const _fogMistColor = new THREE.Color('#9eaeb9');
const _stormWaterColor = new THREE.Color('#0c1b28');
const _localCamOffset = new THREE.Vector3();
const _localLookOffset = new THREE.Vector3();

function probeWebGL(): { available: boolean; isSoftware: boolean } {
  try {
    const probe = document.createElement('canvas');
    const opts: WebGLContextAttributes = { failIfMajorPerformanceCaveat: false };
    const gl =
      (probe.getContext('webgl2', opts) as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl', opts) as WebGLRenderingContext | null);
    if (!gl) return { available: false, isSoftware: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/Disabled/i.test(gpu)) {
      return { available: false, isSoftware: false };
    }
    return {
      available: true,
      isSoftware: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { available: false, isSoftware: false };
  }
}

export function SeaCanvas(props: SeaCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [useFallback2D, setUseFallback2D] = useState(false);

  // Store changing props in refs so WebGLRenderer mounts once and never tears down
  const stateRef = useRef<GameState>(props.gameState);
  const seaStateRef = useRef(props.seaState);
  const timeOfDayRef = useRef(props.timeOfDay);
  const weatherModeRef = useRef(props.weatherMode);
  const cameraModeRef = useRef(props.cameraMode);
  const mutedRef = useRef(props.muted);
  const shakeScaleRef = useRef(props.shakeScale);

  const callbacksRef = useRef({
    onHudUpdate: props.onHudUpdate,
    onCutsceneSnapshot: props.onCutsceneSnapshot,
    onCutsceneGameEvents: props.onCutsceneGameEvents,
    onWorldReward: props.onWorldReward,
    onCombatStat: props.onCombatStat,
    onRegionChange: props.onRegionChange,
    onRequestCutscene: props.onRequestCutscene,
    onAimLockChange: props.onAimLockChange,
    onCombatStateChange: props.onCombatStateChange,
    onPerfUpdate: props.onPerfUpdate,
    onSceneReady: props.onSceneReady,
  });
  const hoarfatherFreedRef = useRef(Boolean(props.hoarfatherFreed));
  const waypointRef = useRef(props.waypoint ?? null);
  useEffect(() => {
    hoarfatherFreedRef.current = Boolean(props.hoarfatherFreed);
  }, [props.hoarfatherFreed]);
  useEffect(() => {
    waypointRef.current = props.waypoint ?? null;
  }, [props.waypoint]);

  useEffect(() => {
    stateRef.current = props.gameState;
  }, [props.gameState]);

  useEffect(() => {
    seaStateRef.current = props.seaState;
  }, [props.seaState]);

  useEffect(() => {
    timeOfDayRef.current = props.timeOfDay;
  }, [props.timeOfDay]);

  useEffect(() => {
    weatherModeRef.current = props.weatherMode;
  }, [props.weatherMode]);

  useEffect(() => {
    cameraModeRef.current = props.cameraMode;
  }, [props.cameraMode]);

  useEffect(() => {
    mutedRef.current = props.muted;
  }, [props.muted]);

  useEffect(() => {
    shakeScaleRef.current = props.shakeScale;
  }, [props.shakeScale]);

  useEffect(() => {
    callbacksRef.current = {
      onHudUpdate: props.onHudUpdate,
      onCutsceneSnapshot: props.onCutsceneSnapshot,
      onCutsceneGameEvents: props.onCutsceneGameEvents,
      onWorldReward: props.onWorldReward,
      onCombatStat: props.onCombatStat,
      onRegionChange: props.onRegionChange,
      onRequestCutscene: props.onRequestCutscene,
      onAimLockChange: props.onAimLockChange,
      onCombatStateChange: props.onCombatStateChange,
      onPerfUpdate: props.onPerfUpdate,
      onSceneReady: props.onSceneReady,
    };
  });

  useEffect(() => {
    if (useFallback2D) return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;

    const webgl = probeWebGL();
    if (!webgl.available) {
      setUseFallback2D(true);
      return;
    }

    const isSoftwareGl = webgl.isSoftware;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      setUseFallback2D(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = ATMOSPHERE_PRESETS[timeOfDayRef.current].exposure;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'Endless 3D ocean viewport');
    renderer.domElement.setAttribute('data-testid', 'ocean-canvas');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setUseFallback2D(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const initialAtmo = ATMOSPHERE_PRESETS[timeOfDayRef.current];
    const initialSea = SEA_PRESETS[seaStateRef.current];
    scene.fog = new THREE.FogExp2(initialAtmo.fogColor, initialAtmo.fogDensity);
    scene.background = new THREE.Color(initialAtmo.fogColor);

    // Zero-dependency studio reflections for chrome, brass, glass, and clearcoat hull
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();
    } catch {
      // Continue without PMREM environment map if driver rejects it
      scene.environment = null;
    }

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      3600,
    );

    // Balanced warm/cool outdoor maritime lighting rig
    const sunDir = computeSunDirection(initialAtmo.sunElevationDeg, initialAtmo.sunAzimuthDeg);
    const sunLight = new THREE.DirectionalLight(initialAtmo.sunLightColor, initialAtmo.sunLightIntensity);
    sunLight.position.copy(sunDir).multiplyScalar(60);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -24;
    sunLight.shadow.camera.right = 24;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -24;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 160;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const hemiLight = new THREE.HemisphereLight(
      initialAtmo.hemiSkyColor,
      initialAtmo.hemiGroundColor,
      initialAtmo.hemiIntensity,
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(initialAtmo.rimLightColor, initialAtmo.rimLightIntensity);
    rimLight.position.set(-sunDir.x * 30, 12, -sunDir.z * 30);
    scene.add(rimLight);

    // Pure endless sea + sky + composite boat + pooled spray
    const sky = createSkySystem(initialAtmo);
    scene.add(sky.group);

    const ocean = createOceanSystem(initialAtmo, initialSea, sunDir, isSoftwareGl);
    scene.add(ocean.mesh);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const boatRoot = new THREE.Group();
    boatRoot.name = 'PlayerVesselRoot';
    scene.add(boatRoot);

    const boatModel = createBoatModel(maxAniso, isSoftwareGl);
    boatRoot.add(boatModel.root);

    const cannon = createBoatCannon(isSoftwareGl);
    boatRoot.add(cannon.root);

    let vocShip: VocShipRig | null = null;
    let vocHullScale = 1.0;
    let shipLoadDone = false;
    let iceLoadDone = false;
    let readySent = false;

    const notifyReadyIfDone = () => {
      if (disposed || readySent) return;
      if (shipLoadDone && iceLoadDone) {
        readySent = true;
        if (!isSoftwareGl) {
          try {
            renderer.compile(scene, camera);
          } catch {
            // Defer compilation if driver rejects pre-compile
          }
        }
        callbacksRef.current.onSceneReady?.();
      }
    };

    // Safety fallback so loading screen can never hang if a model request fails
    const readyTimeout = window.setTimeout(() => {
      shipLoadDone = true;
      iceLoadDone = true;
      notifyReadyIfDone();
    }, 15000);

    loadVocShipModel(maxAniso, isSoftwareGl)
      .then((rig) => {
        if (disposed) {
          rig.dispose();
          return;
        }
        vocShip = rig;
        boatRoot.add(rig.root);
        boatModel.root.visible = false;
        cannon.root.position.copy(VOC_SHIP_CONFIG.cannonLocalPos);
        cannon.root.scale.setScalar(VOC_SHIP_CONFIG.cannonScale);
        vocHullScale = VOC_SHIP_CONFIG.hullSprayScale;
        ocean.material.uniforms.uHullScale.value = vocHullScale;
        rig.setHelmSightlineFade(isPlayableState(stateRef.current) && cameraModeRef.current === 'helm');
        shipLoadDone = true;
        notifyReadyIfDone();
      })
      .catch((err) => {
        console.error('[VOC Ship] Failed to load model:', err);
        if (!disposed) {
          shipLoadDone = true;
          notifyReadyIfDone();
        }
      });

    const monsterVisuals = createMonsterVisualSystem(isSoftwareGl);
    scene.add(monsterVisuals.group);

    // Parse preloaded ice_creature.glb immediately during loading screen so combat is hitch-free
    const _mouthWorldOut = new THREE.Vector3();
    let iceCreatureStarted = false;
    const ensureIceCreatureLoaded = () => {
      if (iceCreatureStarted) return;
      iceCreatureStarted = true;
      loadIceCreatureModel(maxAniso, isSoftwareGl)
        .then((rig) => {
          if (disposed) {
            rig.dispose();
            return;
          }
          monsterVisuals.setIceCreatureRig(rig);
          iceLoadDone = true;
          notifyReadyIfDone();
        })
        .catch((err) => {
          console.error('[Ice Creature] Failed to load model:', err);
          iceLoadDone = true;
          notifyReadyIfDone();
        });
    };
    ensureIceCreatureLoaded();

    const spray = createSpraySystem();
    scene.add(spray.mesh);

    const rain = createRainSystem(isSoftwareGl);
    scene.add(rain.group);

    // Phase 3: Shiverglass Reach 3D islands, instanced drifting ice floes, aurora & event beacons
    const floes = createShiverglassFloes();
    const shiverglass = createShiverglassScene(floes);
    scene.add(shiverglass.group);
    // Phase 5: Seas 2-4 instanced scenery & distinct sailing twists
    const lanternLamps = createLanternfallLamps();
    const kelpZones = createGallowgreenKelp();
    const waterspouts = createThunderstairSpouts();
    const seas2to4 = createSeas2to4Scene(lanternLamps, kelpZones, waterspouts);
    scene.add(seas2to4.group);
    const seas5to7 = createSeas5to7Scene();
    scene.add(seas5to7.group);
    let lastRegionId: RegionId = 'shiverglass';
    let regionTwistActive: string | null = null;
    let regionFogOverride: number | null = null;
    const eventDirector = createEventDirector(62);
    const gamepad = createGamepadPoller();
    let sanctumRevealTriggered = false;
    let freedCutsceneTriggered = false;
    let lampLevelScalar = 0;

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Defer compilation to draw time if pre-compile fails on a driver
      }
    }

    const audio = new SeaAudioEngine();
    audio.setMuted(mutedRef.current);

    // Simulation & dynamic weather state
    const boat = createInitialBoatState();
    const weather = createInitialWeatherState(weatherModeRef.current);
    const combat = createInitialCombatState();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0.08);
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const aimWorldTarget = new THREE.Vector3(0, 4, -38);
    const _monsterSphereCenter = new THREE.Vector3();
    const _monsterSphere = new THREE.Sphere(_monsterSphereCenter, COMBAT_CONFIG.bossHitRadius + 1.5);
    const _muzzleWorldPos = new THREE.Vector3();
    const _rayHit = new THREE.Vector3();
    let aimHoveredMonster = false;
    let lastReportedLock = false;
    let hasMovedPointer = false;
    let keyBowChargeActive = false;
    let mouseBowChargeActive = false;
    let touchRepairHolding = false;
    let latestWindDirX = 0.45;
    let latestWindDirZ = 0.25;
    // Fixed 60 Hz clock & rolling FPS monitor
    const clock = createFixedStepClock();
    const perfMonitor = createPerfMonitor(450);
    const gpuLabel = isSoftwareGl ? 'WebGL (SW)' : 'WebGL';
    let lastCombatActive = false;
    let lastBoatSunk = false;
    let simTime = 0;
    let orbitYaw = 0.0;
    let orbitPitch = 0.0;
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let hudAccum = 0;
    let lastTitleOrbitAngle = 0.52;
    let camInitialized = false;
    let lastCineShotIndex = -1;
    let lastSpokenChars = 0;
    let cineWasVisible = false;
    const _cineSample: CameraSample = {
      position: [0, 7, 22],
      lookAt: [0, 3, -8],
      fov: 52,
      shake: 0,
      anchor: 'ship',
      overlay: 'none',
      memoryStage: undefined,
      shipRollBias: 0,
    };
    const _safeCamOut: [number, number, number] = [0, 7, 22];
    const _cineHandoverPos = new THREE.Vector3();
    const _cineHandoverLook = new THREE.Vector3();
    const _cineWorldPos = new THREE.Vector3();
    const _cineWorldLook = new THREE.Vector3();

    // Smoothly interpolated live atmosphere & sea scalars
    let curAmp = initialSea.amplitudeScale;
    let curSteep = initialSea.steepnessScale;
    let curWaveSpd = initialSea.speedScale;
    let curFoamBias = initialSea.foamBias;
    let curElev = initialAtmo.sunElevationDeg;
    let curAzim = initialAtmo.sunAzimuthDeg;
    let curExposure = initialAtmo.exposure;
    let curFogDensity = initialAtmo.fogDensity;
    let curStarOp = initialAtmo.starOpacity;
    let curBoatLight = initialAtmo.boatLightIntensity;

    const liveInput: BoatInput = { throttle: 0, steer: 0, boost: false, brace: false };

    const syncCombatState = () => {
      const mActive = combat.phase === 'spawning' || combat.phase === 'active';
      if (mActive !== lastCombatActive || combat.boatSunk !== lastBoatSunk) {
        lastCombatActive = mActive;
        lastBoatSunk = combat.boatSunk;
        callbacksRef.current.onCombatStateChange?.(mActive, combat.boatSunk);
      }
    };

    const buildWorldHud = () => {
      const curReg = getActiveRegion(boat.x, boat.z);
      const compassMarkers =
        curReg.id === 'shiverglass'
          ? SHIVERGLASS_ISLANDS.map((isl) =>
              computeCompassMarker(
                isl.id,
                isl.name,
                isl.kind === 'frost_shrine' ? 'bell' : 'island',
                isl.x,
                isl.z,
                boat.x,
                boat.z,
                boat.heading,
                isl.colorHex,
              ),
            )
          : curReg.landmarks.map((lm) =>
              computeCompassMarker(
                lm.id,
                lm.name,
                lm.bellShrine ? 'bell' : 'island',
                lm.x,
                lm.z,
                boat.x,
                boat.z,
                boat.heading,
                curReg.accentColor,
              ),
            );
      if (eventDirector.activeEvent) {
        compassMarkers.push(
          computeCompassMarker(
            eventDirector.activeEvent.id,
            eventDirector.activeEvent.label,
            'event',
            eventDirector.activeEvent.x,
            eventDirector.activeEvent.z,
            boat.x,
            boat.z,
            boat.heading,
            '#34d399',
          ),
        );
      }
      if (waypointRef.current) {
        compassMarkers.push(
          computeCompassMarker(
            'waypoint',
            waypointRef.current.label,
            'event',
            waypointRef.current.x,
            waypointRef.current.z,
            boat.x,
            boat.z,
            boat.heading,
            '#f43f5e',
          ),
        );
      }

      let nearbyPortId: string | null = null;
      let nearbyPortName: string | null = null;
      for (const isl of SHIVERGLASS_ISLANDS) {
        if (!isl.hasPort) continue;
        if (Math.hypot(boat.x - isl.x, boat.z - isl.z) <= isl.dockRadius) {
          nearbyPortId = isl.id;
          nearbyPortName = isl.name;
          break;
        }
      }
      if (!nearbyPortId) {
        for (const lm of curReg.landmarks) {
          if (!lm.hasPort) continue;
          if (Math.hypot(boat.x - lm.x, boat.z - lm.z) <= lm.dockRadius) {
            nearbyPortId = lm.id;
            nearbyPortName = lm.name;
            break;
          }
        }
      }

      return {
        compassMarkers,
        nearbyPortId,
        nearbyPortName,
        activeEventLabel: eventDirector.activeEvent?.label ?? null,
        activeEventHint: eventDirector.activeEvent?.hint ?? null,
        activeEventDistance: eventDirector.activeEvent
          ? Math.round(Math.hypot(eventDirector.activeEvent.x - boat.x, eventDirector.activeEvent.z - boat.z))
          : null,
        activeEventPos: eventDirector.activeEvent
          ? { x: eventDirector.activeEvent.x, z: eventDirector.activeEvent.z, label: eventDirector.activeEvent.label }
          : null,
        playerX: boat.x,
        playerZ: boat.z,
        rewardBanner: eventDirector.lastRewardBanner,
        rewardBannerAlpha: Math.min(1, eventDirector.lastRewardTimer / 0.6),
        regionId: curReg.id,
        regionName: curReg.name,
        regionTwistActive,
      };
    };

    const pushHudNow = () => {
      const snap = computeHudSnapshot(
        boat,
        liveInput.boost,
        weather.windSpeedKnots,
        windAngleToDegrees(weather.windAngleRad),
        WEATHER_PRESETS[weather.activePreset].label,
        weather.visibilityMeters,
      );
      snap.combat = buildCombatHudSnapshot(combat, boat);
      snap.world = buildWorldHud();
      callbacksRef.current.onHudUpdate(snap);
      syncCombatState();
    };

    const updateAimTarget = () => {
      const monsterFight = combat.phase === 'active' || combat.phase === 'spawning';
      if (!monsterFight) {
        aimHoveredMonster = false;
        aimWorldTarget.set(
          boat.x - Math.sin(boat.heading) * 40,
          boat.y + 3.0,
          boat.z - Math.cos(boat.heading) * 40,
        );
        return;
      }

      const hc = getMonsterHitCenter(combat);
      _monsterSphereCenter.set(hc.x, hc.y, hc.z);
      _monsterSphere.radius = COMBAT_CONFIG.bossHitRadius + 1.5;

      if (!hasMovedPointer) {
        // Default keyboard/touch aim tracks gently toward monster center
        aimWorldTarget.set(hc.x, hc.y, hc.z);
        aimHoveredMonster = true;
        return;
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const hitMonster = raycaster.ray.intersectSphere(_monsterSphere, _rayHit);
      if (hitMonster) {
        aimHoveredMonster = true;
        // Gently bias slightly inward toward torso/head center for crisp, forgiving shots
        aimWorldTarget.lerpVectors(hitMonster, _monsterSphereCenter, 0.35);
      } else {
        aimHoveredMonster = false;
        aimPlane.constant = -(boat.y + 0.4);
        const waterHit = raycaster.ray.intersectPlane(aimPlane, _rayHit);
        if (waterHit && waterHit.distanceTo(camera.position) < 220) {
          aimWorldTarget.copy(waterHit);
        } else {
          raycaster.ray.at(65, aimWorldTarget);
        }
      }
    };

    const flushImmediateEvents = () => {
      if (combat.events.length === 0) return;
      playCombatEventsAudio(audio, combat.events);
      monsterVisuals.update(
        combat,
        combat.events,
        boat.x,
        boat.y,
        boat.z,
        simTime,
        0.016,
        curAmp,
        curWaveSpd,
        aimHoveredMonster,
        latestWindDirX,
        latestWindDirZ,
      );
      combat.events.length = 0;
      pushHudNow();
    };

    const triggerHorn = () => {
      audio.unlock();
      const mode = triggerBellOrHorn(combat, boat);
      if (mode === 'horn') {
        audio.playHorn();
      }
      spray.burstHornWake(boat, simTime, vocHullScale);
      flushImmediateEvents();
    };

    const resetBoat = () => {
      const fresh = createInitialBoatState();
      Object.assign(boat, fresh);
      resetCombatState(combat, true);
      resetFixedStepClock(clock);
      keyBowChargeActive = false;
      mouseBowChargeActive = false;
      touchRepairHolding = false;
      spray.reset();
      orbitYaw = 0;
      orbitPitch = 0;
      pushHudNow();
    };

    const toggleMonster = () => {
      audio.unlock();
      ensureIceCreatureLoaded();
      toggleMonsterSpawner(combat, boat, simTime, curAmp, curWaveSpd);
      keyBowChargeActive = false;
      mouseBowChargeActive = false;
      flushImmediateEvents();
    };

    const fireBowNow = (chargeSec: number) => {
      if (!isPlayableState(stateRef.current)) return;
      audio.unlock();
      updateAimTarget();
      cannon.getMuzzleWorldPos(_muzzleWorldPos);
      const res = fireBowChaser(
        combat,
        boat,
        _muzzleWorldPos.x,
        _muzzleWorldPos.y,
        _muzzleWorldPos.z,
        aimWorldTarget.x,
        aimWorldTarget.y,
        aimWorldTarget.z,
        chargeSec,
      );
      if (res !== 'ignored') {
        flushImmediateEvents();
      }
    };

    const beginBowCharge = () => {
      if (!isPlayableState(stateRef.current)) return;
      if (combat.phase !== 'active' && combat.phase !== 'spawning') return;
      audio.unlock();
      if (combat.bow.remaining > 0) {
        if (attemptPerfectReload(combat, 'bow') !== 'ignored') {
          flushImmediateEvents();
        }
        return;
      }
      keyBowChargeActive = true;
    };

    const releaseBowCharge = () => {
      if (!keyBowChargeActive) return;
      keyBowChargeActive = false;
      fireBowNow(combat.bowChargeTimer);
    };

    const fireSide = (side: 'port' | 'starboard') => {
      if (!isPlayableState(stateRef.current)) return;
      audio.unlock();
      if (fireBroadside(combat, boat, side) !== 'ignored') {
        flushImmediateEvents();
      }
    };

    const repairBoat = () => {
      audio.unlock();
      repairCombatBoat(combat);
      pushHudNow();
    };

    props.handleRef.current = {
      triggerHorn,
      resetBoat,
      toggleMonster,
      fireShot: () => fireBowNow(0),
      beginBowCharge,
      releaseBowCharge,
      firePort: () => fireSide('port'),
      fireStarboard: () => fireSide('starboard'),
      setTouchRepair: (holding: boolean) => {
        touchRepairHolding = holding;
      },
      fillResolve: () => {
        combat.resolve = COMBAT_CONFIG.resolveMax;
        pushHudNow();
      },
      triggerNextEvent: () => {
        const nextId = pickNextEventId(
          eventDirector,
          WEATHER_PRESETS[weather.activePreset].label,
          timeOfDayRef.current === 'night',
        );
        const ev = spawnWorldEvent(eventDirector, nextId, boat.x, boat.z, boat.heading);
        eventDirector.lastRewardBanner = `${ev.label} Ahead!`;
        eventDirector.lastRewardTimer = 3.0;
        pushHudNow();
      },
      sailToRegion: (regionId: RegionId) => {
        const reg = getRegionById(regionId);
        boat.x = reg.spawnX;
        boat.z = reg.spawnZ;
        boat.heading = 0;
        boat.speed = 6.0;
        camInitialized = false;
        lastRegionId = reg.id;
        regionTwistActive = null;
        eventDirector.lastRewardBanner = `Entered ${reg.name}`;
        eventDirector.lastRewardTimer = 3.0;
        callbacksRef.current.onRegionChange?.(reg.id);
        pushHudNow();
      },
      syncProgression: (opts) => {
        applyProgressionToCombat(combat, opts);
        if (typeof opts.lampLevel === 'number') {
          lampLevelScalar = Math.max(0, Math.min(3, opts.lampLevel));
        }
        if (opts.restoreFullHp) {
          combat.boatHp = combat.boatMaxHp;
          combat.boatSunk = false;
        }
        pushHudNow();
      },
      repairBoat,
      resetOrbit: () => {
        orbitYaw = 0;
        orbitPitch = 0;
      },
      unlockAudio: () => audio.unlock(),
    };

    // Pointer look-around + combat aim & shoot (keyboard handled exclusively by App inputRouter)
    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      hasMovedPointer = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      updatePointerNdc(e);
      const monsterFight =
        isPlayableState(stateRef.current) &&
        (combat.phase === 'active' || combat.phase === 'spawning');

      if (monsterFight && e.button === 0 && e.pointerType === 'mouse') {
        if (combat.bow.remaining > 0) {
          if (attemptPerfectReload(combat, 'bow') !== 'ignored') {
            flushImmediateEvents();
          }
        } else {
          mouseBowChargeActive = true;
        }
        return;
      }

      if (e.button !== 0 && e.button !== 2 && e.pointerType === 'mouse') return;
      isDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e);
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      orbitYaw -= dx * 0.0065;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.004, -0.25, 0.55);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (mouseBowChargeActive && e.button === 0) {
        mouseBowChargeActive = false;
        fireBowNow(combat.bowChargeTimer);
      }
      isDragging = false;
    };

    const onBlurDrag = () => {
      isDragging = false;
      keyBowChargeActive = false;
      mouseBowChargeActive = false;
      touchRepairHolding = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (combat.phase === 'active' || combat.phase === 'spawning') {
        e.preventDefault();
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('blur', onBlurDrag);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // Sync software-WebGL paced frame loop per threejs skill
    let frameId = 0;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 85);
      }
    }

    function applyColorDamp(target: THREE.Color, hex: string, lambda: number, dt: number) {
      _tmpColor.set(hex);
      const t = 1 - Math.exp(-lambda * dt);
      target.lerp(_tmpColor, t);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastNow) / 1000;
      lastNow = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const curState = stateRef.current;
      const isPaused = curState === 'paused' || curState === 'port';
      const isPlayable = isPlayableState(curState);
      const atmo = ATMOSPHERE_PRESETS[timeOfDayRef.current];
      const seaPreset = SEA_PRESETS[seaStateRef.current];

      if (weather.mode !== weatherModeRef.current) {
        setWeatherMode(weather, weatherModeRef.current);
      }

      audio.setMuted(mutedRef.current);

      const router = props.inputRouterRef.current;
      if (!isPaused) {
        // Fixed 60 Hz simulation accumulator for deterministic boat buoyancy & combat
        let weatherEffects = stepWeatherState(weather, 0);
        advanceFixedStep(clock, rawDt, (fixedDt, fixedTime) => {
          simTime = fixedTime;
          weatherEffects = stepWeatherState(weather, fixedDt);
          if (weather.thunderPending > 0) {
            audio.playThunder(weather.thunderPending);
          }

          curAmp = THREE.MathUtils.damp(curAmp, seaPreset.amplitudeScale * weather.waveAmpBonus, 2.0, fixedDt);
          curSteep = THREE.MathUtils.damp(curSteep, seaPreset.steepnessScale * weather.waveSteepBonus, 2.0, fixedDt);
          curWaveSpd = THREE.MathUtils.damp(curWaveSpd, seaPreset.speedScale * weather.waveSpeedBonus, 2.0, fixedDt);
          curFoamBias = THREE.MathUtils.damp(
            curFoamBias,
            Math.max(0.32, seaPreset.foamBias + weather.foamBiasOffset),
            2.0,
            fixedDt,
          );

          const stepSeaPreset = {
            ...seaPreset,
            amplitudeScale: curAmp,
            steepnessScale: curSteep,
            speedScale: curWaveSpd,
            foamBias: curFoamBias,
          };

          const pad = isPlayable ? gamepad.poll() : null;
          if (curState === 'cutscene') {
            // Safe autopilot steering during cutscenes; player cannot take damage
            liveInput.throttle = 0.72;
            liveInput.steer = 0;
            liveInput.boost = false;
            liveInput.brace = false;
          } else if (router) {
            sampleHeldControls(router.keys, router.touch, curState, liveInput);
            if (pad?.connected) {
              liveInput.throttle = Math.max(-1, Math.min(1, liveInput.throttle + pad.throttle));
              liveInput.steer = Math.max(-1, Math.min(1, liveInput.steer + pad.steer));
              liveInput.boost = liveInput.boost || pad.boost;
              liveInput.brace = Boolean(liveInput.brace || pad.brace);
            }
          } else {
            liveInput.throttle = 0;
            liveInput.steer = 0;
            liveInput.boost = false;
            liveInput.brace = false;
          }
          if (pad?.connected) {
            if (pad.fireBowPressed) fireBowNow(0);
            if (pad.firePortPressed) fireSide('port');
            if (pad.fireStarboardPressed) fireSide('starboard');
            if (pad.hornPressed) triggerHorn();
          }

          latestWindDirX = weatherEffects.windDirX;
          latestWindDirZ = weatherEffects.windDirZ;

          stepBoatPhysics(boat, liveInput, simTime, fixedDt, stepSeaPreset, weatherEffects);

          // Phase 5: Evaluate active sea & distinct sailing twist (no loading screens!)
          const curRegion = getActiveRegion(boat.x, boat.z);
          if (curRegion.id !== lastRegionId) {
            lastRegionId = curRegion.id;
            eventDirector.lastRewardBanner = `Entered ${curRegion.name}`;
            eventDirector.lastRewardTimer = 3.2;
            callbacksRef.current.onRegionChange?.(curRegion.id);
          }
          const twist = evaluateRegionSailingTwist(
            curRegion.id,
            boat.x,
            boat.z,
            boat.speed,
            lampLevelScalar,
            kelpZones,
            waterspouts,
            fixedDt,
            boat.bracing,
          );
          regionFogOverride = twist.fogDensityOverride;
          if (twist.kelpGrabbed) {
            boat.speed *= twist.speedDragMul;
            regionTwistActive = 'KELP GRAB — BOOST THROUGH!';
          } else if (twist.spoutRiding) {
            boat.y += twist.liftDeltaY;
            boat.speed = Math.min(24, boat.speed + twist.surgeBoost);
            regionTwistActive = 'WATERSPOUT UPDRAFT!';
          } else if (twist.heatDamage > 0) {
            combat.boatHp = Math.max(1, combat.boatHp - twist.heatDamage);
            regionTwistActive = boat.bracing ? 'SCORCHING WATER (BRACED)' : 'SCORCHING WATER — BRACE!';
          } else if (twist.swirlVx !== 0 || twist.swirlVz !== 0) {
            boat.x += twist.swirlVx;
            boat.z += twist.swirlVz;
            regionTwistActive = 'UNDERTOW SPIRAL CURRENT';
          } else if (curRegion.id === 'lanternfall') {
            regionTwistActive = `LAMP VISIBILITY · LV ${lampLevelScalar}`;
          } else {
            regionTwistActive = null;
          }
          if (curState === 'cutscene' && _cineSample.shipRollBias !== 0) {
            boat.roll += (_cineSample.shipRollBias - boat.roll) * Math.min(1, fixedDt * 3.5);
          }

          if (combat.phase !== 'inactive') {
            monsterVisuals.getMouthWorldPos(_mouthWorldOut);
            combat.mouthWorldPos = {
              x: _mouthWorldOut.x,
              y: _mouthWorldOut.y,
              z: _mouthWorldOut.z,
            };
          } else {
            combat.mouthWorldPos = null;
          }

          const repairHeld =
            isPlayable && ((router?.keys.has('KeyT') ?? false) || touchRepairHolding);
          const bowChargeHeld =
            isPlayable && (keyBowChargeActive || mouseBowChargeActive);

          const combatEvents =
            curState === 'cutscene'
              ? []
              : stepCombat(combat, boat, simTime, fixedDt, curAmp, curWaveSpd, {
                  repairHeld,
                  bowChargeHeld,
                });

          // Drift & shatter ice floes in Shiverglass Reach
          for (let fi = 0; fi < floes.length; fi++) {
            const f = floes[fi];
            if (f.shattered) {
              f.respawnTimer -= fixedDt;
              if (f.respawnTimer <= 0) f.shattered = false;
              continue;
            }
            f.x += f.driftVx * fixedDt;
            f.z += f.driftVz * fixedDt;
            const dFloe = Math.hypot(boat.x - f.x, boat.z - f.z);
            if (isPlayable && dFloe < f.radius + 3.2) {
              const speedKt = Math.abs(boat.speed) * 1.94384;
              if (speedKt >= 16) {
                f.shattered = true;
                f.respawnTimer = 45;
                combat.resolve = Math.min(COMBAT_CONFIG.resolveMax, combat.resolve + 8);
                audio.playMeteorSplash();
                callbacksRef.current.onWorldReward?.(
                  {
                    type: 'completed',
                    shells: 6,
                    starIron: 0,
                    stories: 0,
                    renown: 2,
                    resolveGain: 8,
                    hullDamage: 0,
                    hullHeal: 0,
                    banner: 'Ice Floe Shattered! +6 Shells',
                  },
                  { kind: 'floe' },
                );
              } else {
                const nx = (boat.x - f.x) / Math.max(0.1, dFloe);
                const nz = (boat.z - f.z) / Math.max(0.1, dFloe);
                boat.x += nx * 1.4;
                boat.z += nz * 1.4;
                boat.speed *= 0.65;
              }
            }
          }

          // Encounter director + Sanctum Hoarfather trigger during sailing
          if (curState === 'sailing') {
            const evOutcome = stepEventDirector(
              eventDirector,
              boat.x,
              boat.z,
              boat.heading,
              boat.bracing,
              fixedDt,
              false,
              WEATHER_PRESETS[weather.activePreset].label,
              timeOfDayRef.current === 'night',
            );
            if (evOutcome.type !== 'none' && evOutcome.type !== 'expired') {
              if (evOutcome.resolveGain > 0) {
                combat.resolve = Math.min(COMBAT_CONFIG.resolveMax, combat.resolve + evOutcome.resolveGain);
              }
              if (evOutcome.hullDamage > 0) {
                combat.boatHp = Math.max(1, combat.boatHp - evOutcome.hullDamage);
                combat.hitVignetteTimer = 0.55;
                audio.playBoatHit();
              } else if (evOutcome.hullHeal > 0) {
                combat.boatHp = Math.min(combat.boatMaxHp, combat.boatHp + evOutcome.hullHeal);
                audio.playRepairChime();
              } else {
                audio.playPerfectReload();
              }
              callbacksRef.current.onWorldReward?.(evOutcome, {
                kind: evOutcome.type === 'completed' || evOutcome.type === 'rogue_braced' ? 'event' : undefined,
              });
            }

            if (!hoarfatherFreedRef.current && !sanctumRevealTriggered && combat.phase === 'inactive') {
              const sanctum = SHIVERGLASS_ISLANDS.find((i) => i.id === 'glass_sanctum');
              if (sanctum && Math.hypot(boat.x - sanctum.x, boat.z - sanctum.z) <= sanctum.dockRadius) {
                sanctumRevealTriggered = true;
                callbacksRef.current.onRequestCutscene?.('hoarfather_reveal');
              }
            }
          }

          if (combatEvents.length > 0) {
            playCombatEventsAudio(audio, combatEvents);
            for (const ev of combatEvents) {
              if (ev.type === 'fish_dodged' && ev.perfect) {
                callbacksRef.current.onCombatStat?.('perfect_dodge');
              } else if (ev.type === 'ram_hit') {
                callbacksRef.current.onCombatStat?.('ram');
                gamepad.rumble(200, 0.8, 0.5);
              } else if (ev.type === 'fish_hit_boat') {
                callbacksRef.current.onCombatStat?.('hit_taken');
                gamepad.rumble(180, 0.7, 0.4);
              } else if (ev.type === 'broadside_fire' || ev.type === 'cannon_fire') {
                gamepad.rumble(110, 0.4, 0.25);
              }
            }
            if (
              !freedCutsceneTriggered &&
              combatEvents.some((ev) => ev.type === 'boss_freed')
            ) {
              freedCutsceneTriggered = true;
              window.setTimeout(() => {
                callbacksRef.current.onRequestCutscene?.('hoarfather_freed');
              }, 900);
            }
            monsterVisuals.update(
              combat,
              combatEvents,
              boat.x,
              boat.y,
              boat.z,
              simTime,
              fixedDt,
              curAmp,
              curWaveSpd,
              aimHoveredMonster,
              latestWindDirX,
              latestWindDirZ,
            );
            if (
              combatEvents.some(
                (ev) =>
                  ev.type === 'monster_hit' ||
                  ev.type === 'monster_killed' ||
                  ev.type === 'fish_hit_boat' ||
                  ev.type === 'fish_dodged' ||
                  ev.type === 'reload_complete' ||
                  ev.type === 'perfect_reload' ||
                  ev.type === 'reload_jammed' ||
                  ev.type === 'ram_hit' ||
                  ev.type === 'repair_complete' ||
                  ev.type === 'resolve_bell_full' ||
                  ev.type === 'resolve_bell_small' ||
                  ev.type === 'resolve_bell_impact' ||
                  ev.type === 'boat_sunk',
              )
            ) {
              hudAccum = 0.2;
            }
          }
        });

        const activeSeaPreset = {
          ...seaPreset,
          amplitudeScale: curAmp,
          steepnessScale: curSteep,
          speedScale: curWaveSpd,
          foamBias: curFoamBias,
        };

        // Update articulated vessel transform (Dutch VOC Ship once loaded, else launch placeholder)
        boatRoot.position.set(boat.x, boat.y, boat.z);
        boatRoot.rotation.order = 'YXZ';
        boatRoot.rotation.y = boat.heading;
        boatRoot.rotation.x = boat.pitch;
        boatRoot.rotation.z = boat.roll;

        boatModel.steeringWheel.rotation.z = boat.rudderAngle * 3.1;
        boatModel.enginePivot.rotation.y = -boat.rudderAngle * 0.85;
        boatModel.propeller.rotation.z = boat.propAngle;

        if (vocShip && vocShip.flagNodes.length > 0) {
          for (let fi = 0; fi < vocShip.flagNodes.length; fi++) {
            const fn = vocShip.flagNodes[fi];
            fn.rotation.y = Math.sin(simTime * (2.8 + weatherEffects.windSpeedKnots * 0.08) + fi * 1.4) * 0.06;
          }
        }

        // Update aim raycast & 3D bow cannon turret
        updateAimTarget();
        if (aimHoveredMonster !== lastReportedLock) {
          lastReportedLock = aimHoveredMonster;
          callbacksRef.current.onAimLockChange?.(aimHoveredMonster);
        }
        const showCannon = combat.phase !== 'inactive';
        if (showCannon) {
          cannon.aimAtWorld(aimWorldTarget, boatRoot, dt);
        }
        const reloadProgress = getReloadProgress(combat.bow);
        const chargeRatio = combat.bowCharging ? combat.bowChargeTimer / COMBAT_CONFIG.bowChargedMaxTime : 0;
        cannon.update(combat.bow.remaining <= 0 ? 1 : 0, reloadProgress, combat.cannonRecoil, showCannon, simTime, chargeRatio);

        // Keep VFX particles & animations running smoothly even on frames with no combat events
        combat.events.length = 0;
        monsterVisuals.update(
          combat,
          combat.events,
          boat.x,
          boat.y,
          boat.z,
          simTime,
          dt,
          curAmp,
          curWaveSpd,
          aimHoveredMonster,
          latestWindDirX,
          latestWindDirZ,
        );

        // Update ocean shader uniforms centered on the boat in true world space
        ocean.material.uniforms.uTime.value = simTime;
        ocean.material.uniforms.uAmpScale.value = curAmp;
        ocean.material.uniforms.uSteepScale.value = curSteep;
        ocean.material.uniforms.uSpeedScale.value = curWaveSpd;
        ocean.material.uniforms.uFoamBias.value = curFoamBias;
        ocean.updateCenter(boat.x, boat.z, boat.heading, boat.speed);

        // Keep sky dome always centered around the boat for true infinity
        sky.group.position.set(boat.x, 0, boat.z);
        sky.material.uniforms.uTime.value = simTime;

        // Update bow spray & transom whitewater particles
        spray.update(boat, simTime, dt, activeSeaPreset, atmo.waterFoamColor, vocHullScale);

        // Update Shiverglass Reach & Seas 2-4 scenery
        shiverglass.update(
          simTime,
          dt,
          floes,
          eventDirector.activeEvent,
          combat,
          curAmp,
          curWaveSpd,
          timeOfDayRef.current === 'night' || timeOfDayRef.current === 'sunset',
        );
        seas2to4.update(simTime, dt, curAmp, curWaveSpd, boat.z);
        seas5to7.update(simTime, boat.z);

        // Update wind-driven 3D rain streaks & wave splashes
        rain.update(
          boat.x,
          boat.y,
          boat.z,
          simTime,
          dt,
          weatherEffects.rainIntensity,
          weatherEffects.windDirX,
          weatherEffects.windDirZ,
          weatherEffects.windSpeedKnots,
          curAmp,
          curWaveSpd,
          atmo.waterFoamColor,
        );

        // Update procedural sea, engine, rain, wind & layered combat tension audio
        const combatTension =
          combat.phase === 'active' || combat.phase === 'spawning'
            ? Math.min(
                1.0,
                0.55 +
                  (1 - combat.monsterHp / Math.max(1, combat.monsterMaxHp)) * 0.3 +
                  (combat.windupTimer > 0 ? 0.25 : 0),
              )
            : 0;
        audio.update(
          simTime,
          boat.speed,
          boat.throttleActual,
          curAmp,
          boat.waveImpact,
          false,
          weatherEffects.rainIntensity,
          weatherEffects.windSpeedKnots,
          combatTension,
        );
        syncCombatState();
      } else {
        audio.update(simTime, 0, 0, curAmp, 0, true, weather.rainIntensity, weather.windSpeedKnots, 0);
      }

      // Smoothly transition atmosphere (Time of Day + Dynamic Weather overcast/fog/lightning)
      const dampAtmo = 2.6;
      curElev = THREE.MathUtils.damp(curElev, atmo.sunElevationDeg, dampAtmo, dt);
      curAzim = THREE.MathUtils.damp(curAzim, atmo.sunAzimuthDeg, dampAtmo, dt);
      const lightningBoost = weather.lightningFlash * 0.42;
      curExposure = THREE.MathUtils.damp(curExposure, atmo.exposure + lightningBoost, dampAtmo, dt);
      const targetFogDensity =
        regionFogOverride !== null
          ? regionFogOverride
          : THREE.MathUtils.lerp(atmo.fogDensity, weather.fogDensityOverride, weather.fogBlend);
      curFogDensity = THREE.MathUtils.damp(curFogDensity, targetFogDensity, dampAtmo, dt);
      const effectiveStarOp = atmo.starOpacity * (1 - weather.cloudOpacity * 0.85);
      curStarOp = THREE.MathUtils.damp(curStarOp, effectiveStarOp, dampAtmo, dt);
      curBoatLight = THREE.MathUtils.damp(
        curBoatLight,
        atmo.boatLightIntensity + weather.boatLightBoost,
        dampAtmo,
        dt,
      );

      computeSunDirection(curElev, curAzim, _tmpSunDir);
      renderer.toneMappingExposure = curExposure;

      const stormMix = Math.min(1, weather.skyDarken * 1.25);
      const fogMix = Math.min(1, weather.fogBlend * 0.8 * (1 - weather.rainIntensity * 0.55));
      const fog = scene.fog as THREE.FogExp2;

      _tmpWeatherColor.set(atmo.fogColor).lerp(_fogMistColor, fogMix).lerp(_stormSkyColor, stormMix * 0.82);
      if (weather.lightningFlash > 0.05) {
        _tmpWeatherColor.lerp(_tmpColor.set('#c4d9f2'), weather.lightningFlash * 0.38);
      }
      fog.color.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));
      fog.density = curFogDensity;
      (scene.background as THREE.Color).copy(fog.color);

      const sunLightDim = 1 - stormMix * 0.72 - fogMix * 0.48;
      applyColorDamp(sunLight.color, atmo.sunLightColor, dampAtmo, dt);
      sunLight.intensity = THREE.MathUtils.damp(
        sunLight.intensity,
        atmo.sunLightIntensity * Math.max(0.2, sunLightDim) + weather.lightningFlash * 2.4,
        dampAtmo,
        dt,
      );
      sunLight.position.set(boat.x + _tmpSunDir.x * 60, _tmpSunDir.y * 60, boat.z + _tmpSunDir.z * 60);
      sunLight.target.position.set(boat.x, boat.y, boat.z);

      applyColorDamp(hemiLight.color, atmo.hemiSkyColor, dampAtmo, dt);
      applyColorDamp(hemiLight.groundColor, atmo.hemiGroundColor, dampAtmo, dt);
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        atmo.hemiIntensity * (1 - stormMix * 0.32) + weather.lightningFlash * 0.9,
        dampAtmo,
        dt,
      );

      applyColorDamp(rimLight.color, atmo.rimLightColor, dampAtmo, dt);
      rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, atmo.rimLightIntensity, dampAtmo, dt);
      rimLight.position.set(boat.x - _tmpSunDir.x * 30, 14, boat.z - _tmpSunDir.z * 30);

      // Update sky uniforms with overcast storm/fog blending
      sky.material.uniforms.uSunDir.value.copy(_tmpSunDir);
      sky.material.uniforms.uCloudOpacity.value = THREE.MathUtils.damp(
        sky.material.uniforms.uCloudOpacity.value,
        weather.cloudOpacity,
        dampAtmo,
        dt,
      );

      _tmpWeatherColor.set(atmo.skyTopColor).lerp(_fogMistColor, fogMix * 0.88).lerp(_stormSkyColor, stormMix * 0.94);
      if (weather.lightningFlash > 0.05) {
        _tmpWeatherColor.lerp(_tmpColor.set('#9ec0e8'), weather.lightningFlash * 0.48);
      }
      sky.material.uniforms.uTopColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));

      _tmpWeatherColor.set(atmo.skyMidColor).lerp(_fogMistColor, fogMix * 0.92).lerp(_stormSkyColor, stormMix * 0.88);
      sky.material.uniforms.uMidColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));

      sky.material.uniforms.uHorizonColor.value.copy(fog.color);
      const sunHide = Math.max(0.08, 1 - stormMix * 0.92 - fogMix * 0.72);
      _tmpWeatherColor.set(atmo.sunDiscColor).multiplyScalar(sunHide);
      sky.material.uniforms.uSunDiscColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));
      _tmpWeatherColor.set(atmo.sunGlowColor).multiplyScalar(sunHide);
      sky.material.uniforms.uSunGlowColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));
      sky.starsMaterial.opacity = curStarOp;
      sky.starsMaterial.visible = curStarOp > 0.01;

      // Update ocean shader colors & matching dense fog
      ocean.material.uniforms.uSunDir.value.copy(_tmpSunDir);
      ocean.material.uniforms.uSunDiscColor.value.copy(sky.material.uniforms.uSunDiscColor.value);
      ocean.material.uniforms.uSunGlowColor.value.copy(sky.material.uniforms.uSunGlowColor.value);
      ocean.material.uniforms.uSkyHorizonColor.value.copy(fog.color);
      ocean.material.uniforms.uSkyTopColor.value.copy(sky.material.uniforms.uTopColor.value);

      _tmpWeatherColor.set(atmo.waterDeepColor).lerp(_stormWaterColor, stormMix * 0.72);
      ocean.material.uniforms.uDeepColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));
      _tmpWeatherColor.set(atmo.waterShallowColor).lerp(_stormWaterColor, stormMix * 0.62);
      ocean.material.uniforms.uShallowColor.value.lerp(_tmpWeatherColor, 1 - Math.exp(-dampAtmo * dt));
      applyColorDamp(ocean.material.uniforms.uScatterColor.value, atmo.waterScatterColor, dampAtmo, dt);
      applyColorDamp(ocean.material.uniforms.uFoamColor.value, atmo.waterFoamColor, dampAtmo, dt);
      const isNightSky = timeOfDayRef.current === 'night';
      const foamBaseLight = isNightSky ? 0.36 : timeOfDayRef.current === 'sunset' ? 0.78 : 0.96;
      const foamStormDim = 1 - stormMix * 0.44 - fogMix * 0.14;
      const foamTargetLight = Math.min(1.05, Math.max(0.24, foamBaseLight * foamStormDim + weather.lightningFlash * 0.48));
      ocean.material.uniforms.uFoamLightScale.value = THREE.MathUtils.damp(
        ocean.material.uniforms.uFoamLightScale.value,
        foamTargetLight,
        dampAtmo,
        dt,
      );
      ocean.material.uniforms.uFogColor.value.copy(fog.color);
      ocean.material.uniforms.uFogDensity.value = curFogDensity;

      // Fade blocking sails & rigging to 15% opacity in Helm view for clear forward combat sightlines
      if (vocShip) {
        vocShip.setHelmSightlineFade(isPlayable && cameraModeRef.current === 'helm');
      }

      // Boat lights brighten automatically in sunset, night, fog, storms & Stern Lamp upgrades
      const lampBoost = 1.0 + lampLevelScalar * 0.42;
      boatModel.lanternLight.intensity = curBoatLight * 4.5 * lampBoost;
      boatModel.lanternBulb.emissiveIntensity = 0.6 + curBoatLight * 1.4 * lampBoost;
      boatModel.portLight.emissiveIntensity = 0.6 + curBoatLight * 1.25;
      boatModel.starboardLight.emissiveIntensity = 0.6 + curBoatLight * 1.25;
      if (vocShip) {
        vocShip.lanternLight.intensity = curBoatLight * 8.5 * lampBoost;
        vocShip.lanternLight.distance = 22 + lampLevelScalar * 10;
        const winEmissive = 0.35 + curBoatLight * 1.65;
        for (const wm of vocShip.windowMaterials) {
          wm.emissiveIntensity = winEmissive;
        }
      }

      // Gently re-center manual drag offset when user releases mouse during active cruising
      if (!isDragging && isPlayable && cameraModeRef.current !== 'helm') {
        orbitYaw = THREE.MathUtils.damp(orbitYaw, 0, 1.35, dt);
        orbitPitch = THREE.MathUtils.damp(orbitPitch, 0, 1.35, dt);
      }

      // Step cutscene engine (even after END_CUTSCENE so letterbox bars ease out smoothly)
      const cinePlayer = props.cutscenePlayerRef?.current;
      let cineCameraActive = false;
      if (cinePlayer) {
        if (curState === 'cutscene' && cinePlayer.active) {
          const escHeld = (router?.keys.has('Escape') ?? false) || (props.cutsceneSkipHoldRef?.current ?? false);
          updateSkipHold(cinePlayer, escHeld, rawDt);
        }
        stepCutscene(cinePlayer, rawDt);

        const cEvents = drainCineEvents(cinePlayer);
        for (const cev of cEvents) {
          if (cev.type === 'sound') {
            if (cev.data === 'opening_bell') audio.playOpeningBell(false);
            else if (cev.data === 'opening_bell_soft') audio.playOpeningBell(true);
            else if (cev.data === 'chain_snap') audio.playChainSnap();
            else if (cev.data === 'bell_drop_splash') audio.playSplash(0.85);
            else if (cev.data === 'horn') audio.playHorn();
            else if (cev.data === 'gull_cry') audio.playGullCry();
          } else if (cev.type === 'silence') {
            audio.setCutsceneSilence(Boolean(cev.data));
          } else if (cev.type === 'time' && typeof cev.data === 'string') {
            callbacksRef.current.onCutsceneGameEvents?.([{ type: 'set_time', data: { time: cev.data } }]);
          } else if (cev.type === 'weather' && typeof cev.data === 'string') {
            callbacksRef.current.onCutsceneGameEvents?.([{ type: 'set_weather', data: { weather: cev.data } }]);
          }
        }

        const gEvents = drainGameEvents(cinePlayer);
        if (gEvents.length > 0) {
          audio.setCutsceneSilence(false);
          callbacksRef.current.onCutsceneGameEvents?.(gEvents);
        }

        if (cinePlayer.active && cinePlayer.cutscene) {
          cineCameraActive = true;
          audio.setCutsceneSilence(cinePlayer.silenceActive);

          const shot = cinePlayer.cutscene.shots[cinePlayer.shotIndex];
          if (cinePlayer.shotIndex !== lastCineShotIndex) {
            lastCineShotIndex = cinePlayer.shotIndex;
            lastSpokenChars = 0;
          }
          if (shot?.line && !cinePlayer.paused) {
            const curChars = Math.min(
              shot.line.text.length,
              Math.floor(cinePlayer.shotTime * TYPEWRITER_CHARS_PER_SEC),
            );
            if (curChars > lastSpokenChars) {
              const ch = shot.line.text[curChars - 1];
              if (ch && ch !== ' ') {
                audio.playVoiceBlip(shot.line.who, shot.line.mood);
              }
              lastSpokenChars = curChars;
            }
          }
        } else {
          lastCineShotIndex = -1;
          audio.setCutsceneSilence(false);
        }

        const cineVisibleNow = cinePlayer.active || cinePlayer.barProgress > 0.005;
        if (cineVisibleNow || cineWasVisible) {
          cineWasVisible = cineVisibleNow;
          callbacksRef.current.onCutsceneSnapshot?.(buildCutsceneSnapshot(cinePlayer));
        }
      }

      // Compute camera choreography based on state, CameraMode & vessel scale
      const isVoc = vocShip !== null;
      const isPortrait = camera.aspect < 0.85;
      let targetFov = isPortrait ? 60 : 52;
      if (cineCameraActive && cinePlayer && cinePlayer.cutscene) {
        sampleCutsceneCamera(cinePlayer, _cineSample);
        const sinB = Math.sin(boat.heading);
        const cosB = Math.cos(boat.heading);

        // Compute world chase target for seamless zero-pop Shot 7 handover
        const speedNorm = Math.min(1.4, Math.abs(boat.speed) / 14);
        const chaseDist = (isVoc ? (isPortrait ? 26.0 : 21.8) : (isPortrait ? 14.2 : 11.4)) + speedNorm * 2.8;
        const chaseElev = (isVoc ? (isPortrait ? 8.6 : 7.0) : (isPortrait ? 4.8 : 3.9)) + speedNorm * 0.5;
        _cineHandoverPos.set(
          boat.x + sinB * chaseDist,
          Math.max(boat.y + 2.2, boat.y + chaseElev),
          boat.z + cosB * chaseDist,
        );
        _cineHandoverLook.set(
          boat.x - sinB * (isVoc ? 8.5 : 6.2),
          boat.y + (isVoc ? 3.4 : isPortrait ? 0.8 : 1.3),
          boat.z - cosB * (isVoc ? 8.5 : 6.2),
        );
        const chaseFov = (isPortrait ? 58 : 54) + speedNorm * 6.5;

        if (_cineSample.anchor === 'chase_handover') {
          const shot = cinePlayer.cutscene.shots[cinePlayer.shotIndex];
          const u = shot.duration > 0 ? Math.min(1, cinePlayer.shotTime / shot.duration) : 1;
          const easeT = applyEase(u, shot.camera.ease ?? 'inOut');
          const [fx, fy, fz] = shot.camera.from;
          const [lx, ly, lz] = shot.camera.lookFrom;
          _cineWorldPos.set(
            boat.x + fx * cosB + fz * sinB,
            boat.y + fy,
            boat.z - fx * sinB + fz * cosB,
          );
          _cineWorldLook.set(
            boat.x + lx * cosB + lz * sinB,
            boat.y + ly,
            boat.z - lx * sinB + lz * cosB,
          );
          _desiredCamPos.lerpVectors(_cineWorldPos, _cineHandoverPos, easeT);
          _desiredLookAt.lerpVectors(_cineWorldLook, _cineHandoverLook, easeT);
          const fovStart = shot.camera.fov?.[0] ?? 50;
          targetFov = fovStart + (chaseFov - fovStart) * easeT;
        } else {
          const [px, py, pz] = _cineSample.position;
          const [lx, ly, lz] = _cineSample.lookAt;
          if (_cineSample.anchor === 'world') {
            _desiredCamPos.set(px, py, pz);
            _desiredLookAt.set(lx, ly, lz);
          } else {
            _desiredCamPos.set(
              boat.x + px * cosB + pz * sinB,
              boat.y + py,
              boat.z - px * sinB + pz * cosB,
            );
            _desiredLookAt.set(
              boat.x + lx * cosB + lz * sinB,
              boat.y + ly,
              boat.z - lx * sinB + lz * cosB,
            );
          }
          targetFov = _cineSample.fov;
        }

        // Camera safety clamp: never underwater, never inside the ship bounding box!
        const waveAtCam = THREE.MathUtils.lerp(
          boat.y - 0.5,
          boat.y + curAmp * 1.4,
          0.5,
        );
        clampCameraSafe(
          _desiredCamPos.x,
          _desiredCamPos.y,
          _desiredCamPos.z,
          waveAtCam,
          boat.x,
          boat.y,
          boat.z,
          boat.heading,
          _safeCamOut,
        );
        _desiredCamPos.set(_safeCamOut[0], _safeCamOut[1], _safeCamOut[2]);

        // Snap directly so hard cuts (e.g. Shot 5 morning smash cut) are instant and Shot 7 handover matches Chase 1:1
        _currentCamPos.copy(_desiredCamPos);
        _currentLookAt.copy(_desiredLookAt);
        camInitialized = true;
      } else if (curState === 'title') {
        lastTitleOrbitAngle += dt * 0.085;
        const radius = isVoc ? (isPortrait ? 27.5 : 23.8) : (isPortrait ? 14.5 : 12.6);
        const titleElev = isVoc ? 7.6 : 4.3;
        _desiredCamPos.set(
          boat.x + Math.sin(lastTitleOrbitAngle) * radius,
          boat.y + titleElev + Math.sin(simTime * 0.35) * 0.3,
          boat.z + Math.cos(lastTitleOrbitAngle) * radius,
        );
        // Frame vessel lower so upper sky provides clean negative space for title
        _desiredLookAt.set(boat.x, boat.y + (isVoc ? 3.8 : 1.85), boat.z - 0.6);
        targetFov = isPortrait ? 56 : 50;
      } else {
        const mode = cameraModeRef.current;
        const sinH = Math.sin(boat.heading + orbitYaw);
        const cosH = Math.cos(boat.heading + orbitYaw);
        const speedNorm = Math.min(1.4, Math.abs(boat.speed) / 14);

        if (mode === 'chase') {
          const dist = (isVoc ? (isPortrait ? 26.0 : 21.8) : (isPortrait ? 14.2 : 11.4)) + speedNorm * 2.8;
          const elev = (isVoc ? (isPortrait ? 8.6 : 7.0) : (isPortrait ? 4.8 : 3.9)) + orbitPitch * 8.0 + speedNorm * 0.5;
          _desiredCamPos.set(boat.x + sinH * dist, Math.max(boat.y + 2.2, boat.y + elev), boat.z + cosH * dist);
          _desiredLookAt.set(
            boat.x - Math.sin(boat.heading) * (isVoc ? 8.5 : 6.2),
            boat.y + (isVoc ? 3.4 : isPortrait ? 0.8 : 1.3),
            boat.z - Math.cos(boat.heading) * (isVoc ? 8.5 : 6.2),
          );
          targetFov = (isPortrait ? 58 : 54) + speedNorm * 6.5 + (liveInput.boost && boat.speed > 4 ? 4.0 : 0);
        } else if (mode === 'helm') {
          if (isVoc) {
            // Stand on the upper VOC quarterdeck looking forward over guns, waist deck & sails
            _localCamOffset.copy(VOC_SHIP_CONFIG.helmCamPos).applyEuler(boatRoot.rotation);
            _desiredCamPos.set(
              boat.x + _localCamOffset.x,
              boat.y + _localCamOffset.y,
              boat.z + _localCamOffset.z,
            );
            _localLookOffset
              .set(
                VOC_SHIP_CONFIG.helmLookPos.x + Math.sin(-orbitYaw) * 18,
                VOC_SHIP_CONFIG.helmLookPos.y - orbitPitch * 6.0,
                VOC_SHIP_CONFIG.helmLookPos.z,
              )
              .applyEuler(boatRoot.rotation);
          } else {
            _localCamOffset.set(0.32, 1.88, 0.56).applyEuler(boatRoot.rotation);
            _desiredCamPos.set(
              boat.x + _localCamOffset.x,
              boat.y + _localCamOffset.y,
              boat.z + _localCamOffset.z,
            );
            _localLookOffset
              .set(0.18 + Math.sin(-orbitYaw) * 14, 1.55 - orbitPitch * 5.0, -14.0)
              .applyEuler(boatRoot.rotation);
          }
          _desiredLookAt.set(
            boat.x + _localLookOffset.x,
            boat.y + _localLookOffset.y,
            boat.z + _localLookOffset.z,
          );
          targetFov = 62 + speedNorm * 6.0;
        } else if (mode === 'wake') {
          // Low dramatic cinematic skim angle beside the stern watching sails & spray fly
          const sideAngle = boat.heading + 0.62 + orbitYaw;
          const wakeDist = isVoc ? 18.2 : 8.2;
          const wakeElev = isVoc ? 3.5 : 1.9;
          _desiredCamPos.set(
            boat.x + Math.sin(sideAngle) * wakeDist,
            Math.max(boat.y + 1.5, boat.y + wakeElev + orbitPitch * 5.0),
            boat.z + Math.cos(sideAngle) * wakeDist,
          );
          _desiredLookAt.set(
            boat.x - Math.sin(boat.heading) * 1.4,
            boat.y + (isVoc ? 3.4 : 1.0),
            boat.z - Math.cos(boat.heading) * 1.4,
          );
          targetFov = 52 + speedNorm * 6.0;
        } else {
          // High aerial view showing the vast endless sea & expanding V-wake
          const dist = isVoc ? 38.0 : 24.5;
          _desiredCamPos.set(
            boat.x + sinH * dist,
            boat.y + (isVoc ? 26.0 : 17.5) + orbitPitch * 14.0,
            boat.z + cosH * dist,
          );
          _desiredLookAt.set(boat.x, boat.y + (isVoc ? 2.4 : 0.6), boat.z);
          targetFov = 52;
        }
      }

      if (!camInitialized) {
        _currentCamPos.copy(_desiredCamPos);
        _currentLookAt.copy(_desiredLookAt);
        camInitialized = true;
      } else {
        const camLambda = isPlayable && cameraModeRef.current === 'helm' ? 18 : 6.2;
        const t = 1 - Math.exp(-camLambda * dt);
        _currentCamPos.lerp(_desiredCamPos, t);
        _currentLookAt.lerp(_desiredLookAt, t);
      }

      camera.position.copy(_currentCamPos);
      // Dramatic low-wide camera flare during full Resolve Frost Bell attack!
      if (combat.bellOverlayTimer > 0.15) {
        const bellEnv = Math.sin(Math.min(1, combat.bellOverlayTimer / COMBAT_CONFIG.resolveFullOverlaySec) * Math.PI);
        camera.position.y = Math.max(boat.y + 2.2, camera.position.y - bellEnv * 1.45);
        targetFov += bellEnv * 8.5;
      }
      if (cineCameraActive && _cineSample.shake > 0.01 && shakeScaleRef.current > 0.01) {
        const cmag = _cineSample.shake * 0.4 * shakeScaleRef.current;
        camera.position.x += Math.sin(simTime * 53) * cmag;
        camera.position.y += Math.cos(simTime * 67) * cmag;
      } else if (combat.screenShake > 0.01 && shakeScaleRef.current > 0.01) {
        const mag = combat.screenShake * 0.58 * shakeScaleRef.current;
        camera.position.x += Math.sin(simTime * 61) * mag;
        camera.position.y += Math.cos(simTime * 71) * mag;
      }
      camera.lookAt(_currentLookAt);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      if (
        callbacksRef.current.onPerfUpdate &&
        perfMonitor.recordFrame(rawDt * 1000, renderer.info.render.calls, renderer.info.render.triangles, gpuLabel)
      ) {
        callbacksRef.current.onPerfUpdate({ ...perfMonitor.snapshot });
      }

      // Throttled HUD updates (<= 10Hz) so React stays completely off the hot loop
      hudAccum += dt;
      if (hudAccum >= 0.1 && (isPlayable || curState === 'gameover')) {
        hudAccum = 0;
        const snap = computeHudSnapshot(
          boat,
          liveInput.boost,
          weather.windSpeedKnots,
          windAngleToDegrees(weather.windAngleRad),
          WEATHER_PRESETS[weather.activePreset].label,
          weather.visibilityMeters,
        );
        snap.combat = buildCombatHudSnapshot(combat, boat);
        snap.world = buildWorldHud();
        callbacksRef.current.onHudUpdate(snap);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      tick();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      clearTimeout(readyTimeout);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('blur', onBlurDrag);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      props.handleRef.current = null;
      audio.dispose();
      seas5to7.dispose();
      seas2to4.dispose();
      shiverglass.dispose();
      rain.dispose();
      spray.dispose();
      monsterVisuals.dispose();
      cannon.dispose();
      vocShip?.dispose();
      boatModel.dispose();
      ocean.dispose();
      sky.dispose();
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useFallback2D]);

  if (useFallback2D) {
    return (
      <Suspense fallback={null}>
        <OceanCanvas2D {...props} />
      </Suspense>
    );
  }

  return <div ref={mountRef} className="fixed inset-0 w-full h-full overflow-hidden" />;
}
