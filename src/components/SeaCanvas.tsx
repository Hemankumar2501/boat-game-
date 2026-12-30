import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OceanCanvas2D } from './OceanCanvas2D';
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
import {
  buildCombatHudSnapshot,
  createInitialCombatState,
  firePlayerShot,
  getMonsterHitCenter,
  MONSTER_CONSTANTS,
  repairBoat as repairCombatBoat,
  resetCombatState,
  stepMonsterCombat,
  toggleMonsterSpawner,
  type CombatEvent,
} from '../game/monsterCombat';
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
  type GamePhase,
  type HudSnapshot,
  type SeaState,
  type TimeOfDay,
  type WeatherMode,
} from '../game/types';

export interface SeaCanvasHandle {
  triggerHorn: () => void;
  resetBoat: () => void;
  toggleMonster: () => void;
  fireShot: () => void;
  repairBoat: () => void;
  setTouchInput: (throttle: number, steer: number, boost: boolean) => void;
}

interface SeaCanvasProps {
  phase: GamePhase;
  seaState: SeaState;
  timeOfDay: TimeOfDay;
  weatherMode: WeatherMode;
  cameraMode: CameraMode;
  muted: boolean;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onAimLockChange?: (locked: boolean) => void;
  onSceneReady?: () => void;
  onStartRequest: () => void;
  onTogglePause: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onToggleMute: () => void;
  onToggleDock: () => void;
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
  const [shipLoadPct, setShipLoadPct] = useState<number | null>(0);
  const [shipLoadError, setShipLoadError] = useState<string | null>(null);

  // Store changing props in refs so WebGLRenderer mounts once and never tears down
  const phaseRef = useRef(props.phase);
  const seaStateRef = useRef(props.seaState);
  const timeOfDayRef = useRef(props.timeOfDay);
  const weatherModeRef = useRef(props.weatherMode);
  const cameraModeRef = useRef(props.cameraMode);
  const mutedRef = useRef(props.muted);

  const callbacksRef = useRef({
    onHudUpdate: props.onHudUpdate,
    onAimLockChange: props.onAimLockChange,
    onSceneReady: props.onSceneReady,
    onStartRequest: props.onStartRequest,
    onTogglePause: props.onTogglePause,
    onCycleCamera: props.onCycleCamera,
    onCycleTime: props.onCycleTime,
    onCycleWeather: props.onCycleWeather,
    onToggleMute: props.onToggleMute,
    onToggleDock: props.onToggleDock,
  });

  useEffect(() => {
    phaseRef.current = props.phase;
    if (props.phase !== 'playing') {
      keysRef.current.clear();
      touchInputRef.current.throttle = 0;
      touchInputRef.current.steer = 0;
      touchInputRef.current.boost = false;
    }
  }, [props.phase]);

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
    callbacksRef.current = {
      onHudUpdate: props.onHudUpdate,
      onAimLockChange: props.onAimLockChange,
      onSceneReady: props.onSceneReady,
      onStartRequest: props.onStartRequest,
      onTogglePause: props.onTogglePause,
      onCycleCamera: props.onCycleCamera,
      onCycleTime: props.onCycleTime,
      onCycleWeather: props.onCycleWeather,
      onToggleMute: props.onToggleMute,
      onToggleDock: props.onToggleDock,
    };
  });

  const keysRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<BoatInput>({ throttle: 0, steer: 0, boost: false });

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

    setShipLoadPct(0);
    setShipLoadError(null);
    loadVocShipModel(maxAniso, isSoftwareGl, (pct) => {
      if (!disposed) setShipLoadPct(pct);
    })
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
        setShipLoadPct(null);
        shipLoadDone = true;
        notifyReadyIfDone();
      })
      .catch((err) => {
        console.error('[VOC Ship] Failed to load model:', err);
        if (!disposed) {
          setShipLoadPct(null);
          setShipLoadError('Could not load Dutch VOC ship GLB; using default launch.');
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
    const _monsterSphere = new THREE.Sphere(_monsterSphereCenter, MONSTER_CONSTANTS.monsterHitRadius + 1.5);
    const _muzzleWorldPos = new THREE.Vector3();
    const _rayHit = new THREE.Vector3();
    let aimHoveredMonster = false;
    let lastReportedLock = false;
    let hasMovedPointer = false;
    let simTime = 0;
    let orbitYaw = 0.0;
    let orbitPitch = 0.0;
    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let hudAccum = 0;
    let lastTitleOrbitAngle = 0.52;
    let camInitialized = false;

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

    const liveInput: BoatInput = { throttle: 0, steer: 0, boost: false };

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
      callbacksRef.current.onHudUpdate(snap);
    };

    const playCombatEventsAudio = (events: CombatEvent[]) => {
      for (const ev of events) {
        if (ev.type === 'monster_spawn') audio.playMonsterSpawn();
        else if (ev.type === 'monster_despawn') audio.playMonsterDespawn();
        else if (ev.type === 'monster_windup') audio.playMonsterWindup();
        else if (ev.type === 'monster_throw') audio.playFishThrow();
        else if (ev.type === 'fish_near') audio.playFishNear();
        else if (ev.type === 'fish_splash') audio.playMeteorSplash();
        else if (ev.type === 'fish_dodged') audio.playDodgeChime();
        else if (ev.type === 'fish_hit_boat') audio.playBoatHit();
        else if (ev.type === 'cannon_fire') audio.playCannonFire();
        else if (ev.type === 'reload_complete') audio.playReloadReady();
        else if (ev.type === 'monster_hit') audio.playMonsterHit();
        else if (ev.type === 'shot_miss_splash') audio.playMeteorSplash();
        else if (ev.type === 'monster_killed') audio.playMonsterDeath();
        else if (ev.type === 'boat_sunk') audio.playBoatSunk();
      }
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
      _monsterSphere.radius = MONSTER_CONSTANTS.monsterHitRadius + 1.5;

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

    const triggerHorn = () => {
      audio.playHorn();
      spray.burstHornWake(boat, simTime, vocHullScale);
    };

    const resetBoat = () => {
      const fresh = createInitialBoatState();
      Object.assign(boat, fresh);
      resetCombatState(combat, true);
      spray.reset();
      orbitYaw = 0;
      orbitPitch = 0;
      pushHudNow();
    };

    const toggleMonster = () => {
      audio.unlock();
      ensureIceCreatureLoaded();
      if (phaseRef.current === 'title') {
        callbacksRef.current.onStartRequest();
      }
      toggleMonsterSpawner(combat, boat, simTime, curAmp, curWaveSpd);
      playCombatEventsAudio(combat.events);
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
      );
      combat.events.length = 0;
      pushHudNow();
    };

    const fireShot = () => {
      if (phaseRef.current !== 'playing') return;
      audio.unlock();
      updateAimTarget();
      cannon.getMuzzleWorldPos(_muzzleWorldPos);
      const fired = firePlayerShot(
        combat,
        _muzzleWorldPos.x,
        _muzzleWorldPos.y,
        _muzzleWorldPos.z,
        aimWorldTarget.x,
        aimWorldTarget.y,
        aimWorldTarget.z,
      );
      if (fired) {
        playCombatEventsAudio(combat.events);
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
        );
        combat.events.length = 0;
        pushHudNow();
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
      fireShot,
      repairBoat,
      setTouchInput: (throttle: number, steer: number, boost: boolean) => {
        touchInputRef.current.throttle = throttle;
        touchInputRef.current.steer = steer;
        touchInputRef.current.boost = boost;
        audio.unlock();
      },
    };

    // Keyboard input handlers on window
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const phase = phaseRef.current;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (phase === 'title') {
        if (code === 'Enter' || code === 'Space') {
          audio.unlock();
          callbacksRef.current.onStartRequest();
        }
        return;
      }

      if (!e.repeat) {
        if (code === 'Escape' || code === 'KeyP') {
          callbacksRef.current.onTogglePause();
          return;
        }
        if (code === 'KeyM') {
          callbacksRef.current.onToggleMute();
          return;
        }
        if (code === 'KeyH') {
          callbacksRef.current.onToggleDock();
          return;
        }
        if (code === 'KeyC' && phase === 'playing') {
          callbacksRef.current.onCycleCamera();
          orbitYaw = 0;
          orbitPitch = 0;
          return;
        }
        if (code === 'KeyV' && phase === 'playing') {
          callbacksRef.current.onCycleTime();
          return;
        }
        if (code === 'KeyG' && phase === 'playing') {
          callbacksRef.current.onCycleWeather();
          return;
        }
        if (code === 'Space' && phase === 'playing') {
          triggerHorn();
          return;
        }
        if (code === 'KeyR' && phase === 'playing') {
          resetBoat();
          return;
        }
        if (code === 'KeyF' && phase === 'playing') {
          fireShot();
          return;
        }
      }

      keysRef.current.add(code);
      if (phase === 'playing') audio.unlock();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearInputs = () => {
      keysRef.current.clear();
      touchInputRef.current.throttle = 0;
      touchInputRef.current.steer = 0;
      touchInputRef.current.boost = false;
      isDragging = false;
    };

    // Gentle canvas drag camera look-around + combat aim & shoot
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
        phaseRef.current === 'playing' &&
        (combat.phase === 'active' || combat.phase === 'spawning');

      if (monsterFight && e.button === 0 && e.pointerType === 'mouse') {
        fireShot();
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

    const onPointerUp = () => {
      isDragging = false;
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

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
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

      const phase = phaseRef.current;
      const isPaused = phase === 'paused';
      const atmo = ATMOSPHERE_PRESETS[timeOfDayRef.current];
      const seaPreset = SEA_PRESETS[seaStateRef.current];

      if (weather.mode !== weatherModeRef.current) {
        setWeatherMode(weather, weatherModeRef.current);
      }
      const weatherEffects = stepWeatherState(weather, isPaused ? 0 : dt);
      if (weather.thunderPending > 0 && !isPaused) {
        audio.playThunder(weather.thunderPending);
      }

      audio.setMuted(mutedRef.current);

      // Combine manual Sea State preset with dynamic Weather multipliers
      const dampSea = 2.0;
      curAmp = THREE.MathUtils.damp(curAmp, seaPreset.amplitudeScale * weather.waveAmpBonus, dampSea, dt);
      curSteep = THREE.MathUtils.damp(curSteep, seaPreset.steepnessScale * weather.waveSteepBonus, dampSea, dt);
      curWaveSpd = THREE.MathUtils.damp(curWaveSpd, seaPreset.speedScale * weather.waveSpeedBonus, dampSea, dt);
      curFoamBias = THREE.MathUtils.damp(
        curFoamBias,
        Math.max(0.22, seaPreset.foamBias + weather.foamBiasOffset),
        dampSea,
        dt,
      );

      const activeSeaPreset = {
        ...seaPreset,
        amplitudeScale: curAmp,
        steepnessScale: curSteep,
        speedScale: curWaveSpd,
        foamBias: curFoamBias,
      };

      if (!isPaused) {
        simTime += dt;

        // Read unified keyboard + touch input
        if (phase === 'playing') {
          const keys = keysRef.current;
          const kbThrottle =
            (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
          const kbSteer =
            (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
            (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
          const kbBoost = keys.has('ShiftLeft') || keys.has('ShiftRight');

          liveInput.throttle = Math.max(-1, Math.min(1, kbThrottle + touchInputRef.current.throttle));
          liveInput.steer = Math.max(-1, Math.min(1, kbSteer + touchInputRef.current.steer));
          liveInput.boost = kbBoost || touchInputRef.current.boost;
        } else {
          // Gentle serene idling bob on title screen
          liveInput.throttle = 0.0;
          liveInput.steer = 0.0;
          liveInput.boost = false;
        }

        stepBoatPhysics(boat, liveInput, simTime, dt, activeSeaPreset, weatherEffects);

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

        // Feed exact live 3D Ice Creature mouth coordinates so meteors blast directly from its jaws!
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

        // Step sea monster combat AI, mouth-blown ice meteors, cannon shots, 30s reload & dodge regen
        const combatEvents = stepMonsterCombat(combat, boat, simTime, dt, curAmp, curWaveSpd);
        if (combatEvents.length > 0) {
          playCombatEventsAudio(combatEvents);
          // Flush immediately on major hits/kills/dodges so UI pips feel instant
          if (
            combatEvents.some(
              (ev) =>
                ev.type === 'monster_hit' ||
                ev.type === 'monster_killed' ||
                ev.type === 'fish_hit_boat' ||
                ev.type === 'fish_dodged' ||
                ev.type === 'reload_complete' ||
                ev.type === 'boat_sunk',
            )
          ) {
            hudAccum = 0.2;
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
        const reloadProgress =
          combat.ammo > 0 ? 1 : 1 - combat.reloadTimer / MONSTER_CONSTANTS.reloadDuration;
        cannon.update(combat.ammo, reloadProgress, combat.cannonRecoil, showCannon, simTime);

        monsterVisuals.update(
          combat,
          combatEvents,
          boat.x,
          boat.y,
          boat.z,
          simTime,
          dt,
          curAmp,
          curWaveSpd,
          aimHoveredMonster,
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

        // Update procedural sea, engine, rain & wind audio
        audio.update(
          simTime,
          boat.speed,
          boat.throttleActual,
          curAmp,
          boat.waveImpact,
          false,
          weatherEffects.rainIntensity,
          weatherEffects.windSpeedKnots,
        );
      } else {
        audio.update(simTime, 0, 0, curAmp, 0, true, weatherEffects.rainIntensity, weatherEffects.windSpeedKnots);
      }

      // Smoothly transition atmosphere (Time of Day + Dynamic Weather overcast/fog/lightning)
      const dampAtmo = 2.6;
      curElev = THREE.MathUtils.damp(curElev, atmo.sunElevationDeg, dampAtmo, dt);
      curAzim = THREE.MathUtils.damp(curAzim, atmo.sunAzimuthDeg, dampAtmo, dt);
      const lightningBoost = weather.lightningFlash * 0.42;
      curExposure = THREE.MathUtils.damp(curExposure, atmo.exposure + lightningBoost, dampAtmo, dt);
      const targetFogDensity = THREE.MathUtils.lerp(
        atmo.fogDensity,
        weather.fogDensityOverride,
        weather.fogBlend,
      );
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
      ocean.material.uniforms.uFogColor.value.copy(fog.color);
      ocean.material.uniforms.uFogDensity.value = curFogDensity;

      // Boat lights brighten automatically in sunset, night, dense fog & rainstorms
      boatModel.lanternLight.intensity = curBoatLight * 4.5;
      boatModel.lanternBulb.emissiveIntensity = 0.6 + curBoatLight * 1.4;
      boatModel.portLight.emissiveIntensity = 0.6 + curBoatLight * 1.25;
      boatModel.starboardLight.emissiveIntensity = 0.6 + curBoatLight * 1.25;
      if (vocShip) {
        vocShip.lanternLight.intensity = curBoatLight * 8.5;
        const winEmissive = 0.35 + curBoatLight * 1.65;
        for (const wm of vocShip.windowMaterials) {
          wm.emissiveIntensity = winEmissive;
        }
      }

      // Gently re-center manual drag offset when user releases mouse during active cruising
      if (!isDragging && phase === 'playing' && cameraModeRef.current !== 'helm') {
        orbitYaw = THREE.MathUtils.damp(orbitYaw, 0, 1.35, dt);
        orbitPitch = THREE.MathUtils.damp(orbitPitch, 0, 1.35, dt);
      }

      // Compute camera choreography based on phase, CameraMode & vessel scale
      const isVoc = vocShip !== null;
      const isPortrait = camera.aspect < 0.85;
      let targetFov = isPortrait ? 60 : 52;
      if (phase === 'title') {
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
              .set(Math.sin(-orbitYaw) * 16, 2.7 - orbitPitch * 6.0, -14.0)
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
        const camLambda = phase === 'playing' && cameraModeRef.current === 'helm' ? 18 : 6.2;
        const t = 1 - Math.exp(-camLambda * dt);
        _currentCamPos.lerp(_desiredCamPos, t);
        _currentLookAt.lerp(_desiredLookAt, t);
      }

      camera.position.copy(_currentCamPos);
      if (combat.screenShake > 0.01) {
        const mag = combat.screenShake * 0.58;
        camera.position.x += Math.sin(simTime * 61) * mag;
        camera.position.y += Math.cos(simTime * 71) * mag;
      }
      camera.lookAt(_currentLookAt);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, dt);
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      // Throttled HUD updates (<= 10Hz) so React stays completely off the hot loop
      hudAccum += dt;
      if (hudAccum >= 0.1 && phase === 'playing') {
        hudAccum = 0;
        const snap = computeHudSnapshot(
          boat,
          liveInput.boost,
          weatherEffects.windSpeedKnots,
          windAngleToDegrees(weatherEffects.windAngleRad),
          WEATHER_PRESETS[weather.activePreset].label,
          weather.visibilityMeters,
        );
        snap.combat = buildCombatHudSnapshot(combat, boat);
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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      props.handleRef.current = null;
      audio.dispose();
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
    return <OceanCanvas2D {...props} />;
  }

  return (
    <>
      <div ref={mountRef} className="fixed inset-0 w-full h-full overflow-hidden" />
      {shipLoadPct !== null && (
        <div
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[rgba(7,22,38,0.84)] border border-[#f4d498]/35 text-[11px] font-medium text-[#f4d498] tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
          aria-live="polite"
        >
          <span>Loading Dutch VOC Ship…</span>
          <span className="font-mono tabular-nums text-white">{shipLoadPct}%</span>
        </div>
      )}
      {shipLoadError && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1 rounded-md bg-amber-950/90 border border-amber-400/40 text-[11px] text-amber-100">
          {shipLoadError}
        </div>
      )}
    </>
  );
}
