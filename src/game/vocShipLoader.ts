import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { getPreloadedGlbBuffer } from './assetPreloader';

export interface SailFadeEntry {
  material: THREE.Material;
  baseTransparent: boolean;
  baseOpacity: number;
  baseDepthWrite: boolean;
}

export interface VocShipRig {
  root: THREE.Group;
  windowMaterials: THREE.MeshStandardMaterial[];
  lanternLight: THREE.PointLight;
  flagNodes: THREE.Object3D[];
  setHelmSightlineFade: (active: boolean) => void;
  dispose: () => void;
}

/**
 * Raw GLB orientation & scale calibration measured from dutch_voc_ship.glb:
 * - Up axis: +Y
 * - Bow (VOC_Beakhead_5 & bowsprit): +X (hull max x = +14.02, bowsprit = +18.86)
 * - Stern (VOC_Stern_27 & ensign): -X (hull min x = -9.74, ensign = -13.32)
 * - Hull copper sheathing (waterline): y = -0.99 .. +2.62 (seating y=2.15 at water y=0)
 * - Hull beam: z = -3.15 .. +3.15
 * - Main mast height: y = 21.28
 *
 * Rotating wrapper by +PI/2 around Y maps raw +X bow -> game forward (-Z).
 */
export const VOC_SHIP_CONFIG = {
  modelUrl: '/models/dutch_voc_ship.glb',
  scale: 0.52,
  rawCenterX: 2.14,
  rawWaterlineY: 2.15,
  rawCenterZ: 0,
  cannonLocalPos: new THREE.Vector3(0, 1.92, -4.85),
  cannonScale: 1.38,
  hullSprayScale: 1.85,
  helmCamPos: new THREE.Vector3(1.25, 4.95, 1.45),
  helmLookPos: new THREE.Vector3(-0.35, 2.55, -22.0),
};

export function loadVocShipModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onProgress?: (pct: number) => void,
): Promise<VocShipRig> {
  const loader = new GLTFLoader();

  return new Promise((resolve, reject) => {
    const handleLoaded = (gltf: GLTF) => {
        const root = new THREE.Group();
        root.name = 'DutchVOCShipRoot';

        const modelWrap = new THREE.Group();
        modelWrap.name = 'DutchVOCShipTransform';
        modelWrap.rotation.y = Math.PI / 2;
        modelWrap.scale.setScalar(VOC_SHIP_CONFIG.scale);

        const scene = gltf.scene;
        scene.position.set(
          -VOC_SHIP_CONFIG.rawCenterX,
          -VOC_SHIP_CONFIG.rawWaterlineY,
          -VOC_SHIP_CONFIG.rawCenterZ,
        );
        modelWrap.add(scene);
        root.add(modelWrap);

        const windowMaterials: THREE.MeshStandardMaterial[] = [];
        const flagNodes: THREE.Object3D[] = [];
        const seenMats = new Set<THREE.Material>();
        const sailFadeEntries: SailFadeEntry[] = [];
        const seenSailMats = new Set<THREE.Material>();
        let helmFadeActive = false;

        scene.traverse((obj) => {
          if (
            obj.name.startsWith('VOC_Flag_Company') ||
            obj.name.startsWith('VOC_Flag_Ensign')
          ) {
            flagNodes.push(obj);
          }

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = true;

            // Check if this mesh belongs to a sail/lashing blocking the Helm sightline
            let isBlockingSail = false;
            let p: THREE.Object3D | null = mesh;
            while (p) {
              if (/^VOC_Sail_(Fore|Main|Mizzen|Lashings)/i.test(p.name)) {
                isBlockingSail = true;
                break;
              }
              p = p.parent;
            }

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              if (isBlockingSail && !seenSailMats.has(m)) {
                seenSailMats.add(m);
                sailFadeEntries.push({
                  material: m,
                  baseTransparent: m.transparent,
                  baseOpacity: m.opacity,
                  baseDepthWrite: m.depthWrite,
                });
              }
              if (seenMats.has(m)) continue;
              seenMats.add(m);

              const matName = m.name || '';
              if (
                /Canvas|VOC_VOC|Ensign|Rope|Rigging/i.test(matName)
              ) {
                m.side = THREE.DoubleSide;
              }

              const std = m as THREE.MeshStandardMaterial;
              if (std.map) {
                std.map.anisotropy = maxAnisotropy;
                std.map.colorSpace = THREE.SRGBColorSpace;
              }
              if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
              if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
              if (std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;

              if (/Window/i.test(matName) && std.isMeshStandardMaterial) {
                std.emissive = new THREE.Color(0xffbe6b);
                std.emissiveIntensity = 0.35;
                windowMaterials.push(std);
              }
              if (/Gold/i.test(matName) && std.isMeshStandardMaterial) {
                std.envMapIntensity = 1.25;
              }
              m.needsUpdate = true;
            }
          }
        });

        // Warm stern lantern glow lighting up the ornate golden VOC transom at twilight/night/storm
        const lanternLight = new THREE.PointLight(0xffcf88, 0.0, 22, 1.45);
        lanternLight.position.set(0, 3.25, 6.25);
        root.add(lanternLight);

        const dispose = () => {
          const disposedGeos = new Set<THREE.BufferGeometry>();
          const disposedMats = new Set<THREE.Material>();
          const disposedTexs = new Set<THREE.Texture>();
          scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
                disposedGeos.add(mesh.geometry);
                mesh.geometry.dispose();
              }
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                if (!m || disposedMats.has(m)) continue;
                disposedMats.add(m);
                const std = m as THREE.MeshStandardMaterial;
                for (const tex of [
                  std.map,
                  std.normalMap,
                  std.roughnessMap,
                  std.metalnessMap,
                  std.aoMap,
                  std.emissiveMap,
                ]) {
                  if (tex && !disposedTexs.has(tex)) {
                    disposedTexs.add(tex);
                    tex.dispose();
                  }
                }
                m.dispose();
              }
            }
          });
        };

        const setHelmSightlineFade = (active: boolean) => {
          if (active === helmFadeActive) return;
          helmFadeActive = active;
          for (let i = 0; i < sailFadeEntries.length; i++) {
            const entry = sailFadeEntries[i];
            if (active) {
              entry.material.transparent = true;
              entry.material.opacity = 0.15;
              entry.material.depthWrite = false;
            } else {
              entry.material.transparent = entry.baseTransparent;
              entry.material.opacity = entry.baseOpacity;
              entry.material.depthWrite = entry.baseDepthWrite;
            }
            entry.material.needsUpdate = true;
          }
        };

        resolve({
          root,
          windowMaterials,
          lanternLight,
          flagNodes,
          setHelmSightlineFade,
          dispose,
        });
    };

    const cached = getPreloadedGlbBuffer(VOC_SHIP_CONFIG.modelUrl);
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
        VOC_SHIP_CONFIG.modelUrl,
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
