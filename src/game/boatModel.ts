import * as THREE from 'three';

export interface BoatRig {
  root: THREE.Group;
  steeringWheel: THREE.Group;
  enginePivot: THREE.Group;
  rudder: THREE.Mesh;
  propeller: THREE.Group;
  lanternLight: THREE.PointLight;
  lanternBulb: THREE.MeshStandardMaterial;
  portLight: THREE.MeshStandardMaterial;
  starboardLight: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a tileable procedural teak deck wood plank albedo + bump texture.
 * Zero external files; crisp anisotropic shading at grazing camera angles.
 */
function createTeakTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const planks = 12;
  const plankW = size / planks;

  let seed = 9187;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < planks; i++) {
    const x = i * plankW;
    const shade = 0.86 + rand() * 0.24;
    const r = Math.round(166 * shade);
    const g = Math.round(114 * shade);
    const b = Math.round(66 * shade);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, plankW, size);

    bctx.fillStyle = '#c8c8c8';
    bctx.fillRect(x, 0, plankW, size);

    // Subtle longitudinal wood grain lines
    for (let gLine = 0; gLine < 18; gLine++) {
      const gx = x + 3 + rand() * (plankW - 6);
      const alpha = 0.06 + rand() * 0.1;
      ctx.strokeStyle = rand() > 0.45 ? `rgba(74, 42, 18, ${alpha})` : `rgba(218, 168, 108, ${alpha * 0.7})`;
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(
        gx + (rand() - 0.5) * 4,
        size * 0.33,
        gx + (rand() - 0.5) * 4,
        size * 0.66,
        gx,
        size,
      );
      ctx.stroke();

      bctx.strokeStyle = `rgba(90,90,90,${alpha})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(gx, 0);
      bctx.lineTo(gx, size);
      bctx.stroke();
    }

    // Dark marine caulking seam between teak planks
    ctx.fillStyle = '#2a221c';
    ctx.fillRect(x, 0, 2.5, size);
    bctx.fillStyle = '#181818';
    bctx.fillRect(x, 0, 2.5, size);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Builds a sleek lofted boat hull (bow pointing toward -Z, stern at +Z).
 * Authentic flared bow, sweeping sheer line, deadrise V-keel, flat transom.
 */
function buildHullGeometry(): THREE.BufferGeometry {
  const lengthStations = 26;
  const halfProfileSegs = 9; // keel -> chine -> topside -> sheer
  const totalRingVerts = halfProfileSegs * 2 + 1;

  const length = 6.8; // -3.5 bow to +3.3 stern
  const zBow = -3.55;
  const zStern = 3.25;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthStations; i++) {
    const t = i / lengthStations; // 0 = stern, 1 = bow
    const z = THREE.MathUtils.lerp(zStern, zBow, t);

    // Classic coastal launch beam envelope
    const beamEnv =
      t < 0.35
        ? THREE.MathUtils.lerp(0.92, 1.0, Math.sin((t / 0.35) * Math.PI * 0.5))
        : Math.pow(Math.max(0, 1 - (t - 0.35) / 0.65), 0.72);
    const halfBeam = 1.26 * beamEnv;

    // Sheerline rises gracefully at the bow
    const sheerY = 0.72 + Math.pow(t, 2.3) * 0.44 - Math.sin(t * Math.PI) * 0.04;
    // Keel sweeps up gently toward bow stem
    const keelY = -0.34 + Math.pow(t, 3.6) * 0.54;
    const chineY = keelY + 0.28 + Math.pow(t, 2.4) * 0.22;

    // Generate cross-section from port sheer -> port chine -> keel -> stbd chine -> stbd sheer
    for (let j = 0; j < totalRingVerts; j++) {
      const s = (j / (totalRingVerts - 1)) * 2 - 1; // -1 (port sheer) .. 0 (keel) .. +1 (stbd sheer)
      const side = Math.sign(s);
      const a = Math.abs(s);

      let x = 0;
      let y = keelY;

      if (a <= 0.52) {
        // Bottom V-hull panel from keel to chine
        const f = a / 0.52;
        x = side * halfBeam * (0.86 * Math.pow(f, 0.92));
        y = THREE.MathUtils.lerp(keelY, chineY, Math.pow(f, 1.15));
      } else {
        // Flared topside from chine to sheer
        const f = (a - 0.52) / 0.48;
        const flare = 1.0 + Math.pow(t, 1.8) * 0.16 * f;
        x = side * halfBeam * THREE.MathUtils.lerp(0.86, 1.0, Math.pow(f, 0.85)) * flare;
        y = THREE.MathUtils.lerp(chineY, sheerY, f);
      }

      // Pinch tip cleanly at bow stem
      if (t > 0.985) {
        x *= 0.12;
      }

      positions.push(x, y, z);
      uvs.push(t, (s + 1) * 0.5);
    }
  }

  for (let i = 0; i < lengthStations; i++) {
    const rowA = i * totalRingVerts;
    const rowB = (i + 1) * totalRingVerts;
    for (let j = 0; j < totalRingVerts - 1; j++) {
      const a = rowA + j;
      const b = rowA + j + 1;
      const c = rowB + j;
      const d = rowB + j + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Close the flat stern transom cleanly
  const transomCenterIdx = positions.length / 3;
  positions.push(0, 0.25, zStern);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < totalRingVerts - 1; j++) {
    indices.push(transomCenterIdx, j, j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the flat teak deck shape matching the hull sheerline footprint.
 */
function buildDeckGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const zBow = -3.46;
  const zStern = 3.2;
  const steps = 20;

  // Starboard curve stern -> bow
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = THREE.MathUtils.lerp(zStern, zBow, t);
    const beamEnv =
      t < 0.35
        ? THREE.MathUtils.lerp(0.92, 1.0, Math.sin((t / 0.35) * Math.PI * 0.5))
        : Math.pow(Math.max(0, 1 - (t - 0.35) / 0.65), 0.72);
    const flare = 1.0 + Math.pow(t, 1.8) * 0.14;
    const x = 1.22 * beamEnv * flare;
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  // Port curve bow -> stern
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const z = THREE.MathUtils.lerp(zStern, zBow, t);
    const beamEnv =
      t < 0.35
        ? THREE.MathUtils.lerp(0.92, 1.0, Math.sin((t / 0.35) * Math.PI * 0.5))
        : Math.pow(Math.max(0, 1 - (t - 0.35) / 0.65), 0.72);
    const flare = 1.0 + Math.pow(t, 1.8) * 0.14;
    const x = -1.22 * beamEnv * flare;
    shape.lineTo(x, -z);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);

  // Scale UVs for natural plank proportions
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.7, uv.getY(i) * 0.35);
  }
  uv.needsUpdate = true;

  // Match gentle bow sheer rise
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((zStern - z) / (zStern - zBow), 0, 1);
    const rise = Math.pow(t, 2.3) * 0.38 - Math.sin(t * Math.PI) * 0.04;
    pos.setY(i, pos.getY(i) + 0.61 + rise);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Handcrafted classic wooden coastal launch assembled as a rich composite THREE.Group
 * with varied PBR materials, stainless steel rails, brass helm wheel, tinted windshield,
 * teak deck, outboard engine, turning rudder, spinning propeller, and navigation lights.
 */
export function createBoatModel(maxAnisotropy: number, isSoftwareGl: boolean): BoatRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const teak = createTeakTextures(maxAnisotropy);
  track(teak.map);
  track(teak.bumpMap);

  // --- PBR Materials with clear roughness & metalness contrast ---
  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f0e6, // warm marine ivory gelcoat
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const navyStripeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16324f, // deep nautical navy boot stripe / rubrail accent
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 0.7,
    }),
  );

  const teakMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: teak.map,
      bumpMap: teak.bumpMap,
      bumpScale: 0.025,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );

  const mahoganyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x5c2e16, // varnished mahogany coaming & trim
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );

  const cushionMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c3a57, // woven marine canvas cushions
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const cushionPipingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dcc8,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce3e8,
      roughness: 0.18,
      metalness: 0.92,
    }),
  );

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a44d,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );

  const engineMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1a2634,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.6,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16384d,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: isSoftwareGl ? 0.56 : 0.44,
      transmission: 0,
      ior: 1.5,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const portLight = track(
    new THREE.MeshStandardMaterial({
      color: 0xff2f2f,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  );
  const starboardLight = track(
    new THREE.MeshStandardMaterial({
      color: 0x1ee378,
      emissive: 0x15d466,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  );
  const lanternBulb = track(
    new THREE.MeshStandardMaterial({
      color: 0xffeed0,
      emissive: 0xffc873,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    }),
  );

  // 1. Primary Sculpted Hull
  const hullGeo = track(buildHullGeometry());
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = !isSoftwareGl;
  hull.receiveShadow = true;
  root.add(hull);

  // 2. Navy Sheer Rub-Rail Trim following the hull gunwale
  const railCurvePts = [
    new THREE.Vector3(-1.26, 0.72, 3.22),
    new THREE.Vector3(-1.32, 0.70, 1.0),
    new THREE.Vector3(-1.14, 0.78, -1.2),
    new THREE.Vector3(-0.62, 0.96, -2.65),
    new THREE.Vector3(0.0, 1.15, -3.55),
    new THREE.Vector3(0.62, 0.96, -2.65),
    new THREE.Vector3(1.14, 0.78, -1.2),
    new THREE.Vector3(1.32, 0.70, 1.0),
    new THREE.Vector3(1.26, 0.72, 3.22),
  ];
  const rubRailGeo = track(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railCurvePts), 48, 0.055, 8, false),
  );
  const rubRail = new THREE.Mesh(rubRailGeo, navyStripeMat);
  root.add(rubRail);

  // Waterline navy accent band
  const bootStripeGeo = track(new THREE.BoxGeometry(2.38, 0.09, 5.2));
  const bootStripe = new THREE.Mesh(bootStripeGeo, navyStripeMat);
  bootStripe.position.set(0, 0.28, 0.65);
  // Subtle curved hull band via tube instead for zero square overhang
  const stripePtsL = [
    new THREE.Vector3(-1.15, 0.25, 3.24),
    new THREE.Vector3(-1.24, 0.24, 1.1),
    new THREE.Vector3(-1.02, 0.28, -1.05),
    new THREE.Vector3(-0.52, 0.34, -2.5),
    new THREE.Vector3(0.0, 0.44, -3.28),
  ];
  const stripePtsR = stripePtsL.map((p) => new THREE.Vector3(-p.x, p.y, p.z)).reverse();
  const stripeCurve = new THREE.CatmullRomCurve3([...stripePtsL, ...stripePtsR.slice(1)]);
  const stripeGeo = track(new THREE.TubeGeometry(stripeCurve, 44, 0.042, 6, false));
  const bootBand = new THREE.Mesh(stripeGeo, navyStripeMat);
  root.add(bootBand);

  // 3. Teak Planked Deck
  const deckGeo = track(buildDeckGeometry());
  const deck = new THREE.Mesh(deckGeo, teakMat);
  deck.receiveShadow = true;
  root.add(deck);

  // 4. Raised Forward Foredeck Cabin / Coaming
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-0.98, 0);
  cabinShape.lineTo(-0.92, -1.7);
  cabinShape.quadraticCurveTo(0, -2.45, 0.92, -1.7);
  cabinShape.lineTo(0.98, 0);
  cabinShape.closePath();
  const cabinGeo = track(
    new THREE.ExtrudeGeometry(cabinShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    }),
  );
  cabinGeo.rotateX(-Math.PI / 2);
  const cabin = new THREE.Mesh(cabinGeo, hullMat);
  cabin.position.set(0, 0.72, -0.58);
  cabin.castShadow = !isSoftwareGl;
  cabin.receiveShadow = true;
  root.add(cabin);

  // Mahogany foredeck inlay strip down bow center
  const bowInlayGeo = track(new THREE.BoxGeometry(0.18, 0.03, 1.85));
  const bowInlay = new THREE.Mesh(bowInlayGeo, mahoganyMat);
  bowInlay.position.set(0, 1.13, -1.9);
  bowInlay.rotation.x = 0.09;
  root.add(bowInlay);

  // 5. Recessed Cockpit Side Coamings (mahogany top caps)
  const coamingGeo = track(new THREE.BoxGeometry(0.14, 0.24, 3.6));
  const portCoaming = new THREE.Mesh(coamingGeo, mahoganyMat);
  portCoaming.position.set(-1.12, 0.80, 1.25);
  portCoaming.castShadow = !isSoftwareGl;
  root.add(portCoaming);

  const stbdCoaming = new THREE.Mesh(coamingGeo, mahoganyMat);
  stbdCoaming.position.set(1.12, 0.80, 1.25);
  stbdCoaming.castShadow = !isSoftwareGl;
  root.add(stbdCoaming);

  // Transom cap
  const transomCapGeo = track(new THREE.BoxGeometry(2.38, 0.12, 0.22));
  const transomCap = new THREE.Mesh(transomCapGeo, mahoganyMat);
  transomCap.position.set(0, 0.84, 3.16);
  root.add(transomCap);

  // 6. Wrap-around Curved Marine Glass Windshield with Chrome Frame
  const windCurvePts = [
    new THREE.Vector3(-0.98, 1.12, -0.18),
    new THREE.Vector3(-0.92, 1.18, -0.78),
    new THREE.Vector3(0, 1.28, -1.16),
    new THREE.Vector3(0.92, 1.18, -0.78),
    new THREE.Vector3(0.98, 1.12, -0.18),
  ];
  const windCurve = new THREE.CatmullRomCurve3(windCurvePts);
  const windBaseFrameGeo = track(new THREE.TubeGeometry(windCurve, 28, 0.032, 8, false));
  const windBaseFrame = new THREE.Mesh(windBaseFrameGeo, chromeMat);
  root.add(windBaseFrame);

  const windTopPts = windCurvePts.map((p) => new THREE.Vector3(p.x * 0.94, p.y + 0.44, p.z + 0.28));
  const windTopCurve = new THREE.CatmullRomCurve3(windTopPts);
  const windTopFrameGeo = track(new THREE.TubeGeometry(windTopCurve, 28, 0.028, 8, false));
  const windTopFrame = new THREE.Mesh(windTopFrameGeo, chromeMat);
  root.add(windTopFrame);

  // Build smooth curved windshield pane between base & top curves
  const paneSegs = 24;
  const panePos: number[] = [];
  const paneIdx: number[] = [];
  for (let i = 0; i <= paneSegs; i++) {
    const t = i / paneSegs;
    const b = windCurve.getPoint(t);
    const tp = windTopCurve.getPoint(t);
    panePos.push(b.x, b.y, b.z, tp.x, tp.y, tp.z);
    if (i < paneSegs) {
      const a = i * 2;
      paneIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const paneGeo = track(new THREE.BufferGeometry());
  paneGeo.setAttribute('position', new THREE.Float32BufferAttribute(panePos, 3));
  paneGeo.setIndex(paneIdx);
  paneGeo.computeVertexNormals();
  const windshield = new THREE.Mesh(paneGeo, glassMat);
  windshield.renderOrder = 3;
  root.add(windshield);

  // Corner windshield mullions
  const strutGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 8));
  for (const t of [0.02, 0.5, 0.98]) {
    const b = windCurve.getPoint(t);
    const tp = windTopCurve.getPoint(t);
    const mid = b.clone().add(tp).multiplyScalar(0.5);
    const strut = new THREE.Mesh(strutGeo, chromeMat);
    strut.position.copy(mid);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tp.clone().sub(b).normalize());
    root.add(strut);
  }

  // 7. Brass & Mahogany Helm Console (slightly offset starboard like a real runabout)
  const consoleGeo = track(new THREE.BoxGeometry(0.78, 0.56, 0.54));
  const helmConsole = new THREE.Mesh(consoleGeo, mahoganyMat);
  helmConsole.position.set(0.32, 0.96, -0.35);
  helmConsole.castShadow = !isSoftwareGl;
  root.add(helmConsole);

  // Procedural marine instrument dial panel facing the captain
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 256;
  gaugeCanvas.height = 96;
  const gctx = gaugeCanvas.getContext('2d')!;
  gctx.fillStyle = '#2d1c12';
  gctx.fillRect(0, 0, 256, 96);
  const dialCenters = [58, 128, 198];
  const dialLabels = ['KNOTS', 'RPM', 'FUEL'];
  dialCenters.forEach((cx, idx) => {
    gctx.beginPath();
    gctx.arc(cx, 48, 28, 0, Math.PI * 2);
    gctx.fillStyle = '#0e1d2b';
    gctx.fill();
    gctx.lineWidth = 3;
    gctx.strokeStyle = '#d4a44d';
    gctx.stroke();

    // Ticks
    for (let t = 0; t < 9; t++) {
      const ang = Math.PI * 0.78 + (t / 8) * Math.PI * 1.44;
      gctx.beginPath();
      gctx.moveTo(cx + Math.cos(ang) * 19, 48 + Math.sin(ang) * 19);
      gctx.lineTo(cx + Math.cos(ang) * 24, 48 + Math.sin(ang) * 24);
      gctx.strokeStyle = t > 6 ? '#e0644a' : '#eef4f8';
      gctx.lineWidth = 1.6;
      gctx.stroke();
    }
    // Needle
    const nAng = Math.PI * (idx === 2 ? 1.75 : 1.05 + idx * 0.25);
    gctx.beginPath();
    gctx.moveTo(cx, 48);
    gctx.lineTo(cx + Math.cos(nAng) * 18, 48 + Math.sin(nAng) * 18);
    gctx.strokeStyle = '#f4d498';
    gctx.lineWidth = 2;
    gctx.stroke();

    gctx.fillStyle = '#cbd8e2';
    gctx.font = 'bold 7px sans-serif';
    gctx.textAlign = 'center';
    gctx.fillText(dialLabels[idx], cx, 66);
  });
  const gaugeTex = track(new THREE.CanvasTexture(gaugeCanvas));
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  gaugeTex.anisotropy = maxAnisotropy;
  const gaugePlateMat = track(
    new THREE.MeshStandardMaterial({
      map: gaugeTex,
      roughness: 0.35,
      metalness: 0.15,
    }),
  );
  const gaugePlateGeo = track(new THREE.PlaneGeometry(0.68, 0.24));
  const gaugePlate = new THREE.Mesh(gaugePlateGeo, gaugePlateMat);
  gaugePlate.position.set(0.32, 1.15, -0.075);
  root.add(gaugePlate);

  // Brass compass binnacle dome sitting on top of the dashboard
  const binnacleBaseGeo = track(new THREE.CylinderGeometry(0.09, 0.11, 0.11, 16));
  const binnacleBase = new THREE.Mesh(binnacleBaseGeo, brassMat);
  binnacleBase.position.set(0.32, 1.29, -0.45);
  root.add(binnacleBase);

  const binnacleDomeGeo = track(new THREE.SphereGeometry(0.072, 16, 12));
  const binnacleDome = new THREE.Mesh(binnacleDomeGeo, glassMat);
  binnacleDome.position.set(0.32, 1.35, -0.45);
  root.add(binnacleDome);

  // Brass throttle lever on starboard side of console
  const throttleBaseGeo = track(new THREE.BoxGeometry(0.08, 0.08, 0.14));
  const throttleBase = new THREE.Mesh(throttleBaseGeo, brassMat);
  throttleBase.position.set(0.74, 1.18, -0.25);
  root.add(throttleBase);

  const throttleShaftGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8));
  const throttleShaft = new THREE.Mesh(throttleShaftGeo, chromeMat);
  throttleShaft.position.set(0.74, 1.31, -0.28);
  throttleShaft.rotation.x = -0.35;
  root.add(throttleShaft);

  const throttleKnobGeo = track(new THREE.SphereGeometry(0.036, 12, 10));
  const throttleKnob = new THREE.Mesh(throttleKnobGeo, mahoganyMat);
  throttleKnob.position.set(0.74, 1.42, -0.32);
  root.add(throttleKnob);

  // Articulated Spinning Brass & Mahogany Ship Wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.32, 1.14, -0.02);
  steeringWheel.rotation.x = -0.45; // tilted comfortably toward captain

  const wheelHubGeo = track(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 14));
  wheelHubGeo.rotateX(Math.PI / 2);
  steeringWheel.add(new THREE.Mesh(wheelHubGeo, brassMat));

  const wheelRimGeo = track(new THREE.TorusGeometry(0.24, 0.026, 12, 28));
  steeringWheel.add(new THREE.Mesh(wheelRimGeo, mahoganyMat));

  const spokeGeo = track(new THREE.CylinderGeometry(0.012, 0.014, 0.48, 8));
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, brassMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    steeringWheel.add(spoke);
  }
  root.add(steeringWheel);

  // 8. Captain & Aft Bench Seats with Marine Cushions
  const helmSeatBaseGeo = track(new THREE.BoxGeometry(0.56, 0.34, 0.44));
  const helmSeatBase = new THREE.Mesh(helmSeatBaseGeo, hullMat);
  helmSeatBase.position.set(0.34, 0.85, 0.72);
  root.add(helmSeatBase);

  const helmCushionGeo = track(new THREE.BoxGeometry(0.58, 0.1, 0.46));
  const helmCushion = new THREE.Mesh(helmCushionGeo, cushionMat);
  helmCushion.position.set(0.34, 1.04, 0.72);
  root.add(helmCushion);

  const helmBackGeo = track(new THREE.BoxGeometry(0.58, 0.34, 0.1));
  const helmBack = new THREE.Mesh(helmBackGeo, cushionMat);
  helmBack.position.set(0.34, 1.24, 0.92);
  helmBack.rotation.x = 0.14;
  root.add(helmBack);

  // Companion port seat
  const portSeatBase = new THREE.Mesh(helmSeatBaseGeo, hullMat);
  portSeatBase.position.set(-0.46, 0.85, 0.72);
  root.add(portSeatBase);

  const portCushion = new THREE.Mesh(helmCushionGeo, cushionMat);
  portCushion.position.set(-0.46, 1.04, 0.72);
  root.add(portCushion);

  const portBack = new THREE.Mesh(helmBackGeo, cushionMat);
  portBack.position.set(-0.46, 1.24, 0.92);
  portBack.rotation.x = 0.14;
  root.add(portBack);

  // Full-width aft lounge bench
  const aftBaseGeo = track(new THREE.BoxGeometry(2.04, 0.32, 0.56));
  const aftBase = new THREE.Mesh(aftBaseGeo, hullMat);
  aftBase.position.set(0, 0.82, 2.38);
  root.add(aftBase);

  const aftCushionGeo = track(new THREE.BoxGeometry(2.08, 0.11, 0.58));
  const aftCushion = new THREE.Mesh(aftCushionGeo, cushionMat);
  aftCushion.position.set(0, 1.01, 2.38);
  root.add(aftCushion);

  const aftPipingGeo = track(new THREE.BoxGeometry(2.1, 0.025, 0.04));
  const aftPiping = new THREE.Mesh(aftPipingGeo, cushionPipingMat);
  aftPiping.position.set(0, 1.06, 2.11);
  root.add(aftPiping);

  const aftBackGeo = track(new THREE.BoxGeometry(2.08, 0.32, 0.11));
  const aftBack = new THREE.Mesh(aftBackGeo, cushionMat);
  aftBack.position.set(0, 1.2, 2.66);
  aftBack.rotation.x = 0.16;
  root.add(aftBack);

  // 9. Stainless Steel Bow Pulpit Rail
  const bowRailPts = [
    new THREE.Vector3(-0.78, 1.06, -1.65),
    new THREE.Vector3(-0.56, 1.22, -2.55),
    new THREE.Vector3(0.0, 1.38, -3.4),
    new THREE.Vector3(0.56, 1.22, -2.55),
    new THREE.Vector3(0.78, 1.06, -1.65),
  ];
  const bowRailGeo = track(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bowRailPts), 28, 0.02, 8, false),
  );
  root.add(new THREE.Mesh(bowRailGeo, chromeMat));

  const stanchionGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6));
  for (const p of bowRailPts) {
    const st = new THREE.Mesh(stanchionGeo, chromeMat);
    st.position.set(p.x, p.y - 0.14, p.z);
    root.add(st);
  }

  // Brass Mooring Cleats
  const cleatGeo = track(new THREE.BoxGeometry(0.06, 0.05, 0.22));
  for (const [cx, cy, cz] of [
    [-1.08, 0.94, 2.6],
    [1.08, 0.94, 2.6],
    [-0.9, 0.98, -1.55],
    [0.9, 0.98, -1.55],
  ]) {
    const cleat = new THREE.Mesh(cleatGeo, brassMat);
    cleat.position.set(cx, cy, cz);
    root.add(cleat);
  }

  // Transom decorative navy accent panel & teak stern swim step
  const transomTrimGeo = track(new THREE.BoxGeometry(1.96, 0.08, 0.05));
  const transomTrim = new THREE.Mesh(transomTrimGeo, navyStripeMat);
  transomTrim.position.set(0, 0.56, 3.26);
  root.add(transomTrim);

  const swimStepGeo = track(new THREE.BoxGeometry(0.56, 0.06, 0.34));
  const swimStepL = new THREE.Mesh(swimStepGeo, teakMat);
  swimStepL.position.set(-0.68, 0.28, 3.4);
  root.add(swimStepL);
  const swimStepR = new THREE.Mesh(swimStepGeo, teakMat);
  swimStepR.position.set(0.68, 0.28, 3.4);
  root.add(swimStepR);

  // 10. Articulated Transom Outboard Motor, Rudder & Spinning Brass Propeller
  const enginePivot = new THREE.Group();
  enginePivot.position.set(0, 0.72, 3.36);

  const cowlingGeo = track(new THREE.BoxGeometry(0.46, 0.54, 0.6));
  const cowling = new THREE.Mesh(cowlingGeo, engineMat);
  cowling.position.set(0, 0.36, 0.16);
  cowling.castShadow = !isSoftwareGl;
  enginePivot.add(cowling);

  const cowlStripeGeo = track(new THREE.BoxGeometry(0.48, 0.06, 0.54));
  const cowlStripe = new THREE.Mesh(cowlStripeGeo, brassMat);
  cowlStripe.position.set(0, 0.44, 0.17);
  enginePivot.add(cowlStripe);

  const cowlCapGeo = track(new THREE.BoxGeometry(0.42, 0.12, 0.52));
  const cowlCap = new THREE.Mesh(cowlCapGeo, hullMat);
  cowlCap.position.set(0, 0.65, 0.15);
  enginePivot.add(cowlCap);

  const shaftGeo = track(new THREE.BoxGeometry(0.18, 0.88, 0.28));
  const shaft = new THREE.Mesh(shaftGeo, engineMat);
  shaft.position.set(0, -0.32, 0.18);
  enginePivot.add(shaft);

  const rudderGeo = track(new THREE.BoxGeometry(0.05, 0.42, 0.26));
  const rudder = new THREE.Mesh(rudderGeo, navyStripeMat);
  rudder.position.set(0, -0.62, 0.34);
  enginePivot.add(rudder);

  const propeller = new THREE.Group();
  propeller.position.set(0, -0.66, 0.36);
  const propHubGeo = track(new THREE.CylinderGeometry(0.045, 0.032, 0.14, 10));
  propHubGeo.rotateX(Math.PI / 2);
  propeller.add(new THREE.Mesh(propHubGeo, brassMat));

  const bladeGeo = track(new THREE.BoxGeometry(0.06, 0.19, 0.018));
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(bladeGeo, brassMat);
    const angle = (b * Math.PI * 2) / 3;
    blade.position.set(Math.sin(angle) * 0.1, Math.cos(angle) * 0.1, 0);
    blade.rotation.z = -angle;
    blade.rotation.x = 0.42;
    propeller.add(blade);
  }
  enginePivot.add(propeller);
  root.add(enginePivot);

  // 11. Navigation Lights with Chrome Housings (Port Red, Starboard Green, Stern Lantern)
  const navHousingGeo = track(new THREE.CylinderGeometry(0.06, 0.065, 0.08, 10));
  const navBulbGeo = track(new THREE.SphereGeometry(0.048, 10, 8));

  const portHouse = new THREE.Mesh(navHousingGeo, chromeMat);
  portHouse.position.set(-0.98, 1.03, -1.04);
  root.add(portHouse);
  const portMesh = new THREE.Mesh(navBulbGeo, portLight);
  portMesh.position.set(-0.98, 1.08, -1.04);
  root.add(portMesh);

  const stbdHouse = new THREE.Mesh(navHousingGeo, chromeMat);
  stbdHouse.position.set(0.98, 1.03, -1.04);
  root.add(stbdHouse);
  const stbdMesh = new THREE.Mesh(navBulbGeo, starboardLight);
  stbdMesh.position.set(0.98, 1.08, -1.04);
  root.add(stbdMesh);

  // Stern mast pole + glowing maritime anchor light
  const mastGeo = track(new THREE.CylinderGeometry(0.022, 0.03, 1.38, 10));
  const mast = new THREE.Mesh(mastGeo, chromeMat);
  mast.position.set(-0.78, 1.48, 2.86);
  root.add(mast);

  const lanternHousingGeo = track(new THREE.CylinderGeometry(0.075, 0.065, 0.06, 12));
  const lanternCap = new THREE.Mesh(lanternHousingGeo, brassMat);
  lanternCap.position.set(-0.78, 2.24, 2.86);
  root.add(lanternCap);

  const lanternGeo = track(new THREE.SphereGeometry(0.07, 12, 10));
  const lantern = new THREE.Mesh(lanternGeo, lanternBulb);
  lantern.position.set(-0.78, 2.15, 2.86);
  root.add(lantern);

  // Warm point light for twilight / night ambiance across the teak deck
  const lanternLight = new THREE.PointLight(0xffcf88, 0.0, 14, 1.6);
  lanternLight.position.set(-0.78, 2.15, 2.75);
  root.add(lanternLight);

  return {
    root,
    steeringWheel,
    enginePivot,
    rudder,
    propeller,
    lanternLight,
    lanternBulb,
    portLight,
    starboardLight,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
