import * as THREE from 'three';
import { RARITY_MAP, REGION_LIST, SNOW_TYPE_MAP, SPECIAL_ITEM_LIST } from './catalog';
import { ProceduralTextureSet } from './textures';
import {
  BuildingBlueprint,
  EquipmentId,
  HiddenObjectBlueprint,
  ItemRarity,
  RegionId,
  SaveState,
  SnowType,
  SpecialItemBlueprint,
} from './types';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface InteractableAnchor {
  id:
    | 'front_door'
    | 'computer'
    | 'locker'
    | 'bed_phone'
    | 'world_object'
    | 'bed_rest'
    | 'sofa_rest'
    | 'kitchen_meal'
    | 'workbench';
  objectId?: string;
  position: THREE.Vector3;
  radius: number;
  isAvailable?: (state: SaveState) => boolean;
  getLabel: (state: SaveState) => string;
}

export interface SwayPropRef {
  obj: THREE.Object3D;
  phase: number;
  amp: number;
}

interface WorldObjectVisual {
  spec: HiddenObjectBlueprint;
  group: THREE.Group;
  readyRing: THREE.Mesh;
  statusLightMat?: THREE.MeshStandardMaterial;
  outlineMat: THREE.MeshBasicMaterial;
  xrayRimMat: THREE.MeshBasicMaterial;
  particleAccum: number;
}

export interface SpecialItemVisual {
  spec: SpecialItemBlueprint;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  outlineMat: THREE.MeshBasicMaterial;
  xrayRimMat: THREE.MeshBasicMaterial;
  auraMesh: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  mythicRing?: THREE.Mesh;
  pickupAnim: number; // -1 active, 0..1 pickup shrink+rise, >= 1 done
  particleAccum: number;
  seed: number;
}

export type WorldParticleSpawner = (
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  kind: 'heat' | 'steam' | 'chip',
  size: number,
  colorHex: number,
) => void;

interface StreetLampVisual {
  bulbMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
}

export interface WorldRefs {
  snowMeshes: THREE.InstancedMesh[];
  puddleMesh: THREE.InstancedMesh;
  swayProps: SwayPropRef[];
  frontDoorPivot: THREE.Group;
  indoorLights: THREE.PointLight[];
  heaterGlowMat: THREE.MeshStandardMaterial;
  phoneScreenMat: THREE.MeshStandardMaterial;
  sleepSnowPile: THREE.Mesh;
  interactables: InteractableAnchor[];
  staticColliders: AABB[];
  doorCollider: AABB;
  regionBarrierMeshes: Map<RegionId, { group: THREE.Group; collider: AABB }>;
  buildingVisuals: Map<
    string,
    { windowMat: THREE.MeshStandardMaterial; roofSnow: THREE.Mesh }
  >;
  streetLampVisuals: Map<RegionId, StreetLampVisual[]>;
  worldObjectVisuals: Map<string, WorldObjectVisual>;
  specialItemVisuals: Map<string, SpecialItemVisual>;
  droneMeshes: THREE.Group[];
  lockerEquipmentMeshes: Record<EquipmentId, THREE.Object3D>;
  syncSnowCells: (state: SaveState, onlyCellIds?: number[]) => void;
  syncWeatherMaterials: (state: SaveState) => void;
  syncWorldUnlocksAndBuildings: (state: SaveState) => void;
  triggerSpecialItemPickupAnim: (itemId: string) => void;
  updateSpecialItemsAndOutlines: (
    state: SaveState,
    playerX: number,
    playerZ: number,
    dt: number,
    clockTime: number,
    spawnParticle?: WorldParticleSpawner,
  ) => void;
  dispose: () => void;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

const SHARED_TREE_TRUNK_MAT = new THREE.MeshStandardMaterial({
  color: 0x5c3d28,
  roughness: 0.9,
  metalness: 0,
});
const SHARED_PINE_MAT_A = new THREE.MeshStandardMaterial({
  color: 0x264b3b,
  roughness: 0.78,
  metalness: 0,
});
const SHARED_PINE_MAT_B = new THREE.MeshStandardMaterial({
  color: 0x1e3f33,
  roughness: 0.78,
  metalness: 0,
});
const SHARED_SNOW_CAP_MAT = new THREE.MeshStandardMaterial({
  color: 0xf1f7fc,
  roughness: 0.85,
  metalness: 0.05,
});
const SHARED_PROP_ACCENT_MAT = new THREE.MeshStandardMaterial({
  color: 0xe11d48,
  roughness: 0.32,
  metalness: 0.3,
});
const SHARED_PROP_BLUE_MAT = new THREE.MeshStandardMaterial({
  color: 0x2563eb,
  roughness: 0.34,
  metalness: 0.35,
});
const SHARED_PROP_WOOD_MAT = new THREE.MeshStandardMaterial({
  color: 0x92400e,
  roughness: 0.78,
  metalness: 0.05,
});
const SHARED_PROP_METAL_MAT = new THREE.MeshStandardMaterial({
  color: 0x334155,
  roughness: 0.35,
  metalness: 0.7,
});
const SHARED_PROP_GLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xfbbf24,
  emissive: 0xf59e0b,
  emissiveIntensity: 0.65,
  roughness: 0.25,
});
const SHARED_PROP_GOLD_MAT = new THREE.MeshStandardMaterial({
  color: 0xf59e0b,
  roughness: 0.28,
  metalness: 0.82,
});
const SHARED_PROP_ICE_MAT = new THREE.MeshStandardMaterial({
  color: 0x93c5fd,
  roughness: 0.16,
  metalness: 0.22,
});
const SHARED_BLDG_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  roughness: 0.45,
  metalness: 0.45,
});
const SHARED_FENCE_MAT = new THREE.MeshStandardMaterial({
  color: 0xe7dfd5,
  roughness: 0.76,
  metalness: 0.04,
});
const SHARED_FLOWER_SOIL_MAT = new THREE.MeshStandardMaterial({
  color: 0x4b3621,
  roughness: 0.95,
  metalness: 0,
});
const SHARED_FLOWER_A = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });
const SHARED_FLOWER_B = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 });
const SHARED_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0xfbbf24,
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
  depthWrite: false,
});

function buildCompositeTree(x: number, z: number, scale: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pineMat = seed % 2 === 0 ? SHARED_PINE_MAT_A : SHARED_PINE_MAT_B;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.4, 8),
    SHARED_TREE_TRUNK_MAT,
  );
  trunk.position.y = 0.7;
  g.add(trunk);

  const tiers = [
    { y: 2.0, r: 1.45, h: 2.0 },
    { y: 3.25, r: 1.15, h: 1.8 },
    { y: 4.35, r: 0.82, h: 1.5 },
  ];
  tiers.forEach((t) => {
    const foliage = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), pineMat);
    foliage.position.y = t.y;
    g.add(foliage);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(t.r * 0.78, t.h * 0.45, 9),
      SHARED_SNOW_CAP_MAT,
    );
    cap.position.y = t.y + t.h * 0.28;
    g.add(cap);
  });

  g.scale.setScalar(scale);
  return g;
}

function buildStreetLamp(x: number, z: number, rotY = 0): { group: THREE.Group; visual: StreetLampVisual } {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  // Base pedestal + tall pole + curved bracket arm
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.55, 8), SHARED_PROP_METAL_MAT);
  base.position.y = 0.275;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.3, 8), SHARED_PROP_METAL_MAT);
  pole.position.y = 2.4;
  g.add(pole);
  addBox(g, 0.95, 0.08, 0.08, 0.45, 4.48, 0, SHARED_PROP_METAL_MAT);
  // Lantern hood
  addBox(g, 0.42, 0.12, 0.32, 0.88, 4.44, 0, SHARED_BLDG_TRIM_MAT);

  // Bulb material switches on when region hits 100% completion
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0xffc864,
    emissiveIntensity: 0.02,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bulbMat);
  bulb.position.set(0.88, 4.28, 0);
  g.add(bulb);

  // Warm ground light pool disc (zero PointLight shader cost, unmistakable visual feedback!)
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffd584,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloMesh = new THREE.Mesh(new THREE.CircleGeometry(2.6, 18), haloMat);
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.set(0.88, 0.065, 0);
  haloMesh.visible = false;
  g.add(haloMesh);

  return { group: g, visual: { bulbMat, haloMesh } };
}

function buildFlowerBed(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  // Timber border frame
  addBox(g, 2.5, 0.26, 1.35, 0, 0.13, 0, SHARED_PROP_WOOD_MAT);
  addBox(g, 2.25, 0.22, 1.12, 0, 0.17, 0, SHARED_FLOWER_SOIL_MAT);
  // Small shrubs & winter blooms revealed when snow melts
  for (let i = -1; i <= 1; i++) {
    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28 + (i === 0 ? 0.06 : 0), 0),
      i === 0 ? SHARED_PINE_MAT_A : SHARED_PINE_MAT_B,
    );
    bush.position.set(i * 0.68, 0.42, 0);
    g.add(bush);
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 6),
      i % 2 === 0 ? SHARED_FLOWER_A : SHARED_FLOWER_B,
    );
    bloom.position.set(i * 0.68 + 0.12, 0.56, 0.12);
    g.add(bloom);
  }
  return g;
}

function buildTrashBin(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  addBox(g, 0.52, 0.78, 0.52, 0, 0.39, 0, SHARED_PROP_METAL_MAT);
  addBox(g, 0.58, 0.1, 0.58, 0, 0.82, 0, SHARED_BLDG_TRIM_MAT);
  addBox(g, 0.24, 0.06, 0.08, 0, 0.9, 0, SHARED_PROP_METAL_MAT);
  return g;
}

function buildCompositeBuilding(
  b: BuildingBlueprint,
  plasterTex: THREE.CanvasTexture,
): {
  group: THREE.Group;
  windowMat: THREE.MeshStandardMaterial;
  roofSnow: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);

  const wallMat = new THREE.MeshStandardMaterial({
    color: b.color,
    map: plasterTex,
    roughness: 0.82,
    metalness: 0.06,
  });
  const trimMat = SHARED_BLDG_TRIM_MAT;
  const roofMat = new THREE.MeshStandardMaterial({
    color: b.roofColor,
    roughness: 0.65,
    metalness: 0.2,
  });
  const snowMat = SHARED_SNOW_CAP_MAT;
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xffc766,
    emissiveIntensity: 0.04,
    roughness: 0.18,
    metalness: 0.4,
  });

  addBox(group, b.width + 0.3, 0.35, b.depth + 0.3, 0, 0.175, 0, trimMat, false, true);
  addBox(group, b.width, b.height, b.depth, 0, 0.35 + b.height * 0.5, 0, wallMat, true, true);

  const floors = Math.max(1, Math.min(5, Math.floor(b.height / 2.8)));
  const cols = Math.max(2, Math.min(4, Math.floor(b.width / 1.8)));
  for (let f = 0; f < floors; f++) {
    const wy = 1.6 + f * 2.55;
    if (wy > b.height - 0.5) break;
    for (let c = 0; c < cols; c++) {
      const wx = ((c + 0.5) / cols - 0.5) * (b.width - 1.2);
      addBox(group, 0.95, 1.15, 0.12, wx, wy, b.depth * 0.5 + 0.03, windowMat);
      addBox(group, 0.95, 1.15, 0.12, wx, wy, -b.depth * 0.5 - 0.03, windowMat);
      addBox(group, 1.08, 0.1, 0.18, wx, wy - 0.6, b.depth * 0.5 + 0.05, trimMat);
    }
  }

  let roofSnow: THREE.Mesh;
  if (b.kind === 'house' || b.kind === 'cabin') {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(b.width, b.depth) * 0.76, 2.2, 4),
      roofMat,
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = b.height + 1.45;
    group.add(roof);
    addBox(group, 0.6, 1.6, 0.6, b.width * 0.25, b.height + 1.4, -b.depth * 0.15, trimMat);

    roofSnow = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(b.width, b.depth) * 0.78, 1.5, 4),
      snowMat,
    );
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = b.height + 1.85;
    group.add(roofSnow);
  } else if (b.kind === 'shop') {
    addBox(group, b.width + 0.4, 0.5, b.depth + 0.4, 0, b.height + 0.5, 0, roofMat);
    addBox(group, b.width - 0.4, 0.28, 1.2, 0, 2.75, b.depth * 0.5 + 0.55, roofMat);
    addBox(group, b.width * 0.7, 0.72, 0.18, 0, b.height - 0.5, b.depth * 0.5 + 0.14, windowMat);
    roofSnow = addBox(group, b.width + 0.15, 0.55, b.depth + 0.15, 0, b.height + 0.95, 0, snowMat);
  } else if (b.kind === 'observatory') {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 1.8, 16), trimMat);
    collar.position.y = b.height + 1.1;
    group.add(collar);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.55, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      roofMat,
    );
    dome.position.y = b.height + 1.9;
    group.add(dome);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 6.2, 10), trimMat);
    mast.position.y = b.height + 6.4;
    group.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), windowMat);
    beacon.position.y = b.height + 9.5;
    group.add(beacon);

    roofSnow = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.35),
      snowMat,
    );
    roofSnow.position.y = b.height + 2.05;
    group.add(roofSnow);
  } else if (b.kind === 'factory') {
    addBox(group, b.width + 0.3, 0.5, b.depth + 0.3, 0, b.height + 0.55, 0, roofMat);
    for (let s = -1; s <= 1; s += 2) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 5.5, 12), trimMat);
      stack.position.set(s * 2.6, b.height + 3.0, -1.6);
      group.add(stack);
    }
    roofSnow = addBox(group, b.width + 0.1, 0.65, b.depth + 0.1, 0, b.height + 1.05, 0, snowMat);
  } else {
    addBox(group, b.width + 0.3, 0.65, b.depth + 0.3, 0, b.height + 0.6, 0, roofMat);
    addBox(group, b.width * 0.5, 1.8, b.depth * 0.5, 0, b.height + 1.7, 0, trimMat);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.8, 8), trimMat);
    spire.position.y = b.height + 4.3;
    group.add(spire);
    roofSnow = addBox(group, b.width + 0.1, 0.65, b.depth + 0.1, 0, b.height + 1.15, 0, snowMat);
  }

  return { group, windowMat, roofSnow };
}

/**
 * Adds shape-following BackSide silhouette outline clones (+ subtle snow-piercing rim)
 * to every mesh inside `bodyGroup` so items and special structures show unmistakable
 * rarity outlines matching their 3D silhouette even when partially buried in snow.
 */
function attachRarityOutline(
  bodyGroup: THREE.Group,
  rarity: ItemRarity,
  hullScale = 1.11,
  disposables: Array<THREE.BufferGeometry | THREE.Material>,
): { outlineMat: THREE.MeshBasicMaterial; xrayRimMat: THREE.MeshBasicMaterial } {
  const spec = RARITY_MAP[rarity];
  const outlineMat = new THREE.MeshBasicMaterial({
    color: spec.outlineHex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const xrayRimMat = new THREE.MeshBasicMaterial({
    color: spec.outlineHex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  });
  disposables.push(outlineMat, xrayRimMat);

  const sourceMeshes: THREE.Mesh[] = [];
  bodyGroup.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      sourceMeshes.push(child as THREE.Mesh);
    }
  });

  const outlineGroup = new THREE.Group();
  const xrayGroup = new THREE.Group();

  for (const m of sourceMeshes) {
    const hull = new THREE.Mesh(m.geometry, outlineMat);
    hull.position.copy(m.position);
    hull.rotation.copy(m.rotation);
    hull.scale.copy(m.scale).multiplyScalar(hullScale);
    outlineGroup.add(hull);

    const rim = new THREE.Mesh(m.geometry, xrayRimMat);
    rim.position.copy(m.position);
    rim.rotation.copy(m.rotation);
    rim.scale.copy(m.scale).multiplyScalar(hullScale * 0.97);
    rim.renderOrder = 10;
    xrayGroup.add(rim);
  }

  bodyGroup.add(outlineGroup);
  bodyGroup.add(xrayGroup);
  return { outlineMat, xrayRimMat };
}

function buildSpecialItemProp(
  item: SpecialItemBlueprint,
  seed: number,
  disposables: Array<THREE.BufferGeometry | THREE.Material>,
): SpecialItemVisual {
  const raritySpec = RARITY_MAP[item.rarity];
  const g = new THREE.Group();
  g.position.set(item.x, 0.56, item.z);

  const bodyGroup = new THREE.Group();
  g.add(bodyGroup);

  const accentMat = new THREE.MeshStandardMaterial({
    color: raritySpec.outlineHex,
    emissive: raritySpec.outlineHex,
    emissiveIntensity: 0.45 + raritySpec.glowStrength * 0.35,
    roughness: 0.22,
    metalness: 0.45,
  });
  disposables.push(accentMat);

  if (item.kind === 'part') {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12), SHARED_PROP_METAL_MAT);
    coil.rotation.z = Math.PI / 2;
    bodyGroup.add(coil);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16), SHARED_PROP_GOLD_MAT);
    ringA.rotation.y = Math.PI / 2;
    ringA.position.x = -0.14;
    bodyGroup.add(ringA);
    const ringB = ringA.clone();
    ringB.position.x = 0.14;
    bodyGroup.add(ringB);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), accentMat);
    bodyGroup.add(core);
  } else if (item.kind === 'core') {
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), accentMat);
    bodyGroup.add(crystal);
    const orbitA = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 18), SHARED_PROP_METAL_MAT);
    orbitA.rotation.x = Math.PI / 3;
    bodyGroup.add(orbitA);
    const orbitB = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 18), SHARED_PROP_GOLD_MAT);
    orbitB.rotation.y = Math.PI / 3;
    bodyGroup.add(orbitB);
  } else if (item.kind === 'relic') {
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), accentMat);
    prism.scale.set(0.85, 1.35, 0.85);
    bodyGroup.add(prism);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 20), SHARED_PROP_GOLD_MAT);
    halo.rotation.x = Math.PI / 2;
    bodyGroup.add(halo);
    addBox(bodyGroup, 0.24, 0.14, 0.24, 0, -0.34, 0, SHARED_BLDG_TRIM_MAT);
  } else if (item.kind === 'supply') {
    addBox(bodyGroup, 0.56, 0.36, 0.42, 0, 0, 0, SHARED_PROP_WOOD_MAT);
    addBox(bodyGroup, 0.6, 0.08, 0.46, 0, 0.16, 0, SHARED_PROP_METAL_MAT);
    addBox(bodyGroup, 0.14, 0.16, 0.48, 0, 0.04, 0, accentMat);
  } else if (item.kind === 'cache') {
    addBox(bodyGroup, 0.64, 0.38, 0.48, 0, 0, 0, SHARED_BLDG_TRIM_MAT);
    addBox(bodyGroup, 0.68, 0.08, 0.52, 0, 0.17, 0, SHARED_PROP_GOLD_MAT);
    addBox(bodyGroup, 0.42, 0.1, 0.51, 0, 0.02, 0, accentMat);
  } else {
    // device
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.24, 12), SHARED_PROP_METAL_MAT);
    bodyGroup.add(base);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.44, 10), SHARED_BLDG_TRIM_MAT);
    rod.position.y = 0.28;
    bodyGroup.add(rod);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), accentMat);
    beacon.position.y = 0.52;
    bodyGroup.add(beacon);
  }

  const { outlineMat, xrayRimMat } = attachRarityOutline(bodyGroup, item.rarity, 1.15, disposables);

  // Subtle rarity floor glow ring (scaled by proximity)
  const auraMat = new THREE.MeshBasicMaterial({
    color: raritySpec.outlineHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  disposables.push(auraMat);
  const auraMesh = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.68, 22), auraMat);
  auraMesh.rotation.x = -Math.PI / 2;
  auraMesh.position.y = -0.46;
  g.add(auraMesh);

  let mythicRing: THREE.Mesh | undefined;
  if (item.rarity === 'mythic' || item.rarity === 'legendary') {
    mythicRing = new THREE.Mesh(
      new THREE.TorusGeometry(item.rarity === 'mythic' ? 0.62 : 0.52, 0.032, 8, 24),
      auraMat,
    );
    mythicRing.rotation.x = Math.PI * 0.38;
    g.add(mythicRing);
  }

  return {
    spec: item,
    group: g,
    bodyGroup,
    outlineMat,
    xrayRimMat,
    auraMesh,
    auraMat,
    mythicRing,
    pickupAnim: -1,
    particleAccum: 0,
    seed,
  };
}

function buildWorldObjectProp(
  ho: HiddenObjectBlueprint,
  disposables: Array<THREE.BufferGeometry | THREE.Material>,
): WorldObjectVisual {
  const g = new THREE.Group();
  g.position.set(ho.x, 0, ho.z);
  const bodyGroup = new THREE.Group();
  g.add(bodyGroup);

  const accentMat = ho.id.includes('yard') ? SHARED_PROP_BLUE_MAT : SHARED_PROP_ACCENT_MAT;
  const woodMat = SHARED_PROP_WOOD_MAT;
  const metalMat = SHARED_PROP_METAL_MAT;
  const glowMat = SHARED_PROP_GLOW_MAT;
  let statusLightMat: THREE.MeshStandardMaterial | undefined;

  if (ho.kind === 'mailbox') {
    addBox(bodyGroup, 0.14, 1.05, 0.14, 0, 0.525, 0, woodMat);
    addBox(bodyGroup, 0.42, 0.34, 0.56, 0, 1.18, 0, SHARED_PROP_ACCENT_MAT);
    addBox(bodyGroup, 0.04, 0.22, 0.12, 0.23, 1.24, 0.1, glowMat);
  } else if (ho.kind === 'car') {
    addBox(bodyGroup, 1.85, 0.62, 3.2, 0, 0.56, 0, accentMat);
    addBox(bodyGroup, 1.56, 0.54, 1.62, 0, 1.12, -0.14, metalMat);
    for (const wx of [-0.92, 0.92]) {
      for (const wz of [-1.02, 1.02]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12),
          SHARED_BLDG_TRIM_MAT,
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.32, wz);
        bodyGroup.add(wheel);
      }
    }
    addBox(bodyGroup, 0.35, 0.16, 0.08, -0.58, 0.62, 1.62, glowMat);
    addBox(bodyGroup, 0.35, 0.16, 0.08, 0.58, 0.62, 1.62, glowMat);
  } else if (ho.kind === 'chest') {
    addBox(bodyGroup, 1.15, 0.64, 0.78, 0, 0.32, 0, woodMat);
    addBox(bodyGroup, 1.2, 0.14, 0.82, 0, 0.66, 0, SHARED_PROP_GOLD_MAT);
    addBox(bodyGroup, 0.24, 0.22, 0.1, 0, 0.52, 0.42, glowMat);
  } else if (ho.kind === 'entrance') {
    addBox(bodyGroup, 0.24, 2.2, 0.24, -1.0, 1.1, 0, metalMat);
    addBox(bodyGroup, 0.24, 2.2, 0.24, 1.0, 1.1, 0, metalMat);
    addBox(bodyGroup, 2.35, 0.28, 0.55, 0, 2.28, 0, SHARED_PROP_ICE_MAT);
    addBox(bodyGroup, 1.65, 0.08, 0.6, 0, 0.06, 0, glowMat);
  } else if (ho.kind === 'snow_mound') {
    const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), SHARED_SNOW_CAP_MAT);
    mound.scale.set(1.25, 0.72, 1.15);
    mound.position.y = 0.52;
    bodyGroup.add(mound);
    addBox(bodyGroup, 0.62, 0.45, 0.52, 0.35, 0.45, 0.42, woodMat);
    addBox(bodyGroup, 0.18, 0.16, 0.18, 0.35, 0.74, 0.42, glowMat);
  } else if (ho.kind === 'pipe') {
    const pipeA = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.2, 12), metalMat);
    pipeA.rotation.z = Math.PI / 2;
    pipeA.position.set(0, 0.62, 0);
    bodyGroup.add(pipeA);
    const supportL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.62, 0.45), SHARED_BLDG_TRIM_MAT);
    supportL.position.set(-0.75, 0.31, 0);
    bodyGroup.add(supportL);
    const supportR = supportL.clone();
    supportR.position.x = 0.75;
    bodyGroup.add(supportR);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16), SHARED_PROP_ACCENT_MAT);
    wheel.position.set(0, 1.02, 0);
    bodyGroup.add(wheel);
  } else if (ho.kind === 'power_facility') {
    statusLightMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    addBox(bodyGroup, 1.65, 1.45, 1.25, 0, 0.725, 0, metalMat);
    addBox(bodyGroup, 1.75, 0.16, 1.35, 0, 1.5, 0, SHARED_BLDG_TRIM_MAT);
    for (const bx of [-0.45, 0.45]) {
      const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.65, 10), SHARED_PROP_ICE_MAT);
      bush.position.set(bx, 1.88, 0);
      bodyGroup.add(bush);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), statusLightMat);
    orb.position.set(0, 2.1, 0);
    bodyGroup.add(orb);
  } else {
    // abandoned_gear
    addBox(bodyGroup, 0.95, 0.56, 0.68, 0, 0.28, 0, SHARED_PROP_GOLD_MAT);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.75, 12), metalMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.55, 0.42, 0);
    bodyGroup.add(barrel);
    addBox(bodyGroup, 0.24, 0.2, 0.24, -0.22, 0.66, 0, glowMat);
  }

  const rarity = ho.rarity ?? 'uncommon';
  const { outlineMat, xrayRimMat } = attachRarityOutline(bodyGroup, rarity, 1.07, disposables);

  // Ground halo ring visible when snow around object is cleared & unclaimed
  const readyRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.42, 24), SHARED_RING_MAT);
  readyRing.rotation.x = -Math.PI / 2;
  readyRing.position.y = 0.08;
  readyRing.visible = false;
  g.add(readyRing);

  return {
    spec: ho,
    group: g,
    readyRing,
    statusLightMat,
    outlineMat,
    xrayRimMat,
    particleAccum: 0,
  };
}

function buildAutoDrone(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffa94d,
    emissive: 0xff7a00,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), bodyMat);
  core.scale.set(1.2, 0.65, 1.2);
  g.add(core);

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.07), darkMat);
    arm.position.set(Math.cos(angle) * 0.36, 0.06, Math.sin(angle) * 0.36);
    arm.rotation.y = -angle;
    g.add(arm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), darkMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(Math.cos(angle) * 0.65, 0.09, Math.sin(angle) * 0.65);
    g.add(ring);
  }

  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.16, 12), glowMat);
  emitter.position.y = -0.22;
  g.add(emitter);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffa94d,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.8, 14, 1, true), beamMat);
  beam.position.y = -2.15;
  g.add(beam);

  g.visible = false;
  return g;
}

export function buildWhiteoutWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  state: SaveState,
): WorldRefs {
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const staticColliders: AABB[] = [];

  // =========================================================================
  // 1. CONTINUOUS OUTDOOR TERRAIN, NATURAL HOME YARD & 6 REGIONAL DISTRICTS
  // =========================================================================
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.snowColor,
    bumpMap: textures.snowBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.02,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.02;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassColor,
    roughness: 0.9,
    metalness: 0,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltColor,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.03,
    roughness: 0.78,
    metalness: 0.05,
  });
  const alleyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.alleyColor,
    roughness: 0.82,
    metalness: 0.04,
  });
  const parkingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.parkingColor,
    roughness: 0.76,
    metalness: 0.05,
  });
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plazaColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const alpineMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Base terrain pads per region
  const padDefs: Array<{ x: number; z: number; w: number; d: number; mat: THREE.Material }> = [
    { x: 0, z: 15.5, w: 26, d: 21, mat: grassMat }, // Home Yard lawn
    { x: 25.0, z: 9.25, w: 23, d: 31, mat: grassMat }, // Residential lawns
    { x: 0, z: 36.5, w: 33, d: 21, mat: plazaMat }, // Commercial district
    { x: -25.0, z: 9.25, w: 23, d: 31, mat: plazaMat }, // Downtown concrete
    { x: -21, z: -20, w: 27, d: 25, mat: alpineMat }, // Industrial tarmac
    { x: 12, z: -21, w: 37, d: 27, mat: alpineMat }, // Mountain alpine rock
  ];
  padDefs.forEach((p) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), p.mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, 0.015, p.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // --- NATURAL HOME YARD SEQUENCE (NO HIGHWAY IN FRONT OF THE HOUSE!) ---
  // Stepping-stone garden path from porch steps (z=8.1) to garden gate (z=14.3)
  for (let sz = 8.7; sz <= 13.7; sz += 1.0) {
    addBox(scene, 1.75, 0.04, 0.68, 0, 0.035, sz, plazaMat, false, true);
  }
  // Private Home Driveway & Parking Space (east side outside the front fence, z=14.5..21.6)
  const drivewayMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 7.2), alleyMat);
  drivewayMesh.rotation.x = -Math.PI / 2;
  drivewayMesh.position.set(7.4, 0.036, 18.1);
  drivewayMesh.receiveShadow = true;
  scene.add(drivewayMesh);

  // Narrow residential alley connecting garden gate (z=14.3) down to the neighborhood street (z=22.4)
  const alleyMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 8.2), alleyMat);
  alleyMesh.rotation.x = -Math.PI / 2;
  alleyMesh.position.set(0, 0.038, 18.4);
  alleyMesh.receiveShadow = true;
  scene.add(alleyMesh);

  // Large Commercial District Parking Lot (distinctive environment for Region 3)
  const commParking = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 11.5), parkingMat);
  commParking.rotation.x = -Math.PI / 2;
  commParking.position.set(0, 0.042, 38.8);
  commParking.receiveShadow = true;
  scene.add(commParking);

  // Neighborhood Connecting Roads (well away from the house front yard!)
  const roadDefs: Array<{ x: number; z: number; w: number; d: number; rotY?: number }> = [
    // Neighborhood connecting street at z = 23.2 (Residential <-> Home Alley <-> Downtown)
    { x: 0, z: 23.2, w: 72, d: 4.4, rotY: Math.PI / 2 },
    // Residential internal avenue
    { x: 17.5, z: 9.0, w: 4.4, d: 30 },
    // Commercial entry avenue south of connecting street
    { x: 0, z: 30.0, w: 4.8, d: 13 },
    // Downtown grand avenue & cross street
    { x: -18.5, z: 1.0, w: 5.0, d: 48 },
    { x: -24.5, z: 9.5, w: 22, d: 4.8, rotY: Math.PI / 2 },
    // Industrial haul road
    { x: -20.5, z: -14.0, w: 24, d: 4.8, rotY: Math.PI / 2 },
    // Mountain access pass
    { x: 4.0, z: -18.0, w: 4.8, d: 26 },
  ];
  roadDefs.forEach((r) => {
    const roadGeo = new THREE.PlaneGeometry(r.rotY ? r.d : r.w, r.rotY ? r.w : r.d);
    const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
    roadMesh.rotation.x = -Math.PI / 2;
    if (r.rotY) roadMesh.rotation.z = r.rotY;
    roadMesh.position.set(r.x, 0.045, r.z);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);
  });

  // --- HOME YARD RESIDENTIAL DETAILS: FLOWERBEDS, PICKET FENCE + OPEN GATE, TRASH BIN ---
  scene.add(buildFlowerBed(-4.2, 10.6));
  scene.add(buildFlowerBed(4.2, 10.6));
  scene.add(buildTrashBin(2.65, 14.9));

  // Wooden Picket Fence enclosing the private front yard (z = 14.2) with wide open gate at x: -1.7..1.7
  const buildFenceSegment = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const seg = new THREE.Group();
    seg.position.set((x1 + x2) * 0.5, 0, (z1 + z2) * 0.5);
    seg.rotation.y = angle;
    // Two horizontal rails
    addBox(seg, 0.1, 0.09, length, 0, 0.42, 0, SHARED_FENCE_MAT);
    addBox(seg, 0.1, 0.09, length, 0, 0.88, 0, SHARED_FENCE_MAT);
    // Vertical fence pickets
    const posts = Math.max(2, Math.floor(length / 0.55));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts - 0.5;
      const isEnd = i === 0 || i === posts;
      addBox(
        seg,
        isEnd ? 0.18 : 0.09,
        isEnd ? 1.18 : 1.02,
        isEnd ? 0.18 : 0.12,
        0,
        isEnd ? 0.59 : 0.51,
        t * length,
        isEnd ? SHARED_PROP_WOOD_MAT : SHARED_FENCE_MAT,
      );
    }
    scene.add(seg);
  };

  buildFenceSegment(-10.5, 14.2, -1.7, 14.2); // Front-left fence
  buildFenceSegment(1.7, 14.2, 10.5, 14.2); // Front-right fence
  buildFenceSegment(-10.5, 6.2, -10.5, 14.2); // Side-west yard fence
  buildFenceSegment(10.5, 6.2, 10.5, 14.2); // Side-east yard fence

  // Decorative open gate leaves swung inward beside the gate posts
  addBox(scene, 0.1, 0.96, 1.35, -1.75, 0.5, 13.45, SHARED_PROP_WOOD_MAT);
  addBox(scene, 0.1, 0.96, 1.35, 1.75, 0.5, 13.45, SHARED_PROP_WOOD_MAT);

  // Fence collision boxes (keeping open walk-through gate x: -1.65..1.65!)
  staticColliders.push(
    { minX: -10.7, maxX: -1.7, minZ: 14.0, maxZ: 14.45, tag: 'yard_fence_fl' },
    { minX: 1.7, maxX: 10.7, minZ: 14.0, maxZ: 14.45, tag: 'yard_fence_fr' },
    { minX: -10.7, maxX: -10.3, minZ: 6.2, maxZ: 14.4, tag: 'yard_fence_w' },
    { minX: 10.3, maxX: 10.7, minZ: 6.2, maxZ: 14.4, tag: 'yard_fence_e' },
  );

  // --- REGION-SPECIFIC 3D LANDMARKS & ENVIRONMENTAL PROPS ---
  // Industrial Storage Silos (North-West Industrial Zone)
  for (let s = 0; s < 2; s++) {
    const silo = new THREE.Group();
    silo.position.set(-30.5, 0, -16 - s * 6.5);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 6.2, 14),
      SHARED_PROP_METAL_MAT,
    );
    body.position.y = 3.1;
    silo.add(body);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      SHARED_SNOW_CAP_MAT,
    );
    cap.position.y = 6.15;
    silo.add(cap);
    scene.add(silo);
    staticColliders.push({
      minX: -32.8,
      maxX: -28.2,
      minZ: -18.3 - s * 6.5,
      maxZ: -13.7 - s * 6.5,
      tag: `ind_silo_${s}`,
    });
  }

  // Alpine Glacial Ice Spires & Boulders (North-East Mountain Zone)
  const glacierCoords: Array<[number, number, number]> = [
    [25, -12, 1.3],
    [11, -29, 1.6],
    [-2, -21, 1.2],
    [26, -26, 1.5],
  ];
  glacierCoords.forEach(([gx, gz, sc]) => {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4 * sc, 4.2 * sc, 6), SHARED_PROP_ICE_MAT);
    spire.position.set(gx, 2.0 * sc, gz);
    scene.add(spire);
  });

  // Distant Mountain Ridges around perimeter (natural horizon boundary)
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0xb7cadc,
    roughness: 0.9,
    metalness: 0.05,
  });
  const ridgeSnowMat = new THREE.MeshStandardMaterial({
    color: 0xecf5fc,
    roughness: 0.85,
    metalness: 0.04,
  });
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const dist = 78 + (i % 3) * 14;
    const h = 24 + ((i * 19) % 26);
    const rad = 18 + (i % 4) * 5;
    const mGroup = new THREE.Group();
    mGroup.position.set(Math.cos(angle) * dist, -0.5, Math.sin(angle) * dist);
    const base = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), ridgeMat);
    base.position.y = h * 0.5;
    mGroup.add(base);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.52, h * 0.48, 7), ridgeSnowMat);
    peak.position.y = h * 0.78;
    mGroup.add(peak);
    scene.add(mGroup);
  }

  // Scattered snow-laden pine trees (including small yard trees beside the house!)
  const treeCoords: Array<[number, number, number]> = [
    [-8.5, 8.2, 0.72],
    [8.6, 8.5, 0.75],
    [-11.8, 19.2, 0.92],
    [12.2, 12.0, 0.9],
    [-15, -8, 1.15],
    [15, -9, 0.95],
    [33, 19, 1.2],
    [34, -4, 1.1],
    [-34, 22, 1.2],
    [-33, -28, 1.1],
    [26, -31, 1.3],
    [10, -32, 1.15],
    [-18, 41, 1.15],
    [18, 41, 1.2],
  ];
  const swayProps: SwayPropRef[] = [];
  treeCoords.forEach(([tx, tz, sc], idx) => {
    const tree = buildCompositeTree(tx, tz, sc, idx);
    scene.add(tree);
    swayProps.push({ obj: tree, phase: idx * 0.9, amp: 0.065 });
  });

  // --- STREETLAMPS ACROSS ALL 6 REGIONS (SWITCH ON AT 100% REGION RECOVERY!) ---
  const streetLampVisuals = new Map<RegionId, StreetLampVisual[]>();
  const lampSpecs: Array<{ regionId: RegionId; x: number; z: number; rotY: number }> = [
    { regionId: 'home_yard', x: -2.4, z: 20.5, rotY: 0 },
    { regionId: 'home_yard', x: 3.4, z: 20.5, rotY: Math.PI },
    { regionId: 'residential', x: 15.2, z: 16.0, rotY: 0 },
    { regionId: 'residential', x: 15.2, z: 4.5, rotY: 0 },
    { regionId: 'residential', x: 28.5, z: 11.5, rotY: Math.PI },
    { regionId: 'commercial', x: -6.2, z: 31.0, rotY: 0 },
    { regionId: 'commercial', x: 6.2, z: 31.0, rotY: Math.PI },
    { regionId: 'commercial', x: -6.2, z: 43.0, rotY: 0 },
    { regionId: 'commercial', x: 6.2, z: 43.0, rotY: Math.PI },
    { regionId: 'downtown', x: -15.5, z: 15.5, rotY: Math.PI },
    { regionId: 'downtown', x: -15.5, z: 3.5, rotY: Math.PI },
    { regionId: 'downtown', x: -22.0, z: 11.8, rotY: 0 },
    { regionId: 'industrial', x: -12.5, z: -16.5, rotY: Math.PI },
    { regionId: 'industrial', x: -22.5, z: -11.5, rotY: 0 },
    { regionId: 'mountain', x: 1.5, z: -15.5, rotY: 0 },
    { regionId: 'mountain', x: 12.5, z: -18.5, rotY: Math.PI },
  ];
  lampSpecs.forEach((spec, idx) => {
    const built = buildStreetLamp(spec.x, spec.z, spec.rotY);
    scene.add(built.group);
    swayProps.push({ obj: built.group, phase: idx * 0.7 + 1.5, amp: 0.024 });
    const list = streetLampVisuals.get(spec.regionId) ?? [];
    list.push(built.visual);
    streetLampVisuals.set(spec.regionId, list);
  });

  // =========================================================================
  // 2. COZY PLAYER HOUSE (WARM INTERIOR, WINDOWS, FRAMED DOOR & PORCH STAIRS)
  // =========================================================================
  const houseGroup = new THREE.Group();
  scene.add(houseGroup);

  const woodFloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    bumpMap: textures.woodBump,
    bumpScale: 0.035,
    roughness: 0.62,
    metalness: 0.06,
  });
  const wallIntMat = new THREE.MeshStandardMaterial({
    color: 0xf5ede0,
    map: textures.plasterColor,
    roughness: 0.86,
    metalness: 0.02,
  });
  const wallExtMat = new THREE.MeshStandardMaterial({
    color: 0x7c5439,
    roughness: 0.82,
    metalness: 0.05,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4a3121,
    roughness: 0.65,
    metalness: 0.08,
  });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x3b6080,
    roughness: 0.92,
    metalness: 0,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0xb84a39,
    roughness: 0.9,
    metalness: 0,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf8f4ec,
    roughness: 0.85,
    metalness: 0.02,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.22,
    roughness: 0.1,
    metalness: 0.15,
    depthWrite: false,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const heaterGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff6b2b,
    emissive: 0xff5500,
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  const phoneScreenMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 1.35,
    roughness: 0.15,
  });

  // House elevated floor (+0.16 top) & Front Porch Deck + 3 Grounded Porch Steps!
  addBox(houseGroup, 13.0, 0.16, 11.0, 0, 0.08, 0, woodFloorMat, false, true);
  // Porch deck + railings + steps stepping down to the garden walkway
  addBox(houseGroup, 5.0, 0.16, 1.8, 0, 0.08, 6.4, darkWoodMat, false, true);
  addBox(houseGroup, 2.8, 0.12, 0.36, 0, 0.06, 7.46, darkWoodMat, false, true); // Step 1
  addBox(houseGroup, 2.9, 0.08, 0.36, 0, 0.04, 7.82, darkWoodMat, false, true); // Step 2
  addBox(houseGroup, 3.0, 0.04, 0.36, 0, 0.02, 8.16, darkWoodMat, false, true); // Step 3
  // Porch posts & railings flanking the stairs
  addBox(houseGroup, 0.16, 2.6, 0.16, -2.35, 1.4, 7.2, darkWoodMat);
  addBox(houseGroup, 0.16, 2.6, 0.16, 2.35, 1.4, 7.2, darkWoodMat);
  addBox(houseGroup, 5.2, 0.18, 2.1, 0, 2.75, 6.45, wallExtMat); // Porch overhang awning
  addBox(houseGroup, 0.9, 0.08, 0.1, -1.9, 0.92, 7.2, SHARED_FENCE_MAT);
  addBox(houseGroup, 0.9, 0.08, 0.1, 1.9, 0.92, 7.2, SHARED_FENCE_MAT);

  const wallH = 3.8;
  const wallT = 0.28;

  // Back wall (North, z = -5.5) with wide window
  addBox(houseGroup, 4.2, wallH, wallT, -4.4, wallH / 2 + 0.08, -5.5, wallIntMat);
  addBox(houseGroup, 4.2, wallH, wallT, 4.4, wallH / 2 + 0.08, -5.5, wallIntMat);
  addBox(houseGroup, 4.6, 1.0, wallT, 0, 0.58, -5.5, wallIntMat);
  addBox(houseGroup, 4.6, 0.9, wallT, 0, 3.43, -5.5, wallIntMat);
  addBox(houseGroup, 4.6, 1.9, 0.06, 0, 2.03, -5.5, glassMat);
  addBox(houseGroup, 0.08, 1.9, 0.14, 0, 2.03, -5.5, darkWoodMat);

  // Left wall (West, x = -6.5) with bedroom window
  addBox(houseGroup, wallT, wallH, 4.0, -6.5, wallH / 2 + 0.08, -3.5, wallIntMat);
  addBox(houseGroup, wallT, wallH, 4.0, -6.5, wallH / 2 + 0.08, 3.5, wallIntMat);
  addBox(houseGroup, wallT, 1.05, 3.0, -6.5, 0.6, 0, wallIntMat);
  addBox(houseGroup, wallT, 0.95, 3.0, -6.5, 3.4, 0, wallIntMat);
  addBox(houseGroup, 0.06, 1.8, 3.0, -6.5, 2.0, 0, glassMat);

  // Right wall (East, x = 6.5) with kitchen/living window
  addBox(houseGroup, wallT, wallH, 4.0, 6.5, wallH / 2 + 0.08, -3.5, wallIntMat);
  addBox(houseGroup, wallT, wallH, 4.0, 6.5, wallH / 2 + 0.08, 3.5, wallIntMat);
  addBox(houseGroup, wallT, 1.05, 3.0, 6.5, 0.6, 0, wallIntMat);
  addBox(houseGroup, wallT, 0.95, 3.0, 6.5, 3.4, 0, wallIntMat);
  addBox(houseGroup, 0.06, 1.8, 3.0, 6.5, 2.0, 0, glassMat);

  // Front wall (South, z = 5.5) with FRAMED DOORWAY at x: -1.1..1.1 and flanking windows
  addBox(houseGroup, 2.0, wallH, wallT, -5.5, wallH / 2 + 0.08, 5.5, wallIntMat);
  addBox(houseGroup, 1.2, wallH, wallT, -1.7, wallH / 2 + 0.08, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 1.0, wallT, -3.4, 0.58, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 0.9, wallT, -3.4, 3.43, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 1.9, 0.06, -3.4, 2.03, 5.5, glassMat);

  addBox(houseGroup, 2.0, wallH, wallT, 5.5, wallH / 2 + 0.08, 5.5, wallIntMat);
  addBox(houseGroup, 1.2, wallH, wallT, 1.7, wallH / 2 + 0.08, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 1.0, wallT, 3.4, 0.58, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 0.9, wallT, 3.4, 3.43, 5.5, wallIntMat);
  addBox(houseGroup, 2.2, 1.9, 0.06, 3.4, 2.03, 5.5, glassMat);

  addBox(houseGroup, 2.2, 1.15, wallT, 0, 3.3, 5.5, wallIntMat);
  addBox(houseGroup, 0.14, 2.65, 0.34, -1.08, 1.48, 5.5, darkWoodMat);
  addBox(houseGroup, 0.14, 2.65, 0.34, 1.08, 1.48, 5.5, darkWoodMat);
  addBox(houseGroup, 2.3, 0.14, 0.34, 0, 2.78, 5.5, darkWoodMat);

  // Hinged Front Door
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-1.0, 0.16, 5.5);
  addBox(frontDoorPivot, 2.0, 2.58, 0.12, 1.0, 1.29, 0, wallExtMat, true, true);
  addBox(frontDoorPivot, 1.5, 0.9, 0.15, 1.0, 1.9, 0, glassMat);
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.85,
  });
  addBox(frontDoorPivot, 0.18, 0.05, 0.24, 1.76, 1.18, 0, brassMat);
  houseGroup.add(frontDoorPivot);

  // Ceiling, exposed wood beams & pitched snow-free cozy roof
  addBox(houseGroup, 13.4, 0.2, 11.4, 0, wallH + 0.16, 0, wallIntMat);
  for (let bz = -3.6; bz <= 3.6; bz += 2.4) {
    addBox(houseGroup, 12.8, 0.22, 0.22, 0, wallH - 0.02, bz, darkWoodMat);
  }
  const houseRoof = new THREE.Mesh(
    new THREE.ConeGeometry(10.2, 3.6, 4),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.65, metalness: 0.12 }),
  );
  houseRoof.rotation.y = Math.PI / 4;
  houseRoof.position.set(0, wallH + 2.0, 0);
  houseGroup.add(houseRoof);

  for (const cx of [-6.58, 6.58]) {
    for (const cz of [-5.58, 5.58]) {
      addBox(houseGroup, 0.28, wallH + 0.12, 0.28, cx, wallH / 2 + 0.1, cz, darkWoodMat);
    }
  }
  addBox(houseGroup, 13.5, 0.22, 0.22, 0, wallH + 0.14, 5.65, darkWoodMat);
  addBox(houseGroup, 13.5, 0.22, 0.22, 0, wallH + 0.14, -5.65, darkWoodMat);
  addBox(houseGroup, 0.22, 0.22, 11.5, -6.65, wallH + 0.14, 0, darkWoodMat);
  addBox(houseGroup, 0.22, 0.22, 11.5, 6.65, wallH + 0.14, 0, darkWoodMat);
  addBox(houseGroup, 0.28, 0.34, 0.28, 0, 3.12, 5.82, heaterGlowMat);

  // Sleep-ending dynamic snow pile outside bedroom window
  const sleepSnowPile = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.4, 4.0),
    new THREE.MeshStandardMaterial({ color: 0xe2eef8, roughness: 0.9 }),
  );
  sleepSnowPile.position.set(-7.35, 0.05, 0);
  sleepSnowPile.scale.set(1, 0.01, 1);
  sleepSnowPile.visible = false;
  scene.add(sleepSnowPile);

  // --- BEDROOM ZONE ---
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-4.6, 0.16, -3.4);
  addBox(bedGroup, 2.3, 0.35, 2.8, 0, 0.175, 0, darkWoodMat);
  addBox(bedGroup, 2.15, 0.32, 2.65, 0, 0.48, 0, creamMat);
  addBox(bedGroup, 2.2, 0.18, 1.75, 0, 0.66, 0.42, blanketMat);
  addBox(bedGroup, 0.85, 0.16, 0.48, -0.48, 0.68, -0.95, creamMat);
  addBox(bedGroup, 0.85, 0.16, 0.48, 0.48, 0.68, -0.95, creamMat);
  addBox(bedGroup, 2.35, 1.15, 0.16, 0, 0.68, -1.4, darkWoodMat);
  houseGroup.add(bedGroup);

  const standGroup = new THREE.Group();
  standGroup.position.set(-2.95, 0.16, -4.35);
  addBox(standGroup, 0.72, 0.62, 0.62, 0, 0.31, 0, darkWoodMat);
  addBox(standGroup, 0.14, 0.025, 0.26, -0.1, 0.64, 0.06, metalMat);
  addBox(standGroup, 0.12, 0.01, 0.22, -0.1, 0.655, 0.06, phoneScreenMat);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.24, 12), metalMat);
  lampBase.position.set(0.16, 0.74, -0.08);
  standGroup.add(lampBase);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, 0.22, 14),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.7,
      roughness: 0.7,
    }),
  );
  lampShade.position.set(0.16, 0.96, -0.08);
  standGroup.add(lampShade);
  houseGroup.add(standGroup);

  // --- LIVING ROOM ZONE ---
  addBox(
    houseGroup,
    3.8,
    0.03,
    2.6,
    1.8,
    0.18,
    -0.4,
    new THREE.MeshStandardMaterial({ color: 0x7f4f3e, roughness: 0.95 }),
  );
  const sofa = new THREE.Group();
  sofa.position.set(2.4, 0.16, -2.1);
  addBox(sofa, 2.6, 0.45, 0.95, 0, 0.225, 0, fabricMat);
  addBox(sofa, 2.6, 0.65, 0.24, 0, 0.65, -0.38, fabricMat);
  addBox(sofa, 0.24, 0.52, 0.95, -1.2, 0.48, 0, fabricMat);
  addBox(sofa, 0.24, 0.52, 0.95, 1.2, 0.48, 0, fabricMat);
  houseGroup.add(sofa);

  const cTable = new THREE.Group();
  cTable.position.set(1.8, 0.16, -0.4);
  addBox(cTable, 1.5, 0.08, 0.85, 0, 0.42, 0, darkWoodMat);
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.32, 0.32]) {
      addBox(cTable, 0.07, 0.4, 0.07, lx, 0.2, lz, darkWoodMat);
    }
  }
  houseGroup.add(cTable);

  const heater = new THREE.Group();
  heater.position.set(5.4, 0.16, -0.5);
  addBox(heater, 0.42, 0.72, 0.85, 0, 0.36, 0, metalMat);
  addBox(heater, 0.06, 0.44, 0.62, -0.22, 0.38, 0, heaterGlowMat);
  houseGroup.add(heater);

  // --- KITCHEN ZONE ---
  const kitchen = new THREE.Group();
  kitchen.position.set(5.55, 0.16, -3.55);
  addBox(kitchen, 1.1, 0.92, 3.2, 0, 0.46, 0, creamMat);
  addBox(kitchen, 1.16, 0.08, 3.26, 0, 0.95, 0, darkWoodMat);
  addBox(kitchen, 0.62, 0.06, 0.78, -0.05, 0.98, 0.35, metalMat);
  addBox(kitchen, 0.06, 0.32, 0.06, 0.28, 1.15, 0.35, metalMat);
  addBox(kitchen, 0.6, 0.75, 2.6, 0.22, 2.25, 0, darkWoodMat);
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.26, 12), metalMat);
  kettle.position.set(-0.1, 1.12, -0.75);
  kitchen.add(kettle);
  houseGroup.add(kitchen);

  // --- COMPUTER DESK ZONE ---
  const deskGroup = new THREE.Group();
  deskGroup.position.set(-4.6, 0.16, 2.8);
  addBox(deskGroup, 2.2, 0.09, 1.1, 0, 0.78, 0, darkWoodMat);
  addBox(deskGroup, 0.12, 0.76, 0.98, -0.95, 0.38, 0, metalMat);
  addBox(deskGroup, 0.12, 0.76, 0.98, 0.95, 0.38, 0, metalMat);
  addBox(deskGroup, 0.22, 0.18, 0.14, 0, 0.9, 0.24, metalMat);
  addBox(deskGroup, 1.15, 0.66, 0.07, 0, 1.28, 0.24, metalMat);
  addBox(deskGroup, 1.05, 0.56, 0.02, 0, 1.28, 0.19, screenMat);
  addBox(deskGroup, 0.32, 0.56, 0.52, 0.78, 1.1, 0.12, metalMat);
  addBox(deskGroup, 0.62, 0.03, 0.22, 0, 0.84, -0.18, metalMat);
  addBox(deskGroup, 0.58, 0.09, 0.56, 0, 0.48, -0.82, fabricMat);
  addBox(deskGroup, 0.56, 0.62, 0.1, 0, 0.82, -1.08, fabricMat);
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 10), metalMat);
  chairStem.position.set(0, 0.24, -0.82);
  deskGroup.add(chairStem);
  houseGroup.add(deskGroup);

  // --- EQUIPMENT LOCKER ZONE ---
  const lockerGroup = new THREE.Group();
  lockerGroup.position.set(4.6, 0.16, 3.6);
  addBox(lockerGroup, 2.2, 2.2, 0.75, 0, 1.1, 0, metalMat);
  addBox(lockerGroup, 2.0, 0.07, 0.68, 0, 0.75, -0.02, darkWoodMat);
  addBox(lockerGroup, 2.0, 0.07, 0.68, 0, 1.45, -0.02, darkWoodMat);

  const lockerEquipmentMeshes: Record<EquipmentId, THREE.Object3D> = {
    mini_heater: addBox(lockerGroup, 0.26, 0.24, 0.2, -0.68, 0.92, -0.05, creamMat),
    hair_dryer: addBox(lockerGroup, 0.18, 0.26, 0.3, -0.22, 0.93, -0.05, blanketMat),
    heater_fan: addBox(lockerGroup, 0.4, 0.24, 0.22, 0.35, 0.92, -0.05, heaterGlowMat),
    industrial_blower: addBox(
      lockerGroup,
      0.48,
      0.28,
      0.34,
      -0.45,
      1.64,
      -0.05,
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 }),
    ),
    thermal_melter: addBox(lockerGroup, 0.56, 0.22, 0.32, 0.45, 1.62, -0.05, screenMat),
  };
  houseGroup.add(lockerGroup);

  // --- EQUIPMENT MAINTENANCE WORKBENCH (beside locker) ---
  const benchGroup = new THREE.Group();
  benchGroup.position.set(2.45, 0.16, 4.0);
  addBox(benchGroup, 1.35, 0.08, 0.72, 0, 0.84, 0, darkWoodMat);
  addBox(benchGroup, 0.1, 0.82, 0.62, -0.56, 0.41, 0, metalMat);
  addBox(benchGroup, 0.1, 0.82, 0.62, 0.56, 0.41, 0, metalMat);
  addBox(benchGroup, 1.25, 0.65, 0.08, 0, 1.24, 0.32, metalMat);
  // Toolbox + diagnostic lamp on bench
  addBox(benchGroup, 0.44, 0.22, 0.24, -0.25, 0.99, 0.02, SHARED_PROP_ACCENT_MAT);
  addBox(benchGroup, 0.22, 0.14, 0.2, 0.3, 0.95, 0.02, screenMat);
  houseGroup.add(benchGroup);

  const indoorLight1 = new THREE.PointLight(0xffd096, 18, 19, 1.5);
  indoorLight1.position.set(0, 3.3, 0);
  scene.add(indoorLight1);

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3d1 });
  const bulb1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 14), bulbMat);
  bulb1.position.set(-2.2, 3.74, -1.2);
  houseGroup.add(bulb1);
  const bulb2 = bulb1.clone();
  bulb2.position.set(2.4, 3.74, 1.8);
  houseGroup.add(bulb2);

  staticColliders.push(
    { minX: -6.7, maxX: 6.7, minZ: -5.75, maxZ: -5.25, tag: 'wall_n' },
    { minX: -6.75, maxX: -6.25, minZ: -5.7, maxZ: 5.7, tag: 'wall_w' },
    { minX: 6.25, maxX: 6.75, minZ: -5.7, maxZ: 5.7, tag: 'wall_e' },
    { minX: -6.7, maxX: -1.0, minZ: 5.25, maxZ: 5.75, tag: 'wall_sw' },
    { minX: 1.0, maxX: 6.7, minZ: 5.25, maxZ: 5.75, tag: 'wall_se' },
    { minX: -5.9, maxX: -3.2, minZ: -4.9, maxZ: -1.9, tag: 'bed' },
    { minX: -5.8, maxX: -3.4, minZ: 2.1, maxZ: 3.6, tag: 'desk' },
    { minX: 4.8, maxX: 6.2, minZ: -5.2, maxZ: -1.8, tag: 'kitchen' },
    { minX: 3.4, maxX: 5.8, minZ: 3.1, maxZ: 4.2, tag: 'locker' },
    { minX: 1.7, maxX: 3.2, minZ: 3.5, maxZ: 4.5, tag: 'workbench' },
  );

  const doorCollider: AABB = { minX: -1.05, maxX: 1.05, minZ: 5.25, maxZ: 5.75, tag: 'front_door' };

  const interactables: InteractableAnchor[] = [
    {
      id: 'front_door',
      position: new THREE.Vector3(0, 1.3, 5.5),
      radius: 2.8,
      getLabel: (s) => (s.frontDoorOpen ? '현관문 닫기' : '현관문 열기'),
    },
    {
      id: 'computer',
      position: new THREE.Vector3(-4.6, 1.2, 2.6),
      radius: 2.9,
      getLabel: () => '컴퓨터 사용 (장비 구매 / 업그레이드)',
    },
    {
      id: 'locker',
      position: new THREE.Vector3(4.6, 1.2, 3.4),
      radius: 2.6,
      getLabel: () => '장비 보관함 열기',
    },
    {
      id: 'workbench',
      position: new THREE.Vector3(2.45, 1.1, 3.8),
      radius: 2.35,
      getLabel: (s) =>
        s.equipmentMalfunction.active
          ? '장비 정비대 (과열·결빙 즉시 수리!)'
          : '장비 점검 및 정비',
    },
    {
      id: 'bed_rest',
      position: new THREE.Vector3(-4.2, 1.0, -2.5),
      radius: 2.7,
      getLabel: () => '침대에서 휴식하기 (날씨 대기)',
    },
    {
      id: 'sofa_rest',
      position: new THREE.Vector3(2.3, 1.0, -1.8),
      radius: 2.5,
      getLabel: () => '소파에서 잠시 쉬기',
    },
    {
      id: 'kitchen_meal',
      position: new THREE.Vector3(5.2, 1.1, -3.5),
      radius: 2.6,
      getLabel: () => '주방에서 따뜻한 식사하기 (+15% 온기 버프)',
    },
    {
      id: 'bed_phone',
      position: new THREE.Vector3(-2.8, 0.9, -4.4),
      radius: 1.9,
      getLabel: () => '휴대폰 기상·뉴스 확인',
    },
  ];

  // =========================================================================
  // 3. BUILDINGS, INTERACTIVE WORLD OBJECTS & LOCKED REGION SNOWDRIFT BARRIERS
  // =========================================================================
  const buildingVisuals = new Map<
    string,
    { windowMat: THREE.MeshStandardMaterial; roofSnow: THREE.Mesh }
  >();
  const worldObjectVisuals = new Map<string, WorldObjectVisual>();

  for (const region of REGION_LIST) {
    for (const b of region.buildings) {
      const built = buildCompositeBuilding(b, textures.plasterColor);
      scene.add(built.group);
      buildingVisuals.set(b.id, {
        windowMat: built.windowMat,
        roofSnow: built.roofSnow,
      });
      staticColliders.push({
        minX: b.x - b.width * 0.5 - 0.3,
        maxX: b.x + b.width * 0.5 + 0.3,
        minZ: b.z - b.depth * 0.5 - 0.3,
        maxZ: b.z + b.depth * 0.5 + 0.3,
        tag: b.id,
      });
    }

    for (const ho of region.hiddenObjects) {
      const visual = buildWorldObjectProp(ho, disposables);
      scene.add(visual.group);
      worldObjectVisuals.set(ho.id, visual);

      // Register world object as an interactive anchor:
      // Power facilities strictly require [E] manual restoration; reward structures auto-collect on close approach
      // and keep [E] available as a convenience fallback when uncovered.
      interactables.push({
        id: 'world_object',
        objectId: ho.id,
        position: new THREE.Vector3(ho.x, 1.0, ho.z),
        radius: ho.kind === 'car' ? 3.2 : 2.6,
        isAvailable: (s) =>
          s.foundHiddenObjects.includes(ho.id) && !s.claimedWorldObjects.includes(ho.id),
        getLabel: () => ho.interactLabel,
      });
    }
  }

  // --- 3B. SPECIAL COLLECTIBLE ITEMS WITH 6-TIER RARITY OUTLINES ---
  const specialItemVisuals = new Map<string, SpecialItemVisual>();
  SPECIAL_ITEM_LIST.forEach((item, idx) => {
    const vis = buildSpecialItemProp(item, idx * 1.13 + 0.5, disposables);
    const alreadyCollected = (state.collectedSpecialItems ?? []).includes(item.id);
    vis.group.visible = !alreadyCollected && state.unlockedRegions.includes(item.regionId);
    scene.add(vis.group);
    specialItemVisuals.set(item.id, vis);
  });

  // Locked region snow barriers
  const regionBarrierMeshes = new Map<RegionId, { group: THREE.Group; collider: AABB }>();
  const barrierPositions: Partial<
    Record<RegionId, { x: number; z: number; w: number; d: number }>
  > = {
    residential: { x: 13.5, z: 12.0, w: 1.8, d: 24.0 },
    commercial: { x: 0, z: 25.8, w: 22.0, d: 1.8 },
    downtown: { x: -13.5, z: 12.0, w: 1.8, d: 24.0 },
    industrial: { x: -18.5, z: -7.5, w: 16.0, d: 1.8 },
    mountain: { x: 4.0, z: -7.5, w: 16.0, d: 1.8 },
  };
  const driftMat = new THREE.MeshStandardMaterial({
    color: 0xcbe0f2,
    roughness: 0.85,
    metalness: 0.05,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.25,
  });

  (Object.keys(barrierPositions) as RegionId[]).forEach((rid) => {
    const bp = barrierPositions[rid]!;
    const g = new THREE.Group();
    g.position.set(bp.x, 0, bp.z);
    const count = Math.max(3, Math.floor(Math.max(bp.w, bp.d) / 3.4));
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const sx = bp.w > bp.d ? t * (bp.w - 2) : 0;
      const sz = bp.d > bp.w ? t * (bp.d - 2) : 0;
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), driftMat);
      mound.scale.set(1.2, 0.85, 1.2);
      mound.position.set(sx, 0.8, sz);
      g.add(mound);
    }
    addBox(g, 0.14, 1.8, 0.14, 0, 0.9, 0, metalMat);
    addBox(g, 0.9, 0.45, 0.12, 0, 1.6, 0, signMat);
    scene.add(g);

    regionBarrierMeshes.set(rid, {
      group: g,
      collider: {
        minX: bp.x - bp.w * 0.5,
        maxX: bp.x + bp.w * 0.5,
        minZ: bp.z - bp.d * 0.5,
        maxZ: bp.z + bp.d * 0.5,
        tag: `barrier_${rid}`,
      },
    });
  });

  // =========================================================================
  // 4. THREE MATERIAL-TIERED INSTANCEDMESH LAYERS FOR ALL 6 SNOW/ICE TYPES
  // =========================================================================
  const snowCellGeo = new THREE.BoxGeometry(1, 1, 1);
  snowCellGeo.translate(0, 0.5, 0);

  const matteSnowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.snowBump,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.02,
  });
  const packedSnowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.iceBump,
    bumpScale: 0.05,
    roughness: 0.52,
    metalness: 0.1,
  });
  const glacialIceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.iceBump,
    bumpScale: 0.07,
    roughness: 0.18,
    metalness: 0.24,
  });

  const getLayerIndex = (st: SnowType): number => {
    if (st === 'normal' || st === 'deep') return 0;
    if (st === 'compacted' || st === 'frozen') return 1;
    return 2; // ice, permafrost
  };

  const layerCells: number[][] = [[], [], []];
  const cellToLayerSlot = new Map<number, { layer: number; slot: number }>();

  for (let i = 0; i < state.cells.length; i++) {
    const cell = state.cells[i];
    const layer = getLayerIndex(cell.snowType);
    const slot = layerCells[layer].length;
    layerCells[layer].push(cell.id);
    cellToLayerSlot.set(cell.id, { layer, slot });
  }

  const layerMaterials = [matteSnowMat, packedSnowMat, glacialIceMat];
  const snowMeshes: THREE.InstancedMesh[] = layerCells.map((ids, layerIdx) => {
    const count = Math.max(1, ids.length);
    const mesh = new THREE.InstancedMesh(snowCellGeo, layerMaterials[layerIdx], count);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });

  const _dummy = new THREE.Object3D();
  const _baseColor = new THREE.Color();
  const _meltColor = new THREE.Color();

  const updateSingleCellVisual = (curState: SaveState, cellId: number, dirtyLayers: boolean[]) => {
    const cell = curState.cells[cellId];
    const mapping = cellToLayerSlot.get(cellId);
    if (!cell || !mapping) return;
    const mesh = snowMeshes[mapping.layer];
    const spec = SNOW_TYPE_MAP[cell.snowType];

    if (cell.cleared || cell.amount <= 0.01) {
      _dummy.position.set(cell.x, -5, cell.z);
      _dummy.scale.set(0.0001, 0.0001, 0.0001);
    } else {
      const ratio = Math.max(0.04, cell.amount / cell.maxAmount);
      // Smooth continuous thinning + gradual inward melt shrink so snow never pops out abruptly
      const h = cell.thickness * (0.08 + 0.92 * Math.pow(ratio, 0.85));
      const w = cell.size * (0.62 + 0.44 * ratio);
      _dummy.position.set(cell.x, 0.045, cell.z);
      _dummy.scale.set(w, h, w);

      // Visual melt shift: untouched snow shows organic shade;
      // deep snow reveals a cooler compacted lower layer as top melts;
      // ice/frozen shift toward fractured translucent cyan before vanishing.
      _baseColor.setHex(spec.colorHex);
      const shade = 0.96 + ((cellId * 29) % 9) * 0.008;
      _baseColor.multiplyScalar(shade);
      if (ratio < 0.98) {
        if (cell.snowType === 'deep' && ratio > 0.38) {
          _meltColor.setHex(0xbcd3e8);
          _baseColor.lerp(_meltColor, (1 - ratio) * 0.65);
        } else if (cell.snowType === 'ice' || cell.snowType === 'frozen' || cell.snowType === 'permafrost') {
          _meltColor.setHex(spec.meltTintHex);
          const fractureShift = 0.25 + (1 - ratio) * 0.68;
          _baseColor.lerp(_meltColor, Math.min(0.85, fractureShift));
        } else {
          _meltColor.setHex(spec.meltTintHex);
          _baseColor.lerp(_meltColor, (1 - ratio) * 0.68);
        }
      }
      mesh.setColorAt(mapping.slot, _baseColor);
    }

    _dummy.updateMatrix();
    mesh.setMatrixAt(mapping.slot, _dummy.matrix);
    dirtyLayers[mapping.layer] = true;
  };

  const syncSnowCells = (curState: SaveState, onlyCellIds?: number[]) => {
    const dirtyLayers = [false, false, false];
    if (onlyCellIds) {
      for (let k = 0; k < onlyCellIds.length; k++) {
        updateSingleCellVisual(curState, onlyCellIds[k], dirtyLayers);
      }
    } else {
      for (let i = 0; i < curState.cells.length; i++) {
        updateSingleCellVisual(curState, curState.cells[i].id, dirtyLayers);
      }
    }
    for (let l = 0; l < snowMeshes.length; l++) {
      if (dirtyLayers[l]) {
        snowMeshes[l].instanceMatrix.needsUpdate = true;
        const ic = snowMeshes[l].instanceColor;
        if (ic) ic.needsUpdate = true;
      }
    }
  };

  // =========================================================================
  // 4B. HEATWAVE MELT WATER PUDDLES (SINGLE DRAW CALL INSTANCEDMESH)
  // =========================================================================
  const puddleGeo = new THREE.CircleGeometry(0.92, 12);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x3b82b8,
    roughness: 0.08,
    metalness: 0.38,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const puddleCount = Math.min(180, state.cells.length);
  const puddleMesh = new THREE.InstancedMesh(puddleGeo, puddleMat, Math.max(1, puddleCount));
  puddleMesh.frustumCulled = false;
  puddleMesh.visible = false;
  scene.add(puddleMesh);

  const syncWeatherMaterials = (curState: SaveState) => {
    const w = curState.weather;
    // Heatwave softens & wets snow (lower roughness, wetter gleam); Coldwave frosts snow (higher specular sheen)
    const heatWet = w.current === 'heatwave' ? 0.35 + w.heatwaveIceWeakening * 0.25 : 0;
    const coldFrost = w.current === 'coldwave' ? 0.25 + w.coldwaveHardening * 0.2 : 0;

    matteSnowMat.roughness = THREE.MathUtils.clamp(0.88 - heatWet * 0.42 - coldFrost * 0.12, 0.35, 0.92);
    packedSnowMat.roughness = THREE.MathUtils.clamp(0.52 - heatWet * 0.28 - coldFrost * 0.16, 0.16, 0.65);
    glacialIceMat.roughness = THREE.MathUtils.clamp(0.18 - coldFrost * 0.08 + heatWet * 0.06, 0.08, 0.35);

    const puddleAlpha = w.puddleIntensity;
    puddleMat.opacity = puddleAlpha * 0.56;
    puddleMesh.visible = puddleAlpha > 0.03;

    if (puddleMesh.visible) {
      let idx = 0;
      const stride = Math.max(1, Math.floor(curState.cells.length / puddleCount));
      for (let i = 0; i < curState.cells.length && idx < puddleCount; i += stride) {
        const cell = curState.cells[i];
        const showPuddle =
          curState.unlockedRegions.includes(cell.regionId) &&
          (cell.cleared || cell.amount < cell.maxAmount * 0.95);
        if (showPuddle) {
          const meltFrac = cell.cleared ? 1.0 : Math.min(1, (1 - cell.amount / cell.maxAmount) * 1.6 + 0.35);
          const sc = cell.size * 0.42 * meltFrac * (0.65 + puddleAlpha * 0.45);
          _dummy.position.set(cell.x, 0.056, cell.z);
          _dummy.scale.set(sc, 1, sc * (0.82 + ((cell.id * 13) % 5) * 0.07));
          _dummy.rotation.set(0, (cell.id * 1.7) % Math.PI, 0);
        } else {
          _dummy.position.set(0, -5, 0);
          _dummy.scale.set(0.0001, 0.0001, 0.0001);
        }
        _dummy.updateMatrix();
        puddleMesh.setMatrixAt(idx++, _dummy.matrix);
      }
      for (; idx < puddleCount; idx++) {
        _dummy.position.set(0, -5, 0);
        _dummy.scale.set(0.0001, 0.0001, 0.0001);
        _dummy.updateMatrix();
        puddleMesh.setMatrixAt(idx, _dummy.matrix);
      }
      puddleMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const syncWorldUnlocksAndBuildings = (curState: SaveState) => {
    regionBarrierMeshes.forEach((entry, rid) => {
      entry.group.visible = !curState.unlockedRegions.includes(rid);
    });

    // Recovered buildings light up warm windows & clear roof snow
    buildingVisuals.forEach((vis, buildingId) => {
      const recovered = curState.recoveredBuildings.includes(buildingId);
      vis.windowMat.emissiveIntensity = recovered ? 1.45 : 0.04;
      vis.roofSnow.visible = !recovered;
    });

    // Streetlamps turn ON with warm golden glow as soon as their region reaches 100% recovery!
    streetLampVisuals.forEach((lamps, regionId) => {
      const lit = curState.completedRegions.includes(regionId);
      for (const lamp of lamps) {
        lamp.bulbMat.color.setHex(lit ? 0xfffbeb : 0x475569);
        lamp.bulbMat.emissiveIntensity = lit ? 2.4 : 0.02;
        lamp.haloMesh.visible = lit;
      }
    });

    // World interactive objects: show golden ground ring when uncovered & unclaimed; green beacon on restored power nodes
    worldObjectVisuals.forEach((vis, objId) => {
      const uncovered = curState.foundHiddenObjects.includes(objId);
      const claimed = curState.claimedWorldObjects.includes(objId);
      const restoredPower = curState.restoredPowerFacilities.includes(objId);
      vis.readyRing.visible = uncovered && !claimed;
      if (vis.statusLightMat) {
        if (restoredPower) {
          vis.statusLightMat.color.setHex(0x34d399);
          vis.statusLightMat.emissive.setHex(0x10b981);
          vis.statusLightMat.emissiveIntensity = 1.9;
        } else if (uncovered) {
          vis.statusLightMat.color.setHex(0xfbbf24);
          vis.statusLightMat.emissive.setHex(0xf59e0b);
          vis.statusLightMat.emissiveIntensity = 1.1;
        } else {
          vis.statusLightMat.emissiveIntensity = 0.25;
        }
      }
    });

    // Sync special items visibility on save reload / region unlock
    specialItemVisuals.forEach((vis, itemId) => {
      const collected = (curState.collectedSpecialItems ?? []).includes(itemId);
      const unlocked = curState.unlockedRegions.includes(vis.spec.regionId);
      if (collected) {
        if (vis.pickupAnim < 0) {
          vis.group.visible = false;
        }
      } else {
        vis.pickupAnim = -1;
        vis.group.visible = unlocked;
        vis.group.scale.setScalar(1);
      }
    });

    (Object.keys(lockerEquipmentMeshes) as EquipmentId[]).forEach((eqId) => {
      lockerEquipmentMeshes[eqId].visible = curState.ownedEquipment.includes(eqId);
    });
  };

  const triggerSpecialItemPickupAnim = (itemId: string) => {
    const vis = specialItemVisuals.get(itemId);
    if (vis) {
      vis.pickupAnim = 0;
    }
  };

  const updateSpecialItemsAndOutlines = (
    curState: SaveState,
    playerX: number,
    playerZ: number,
    dt: number,
    clockTime: number,
    spawnParticle?: WorldParticleSpawner,
  ) => {
    const collectedSet = curState.collectedSpecialItems ?? [];

    // 1. Update special collectible items (proximity outlines, hover, rarity particles, pickup anim)
    specialItemVisuals.forEach((vis, itemId) => {
      const spec = vis.spec;
      const raritySpec = RARITY_MAP[spec.rarity];
      const collected = collectedSet.includes(itemId);

      if (collected) {
        if (vis.pickupAnim >= 0 && vis.pickupAnim < 1) {
          vis.pickupAnim = Math.min(1, vis.pickupAnim + dt * 2.8);
          const ease = 1 - Math.pow(1 - vis.pickupAnim, 2);
          vis.group.visible = true;
          vis.group.position.y = 0.56 + ease * 1.45;
          vis.bodyGroup.rotation.y += dt * 9.5;
          const sc = Math.max(0.01, 1 - ease);
          vis.group.scale.setScalar(sc);
          vis.outlineMat.opacity = (1 - ease) * 0.9;
          vis.xrayRimMat.opacity = 0;
          vis.auraMat.opacity = (1 - ease) * 0.65;
          if (vis.pickupAnim >= 1) {
            vis.group.visible = false;
          }
        } else {
          vis.group.visible = false;
        }
        return;
      }

      const unlocked = curState.unlockedRegions.includes(spec.regionId);
      vis.group.visible = unlocked;
      if (!unlocked) return;

      vis.group.position.y = 0.56 + Math.sin(clockTime * 2.6 + vis.seed) * 0.11;
      vis.bodyGroup.rotation.y += dt * (spec.rarity === 'mythic' ? 1.8 : 1.15);
      if (vis.mythicRing) {
        vis.mythicRing.rotation.z += dt * (spec.rarity === 'mythic' ? 2.4 : 1.3);
        vis.mythicRing.rotation.y += dt * 0.9;
      }

      const dist = Math.hypot(playerX - spec.x, playerZ - spec.z);
      const prox = THREE.MathUtils.clamp(1 - dist / spec.detectRadius, 0, 1);
      const pulseSpeed =
        spec.rarity === 'mythic' ? 5.6 : spec.rarity === 'legendary' ? 4.2 : 2.8;
      const pulse = 0.84 + Math.sin(clockTime * pulseSpeed + vis.seed) * 0.16;

      if (prox > 0.01) {
        vis.outlineMat.opacity = THREE.MathUtils.clamp(
          (0.32 + prox * 0.66) * raritySpec.glowStrength * pulse,
          0,
          0.96,
        );
        vis.xrayRimMat.opacity = THREE.MathUtils.clamp(
          (0.11 + prox * 0.28) * Math.min(1.25, raritySpec.glowStrength) * pulse,
          0,
          0.44,
        );
        vis.auraMat.opacity = THREE.MathUtils.clamp(
          (0.14 + prox * 0.36) * raritySpec.glowStrength * pulse,
          0,
          0.56,
        );
        const auraScale = 0.9 + prox * 0.3 + Math.sin(clockTime * 3.5 + vis.seed) * 0.06;
        vis.auraMesh.scale.setScalar(auraScale);

        if (spawnParticle && raritySpec.particleRate > 0 && prox > 0.06) {
          vis.particleAccum += dt * raritySpec.particleRate * (0.45 + prox * 0.85);
          if (vis.particleAccum >= 1) {
            vis.particleAccum -= 1;
            const ang = Math.random() * Math.PI * 2;
            const rad = 0.2 + Math.random() * 0.38;
            spawnParticle(
              spec.x + Math.cos(ang) * rad,
              vis.group.position.y + (Math.random() - 0.3) * 0.3,
              spec.z + Math.sin(ang) * rad,
              Math.cos(ang) * 0.35,
              0.75 + Math.random() * 0.8,
              Math.sin(ang) * 0.35,
              'steam',
              spec.rarity === 'mythic' ? 0.62 : 0.48,
              raritySpec.outlineHex,
            );
          }
        }
      } else {
        vis.outlineMat.opacity = 0;
        vis.xrayRimMat.opacity = 0;
        vis.auraMat.opacity = 0;
      }
    });

    // 2. Update special structure rarity outlines (visible & intensifying as player approaches)
    worldObjectVisuals.forEach((vis, objId) => {
      const ho = vis.spec;
      const claimed = curState.claimedWorldObjects.includes(objId);
      const unlocked = curState.unlockedRegions.includes(ho.regionId);
      if (claimed || !unlocked) {
        vis.outlineMat.opacity = 0;
        vis.xrayRimMat.opacity = 0;
        return;
      }

      const rarity = ho.rarity ?? 'uncommon';
      const raritySpec = RARITY_MAP[rarity];
      const detectRadius = ho.detectRadius ?? 12;
      const dist = Math.hypot(playerX - ho.x, playerZ - ho.z);
      const prox = THREE.MathUtils.clamp(1 - dist / detectRadius, 0, 1);

      if (prox > 0.01) {
        const uncovered = curState.foundHiddenObjects.includes(objId);
        const pulse = 0.86 + Math.sin(clockTime * 3.0 + ho.x) * 0.14;
        const uncoverBoost = uncovered ? 1.18 : 0.72;
        vis.outlineMat.opacity = THREE.MathUtils.clamp(
          (0.2 + prox * 0.58) * raritySpec.glowStrength * uncoverBoost * pulse,
          0,
          0.9,
        );
        vis.xrayRimMat.opacity = THREE.MathUtils.clamp(
          (0.08 + prox * 0.22) * Math.min(1.15, raritySpec.glowStrength) * pulse,
          0,
          0.36,
        );

        if (spawnParticle && raritySpec.particleRate > 0 && prox > 0.15) {
          vis.particleAccum += dt * raritySpec.particleRate * 0.45 * prox;
          if (vis.particleAccum >= 1) {
            vis.particleAccum -= 1;
            spawnParticle(
              ho.x + (Math.random() - 0.5) * 1.1,
              0.6 + Math.random() * 0.9,
              ho.z + (Math.random() - 0.5) * 1.1,
              (Math.random() - 0.5) * 0.35,
              0.7 + Math.random() * 0.65,
              (Math.random() - 0.5) * 0.35,
              'steam',
              0.52,
              raritySpec.outlineHex,
            );
          }
        }
      } else {
        vis.outlineMat.opacity = 0;
        vis.xrayRimMat.opacity = 0;
      }
    });
  };

  // =========================================================================
  // 5. AUTO-CLEARING THERMAL DRONES (up to 5)
  // =========================================================================
  const droneMeshes: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const d = buildAutoDrone();
    scene.add(d);
    droneMeshes.push(d);
  }

  syncSnowCells(state);
  syncWeatherMaterials(state);
  syncWorldUnlocksAndBuildings(state);

  disposables.push(
    snowCellGeo,
    puddleGeo,
    puddleMat,
    matteSnowMat,
    packedSnowMat,
    glacialIceMat,
    outerGroundMat,
    grassMat,
    asphaltMat,
    alleyMat,
    parkingMat,
    plazaMat,
  );

  return {
    snowMeshes,
    puddleMesh,
    swayProps,
    frontDoorPivot,
    indoorLights: [indoorLight1],
    heaterGlowMat,
    phoneScreenMat,
    sleepSnowPile,
    interactables,
    staticColliders,
    doorCollider,
    regionBarrierMeshes,
    buildingVisuals,
    streetLampVisuals,
    worldObjectVisuals,
    specialItemVisuals,
    droneMeshes,
    lockerEquipmentMeshes,
    syncSnowCells,
    syncWeatherMaterials,
    syncWorldUnlocksAndBuildings,
    triggerSpecialItemPickupAnim,
    updateSpecialItemsAndOutlines,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
