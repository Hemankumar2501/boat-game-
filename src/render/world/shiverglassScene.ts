import * as THREE from 'three';
import type { CombatState } from '../../game/combat/combatEngine';
import type { ActiveWorldEvent } from '../../game/events/eventDirector';
import { sampleWaveHeight } from '../../game/waves';
import { SHIVERGLASS_ISLANDS, type IceFloe } from '../../game/world/shiverglassReach';

export interface ShiverglassScene {
  group: THREE.Group;
  update: (
    time: number,
    dt: number,
    floes: IceFloe[],
    activeEvent: ActiveWorldEvent | null,
    combat: CombatState,
    ampScale: number,
    speedScale: number,
    isNightOrDusk: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * Low-draw-call 3D world scenery for Shiverglass Reach:
 * - Beaconhold lighthouse (rotating warm lantern beam)
 * - Keelhaven upturned-hull town & ice arch
 * - Glass Sanctum frost arches & bell shrine
 * - Instanced drifting ice floes floating cleanly on sampleWaveHeight()
 * - Subtle northern aurora ribbon
 * - Active encounter props & Hoarfather Phase 2 dive crack / Phase 3 closing frost ring + 3 harpoons
 */
export function createShiverglassScene(floes: IceFloe[]): ShiverglassScene {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const iceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbce6fc,
      roughness: 0.25,
      metalness: 0.04,
      clearcoat: 0.7,
    }),
  );
  const darkRockMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }));
  const hullWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82 }));
  const creamStoneMat = track(new THREE.MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.72 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a44d, metalness: 0.82, roughness: 0.28 }));
  const glowLanternMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfde68a }),
  );

  let lighthouseBeamPivot: THREE.Group | null = null;
  const dockRings: THREE.Mesh[] = [];

  for (const isl of SHIVERGLASS_ISLANDS) {
    const root = new THREE.Group();
    root.position.set(isl.x, 0, isl.z);
    group.add(root);

    // Base icy island rock mound
    const baseGeo = track(new THREE.CylinderGeometry(isl.kind === 'frost_shrine' ? 20 : 24, 34, 8, 9));
    const baseMesh = new THREE.Mesh(baseGeo, darkRockMat);
    baseMesh.position.y = 1.2;
    root.add(baseMesh);

    const snowCapGeo = track(new THREE.CylinderGeometry(isl.kind === 'frost_shrine' ? 18 : 22, 24, 2.2, 9));
    const snowCap = new THREE.Mesh(snowCapGeo, iceMat);
    snowCap.position.y = 5.4;
    root.add(snowCap);

    if (isl.kind === 'lighthouse') {
      // Beaconhold: tall striped lighthouse tower + rotating golden beam
      const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 5.2, 26, 12)), creamStoneMat);
      tower.position.set(0, 18.5, 0);
      root.add(tower);

      const stripe = new THREE.Mesh(track(new THREE.CylinderGeometry(4.0, 4.5, 5.5, 12)), track(new THREE.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.65 })));
      stripe.position.set(0, 18.5, 0);
      root.add(stripe);

      const lampHouse = new THREE.Mesh(track(new THREE.CylinderGeometry(2.9, 2.9, 4.2, 12)), glowLanternMat);
      lampHouse.position.set(0, 32.8, 0);
      root.add(lampHouse);

      const cap = new THREE.Mesh(track(new THREE.ConeGeometry(3.8, 5.0, 12)), brassMat);
      cap.position.set(0, 37.2, 0);
      root.add(cap);

      lighthouseBeamPivot = new THREE.Group();
      lighthouseBeamPivot.position.set(0, 32.8, 0);
      const beamGeo = track(new THREE.ConeGeometry(9.5, 76, 14, 1, true));
      beamGeo.rotateX(Math.PI / 2);
      beamGeo.translate(0, 0, 38);
      const beamMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0.08,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      lighthouseBeamPivot.add(new THREE.Mesh(beamGeo, beamMat));
      lighthouseBeamPivot.userData.beamMat = beamMat;
      root.add(lighthouseBeamPivot);
    } else if (isl.kind === 'hull_town') {
      // Keelhaven: upturned wooden hulls as houses + blue ice arch framing harbor
      const archGeo = track(new THREE.TorusGeometry(28, 3.8, 8, 24, Math.PI));
      const arch = new THREE.Mesh(archGeo, iceMat);
      arch.position.set(0, 0, -6);
      root.add(arch);

      const positions: Array<[number, number, number]> = [
        [-9, 7.6, -4],
        [4, 7.6, -6],
        [10, 7.6, 4],
        [-5, 7.6, 7],
      ];
      const roofGeo = track(new THREE.SphereGeometry(4.2, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2));
      for (const [px, py, pz] of positions) {
        const house = new THREE.Mesh(roofGeo, hullWoodMat);
        house.scale.set(1.4, 0.9, 0.9);
        house.position.set(px, py - 1.5, pz);
        house.rotation.y = px * 0.15;
        root.add(house);

        const lantern = new THREE.Mesh(track(new THREE.SphereGeometry(0.6, 8, 6)), glowLanternMat);
        lantern.position.set(px + 2.5, py + 1.2, pz + 2.5);
        root.add(lantern);
      }
    } else {
      // Glass Sanctum: twin tall crystalline ice arches + suspended Frost Bell shrine
      const archGeo = track(new THREE.TorusGeometry(30, 3.4, 8, 26, Math.PI));
      const arch1 = new THREE.Mesh(archGeo, iceMat);
      arch1.position.set(0, 0, 0);
      root.add(arch1);

      const arch2 = new THREE.Mesh(archGeo, iceMat);
      arch2.position.set(0, 0, 0);
      arch2.rotation.y = Math.PI / 2;
      root.add(arch2);

      const bellMesh = new THREE.Mesh(track(new THREE.ConeGeometry(4.2, 7.8, 12)), brassMat);
      bellMesh.position.set(0, 18.0, 0);
      root.add(bellMesh);
    }

    // Subtle glowing dock / approach ring on water
    const ringGeo = track(new THREE.RingGeometry(isl.dockRadius - 2.2, isl.dockRadius, 48));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: isl.hasPort ? 0xf4d498 : 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.6;
    root.add(ring);
    dockRings.push(ring);
  }

  // Instanced drifting ice floes (single draw call!)
  const floeGeo = track(new THREE.CylinderGeometry(1.0, 1.18, 1.0, 7));
  const floeMesh = new THREE.InstancedMesh(floeGeo, iceMat, Math.max(1, floes.length));
  floeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(floeMesh);
  const _dummy = new THREE.Object3D();

  // Subtle Northern Aurora curtain ribbon far north
  const auroraGeo = track(new THREE.PlaneGeometry(580, 72, 24, 2));
  const auroraMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.16 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(uv.x * 9.0 + uTime * 0.45) * 24.0;
          p.y += cos(uv.x * 6.0 - uTime * 0.35) * 6.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uOpacity;
        void main() {
          float horiz = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          float band = 0.5 + 0.5 * sin(vUv.x * 20.0 + uTime * 0.65);
          vec3 col = mix(vec3(0.18, 0.85, 0.72), vec3(0.32, 0.64, 0.98), band);
          gl_FragColor = vec4(col, horiz * vert * (0.45 + 0.55 * band) * uOpacity);
        }
      `,
    }),
  );
  const aurora = new THREE.Mesh(auroraGeo, auroraMat);
  aurora.position.set(0, 95, -900);
  group.add(aurora);

  // Active world encounter beacon prop
  const eventGroup = new THREE.Group();
  eventGroup.visible = false;
  const eventPillarMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const eventPillar = new THREE.Mesh(track(new THREE.CylinderGeometry(1.1, 2.2, 42, 12, 1, true)), eventPillarMat);
  eventPillar.position.y = 21;
  eventGroup.add(eventPillar);
  const eventRingGeo = track(new THREE.RingGeometry(8.5, 10.2, 32));
  eventRingGeo.rotateX(-Math.PI / 2);
  const eventRingMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  );
  const eventRing = new THREE.Mesh(eventRingGeo, eventRingMat);
  eventRing.position.y = 0.5;
  eventGroup.add(eventRing);
  group.add(eventGroup);

  // Hoarfather Phase 2 ice dive cracking telegraph line + target ring
  const diveLineGeo = track(new THREE.PlaneGeometry(2.6, 1.0));
  diveLineGeo.rotateX(-Math.PI / 2);
  const diveLineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const diveLine = new THREE.Mesh(diveLineGeo, diveLineMat);
  diveLine.visible = false;
  group.add(diveLine);

  // Hoarfather Phase 3 closing frost ring arena border
  const frostRingGeo = track(new THREE.RingGeometry(0.95, 1.0, 64));
  frostRingGeo.rotateX(-Math.PI / 2);
  const frostRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const frostRing = new THREE.Mesh(frostRingGeo, frostRingMat);
  frostRing.visible = false;
  group.add(frostRing);

  // Hoarfather Phase 3: 3 glowing ancient harpoon markers floating over his back!
  const harpoonMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const harpoonGeo = track(new THREE.CylinderGeometry(0.18, 0.36, 4.4, 6));
  const harpoons: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(harpoonGeo, harpoonMat);
    h.visible = false;
    group.add(h);
    harpoons.push(h);
  }

  return {
    group,
    update(time, dt, floeList, activeEvent, combat, ampScale, speedScale, isNightOrDusk) {
      if (lighthouseBeamPivot) {
        lighthouseBeamPivot.rotation.y += dt * 0.65;
        const bm = lighthouseBeamPivot.userData.beamMat as THREE.MeshBasicMaterial | undefined;
        if (bm) bm.opacity = isNightOrDusk ? 0.22 : 0.055;
      }

      auroraMat.uniforms.uTime.value = time;
      auroraMat.uniforms.uOpacity.value = isNightOrDusk ? 0.34 : 0.08;

      for (let i = 0; i < dockRings.length; i++) {
        const s = 1 + Math.sin(time * 2.0 + i) * 0.03;
        dockRings[i].scale.setScalar(s);
      }

      // Update instanced drifting ice floes
      for (let i = 0; i < floeList.length; i++) {
        const f = floeList[i];
        if (f.shattered) {
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.01);
        } else {
          const wy = sampleWaveHeight(f.x, f.z, time, ampScale, speedScale);
          _dummy.position.set(f.x, wy + f.height * 0.15, f.z);
          _dummy.rotation.set(Math.sin(time * 1.1 + f.id) * 0.06, f.rotationY, Math.cos(time * 0.9 + f.id) * 0.06);
          _dummy.scale.set(f.radius, f.height, f.radius * 0.85);
        }
        _dummy.updateMatrix();
        floeMesh.setMatrixAt(i, _dummy.matrix);
      }
      floeMesh.instanceMatrix.needsUpdate = true;

      // Active world event marker
      if (activeEvent) {
        eventGroup.visible = true;
        const wy = sampleWaveHeight(activeEvent.x, activeEvent.z, time, ampScale, speedScale);
        eventGroup.position.set(activeEvent.x, wy, activeEvent.z);
        const col =
          activeEvent.id === 'rogue_wave'
            ? 0xef4444
            : activeEvent.id === 'star_meteor'
              ? 0xfde047
              : activeEvent.id === 'skimmer_race'
                ? 0x38bdf8
                : 0x34d399;
        eventPillarMat.color.setHex(col);
        eventRingMat.color.setHex(col);
        eventRing.scale.setScalar(0.92 + Math.sin(time * 4.5) * 0.12);
      } else {
        eventGroup.visible = false;
      }

      // Phase 2 dive crack telegraph line
      if (combat.bossDiveTimer > 0 && combat.phase === 'active') {
        diveLine.visible = true;
        const dx = combat.diveTargetX - combat.monsterX;
        const dz = combat.diveTargetZ - combat.monsterZ;
        const len = Math.max(2, Math.hypot(dx, dz));
        diveLine.position.set((combat.monsterX + combat.diveTargetX) * 0.5, 0.55, (combat.monsterZ + combat.diveTargetZ) * 0.5);
        diveLine.scale.set(1, 1, len);
        diveLine.rotation.y = Math.atan2(dx, dz);
        diveLineMat.opacity = 0.55 + Math.sin(time * 18) * 0.3;
      } else {
        diveLine.visible = false;
      }

      // Phase 3 closing frost ring arena
      if (combat.frostRingActive && combat.phase === 'active') {
        frostRing.visible = true;
        frostRing.position.set(combat.frostRingCenterX, 0.5, combat.frostRingCenterZ);
        frostRing.scale.setScalar(combat.frostRingRadius);
      } else {
        frostRing.visible = false;
      }

      // Phase 3: 3 glowing harpoons on Hoarfather's back (hide as each is shattered)
      const showHarpoons = combat.bossStage === 3 && combat.phase === 'active';
      for (let i = 0; i < 3; i++) {
        const hm = harpoons[i];
        hm.visible = showHarpoons && i >= combat.harpoonHits;
        if (hm.visible) {
          const offset = (i - 1) * 3.6;
          hm.position.set(
            combat.monsterX + Math.cos(combat.monsterHeading) * offset,
            combat.monsterY + 11.2 + Math.sin(time * 4 + i) * 0.45,
            combat.monsterZ - Math.sin(combat.monsterHeading) * offset,
          );
          hm.rotation.set(0.38, time * 1.4 + i, -0.22);
        }
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
