import * as THREE from 'three';

export interface Seas5to7Scene {
  group: THREE.Group;
  update: (time: number, boatZ: number) => void;
  dispose: () => void;
}

/**
 * Low-draw-call region-culled 3D scenery for Seas 5-7:
 * - Sea 5 Mirrormere (z ≈ -4150): floating mirrored glass monoliths
 * - Sea 6 Cinder Shoals (z ≈ -5050): basalt stacks & glowing volcanic ember vents
 * - Sea 7 The Undertow (z ≈ -5980): rotating concentric spiral whirlpool rings
 */
export function createSeas5to7Scene(): Seas5to7Scene {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Sea 5: Mirrormere ---
  const mirrorGroup = new THREE.Group();
  const mirrorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
  );
  const monolithGeo = track(new THREE.OctahedronGeometry(12, 0));
  const monolithMesh = new THREE.InstancedMesh(monolithGeo, mirrorMat, 10);
  const _d = new THREE.Object3D();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rad = 110 + (i % 2) * 85;
    _d.position.set(Math.cos(a) * rad, 20 + (i % 3) * 14, -4150 + Math.sin(a) * rad);
    _d.scale.set(0.7, 2.2 + (i % 3) * 0.5, 0.7);
    _d.rotation.set(0, a, 0.08);
    _d.updateMatrix();
    monolithMesh.setMatrixAt(i, _d.matrix);
  }
  monolithMesh.instanceMatrix.needsUpdate = true;
  mirrorGroup.add(monolithMesh);
  group.add(mirrorGroup);

  // --- Sea 6: Cinder Shoals ---
  const cinderGroup = new THREE.Group();
  const basaltMat = track(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.92 }));
  const lavaMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const stackGeo = track(new THREE.ConeGeometry(16, 48, 6));
  const stackMesh = new THREE.InstancedMesh(stackGeo, basaltMat, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    const rad = 135 + (i % 3) * 55;
    _d.position.set(Math.cos(a) * rad, 18, -5050 + Math.sin(a) * rad);
    _d.scale.set(1 + (i % 2) * 0.4, 0.9 + (i % 3) * 0.35, 1);
    _d.rotation.set(0, a, 0);
    _d.updateMatrix();
    stackMesh.setMatrixAt(i, _d.matrix);
  }
  stackMesh.instanceMatrix.needsUpdate = true;
  cinderGroup.add(stackMesh);

  // Glowing thermal vent ring marking hot-water hazard zone
  const ventGeo = track(new THREE.RingGeometry(82, 95, 48));
  ventGeo.rotateX(-Math.PI / 2);
  const ventRing = new THREE.Mesh(ventGeo, lavaMat);
  ventRing.position.set(-20, 0.55, -5050);
  cinderGroup.add(ventRing);
  group.add(cinderGroup);

  // --- Sea 7: The Undertow ---
  const undertowGroup = new THREE.Group();
  undertowGroup.position.set(0, 0.75, -5980);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const r = 38 + i * 44;
    const rg = track(new THREE.RingGeometry(r, r + 10, 56, 1, 0, Math.PI * 1.58));
    rg.rotateX(-Math.PI / 2);
    const rm = track(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0x0ea5e9,
        transparent: true,
        opacity: 0.44 - i * 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(rg, rm);
    mesh.position.y = 0.25 - i * 0.04;
    mesh.rotation.y = i * 1.15;
    undertowGroup.add(mesh);
    rings.push(mesh);
  }
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: 0x020617, side: THREE.DoubleSide }));
  const eye = new THREE.Mesh(track(new THREE.CircleGeometry(34, 40)), eyeMat);
  eye.rotation.x = -Math.PI / 2;
  eye.position.y = 0.08;
  undertowGroup.add(eye);
  group.add(undertowGroup);

  return {
    group,
    update(time, boatZ) {
      mirrorGroup.visible = boatZ <= -3650 && boatZ >= -4650;
      cinderGroup.visible = boatZ <= -4550 && boatZ >= -5550;
      undertowGroup.visible = boatZ <= -5450;

      if (cinderGroup.visible) {
        lavaMat.opacity = 0.5 + Math.sin(time * 2.8) * 0.22;
      }
      if (undertowGroup.visible) {
        // Rings lie in the XZ plane after geometry.rotateX(-PI/2), so spin around Y.
        for (let i = 0; i < rings.length; i++) {
          rings[i].rotation.y = i * 1.15 + time * (0.55 - i * 0.06);
        }
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
