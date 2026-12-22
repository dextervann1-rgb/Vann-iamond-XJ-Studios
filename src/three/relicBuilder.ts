import * as THREE from 'three';
import { RELIC_SPECIMENS, SPATIAL_BLOCKS } from '../data/presets';
import { RelicSpecimenId, SpatialBlockId } from '../types/viewer';

export const INTERACTIVE_BLOCK_LAYER = 1;

export interface RelicRig {
  root: THREE.Group;
  pedestalGroup: THREE.Group;
  outerYokeGroup: THREE.Group;
  innerGimbalGroup: THREE.Group;
  diamondGroup: THREE.Group;
  diamondMesh: THREE.Mesh;
  diamondMaterial: THREE.MeshPhysicalMaterial;
  acousticCoreMesh: THREE.Mesh;
  acousticCoreMaterial: THREE.MeshStandardMaterial;
  haloRingMaterial: THREE.MeshStandardMaterial;
  pedestalAccentMaterial: THREE.MeshStandardMaterial;
  causticMesh: THREE.Mesh;
  causticMaterial: THREE.MeshBasicMaterial;
  spatialBlocksGroup: THREE.Group;
  blockEntries: Map<
    SpatialBlockId,
    {
      group: THREE.Group;
      hitMesh: THREE.Mesh;
      beaconMesh: THREE.Mesh;
      beaconMaterial: THREE.MeshStandardMaterial;
      frameMaterial: THREE.MeshStandardMaterial;
      conduitMaterial: THREE.MeshStandardMaterial;
      basePosition: THREE.Vector3;
    }
  >;
  particleMesh: THREE.InstancedMesh;
  particleData: Array<{
    angle: number;
    radius: number;
    height: number;
    speed: number;
    scale: number;
    phase: number;
  }>;
  gridHelper: THREE.Group;
  setSpecimenGeometry: (specimenId: RelicSpecimenId) => void;
  updateExploded: (amount: number) => void;
  dispose: () => void;
}

/**
 * Generates a precision faceted diamond BufferGeometry with sharp flat-shaded facets
 * matching classic brilliant, octahedral, cushion, sovereign, or chronos proportions.
 */
export function createDiamondGeometry(
  cutStyle: 'brilliant' | 'octahedral' | 'cushion' | 'sovereign' | 'chronos'
): THREE.BufferGeometry {
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const segments =
    cutStyle === 'octahedral'
      ? 8
      : cutStyle === 'cushion'
        ? 12
        : cutStyle === 'chronos'
          ? 10
          : 16;

  const girdleR = cutStyle === 'chronos' ? 0.88 : cutStyle === 'sovereign' ? 1.08 : 1.02;
  const tableR =
    cutStyle === 'octahedral'
      ? 0.42
      : cutStyle === 'chronos'
        ? 0.56
        : cutStyle === 'sovereign'
          ? 0.62
          : 0.58;
  const midCrownR = (girdleR + tableR) * 0.52;

  const tableY = cutStyle === 'chronos' ? 0.68 : cutStyle === 'sovereign' ? 0.52 : 0.42;
  const midCrownY = tableY * 0.56;
  const girdleTopY = 0.045;
  const girdleBotY = -0.045;
  const midPavilionY = cutStyle === 'chronos' ? -0.58 : -0.44;
  const culetY = cutStyle === 'chronos' ? -1.08 : cutStyle === 'sovereign' ? -0.96 : -0.84;

  const shapeRadius = (baseR: number, angle: number) => {
    if (cutStyle === 'cushion') {
      return baseR * (1 + 0.08 * Math.cos(4 * angle));
    }
    return baseR;
  };

  const tableCenter = new THREE.Vector3(0, tableY, 0);
  const culet = new THREE.Vector3(0, culetY, 0);

  const ringPoints = (r: number, y: number, count: number, offset = 0) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + offset;
      const rad = shapeRadius(r, a);
      pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    return pts;
  };

  const halfSeg = Math.max(4, Math.floor(segments / 2));
  const tablePts = ringPoints(tableR, tableY, halfSeg, 0);
  const starPts = ringPoints(midCrownR, midCrownY, halfSeg, Math.PI / halfSeg);
  const girdleTopPts = ringPoints(girdleR, girdleTopY, segments, 0);
  const girdleBotPts = ringPoints(girdleR, girdleBotY, segments, 0);
  const pavMidPts = ringPoints(girdleR * 0.52, midPavilionY, halfSeg, Math.PI / halfSeg);

  // Top table fan
  for (let i = 0; i < halfSeg; i++) {
    const next = (i + 1) % halfSeg;
    pushTri(tableCenter, tablePts[next], tablePts[i]);
  }

  // Crown star + bezel + upper girdle facets
  for (let i = 0; i < halfSeg; i++) {
    const next = (i + 1) % halfSeg;
    const g0 = girdleTopPts[(i * 2) % segments];
    const g1 = girdleTopPts[(i * 2 + 1) % segments];
    const g2 = girdleTopPts[(i * 2 + 2) % segments];

    // Star facet
    pushTri(tablePts[i], tablePts[next], starPts[i]);
    // Upper bezel kite left & right
    pushTri(tablePts[i], starPts[i], g0);
    pushTri(starPts[i], g1, g0);
    pushTri(tablePts[next], g2, starPts[i]);
    pushTri(starPts[i], g2, g1);
  }

  // Girdle faceted rim
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    pushTri(girdleTopPts[i], girdleTopPts[next], girdleBotPts[i]);
    pushTri(girdleTopPts[next], girdleBotPts[next], girdleBotPts[i]);
  }

  // Lower girdle + pavilion mains to culet
  for (let i = 0; i < halfSeg; i++) {
    const prevMid = pavMidPts[(i - 1 + halfSeg) % halfSeg];
    const currMid = pavMidPts[i];
    const g0 = girdleBotPts[(i * 2) % segments];
    const g1 = girdleBotPts[(i * 2 + 1) % segments];
    const g2 = girdleBotPts[(i * 2 + 2) % segments];

    pushTri(g0, g1, currMid);
    pushTri(g1, g2, currMid);
    pushTri(g0, currMid, prevMid);
    pushTri(prevMid, currMid, culet);
    pushTri(currMid, g2, culet);
    pushTri(g0, prevMid, culet);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Generates an obsidian vault pedestal top texture with subtle concentric acoustic markings.
 */
function createPedestalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 0, size, size);

  // Subtle matte stone noise grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const alpha = Math.random() * 0.055;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const cx = size / 2;
  const cy = size / 2;

  // Precision concentric rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  [120, 178, 224, 240].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Radial degree ticks
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const rIn = isMajor ? 208 : 216;
    const rOut = 224;
    ctx.strokeStyle = isMajor ? 'rgba(226, 232, 240, 0.34)' : 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rIn, cy + Math.sin(angle) * rIn);
    ctx.lineTo(cx + Math.cos(angle) * rOut, cy + Math.sin(angle) * rOut);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a subtle radial soft contact shadow texture so the vault pedestal sits firmly grounded.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a delicate prismatic caustic dispersion projection texture for the vault floor.
 */
function createCausticDispersionTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2;
    const len = 115 + (i % 4) * 32;
    const spread = 0.045;
    const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, len);
    const hue = i % 3 === 0 ? '56, 189, 248' : i % 3 === 1 ? '224, 242, 254' : '167, 139, 250';
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.55, `rgba(${hue}, 0.24)`);
    grad.addColorStop(0.85, `rgba(${hue}, 0.08)`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, len, angle - spread, angle + spread);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an etched label faceplate texture for each XR Spatial Block.
 */
function createBlockFaceplateTexture(
  title: string,
  code: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d121c';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 484, 228);

  // Accent bar at top
  ctx.fillStyle = accentHex;
  ctx.fillRect(28, 34, 68, 6);

  // Crisp title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 28, 108);

  // Technical token proof line
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText(code, 28, 164);

  // Subtle geometric reticle
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(444, 184, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(444, 152);
  ctx.lineTo(444, 216);
  ctx.moveTo(412, 184);
  ctx.lineTo(476, 184);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates an outer brushed-titanium architectural yoke shape for ExtrudeGeometry.
 */
function createOuterYokeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = 1.92;
  const innerR = 1.66;
  const startAngle = -Math.PI * 0.72;
  const endAngle = Math.PI * 0.72;
  const steps = 42;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startAngle + t * (endAngle - startAngle);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = startAngle + t * (endAngle - startAngle);
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    curveSegments: 24,
  });
  geo.center();
  return geo;
}

export function buildRelicRig(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  initialSpecimen: RelicSpecimenId
): RelicRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = 'RichDiamondRelicRoot';

  // Shared materials with varied roughness/metalness (>= 0.25 delta between adjacent parts)
  const brushedTitanium = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbec7d4,
      metalness: 0.94,
      roughness: 0.22,
      anisotropy: 0.8,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.45,
    })
  );

  const darkAnodizedFrame = track(
    new THREE.MeshStandardMaterial({
      color: 0x262d3b,
      metalness: 0.72,
      roughness: 0.48,
      envMapIntensity: 1.0,
    })
  );

  const pedestalTexture = track(createPedestalTexture(maxAnisotropy));
  const obsidianStone = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1f2a,
      map: pedestalTexture,
      metalness: 0.14,
      roughness: 0.78,
      envMapIntensity: 0.65,
    })
  );

  const pedestalAccentMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.4,
    })
  );

  // 1. Grounded Vault Pedestal (bottom sits flush at y = 0)
  const pedestalGroup = new THREE.Group();
  root.add(pedestalGroup);

  const baseDiscGeo = track(new THREE.CylinderGeometry(2.15, 2.28, 0.26, 64));
  const baseDisc = new THREE.Mesh(baseDiscGeo, obsidianStone);
  baseDisc.position.y = 0.13;
  baseDisc.receiveShadow = true;
  baseDisc.castShadow = true;
  pedestalGroup.add(baseDisc);

  const upperPlinthGeo = track(new THREE.CylinderGeometry(1.52, 1.66, 0.14, 64));
  const upperPlinth = new THREE.Mesh(upperPlinthGeo, darkAnodizedFrame);
  upperPlinth.position.y = 0.33;
  upperPlinth.receiveShadow = true;
  upperPlinth.castShadow = true;
  pedestalGroup.add(upperPlinth);

  const chamferRingGeo = track(new THREE.TorusGeometry(2.14, 0.025, 16, 72));
  const chamferRing = new THREE.Mesh(chamferRingGeo, brushedTitanium);
  chamferRing.rotation.x = Math.PI / 2;
  chamferRing.position.y = 0.26;
  pedestalGroup.add(chamferRing);

  const pedestalGlowRingGeo = track(new THREE.TorusGeometry(1.53, 0.015, 12, 72));
  const pedestalGlowRing = new THREE.Mesh(pedestalGlowRingGeo, pedestalAccentMaterial);
  pedestalGlowRing.rotation.x = Math.PI / 2;
  pedestalGlowRing.position.y = 0.405;
  pedestalGroup.add(pedestalGlowRing);

  // Contact shadow plane directly underneath pedestal (y = 0.004 to prevent Z-fighting)
  const shadowTex = track(createContactShadowTexture());
  const contactShadowGeo = track(new THREE.PlaneGeometry(6.8, 6.8));
  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.004;
  root.add(contactShadow);

  // Subtle Prismatic Caustic Dispersion Projection on Vault Pedestal top
  const causticTex = track(createCausticDispersionTexture());
  const causticGeo = track(new THREE.PlaneGeometry(4.1, 4.1));
  const causticMaterial = track(
    new THREE.MeshBasicMaterial({
      map: causticTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const causticMesh = new THREE.Mesh(causticGeo, causticMaterial);
  causticMesh.rotation.x = -Math.PI / 2;
  causticMesh.position.y = 0.415;
  pedestalGroup.add(causticMesh);

  // Precision Spatial Grid (toggleable with G, uses polygonOffset to eliminate Z-fighting)
  const gridHelper = new THREE.Group();
  const mainGrid = new THREE.GridHelper(16, 32, 0x334155, 0x172030);
  mainGrid.position.y = 0.008;
  const gridMaterials = Array.isArray(mainGrid.material)
    ? mainGrid.material
    : [mainGrid.material];
  gridMaterials.forEach((m) => {
    m.transparent = true;
    m.opacity = 0.48;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    track(m);
  });
  track(mainGrid.geometry);
  gridHelper.add(mainGrid);

  // Circular spatial range rings on floor
  [3.1, 4.8].forEach((radius, idx) => {
    const ringGeo = track(new THREE.RingGeometry(radius - 0.012, radius + 0.012, 96));
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0x38bdf8 : 0x334155,
        transparent: true,
        opacity: idx === 0 ? 0.28 : 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.012;
    gridHelper.add(ringMesh);
  });
  root.add(gridHelper);

  // Center elevation of the Relic assembly
  const relicCenterY = 2.22;

  // 2. Outer Architectural Yoke Gantry (anchored to pedestal)
  const outerYokeGroup = new THREE.Group();
  outerYokeGroup.position.y = relicCenterY;
  root.add(outerYokeGroup);

  const yokeGeo = track(createOuterYokeGeometry());
  const yokeMesh = new THREE.Mesh(yokeGeo, brushedTitanium);
  yokeMesh.rotation.z = -Math.PI / 2; // Open top-left asymmetrical architectural gantry
  yokeMesh.castShadow = true;
  yokeMesh.receiveShadow = true;
  outerYokeGroup.add(yokeMesh);

  // Pedestal mounting column connecting yoke base to plinth
  const stemGeo = track(new THREE.CylinderGeometry(0.24, 0.34, 0.46, 24));
  const stemMesh = new THREE.Mesh(stemGeo, darkAnodizedFrame);
  stemMesh.position.y = -1.78;
  stemMesh.castShadow = true;
  outerYokeGroup.add(stemMesh);

  // Horizontal Trunnion Pivot Caps (Left & Right)
  const trunnionGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 24));
  [-1.72, 1.72].forEach((xPos) => {
    const trunnion = new THREE.Mesh(trunnionGeo, darkAnodizedFrame);
    trunnion.rotation.z = Math.PI / 2;
    trunnion.position.set(xPos, 0, 0);
    trunnion.castShadow = true;
    outerYokeGroup.add(trunnion);

    const capGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 20));
    const cap = new THREE.Mesh(capGeo, brushedTitanium);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(xPos, 0, 0);
    outerYokeGroup.add(cap);
  });

  // 3. Inner Precision Gimbal Ring (gently counter-oscillates around the diamond)
  const innerGimbalGroup = new THREE.Group();
  innerGimbalGroup.position.y = relicCenterY;
  root.add(innerGimbalGroup);

  const gimbalRingGeo = track(new THREE.TorusGeometry(1.44, 0.088, 24, 80));
  const gimbalRing = new THREE.Mesh(gimbalRingGeo, brushedTitanium);
  gimbalRing.castShadow = true;
  gimbalRing.receiveShadow = true;
  innerGimbalGroup.add(gimbalRing);

  const innerBezelGeo = track(new THREE.TorusGeometry(1.33, 0.032, 16, 72));
  const innerBezel = new THREE.Mesh(innerBezelGeo, darkAnodizedFrame);
  innerGimbalGroup.add(innerBezel);

  // Emissive Acoustic Resonance Halo Ring (drives Glow Pass v2 Bloom)
  const haloRingMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.45,
      roughness: 0.15,
      metalness: 0.2,
    })
  );
  const haloRingGeo = track(new THREE.TorusGeometry(1.37, 0.014, 12, 80));
  const haloRing = new THREE.Mesh(haloRingGeo, haloRingMaterial);
  innerGimbalGroup.add(haloRing);

  // Top & Bottom Magnetic Stabilizer Spindles
  const spindleGeo = track(new THREE.CylinderGeometry(0.06, 0.11, 0.3, 18));
  [1.26, -1.26].forEach((yPos) => {
    const spindle = new THREE.Mesh(spindleGeo, darkAnodizedFrame);
    spindle.position.set(0, yPos, 0);
    if (yPos < 0) spindle.rotation.x = Math.PI;
    innerGimbalGroup.add(spindle);
  });

  // 6 Precision Radial Micro-Prong Clamps cradling the diamond girdle plane
  const prongGeo = track(new THREE.BoxGeometry(0.045, 0.24, 0.06));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const prong = new THREE.Mesh(prongGeo, brushedTitanium);
    prong.position.set(Math.cos(a) * 1.16, 0, Math.sin(a) * 1.16);
    prong.lookAt(0, 0, 0);
    prong.rotateX(0.32);
    innerGimbalGroup.add(prong);
  }

  // Instanced Precision Micro-Fastener Bolts around Gimbal Ring (24 studs)
  const boltGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.19, 8));
  const boltInstanced = new THREE.InstancedMesh(boltGeo, darkAnodizedFrame, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 1.44, Math.sin(a) * 1.44, 0);
    dummy.rotation.set(Math.PI / 2, 0, a);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    boltInstanced.setMatrixAt(i, dummy.matrix);
  }
  boltInstanced.instanceMatrix.needsUpdate = true;
  boltInstanced.computeBoundingSphere();
  innerGimbalGroup.add(boltInstanced);

  // 4. Hero Brilliant-Cut Diamond & Inner Acoustic Core
  const diamondGroup = new THREE.Group();
  diamondGroup.position.y = relicCenterY;
  root.add(diamondGroup);

  const initialCut =
    RELIC_SPECIMENS.find((s) => s.id === initialSpecimen)?.cutStyle ?? 'brilliant';
  let currentDiamondGeo = track(createDiamondGeometry(initialCut));

  const diamondMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xeef8ff,
      metalness: isSoftwareGl ? 0.18 : 0.04,
      roughness: 0.04,
      ior: 2.417,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      iridescence: 0.88,
      iridescenceIOR: 1.42,
      iridescenceThicknessRange: [120, 480],
      transmission: isSoftwareGl ? 0 : 0.92,
      thickness: 1.65,
      attenuationColor: new THREE.Color(0xc7ecff),
      attenuationDistance: 2.4,
      transparent: true,
      opacity: isSoftwareGl ? 0.86 : 1.0,
      envMapIntensity: 2.2,
      flatShading: true,
    })
  );

  const diamondMesh = new THREE.Mesh(currentDiamondGeo, diamondMaterial);
  diamondMesh.castShadow = true;
  diamondMesh.receiveShadow = false;
  diamondMesh.renderOrder = 2;
  diamondGroup.add(diamondMesh);

  // Inner Acoustic Resonance Core (visible inside refractive crystal, pulses subtly with audio)
  const acousticCoreGeo = track(new THREE.OctahedronGeometry(0.34, 0));
  const acousticCoreMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.35,
      metalness: 0.85,
      roughness: 0.14,
      flatShading: true,
    })
  );
  const acousticCoreMesh = new THREE.Mesh(acousticCoreGeo, acousticCoreMaterial);
  acousticCoreMesh.position.y = -0.05;
  acousticCoreMesh.renderOrder = 1;
  diamondGroup.add(acousticCoreMesh);

  // Fine wireframe facet cage around inner core for optical depth
  const coreWireGeo = track(new THREE.EdgesGeometry(acousticCoreGeo));
  const coreWireMat = track(
    new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
    })
  );
  const coreWire = new THREE.LineSegments(coreWireGeo, coreWireMat);
  coreWire.scale.setScalar(1.32);
  acousticCoreMesh.add(coreWire);

  // 5. Interactive XR Spatial Compute Blocks (4 modular RWA+ spatial nodes)
  const spatialBlocksGroup = new THREE.Group();
  root.add(spatialBlocksGroup);

  const blockEntries = new Map<
    SpatialBlockId,
    {
      group: THREE.Group;
      hitMesh: THREE.Mesh;
      beaconMesh: THREE.Mesh;
      beaconMaterial: THREE.MeshStandardMaterial;
      frameMaterial: THREE.MeshStandardMaterial;
      conduitMaterial: THREE.MeshStandardMaterial;
      basePosition: THREE.Vector3;
    }
  >();

  const blockBaseGeo = track(new THREE.BoxGeometry(0.92, 0.16, 0.62));
  const blockTopGeo = track(new THREE.PlaneGeometry(0.84, 0.44));
  const beaconGeo = track(new THREE.OctahedronGeometry(0.11, 0));
  const hitProxyGeo = track(new THREE.BoxGeometry(1.12, 0.85, 0.84));
  const hitProxyMat = track(
    new THREE.MeshBasicMaterial({
      visible: false,
    })
  );

  SPATIAL_BLOCKS.forEach((spec) => {
    const group = new THREE.Group();
    const basePos = new THREE.Vector3(spec.position[0], 0, spec.position[2]);
    group.position.copy(basePos);
    // Face slightly inward toward the center pedestal
    group.lookAt(0, 0, 0);

    const frameMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0x1c2330,
        metalness: 0.78,
        roughness: 0.34,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: 0.08,
      })
    );

    // Grounded base plinth (bottom sits flush at y = 0)
    const plinth = new THREE.Mesh(blockBaseGeo, frameMaterial);
    plinth.position.y = 0.08;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Tilted holographic faceplate
    const faceTex = track(
      createBlockFaceplateTexture(spec.title, spec.tokenProof, spec.accentHex, maxAnisotropy)
    );
    const faceMat = track(
      new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.32,
        metalness: 0.2,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: 0.16,
      })
    );
    const faceplate = new THREE.Mesh(blockTopGeo, faceMat);
    faceplate.position.set(0, 0.34, 0.02);
    faceplate.rotation.x = -0.34;
    group.add(faceplate);

    // Glowing diamond node hovering over the block
    const beaconMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: 1.25,
        metalness: 0.5,
        roughness: 0.18,
        flatShading: true,
      })
    );
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMaterial);
    beaconMesh.position.set(0, 0.72, 0);
    group.add(beaconMesh);

    // Glowing Spatial RWA+ Conduit Arc connecting Block Plinth into Central Vault Pedestal
    const dirToCenter = basePos.clone().normalize().multiplyScalar(1.62);
    const conduitCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(basePos.x, 0.08, basePos.z),
      new THREE.Vector3(basePos.x * 0.68, 0.18, basePos.z * 0.68),
      new THREE.Vector3(dirToCenter.x, 0.24, dirToCenter.z)
    );
    const conduitGeo = track(new THREE.TubeGeometry(conduitCurve, 20, 0.012, 8, false));
    const conduitMaterial = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(spec.accentHex),
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.3,
        transparent: true,
        opacity: 0.75,
      })
    );
    const conduitMesh = new THREE.Mesh(conduitGeo, conduitMaterial);
    spatialBlocksGroup.add(conduitMesh);

    // Invisible simplified collision proxy for fast raycasting
    const hitMesh = new THREE.Mesh(hitProxyGeo, hitProxyMat);
    hitMesh.position.set(0, 0.42, 0);
    hitMesh.layers.set(INTERACTIVE_BLOCK_LAYER);
    hitMesh.userData.blockId = spec.id;
    group.add(hitMesh);

    spatialBlocksGroup.add(group);
    blockEntries.set(spec.id, {
      group,
      hitMesh,
      beaconMesh,
      beaconMaterial,
      frameMaterial,
      conduitMaterial,
      basePosition: basePos,
    });
  });

  // 6. Subtle Orbital Micro-Prism Field (InstancedMesh with computeBoundingSphere)
  const particleCount = 48;
  const particleGeo = track(new THREE.OctahedronGeometry(0.028, 0));
  const particleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.85,
      metalness: 0.9,
      roughness: 0.15,
    })
  );
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
  particleMesh.frustumCulled = false;

  const particleData: RelicRig['particleData'] = [];
  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2 + Math.random() * 0.4;
    const radius = 2.0 + Math.random() * 1.9;
    const height = 0.65 + Math.random() * 3.1;
    const speed = (0.08 + Math.random() * 0.14) * (i % 2 === 0 ? 1 : -1);
    const scale = 0.6 + Math.random() * 0.9;
    const phase = Math.random() * Math.PI * 2;
    particleData.push({ angle, radius, height, speed, scale, phase });

    dummy.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
  }
  particleMesh.instanceMatrix.needsUpdate = true;
  particleMesh.computeBoundingSphere();
  root.add(particleMesh);

  const setSpecimenGeometry = (specimenId: RelicSpecimenId) => {
    const specimen = RELIC_SPECIMENS.find((s) => s.id === specimenId);
    const cut = specimen?.cutStyle ?? 'brilliant';
    const nextGeo = createDiamondGeometry(cut);
    diamondMesh.geometry.dispose();
    diamondMesh.geometry = nextGeo;
    currentDiamondGeo = nextGeo;
  };

  const updateExploded = (amount: number) => {
    const e = THREE.MathUtils.clamp(amount, 0, 1);
    pedestalGroup.position.y = -e * 0.35;
    outerYokeGroup.position.y = relicCenterY - e * 0.12;
    outerYokeGroup.scale.setScalar(1 + e * 0.14);
    innerGimbalGroup.position.y = relicCenterY + e * 0.28;
    innerGimbalGroup.scale.setScalar(1 + e * 0.08);
    diamondGroup.position.y = relicCenterY + e * 0.68;
    acousticCoreMesh.position.y = -0.05 - e * 0.52;

    blockEntries.forEach((entry) => {
      const radialDirX = entry.basePosition.x;
      const radialDirZ = entry.basePosition.z;
      entry.group.position.set(
        radialDirX * (1 + e * 0.36),
        e * 0.25,
        radialDirZ * (1 + e * 0.36)
      );
    });
  };

  const dispose = () => {
    currentDiamondGeo.dispose();
    disposables.forEach((d) => {
      try {
        d.dispose();
      } catch {
        // Ignore double-dispose
      }
    });
  };

  return {
    root,
    pedestalGroup,
    outerYokeGroup,
    innerGimbalGroup,
    diamondGroup,
    diamondMesh,
    diamondMaterial,
    acousticCoreMesh,
    acousticCoreMaterial,
    haloRingMaterial,
    pedestalAccentMaterial,
    causticMesh,
    causticMaterial,
    spatialBlocksGroup,
    blockEntries,
    particleMesh,
    particleData,
    gridHelper,
    setSpecimenGeometry,
    updateExploded,
    dispose,
  };
}
