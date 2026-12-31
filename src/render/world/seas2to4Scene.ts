import * as THREE from 'three';
import { sampleWaveHeight } from '../../game/waves';
import {
  REGIONS,
  type FloatingLamp,
  type KelpZone,
  type Waterspout,
} from '../../game/world/regions';

export interface Seas2to4Scene {
  group: THREE.Group;
  update: (time: number, dt: number, ampScale: number, speedScale: number, boatZ: number) => void;
  dispose: () => void;
}

/**
 * Low-draw-call instanced 3D scenery for Seas 2-4:
 * - Lanternfall: 48 bobbing golden paper lamps, stilt-market pier, upright door in the sea
 * - The Gallowgreen: 24 swaying emerald kelp towers, Library Lighthouse & Mosskeep pylons
 * - Thunderstair: 8 tall translucent rotating waterspout pillars & Spoutstep Terrace
 */
export function createSeas2to4Scene(
  lamps: FloatingLamp[],
  kelpZones: KelpZone[],
  spouts: Waterspout[],
): Seas2to4Scene {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Shared low-poly materials ---
  const stiltMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.85 }));
  const lampMat = track(new THREE.MeshBasicMaterial({ color: 0xfde68a }));
  const kelpMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x115e59,
      emissive: 0x064e3b,
      emissiveIntensity: 0.35,
      roughness: 0.65,
    }),
  );
  const spoutMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x7e6b9e,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: true,
    }),
  );
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a44d, metalness: 0.8, roughness: 0.3 }));
  const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 }));

  // --- Region landmarks (Seas 2-4) ---
  for (let r = 1; r < REGIONS.length; r++) {
    const reg = REGIONS[r];
    for (const lm of reg.landmarks) {
      const root = new THREE.Group();
      root.position.set(lm.x, 0, lm.z);
      group.add(root);

      if (lm.id === 'door_in_sea') {
        // An upright door standing calmly in the open ocean
        const frame = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 11.5, 1.2)), stiltMat);
        frame.position.y = 5.5;
        root.add(frame);
        const panel = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 9.6, 1.5)), brassMat);
        panel.position.y = 5.0;
        root.add(panel);
      } else {
        const base = new THREE.Mesh(track(new THREE.CylinderGeometry(18, 26, 7, 8)), stoneMat);
        base.position.y = 1.8;
        root.add(base);

        const tower = new THREE.Mesh(
          track(new THREE.CylinderGeometry(3.5, 5.2, reg.id === 'thunderstair' ? 28 : 20, 10)),
          reg.id === 'gallowgreen' ? kelpMat : stiltMat,
        );
        tower.position.y = reg.id === 'thunderstair' ? 16 : 12;
        root.add(tower);

        const beacon = new THREE.Mesh(
          track(new THREE.OctahedronGeometry(3.2, 0)),
          track(new THREE.MeshBasicMaterial({ color: reg.accentColor })),
        );
        beacon.position.y = reg.id === 'thunderstair' ? 32 : 24;
        root.add(beacon);

        // Approach ring
        const ringGeo = track(new THREE.RingGeometry(lm.dockRadius - 2.4, lm.dockRadius, 40));
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = track(
          new THREE.MeshBasicMaterial({
            color: reg.accentColor,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.65;
        root.add(ring);
      }
    }
  }

  // --- Lanternfall: 48 instanced floating paper lamps ---
  const lampGeo = track(new THREE.SphereGeometry(1.15, 8, 6));
  const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, lamps.length));
  lampMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(lampMesh);

  // --- The Gallowgreen: 24 swaying giant kelp spires ---
  const kelpGeo = track(new THREE.CylinderGeometry(1.2, 2.8, 34, 7));
  const kelpMesh = new THREE.InstancedMesh(kelpGeo, kelpMat, Math.max(1, kelpZones.length));
  kelpMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(kelpMesh);

  // --- Thunderstair: 8 tall rotating waterspout pillars ---
  const spoutGeo = track(new THREE.CylinderGeometry(6.5, 16.0, 96, 14, 1, true));
  const spoutMesh = new THREE.InstancedMesh(spoutGeo, spoutMat, Math.max(1, spouts.length));
  spoutMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(spoutMesh);

  const _dummy = new THREE.Object3D();

  return {
    group,
    update(time, _dt, ampScale, speedScale, boatZ) {
      // Load/display each region's instanced props only when on approach (zero cross-sea bleed!)
      lampMesh.visible = boatZ <= -900 && boatZ >= -1950;
      kelpMesh.visible = boatZ <= -1800 && boatZ >= -2850;
      spoutMesh.visible = boatZ <= -2650;

      if (lampMesh.visible) {
        for (let i = 0; i < lamps.length; i++) {
          const l = lamps[i];
          const wy = sampleWaveHeight(l.x, l.z, time, ampScale, speedScale);
          _dummy.position.set(l.x, wy + 1.4 + Math.sin(time * 1.4 + l.phase) * 0.65, l.z);
          const s = 0.9 + Math.sin(time * 2.5 + l.phase) * 0.16;
          _dummy.scale.set(s, s * 1.25, s);
          _dummy.rotation.set(0, 0, 0);
          _dummy.updateMatrix();
          lampMesh.setMatrixAt(i, _dummy.matrix);
        }
        lampMesh.instanceMatrix.needsUpdate = true;
      }

      if (kelpMesh.visible) {
        for (let i = 0; i < kelpZones.length; i++) {
          const k = kelpZones[i];
          const wy = sampleWaveHeight(k.x, k.z, time, ampScale, speedScale);
          _dummy.position.set(k.x, wy + 12.0, k.z);
          _dummy.rotation.set(Math.sin(time * 0.9 + i) * 0.08, i * 0.6, Math.cos(time * 0.8 + i) * 0.08);
          _dummy.scale.set(1 + (k.radius - 14) * 0.04, 1, 1 + (k.radius - 14) * 0.04);
          _dummy.updateMatrix();
          kelpMesh.setMatrixAt(i, _dummy.matrix);
        }
        kelpMesh.instanceMatrix.needsUpdate = true;
      }

      if (spoutMesh.visible) {
        for (let i = 0; i < spouts.length; i++) {
          const sp = spouts[i];
          _dummy.position.set(sp.x, sp.height * 0.45, sp.z);
          _dummy.rotation.set(0, time * (1.2 + (i % 3) * 0.25), Math.sin(time * 0.7 + i) * 0.05);
          _dummy.scale.set(sp.radius / 14, sp.height / 96, sp.radius / 14);
          _dummy.updateMatrix();
          spoutMesh.setMatrixAt(i, _dummy.matrix);
        }
        spoutMesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
