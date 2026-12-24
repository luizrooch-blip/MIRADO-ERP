import * as THREE from 'three';
import type {
  RosaryTemplate,
  StudioBeadShape,
  StudioCatalogMaterial,
  StudioMaterialFinish,
  StudioRosarySlots,
} from '../../types/studio';
import {
  createEngravingPlaqueTexture,
  createMedalSunburstTexture,
} from './studioEnvironments';

export interface BuildRosaryResult {
  rootGroup: THREE.Group;
  slotMeshMap: Map<string, THREE.Object3D[]>;
}

export interface RosaryPolishOptions {
  roughnessOverride?: number;
  clearcoatOverride?: number;
  transmissionBoost?: number;
}

export function createPhysicalMaterial(
  matSpec: StudioCatalogMaterial | undefined,
  fallbackHex: string,
  fallbackFinish: StudioMaterialFinish,
  photoTexture: THREE.Texture | null,
  isSoftwareGl: boolean,
  polish?: RosaryPolishOptions
): THREE.MeshPhysicalMaterial {
  const finish = matSpec?.finish || fallbackFinish;
  const color = new THREE.Color(photoTexture ? '#FFFFFF' : matSpec?.hexColor || fallbackHex);

  const clamp01 = (v: number) => Math.max(0.02, Math.min(1, v));
  const applyPolish = (params: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterialParameters => {
    const out = { ...params };
    if (polish?.roughnessOverride !== undefined) {
      // Blend material's natural roughness with the studio polish target
      out.roughness = clamp01(
        typeof out.roughness === 'number'
          ? out.roughness * 0.35 + polish.roughnessOverride * 0.65
          : polish.roughnessOverride
      );
    }
    if (polish?.clearcoatOverride !== undefined) {
      out.clearcoat = clamp01(polish.clearcoatOverride);
    }
    if (polish?.transmissionBoost && !isSoftwareGl && finish !== 'metal_dourado' && finish !== 'metal_prata' && finish !== 'metal_envelhecido') {
      out.transmission = Math.min(0.85, (out.transmission || 0) + polish.transmissionBoost);
      if (out.transmission > 0.05) {
        out.ior = out.ior || 1.54;
        out.thickness = out.thickness || 0.35;
      }
    }
    return out;
  };

  const baseParams: THREE.MeshPhysicalMaterialParameters = {
    color,
    map: photoTexture || null,
    roughness: 0.35,
    metalness: 0.05,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
  };

  switch (finish) {
    case 'perola':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: photoTexture ? new THREE.Color('#FAF7F2') : color,
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
        iridescence: isSoftwareGl ? 0 : 0.72,
        iridescenceIOR: 1.38,
        sheen: 0.45,
        sheenColor: new THREE.Color('#FFF8EC'),
        sheenRoughness: 0.35,
      }));

    case 'cristal':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        roughness: 0.06,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        ior: 1.62,
        reflectivity: 0.95,
        transparent: true,
        opacity: isSoftwareGl ? 0.86 : 0.9,
        transmission: isSoftwareGl ? 0 : 0.48,
        thickness: isSoftwareGl ? 0 : 0.45,
      }));

    case 'metal_dourado':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: photoTexture ? new THREE.Color('#FFEAC0') : new THREE.Color(matSpec?.hexColor || '#D4A039'),
        roughness: 0.2,
        metalness: 0.94,
        clearcoat: 0.4,
        clearcoatRoughness: 0.12,
        anisotropy: 0.75,
      }));

    case 'metal_prata':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: photoTexture ? new THREE.Color('#F3F6FA') : new THREE.Color(matSpec?.hexColor || '#C9CFD6'),
        roughness: 0.16,
        metalness: 0.95,
        clearcoat: 0.35,
        clearcoatRoughness: 0.12,
        anisotropy: 0.75,
      }));

    case 'metal_envelhecido':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: photoTexture ? new THREE.Color('#E3D5BD') : new THREE.Color(matSpec?.hexColor || '#8A6E43'),
        roughness: 0.44,
        metalness: 0.84,
        clearcoat: 0.15,
      }));

    case 'madeira':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.22,
        clearcoatRoughness: 0.38,
      }));

    case 'pedra_natural':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.68,
        clearcoatRoughness: 0.16,
      }));

    case 'corrente':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: new THREE.Color(matSpec?.hexColor || '#D4A039'),
        roughness: 0.22,
        metalness: 0.92,
      }));

    case 'cordao':
      return new THREE.MeshPhysicalMaterial(applyPolish({
        ...baseParams,
        color: new THREE.Color(matSpec?.hexColor || '#DFD4C0'),
        roughness: 0.82,
        metalness: 0.0,
        sheen: 0.5,
      }));

    default:
      return new THREE.MeshPhysicalMaterial(applyPolish(baseParams));
  }
}

export function buildBeadGeometry(shape: StudioBeadShape, radius: number): THREE.BufferGeometry {
  switch (shape) {
    case 'faceted':
      return new THREE.OctahedronGeometry(radius, 1);
    case 'oval': {
      const geo = new THREE.SphereGeometry(radius, 24, 18);
      geo.scale(0.84, 1.24, 0.84);
      return geo;
    }
    case 'rondelle': {
      const geo = new THREE.TorusGeometry(radius * 0.62, radius * 0.36, 12, 24);
      geo.rotateX(Math.PI / 2);
      return geo;
    }
    case 'cylinder':
      return new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, radius * 1.65, 20);
    case 'baroque': {
      const geo = new THREE.IcosahedronGeometry(radius, 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ripple = 1 + 0.09 * Math.sin(vx * 22 + vy * 15) * Math.cos(vz * 19);
        pos.setXYZ(i, vx * ripple, vy * ripple * 1.08, vz * ripple);
      }
      geo.computeVertexNormals();
      return geo;
    }
    default:
      return new THREE.SphereGeometry(radius, 24, 18);
  }
}

/**
 * Adds procedural interlocking 3D oval chain links along a curve using InstancedMesh
 * for realistic gold/silver jewelry rendering at 60 FPS.
 */
function buildChainLinksAlongCurve(
  curve: THREE.Curve<THREE.Vector3>,
  mat: THREE.MeshPhysicalMaterial,
  linkSpacing: number,
  linkRadius: number,
  isSoftwareGl: boolean
): THREE.InstancedMesh {
  const length = curve.getLength();
  const count = Math.max(8, Math.min(isSoftwareGl ? 90 : 220, Math.floor(length / linkSpacing)));
  const linkGeo = new THREE.TorusGeometry(linkRadius, linkRadius * 0.28, 8, 14);
  linkGeo.scale(0.68, 1.32, 1.0);

  const mesh = new THREE.InstancedMesh(linkGeo, mat, count);
  mesh.castShadow = !isSoftwareGl;
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const quatAlign = new THREE.Quaternion();
  const quatTwist = new THREE.Quaternion();
  const twistAxis = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    quatAlign.setFromUnitVectors(up, tangent);
    quatTwist.setFromAxisAngle(twistAxis, i % 2 === 0 ? 0 : Math.PI / 2);
    dummy.position.copy(pos);
    dummy.quaternion.copy(quatAlign).multiply(quatTwist);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function buildCrucifixGroup(
  metalMat: THREE.MeshPhysicalMaterial,
  accentMat: THREE.MeshPhysicalMaterial,
  photoTexture: THREE.Texture | null,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();

  // If the inventory item has a real photo cutout, mount front & back relief plates on a slim metallic core
  if (photoTexture) {
    const coreGeo = new THREE.BoxGeometry(0.42 * scale, 1.05 * scale, 0.04 * scale);
    const coreMesh = new THREE.Mesh(coreGeo, accentMat);
    coreMesh.castShadow = true;
    group.add(coreMesh);

    const planeGeo = new THREE.PlaneGeometry(0.95 * scale, 1.42 * scale);
    const photoMat = new THREE.MeshPhysicalMaterial({
      map: photoTexture,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.18,
      metalness: 0.25,
      clearcoat: 0.85,
      side: THREE.FrontSide,
    });
    const frontPhoto = new THREE.Mesh(planeGeo, photoMat);
    frontPhoto.position.z = 0.026 * scale;
    frontPhoto.castShadow = true;

    const backPhoto = new THREE.Mesh(planeGeo, photoMat);
    backPhoto.position.z = -0.026 * scale;
    backPhoto.rotation.y = Math.PI;
    group.add(frontPhoto, backPhoto);

    const bailGeo = new THREE.TorusGeometry(0.08 * scale, 0.022 * scale, 10, 20);
    const bail = new THREE.Mesh(bailGeo, accentMat);
    bail.position.y = 0.72 * scale;
    group.add(bail);
    return group;
  }

  // Sculpted double-tiered beveled 3D Cross with trefoil finials, INRI scroll & Corpus relief
  const crossShape = new THREE.Shape();
  const w = 0.11 * scale;
  const armW = 0.43 * scale;
  const topH = 0.37 * scale;
  const botH = 0.8 * scale;

  crossShape.moveTo(-w, topH);
  crossShape.lineTo(w, topH);
  crossShape.lineTo(w, w);
  crossShape.lineTo(armW, w);
  crossShape.lineTo(armW, -w);
  crossShape.lineTo(w, -w);
  crossShape.lineTo(w, -botH);
  crossShape.lineTo(-w, -botH);
  crossShape.lineTo(-w, -w);
  crossShape.lineTo(-armW, -w);
  crossShape.lineTo(-armW, w);
  crossShape.lineTo(-w, w);
  crossShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(crossShape, {
    depth: 0.068 * scale,
    bevelEnabled: true,
    bevelThickness: 0.024 * scale,
    bevelSize: 0.02 * scale,
    bevelSegments: 3,
  });
  extrudeGeo.center();
  const crossMesh = new THREE.Mesh(extrudeGeo, metalMat);
  crossMesh.castShadow = true;
  crossMesh.receiveShadow = true;
  group.add(crossMesh);

  // Subtle recessed inner vertical & horizontal relief bars
  const vInlayGeo = new THREE.BoxGeometry(0.08 * scale, 1.06 * scale, 0.026 * scale);
  const hInlayGeo = new THREE.BoxGeometry(0.76 * scale, 0.08 * scale, 0.026 * scale);
  const vInlayF = new THREE.Mesh(vInlayGeo, accentMat);
  vInlayF.position.set(0, -0.18 * scale, 0.062 * scale);
  const hInlayF = new THREE.Mesh(hInlayGeo, accentMat);
  hInlayF.position.set(0, 0.14 * scale, 0.062 * scale);
  group.add(vInlayF, hInlayF);

  // Ornate rounded finial caps at the 4 cross tips
  const finialGeo = new THREE.SphereGeometry(0.062 * scale, 14, 12);
  const finialPositions: Array<[number, number]> = [
    [0, topH + 0.22 * scale],
    [0, -botH + 0.22 * scale],
    [-armW - 0.02 * scale, 0.22 * scale],
    [armW + 0.02 * scale, 0.22 * scale],
  ];
  finialPositions.forEach(([fx, fy]) => {
    const fin = new THREE.Mesh(finialGeo, accentMat);
    fin.position.set(fx, fy - 0.08 * scale, 0);
    fin.scale.set(1, 1, 0.65);
    group.add(fin);
  });

  // Halo radiance ring behind the intersection
  const haloGeo = new THREE.TorusGeometry(0.18 * scale, 0.014 * scale, 10, 28);
  const halo = new THREE.Mesh(haloGeo, accentMat);
  halo.position.set(0, 0.14 * scale, 0.0);
  group.add(halo);

  // Subtle INRI scroll plaque near the top arm
  const inriGeo = new THREE.BoxGeometry(0.24 * scale, 0.072 * scale, 0.032 * scale);
  const inri = new THREE.Mesh(inriGeo, accentMat);
  inri.position.set(0, 0.34 * scale, 0.064 * scale);
  group.add(inri);

  // Sculpted stylized Corpus relief emblem on front
  const headGeo = new THREE.SphereGeometry(0.046 * scale, 12, 10);
  const head = new THREE.Mesh(headGeo, accentMat);
  head.position.set(0, 0.18 * scale, 0.088 * scale);
  const torsoGeo = new THREE.CapsuleGeometry(0.036 * scale, 0.19 * scale, 6, 12);
  const torso = new THREE.Mesh(torsoGeo, accentMat);
  torso.position.set(0, 0.02 * scale, 0.085 * scale);
  const armsGeo = new THREE.CylinderGeometry(0.018 * scale, 0.018 * scale, 0.48 * scale, 10);
  armsGeo.rotateZ(Math.PI / 2);
  const arms = new THREE.Mesh(armsGeo, accentMat);
  arms.position.set(0, 0.14 * scale, 0.082 * scale);
  const legsGeo = new THREE.CapsuleGeometry(0.028 * scale, 0.2 * scale, 6, 10);
  const legs = new THREE.Mesh(legsGeo, accentMat);
  legs.position.set(0, -0.21 * scale, 0.084 * scale);
  group.add(head, torso, arms, legs);

  // Connector bail at the top
  const bailGeo = new THREE.TorusGeometry(0.085 * scale, 0.024 * scale, 10, 20);
  const bail = new THREE.Mesh(bailGeo, accentMat);
  bail.position.set(0, topH + 0.28 * scale, 0);
  group.add(bail);

  return group;
}

function buildEntremeioGroup(
  metalMat: THREE.MeshPhysicalMaterial,
  photoTexture: THREE.Texture | null,
  scale = 1,
  baseHex = '#D4A039'
): THREE.Group {
  const group = new THREE.Group();
  const radius = 0.32 * scale;

  // Beveled oval medal body
  const bezelGeo = new THREE.CylinderGeometry(radius, radius * 1.04, 0.075 * scale, 36);
  bezelGeo.rotateX(Math.PI / 2);
  bezelGeo.scale(0.88, 1.15, 1);
  const bezel = new THREE.Mesh(bezelGeo, metalMat);
  bezel.castShadow = true;
  bezel.receiveShadow = true;
  group.add(bezel);

  // Decorative outer rope rim
  const rimGeo = new THREE.TorusGeometry(radius * 0.96, 0.025 * scale, 12, 40);
  rimGeo.scale(0.88, 1.15, 1);
  const rim = new THREE.Mesh(rimGeo, metalMat);
  rim.castShadow = true;
  group.add(rim);

  // Delicate milgrain beaded border around the oval medallion perimeter
  const dotCount = 24;
  const dotGeo = new THREE.SphereGeometry(0.017 * scale, 8, 8);
  const milgrainMesh = new THREE.InstancedMesh(dotGeo, metalMat, dotCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dotCount; i++) {
    const angle = (i / dotCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(angle) * radius * 0.88 * 0.95,
      Math.sin(angle) * radius * 1.15 * 0.95,
      0.036 * scale
    );
    dummy.updateMatrix();
    milgrainMesh.setMatrixAt(i, dummy.matrix);
  }
  milgrainMesh.instanceMatrix.needsUpdate = true;
  group.add(milgrainMesh);

  // Front & back medallion face (real photo cutout OR procedural sunburst sacred relief)
  const discGeo = new THREE.CircleGeometry(radius * 0.82, 36);
  discGeo.scale(0.88, 1.15, 1);
  if (photoTexture) {
    const frontMat = new THREE.MeshStandardMaterial({
      map: photoTexture,
      transparent: true,
      alphaTest: 0.1,
      roughness: 0.25,
      metalness: 0.2,
    });
    const frontDisc = new THREE.Mesh(discGeo, frontMat);
    frontDisc.position.z = 0.043 * scale;
    const backDisc = new THREE.Mesh(discGeo, frontMat);
    backDisc.position.z = -0.043 * scale;
    backDisc.rotation.y = Math.PI;
    group.add(frontDisc, backDisc);
  } else {
    const sunburstTex = createMedalSunburstTexture(baseHex);
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: sunburstTex,
      roughness: 0.22,
      metalness: 0.85,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
    });
    faceMat.userData.disposeTexture = true;
    const frontDisc = new THREE.Mesh(discGeo, faceMat);
    frontDisc.position.z = 0.041 * scale;
    const backDisc = new THREE.Mesh(discGeo, faceMat);
    backDisc.position.z = -0.041 * scale;
    backDisc.rotation.y = Math.PI;
    group.add(frontDisc, backDisc);
  }

  // Three connector rings (top-left, top-right, bottom)
  const ringGeo = new THREE.TorusGeometry(0.052 * scale, 0.015 * scale, 8, 16);
  const leftRing = new THREE.Mesh(ringGeo, metalMat);
  leftRing.position.set(-0.22 * scale, 0.31 * scale, 0);
  const rightRing = new THREE.Mesh(ringGeo, metalMat);
  rightRing.position.set(0.22 * scale, 0.31 * scale, 0);
  const bottomRing = new THREE.Mesh(ringGeo, metalMat);
  bottomRing.position.set(0, -0.39 * scale, 0);
  group.add(leftRing, rightRing, bottomRing);

  return group;
}

/**
 * Builds a delicate personalized metallic engraving charm plaque hanging near the entremeio.
 */
function buildEngravingCharmGroup(
  text: string,
  metalMat: THREE.MeshPhysicalMaterial,
  tone: 'gold' | 'silver' | 'bronze'
): THREE.Group {
  const group = new THREE.Group();
  const plaqueTex = createEngravingPlaqueTexture(text, tone);

  const w = 0.68;
  const h = 0.25;
  const bodyGeo = new THREE.BoxGeometry(w, h, 0.032);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: plaqueTex,
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  faceMat.userData.disposeTexture = true;

  const plaque = new THREE.Mesh(bodyGeo, [
    metalMat,
    metalMat,
    metalMat,
    metalMat,
    faceMat,
    faceMat,
  ]);
  plaque.castShadow = true;
  group.add(plaque);

  const ringGeo = new THREE.TorusGeometry(0.042, 0.011, 8, 16);
  const ring = new THREE.Mesh(ringGeo, metalMat);
  ring.position.set(-w * 0.48, h * 0.42, 0);
  group.add(ring);

  return group;
}

function buildSpacerGroup(mat: THREE.MeshPhysicalMaterial, radius: number): THREE.Group {
  const group = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(radius * 0.95, radius * 0.35, 10, 20);
  const ring = new THREE.Mesh(ringGeo, mat);
  ring.castShadow = true;
  group.add(ring);

  const collarGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, radius * 0.45, 16);
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, mat);
  group.add(collar);
  return group;
}

export function buildRosary3DScene(params: {
  template: RosaryTemplate;
  slots: StudioRosarySlots;
  materialsMap: Map<string, StudioCatalogMaterial>;
  texturesMap: Map<string, THREE.Texture | null>;
  isSoftwareGl: boolean;
  explodedFactor?: number;
  selectedSlotKey?: string | null;
  engravingText?: string;
  polishOptions?: RosaryPolishOptions;
  customGlbGroups?: Partial<Record<'crucifixo' | 'entremeio', THREE.Group | null>>;
}): BuildRosaryResult {
  const {
    template,
    slots,
    materialsMap,
    texturesMap,
    isSoftwareGl,
    explodedFactor = 0,
    selectedSlotKey,
    engravingText,
    polishOptions,
    customGlbGroups,
  } = params;

  const rootGroup = new THREE.Group();
  const slotMeshMap = new Map<string, THREE.Object3D[]>();

  const registerSlotObject = (slotKey: string, obj: THREE.Object3D) => {
    const arr = slotMeshMap.get(slotKey) || [];
    arr.push(obj);
    slotMeshMap.set(slotKey, arr);
  };

  const tagSlot = (obj: THREE.Object3D, slotKey: string, slotRole: string) => {
    obj.traverse((child) => {
      child.userData.slotKey = slotKey;
      child.userData.slotRole = slotRole;
    });
    registerSlotObject(slotKey, obj);

    if (selectedSlotKey && selectedSlotKey === slotKey) {
      obj.scale.multiplyScalar(1.1);
      // Subtle golden selection halo ring around the focused piece (skip cord tube)
      if (slotRole !== 'fio_corrente') {
        const haloMat = new THREE.MeshBasicMaterial({
          color: '#D4A039',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const haloRadius =
          slotRole === 'crucifixo' ? 0.56 : slotRole === 'entremeio' ? 0.44 : 0.19;
        const haloGeo = new THREE.RingGeometry(haloRadius, haloRadius + 0.032, 32);
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        haloMesh.userData.isSelectionHalo = true;
        haloMesh.position.z = slotRole === 'crucifixo' ? 0.06 : 0.05;
        obj.add(haloMesh);
      }
    }
  };

  const getMat = (id?: string) => (id ? materialsMap.get(id) : undefined);

  const defaultAveMat = getMat(slots.aveMaria?.materialId);
  const defaultPaiMat = getMat(slots.paiNosso?.materialId) || defaultAveMat;
  const entremeioMat = getMat(slots.entremeio?.materialId);
  const crucifixMat = getMat(slots.crucifixo?.materialId);
  const spacerMat = slots.separador?.materialId ? getMat(slots.separador.materialId) : undefined;
  const cordMat = getMat(slots.fioCorrente?.materialId);

  const metalAccent = createPhysicalMaterial(
    entremeioMat || crucifixMat,
    '#D4A039',
    'metal_dourado',
    null,
    isSoftwareGl,
    polishOptions
  );

  const cordThreeMat = createPhysicalMaterial(
    cordMat,
    cordMat?.finish === 'corrente' ? '#D4A039' : '#DFD4C0',
    cordMat?.finish || 'corrente',
    null,
    isSoftwareGl,
    polishOptions
  );

  interface SequenceEntry {
    slotKey: string;
    role: 'ave_maria' | 'pai_nosso' | 'separador';
    mat?: StudioCatalogMaterial;
    radius: number;
  }

  const loopSequence: SequenceEntry[] = [];
  const scaleRadius = (mm: number | undefined, fallbackMm: number) =>
    Math.max(0.06, Math.min(0.24, ((mm || fallbackMm) / 8) * 0.135));

  for (let d = 0; d < template.decadesCount; d++) {
    const decadeOv = slots.decadeOverrides?.[d];
    const decPaiId = decadeOv?.paiNossoMaterialId || slots.paiNosso?.materialId;
    const decAveId = decadeOv?.aveMariaMaterialId || slots.aveMaria?.materialId;

    for (let b = 0; b < template.avePerDecade; b++) {
      const slotKey = `decade-${d}-ave-${b}`;
      const matId = slots.customBeadOverrides?.[slotKey] || decAveId;
      const mat = getMat(matId) || defaultAveMat;
      const sizeScale = slots.aveMaria?.scale || 1;
      loopSequence.push({
        slotKey,
        role: 'ave_maria',
        mat,
        radius: scaleRadius(mat?.beadSizeMm, 8) * sizeScale,
      });
    }

    if (d < template.decadesCount - 1) {
      if (template.includeSpacers && spacerMat) {
        loopSequence.push({
          slotKey: `separador`,
          role: 'separador',
          mat: spacerMat,
          radius: scaleRadius(spacerMat.beadSizeMm, 5) * 0.72,
        });
      }
      const paiKey = `decade-${d}-pai`;
      const paiMatId = slots.customBeadOverrides?.[paiKey] || decPaiId;
      const paiMat = getMat(paiMatId) || defaultPaiMat;
      const paiScale = slots.paiNosso?.scale || 1;
      loopSequence.push({
        slotKey: paiKey,
        role: 'pai_nosso',
        mat: paiMat,
        radius: scaleRadius(paiMat?.beadSizeMm, 10) * paiScale,
      });
      if (template.includeSpacers && spacerMat) {
        loopSequence.push({
          slotKey: `separador`,
          role: 'separador',
          mat: spacerMat,
          radius: scaleRadius(spacerMat.beadSizeMm, 5) * 0.72,
        });
      }
    }
  }

  const isSingleDecade = template.decadesCount === 1;
  const loopRadiusX = isSingleDecade ? 1.55 : 2.95;
  const loopRadiusY = isSingleDecade ? 1.65 : 3.25;
  const loopCenterY = isSingleDecade ? 0.65 : 1.55;
  const entremeioPos = new THREE.Vector3(0, loopCenterY - loopRadiusY - 0.15, 0.08 * explodedFactor);

  const loopPoints: THREE.Vector3[] = [];
  const curveSteps = 96;
  for (let i = 0; i <= curveSteps; i++) {
    const t = i / curveSteps;
    const angle = -Math.PI * 0.44 + t * Math.PI * 1.88;
    const teardropPinch = 1 - 0.14 * Math.pow(Math.max(0, -Math.sin(angle)), 1.6);
    const x = Math.cos(angle) * loopRadiusX * teardropPinch;
    const y = loopCenterY + Math.sin(angle) * loopRadiusY;
    const z = Math.sin(angle * 2) * 0.12 - explodedFactor * 0.35;
    loopPoints.push(new THREE.Vector3(x, y, z));
  }

  const loopCurve = new THREE.CatmullRomCurve3(loopPoints, false);

  const isChainMode = cordMat?.finish === 'corrente' || !cordMat;
  const cordRadius = isChainMode ? 0.02 : 0.028;
  const loopCordObj: THREE.Object3D = isChainMode
    ? buildChainLinksAlongCurve(loopCurve, cordThreeMat, 0.135, 0.056, isSoftwareGl)
    : (() => {
        const geo = new THREE.TubeGeometry(loopCurve, 140, cordRadius, 8, false);
        const mesh = new THREE.Mesh(geo, cordThreeMat);
        mesh.castShadow = true;
        return mesh;
      })();
  tagSlot(loopCordObj, 'fio_corrente', 'fio_corrente');
  rootGroup.add(loopCordObj);

  const beadMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
  const getBeadThreeMaterial = (mat: StudioCatalogMaterial | undefined, fallbackHex: string, fallbackFinish: StudioMaterialFinish) => {
    const key = mat?.id || `${fallbackHex}_${fallbackFinish}`;
    const existing = beadMatCache.get(key);
    if (existing) return existing;
    const tex = mat ? texturesMap.get(mat.id) ?? null : null;
    const created = createPhysicalMaterial(mat, fallbackHex, fallbackFinish, tex, isSoftwareGl, polishOptions);
    beadMatCache.set(key, created);
    return created;
  };

  const loopCount = loopSequence.length;
  loopSequence.forEach((entry, idx) => {
    const t = loopCount <= 1 ? 0.5 : 0.055 + (idx / (loopCount - 1)) * 0.89;
    const pos = loopCurve.getPointAt(t);
    const tangent = loopCurve.getTangentAt(t);

    if (explodedFactor > 0) {
      const outward = new THREE.Vector3(pos.x, pos.y - loopCenterY, 0).normalize();
      pos.addScaledVector(outward, explodedFactor * (entry.role === 'pai_nosso' ? 0.45 : 0.2));
    }

    if (entry.role === 'separador') {
      const spacerGrp = buildSpacerGroup(metalAccent, entry.radius);
      spacerGrp.position.copy(pos);
      spacerGrp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      tagSlot(spacerGrp, entry.slotKey, entry.role);
      rootGroup.add(spacerGrp);
      return;
    }

    const shape: StudioBeadShape = entry.mat?.shape || 'sphere';
    const geo = buildBeadGeometry(shape, entry.radius);
    const mat = getBeadThreeMaterial(
      entry.mat,
      entry.role === 'pai_nosso' ? '#D4A039' : '#F4EFE4',
      entry.role === 'pai_nosso' ? 'metal_dourado' : 'perola'
    );
    const beadGroup = new THREE.Group();
    const beadMesh = new THREE.Mesh(geo, mat);
    beadMesh.castShadow = true;
    beadMesh.receiveShadow = true;
    beadGroup.add(beadMesh);

    if (entry.role === 'pai_nosso') {
      const capGeo = new THREE.ConeGeometry(entry.radius * 0.55, entry.radius * 0.35, 14, 1, true);
      const topCap = new THREE.Mesh(capGeo, metalAccent);
      topCap.position.y = entry.radius * 0.88;
      topCap.rotation.x = Math.PI;
      const botCap = new THREE.Mesh(capGeo, metalAccent);
      botCap.position.y = -entry.radius * 0.88;
      beadGroup.add(topCap, botCap);
    }

    beadGroup.position.copy(pos);
    beadGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    tagSlot(beadGroup, entry.slotKey, entry.role);
    rootGroup.add(beadGroup);
  });

  const entremeioTex = entremeioMat ? texturesMap.get(entremeioMat.id) ?? null : null;
  const entremeioThreeMat = createPhysicalMaterial(
    entremeioMat,
    '#D4A039',
    'metal_dourado',
    null,
    isSoftwareGl,
    polishOptions
  );
  let entremeioGroup: THREE.Group;
  if (customGlbGroups?.entremeio) {
    entremeioGroup = customGlbGroups.entremeio.clone();
    const b = new THREE.Box3().setFromObject(entremeioGroup);
    const sz = new THREE.Vector3();
    b.getSize(sz);
    const maxDim = Math.max(sz.x, sz.y, sz.z, 0.001);
    entremeioGroup.scale.setScalar((0.72 * (slots.entremeio?.scale || 1)) / maxDim);
  } else {
    entremeioGroup = buildEntremeioGroup(
      entremeioThreeMat,
      entremeioTex,
      slots.entremeio?.scale || 1,
      entremeioMat?.hexColor || '#D4A039'
    );
  }
  entremeioGroup.position.copy(entremeioPos);
  tagSlot(entremeioGroup, 'entremeio', 'entremeio');
  rootGroup.add(entremeioGroup);

  // Hanging 3D metallic engraving charm plaque when engravingText is set
  const trimmedEngraving = (engravingText || '').trim();
  if (trimmedEngraving) {
    const tone: 'gold' | 'silver' | 'bronze' =
      entremeioMat?.finish === 'metal_prata'
        ? 'silver'
        : entremeioMat?.finish === 'metal_envelhecido'
        ? 'bronze'
        : 'gold';
    const charmGroup = buildEngravingCharmGroup(trimmedEngraving, metalAccent, tone);
    charmGroup.position.set(
      entremeioPos.x + 0.62 + explodedFactor * 0.25,
      entremeioPos.y - 0.56,
      entremeioPos.z + 0.12
    );
    charmGroup.rotation.set(0.08, -0.22, -0.26);
    tagSlot(charmGroup, 'entremeio', 'entremeio');
    rootGroup.add(charmGroup);
  }

  const stemLength = isSingleDecade ? 1.35 : 2.35;
  const stemStart = new THREE.Vector3(0, entremeioPos.y - 0.38, entremeioPos.z);
  const stemEnd = new THREE.Vector3(0, entremeioPos.y - stemLength, entremeioPos.z);
  const stemCurve = new THREE.LineCurve3(stemStart, stemEnd);
  const stemCordObj: THREE.Object3D = isChainMode
    ? buildChainLinksAlongCurve(stemCurve, cordThreeMat, 0.125, 0.052, isSoftwareGl)
    : (() => {
        const geo = new THREE.TubeGeometry(stemCurve, 20, cordRadius, 8, false);
        const mesh = new THREE.Mesh(geo, cordThreeMat);
        mesh.castShadow = true;
        return mesh;
      })();
  tagSlot(stemCordObj, 'fio_corrente', 'fio_corrente');
  rootGroup.add(stemCordObj);

  const stemEntries: SequenceEntry[] = [];
  if (template.stemPaiCount >= 1) {
    const key = 'stem-pai-0';
    const mat = getMat(slots.customBeadOverrides?.[key]) || defaultPaiMat;
    stemEntries.push({
      slotKey: key,
      role: 'pai_nosso',
      mat,
      radius: scaleRadius(mat?.beadSizeMm, 10) * (slots.paiNosso?.scale || 1),
    });
  }
  for (let sa = 0; sa < template.stemAveCount; sa++) {
    const key = `stem-ave-${sa}`;
    const mat = getMat(slots.customBeadOverrides?.[key]) || defaultAveMat;
    stemEntries.push({
      slotKey: key,
      role: 'ave_maria',
      mat,
      radius: scaleRadius(mat?.beadSizeMm, 8) * (slots.aveMaria?.scale || 1),
    });
  }
  if (template.stemPaiCount >= 2) {
    const key = 'stem-pai-1';
    const mat = getMat(slots.customBeadOverrides?.[key]) || defaultPaiMat;
    stemEntries.push({
      slotKey: key,
      role: 'pai_nosso',
      mat,
      radius: scaleRadius(mat?.beadSizeMm, 10) * (slots.paiNosso?.scale || 1),
    });
  }

  stemEntries.forEach((entry, idx) => {
    const t = stemEntries.length === 1 ? 0.5 : 0.16 + (idx / (stemEntries.length - 1)) * 0.68;
    const pos = stemCurve.getPointAt(t);
    pos.z += explodedFactor * 0.25;
    const geo = buildBeadGeometry(entry.mat?.shape || 'sphere', entry.radius);
    const mat = getBeadThreeMaterial(
      entry.mat,
      entry.role === 'pai_nosso' ? '#D4A039' : '#F4EFE4',
      entry.role === 'pai_nosso' ? 'metal_dourado' : 'perola'
    );
    const beadGroup = new THREE.Group();
    const beadMesh = new THREE.Mesh(geo, mat);
    beadMesh.castShadow = true;
    beadMesh.receiveShadow = true;
    beadGroup.add(beadMesh);

    if (entry.role === 'pai_nosso') {
      const capGeo = new THREE.ConeGeometry(entry.radius * 0.55, entry.radius * 0.35, 14, 1, true);
      const topCap = new THREE.Mesh(capGeo, metalAccent);
      topCap.position.y = entry.radius * 0.88;
      topCap.rotation.x = Math.PI;
      const botCap = new THREE.Mesh(capGeo, metalAccent);
      botCap.position.y = -entry.radius * 0.88;
      beadGroup.add(topCap, botCap);
    }

    beadGroup.position.copy(pos);
    tagSlot(beadGroup, entry.slotKey, entry.role);
    rootGroup.add(beadGroup);
  });

  const crucifixTex = crucifixMat ? texturesMap.get(crucifixMat.id) ?? null : null;
  const crucifixThreeMat = createPhysicalMaterial(
    crucifixMat,
    '#D4A039',
    'metal_dourado',
    null,
    isSoftwareGl,
    polishOptions
  );
  let crucifixGroup: THREE.Group;
  if (customGlbGroups?.crucifixo) {
    crucifixGroup = customGlbGroups.crucifixo.clone();
    const b = new THREE.Box3().setFromObject(crucifixGroup);
    const sz = new THREE.Vector3();
    b.getSize(sz);
    const maxDim = Math.max(sz.x, sz.y, sz.z, 0.001);
    crucifixGroup.scale.setScalar((1.45 * (slots.crucifixo?.scale || 1)) / maxDim);
  } else {
    crucifixGroup = buildCrucifixGroup(
      crucifixThreeMat,
      metalAccent,
      crucifixTex,
      slots.crucifixo?.scale || 1
    );
  }
  crucifixGroup.position.set(0, stemEnd.y - 0.92 - explodedFactor * 0.35, explodedFactor * 0.35);
  tagSlot(crucifixGroup, 'crucifixo', 'crucifixo');
  rootGroup.add(crucifixGroup);

  const box = new THREE.Box3().setFromObject(rootGroup);
  const center = new THREE.Vector3();
  box.getCenter(center);
  rootGroup.position.sub(center);

  return { rootGroup, slotMeshMap };
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.userData?.disposeTexture && 'map' in m && m.map instanceof THREE.Texture) {
          m.map.dispose();
        }
        m.dispose();
      });
    }
  });
}
