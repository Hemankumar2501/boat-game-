import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { getPreloadedGlbBuffer } from './assetPreloader';

export interface IceCreatureRig {
  root: THREE.Group;
  mouthAnchor: THREE.Object3D;
  bodyMaterials: THREE.MeshStandardMaterial[];
  eyeMaterials: THREE.MeshStandardMaterial[];
  mouthLight: THREE.PointLight;
  chargeOrb: THREE.Mesh;
  breathCone: THREE.Mesh;
  dispose: () => void;
}

/**
 * Calibrated directly from ice_creature.glb:
 * - Sketchfab_model (scale 0.024, rot -90°X) * fbx (rot +90°X) = pure 0.024 uniform scale, identity rot!
 * - Forward face (Eyes & Mouth): +Z, Up: +Y, Tail: -Z -> matches monsterRoot (+Z faces player boat) 1:1!
 * - TopTeeth/BottomTeeth mouth center (in Creature_low raw coords): (0, 54.2, 116.1)
 * - Creature_low bounds: x [-83.44..93.75], y [-1.03..99.52], z [-230.7..123.47]
 * - pPlane1 / pPlane1_Ground_0 is a flat studio floor plane -> MUST be hidden!
 */
export const ICE_CREATURE_CONFIG = {
  modelUrl: '/models/ice_creature.glb',
  extraScale: 5.2, // total raw->world = 0.024 * 5.2 = 0.1248 (~12.4m tall, towering over VOC ship!)
  zOffsetMeters: -4.2, // keeps torso/head balanced near origin while jaws jut dramatically forward
  yOffsetMeters: -0.65, // seats lower torso cleanly inside the rolling ocean swells
  rawMouthPos: new THREE.Vector3(0, 54.2, 126.0),
};

export function loadIceCreatureModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onProgress?: (pct: number) => void,
): Promise<IceCreatureRig> {
  const loader = new GLTFLoader();

  return new Promise((resolve, reject) => {
    const handleLoaded = (gltf: GLTF) => {
        const root = new THREE.Group();
        root.name = 'IceCreatureGLBRoot';

        const wrap = new THREE.Group();
        wrap.scale.setScalar(ICE_CREATURE_CONFIG.extraScale);
        wrap.position.set(0, ICE_CREATURE_CONFIG.yOffsetMeters, ICE_CREATURE_CONFIG.zOffsetMeters);
        root.add(wrap);

        const scene = gltf.scene;
        wrap.add(scene);

        const bodyMaterials: THREE.MeshStandardMaterial[] = [];
        const eyeMaterials: THREE.MeshStandardMaterial[] = [];
        const seenMats = new Set<THREE.Material>();
        let creatureHost: THREE.Object3D = scene;

        scene.traverse((obj) => {
          // Hide the flat Sketchfab studio ground plane!
          if (/pPlane|Ground/i.test(obj.name)) {
            obj.visible = false;
            return;
          }
          if (obj.name === 'AvatarBeast_low' || obj.name === 'Creature_low') {
            creatureHost = obj;
          }

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = true;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m || seenMats.has(m)) continue;
              seenMats.add(m);
              if (/Ground/i.test(m.name || '')) {
                mesh.visible = false;
                continue;
              }
              const std = m as THREE.MeshStandardMaterial;
              if (std.map) {
                std.map.anisotropy = maxAnisotropy;
                std.map.colorSpace = THREE.SRGBColorSpace;
              }
              if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
              if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;

              if (/Sclera|Cornea/i.test(m.name || '') && std.isMeshStandardMaterial) {
                std.emissive = new THREE.Color(0x38bdf8);
                std.emissiveIntensity = 2.6;
                eyeMaterials.push(std);
              } else if (/Teeth/i.test(m.name || '') && std.isMeshStandardMaterial) {
                std.emissive = new THREE.Color(0xbae6fd);
                std.emissiveIntensity = 0.25;
              } else if (/Creature|Gum/i.test(m.name || '') && std.isMeshStandardMaterial) {
                std.emissive = new THREE.Color(0x0c4a6e);
                std.emissiveIntensity = 0.42;
                std.roughness = Math.min(0.65, std.roughness ?? 0.45);
                bodyMaterials.push(std);
              }
              m.needsUpdate = true;
            }
          }
        });

        // Attach exact mouth anchor directly inside raw AvatarBeast_low/Creature_low coords
        const mouthAnchor = new THREE.Object3D();
        mouthAnchor.name = 'IceCreatureMouthAnchor';
        mouthAnchor.position.copy(ICE_CREATURE_CONFIG.rawMouthPos);
        creatureHost.add(mouthAnchor);

        // Cryo-charge orb & frost breath cone mounted directly inside the creature's jaws (world-scaled via root!)
        const orbGeo = new THREE.IcosahedronGeometry(1.0, 2);
        const orbMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const chargeOrb = new THREE.Mesh(orbGeo, orbMat);
        chargeOrb.visible = false;
        root.add(chargeOrb);

        const coneGeo = new THREE.ConeGeometry(3.2, 11.5, 16, 1, true);
        coneGeo.rotateX(-Math.PI / 2); // point forward along +Z out of jaws
        coneGeo.translate(0, 0, 5.75);
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const breathCone = new THREE.Mesh(coneGeo, coneMat);
        breathCone.visible = false;
        root.add(breathCone);

        const mouthLight = new THREE.PointLight(0x38bdf8, 0, 42, 1.4);
        root.add(mouthLight);

        const dispose = () => {
          orbGeo.dispose();
          orbMat.dispose();
          coneGeo.dispose();
          coneMat.dispose();
          const geos = new Set<THREE.BufferGeometry>();
          const mats = new Set<THREE.Material>();
          const texs = new Set<THREE.Texture>();
          scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              if (mesh.geometry && !geos.has(mesh.geometry)) {
                geos.add(mesh.geometry);
                mesh.geometry.dispose();
              }
              const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of ms) {
                if (!m || mats.has(m)) continue;
                mats.add(m);
                const std = m as THREE.MeshStandardMaterial;
                for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap, std.emissiveMap]) {
                  if (t && !texs.has(t)) {
                    texs.add(t);
                    t.dispose();
                  }
                }
                m.dispose();
              }
            }
          });
        };

        resolve({
          root,
          mouthAnchor,
          bodyMaterials,
          eyeMaterials,
          mouthLight,
          chargeOrb,
          breathCone,
          dispose,
        });
    };

    const cached = getPreloadedGlbBuffer(ICE_CREATURE_CONFIG.modelUrl);
    if (cached) {
      queueMicrotask(() => {
        if (onProgress) onProgress(100);
        try {
          loader.parse(cached, '', handleLoaded, (err) => reject(err));
        } catch (err) {
          reject(err);
        }
      });
    } else {
      loader.load(
        ICE_CREATURE_CONFIG.modelUrl,
        handleLoaded,
        (xhr) => {
          if (onProgress && xhr.lengthComputable && xhr.total > 0) {
            onProgress(Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)));
          }
        },
        (err) => {
          reject(err);
        },
      );
    }
  });
}
