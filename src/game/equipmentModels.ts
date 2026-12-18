import * as THREE from 'three';
import { EquipmentId } from './types';

export interface HeldEquipmentRig {
  root: THREE.Group;
  setEquipment: (id: EquipmentId) => void;
  update: (dt: number, firing: boolean, heatLevel: number, walkPhase: number, moveAmt: number) => void;
  getNozzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

interface ModelRefs {
  group: THREE.Group;
  fan?: THREE.Object3D;
  glowMat: THREE.MeshStandardMaterial;
  nozzleOffset: THREE.Vector3;
  beamColor: number;
  beamRadius: number;
  beamLength: number;
}

function buildMiniHeater(): ModelRefs {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.55, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.25 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff8c24,
    emissive: 0xff5a00,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.2,
  });

  // 1. Primary compact cube housing
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.18), bodyMat);
  group.add(body);
  // 2. Top carrying handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 8, 18, Math.PI), darkMat);
  handle.position.set(0, 0.1, 0);
  group.add(handle);
  // 3. Front recessed circular grille bezel
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.082, 0.03, 18), darkMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.005, -0.095);
  group.add(bezel);
  // 4. Glowing coil disc
  const coil = new THREE.Mesh(new THREE.CircleGeometry(0.065, 16), glowMat);
  coil.rotation.y = Math.PI;
  coil.position.set(0, 0.005, -0.105);
  group.add(coil);
  // 5. Spinning mini fan blades
  const fan = new THREE.Group();
  fan.position.set(0, 0.005, -0.108);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.005), darkMat);
    blade.rotation.z = (i * Math.PI) / 4;
    fan.add(blade);
  }
  group.add(fan);
  // 6. Side amber dial knob
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), glowMat);
  dial.rotation.z = Math.PI / 2;
  dial.position.set(0.114, 0.05, 0.01);
  group.add(dial);

  return {
    group,
    fan,
    glowMat,
    nozzleOffset: new THREE.Vector3(0, 0.005, -0.13),
    beamColor: 0xffa94d,
    beamRadius: 0.26,
    beamLength: 2.0,
  };
}

function buildHairDryer(): ModelRefs {
  const group = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.85 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.1 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff3b00,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });

  // 1. Cylindrical main barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.3, 18), shellMat);
  barrel.rotation.x = Math.PI / 2;
  group.add(barrel);
  // 2. Focused tapered nozzle
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.12, 16), chromeMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0, -0.2);
  group.add(nozzle);
  // 3. Angled ergonomic handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.2, 12), gripMat);
  handle.position.set(0, -0.12, 0.05);
  handle.rotation.x = 0.26;
  group.add(handle);
  // 4. Rear intake grille cap
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.062, 0.03, 16), chromeMat);
  intake.rotation.x = Math.PI / 2;
  intake.position.set(0, 0, 0.16);
  group.add(intake);
  // 5. Glowing inner nozzle ring
  const emitter = new THREE.Mesh(new THREE.RingGeometry(0.015, 0.034, 16), glowMat);
  emitter.rotation.y = Math.PI;
  emitter.position.set(0, 0, -0.261);
  group.add(emitter);
  // 6. Spinning rear fan
  const fan = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.008), glowMat);
  fan.position.set(0, 0, -0.24);
  group.add(fan);

  return {
    group,
    fan,
    glowMat,
    nozzleOffset: new THREE.Vector3(0, 0, -0.27),
    beamColor: 0xff6b4a,
    beamRadius: 0.34,
    beamLength: 2.7,
  };
}

function buildHeaterFan(): ModelRefs {
  const group = new THREE.Group();
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.2 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff922b,
    emissive: 0xff6a00,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });

  // 1. Wide twin-fan rectangular casing
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.2), chassisMat);
  group.add(box);
  // 2. Side bumper frame strips
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.24, 0.22), trimMat);
  leftBar.position.x = -0.195;
  group.add(leftBar);
  const rightBar = leftBar.clone();
  rightBar.position.x = 0.195;
  group.add(rightBar);
  // 3. Two quartz heating tubes across the front
  const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 10), glowMat);
  tube1.rotation.z = Math.PI / 2;
  tube1.position.set(0, 0.045, -0.105);
  group.add(tube1);
  const tube2 = tube1.clone();
  tube2.position.y = -0.045;
  group.add(tube2);
  // 4. Twin spinning impeller blades
  const fan = new THREE.Group();
  fan.position.set(0, 0, -0.095);
  for (let s = -1; s <= 1; s += 2) {
    const sub = new THREE.Group();
    sub.position.x = s * 0.09;
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.006), steelMat);
      b.rotation.z = (i * Math.PI) / 3;
      sub.add(b);
    }
    fan.add(sub);
  }
  group.add(fan);
  // 5. Top tubular grip
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), steelMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 0.145, 0);
  group.add(topBar);

  return {
    group,
    fan,
    glowMat,
    nozzleOffset: new THREE.Vector3(0, 0, -0.15),
    beamColor: 0xff8c2b,
    beamRadius: 0.52,
    beamLength: 3.4,
  };
}

function buildIndustrialBlower(): ModelRefs {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.25 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffc045,
    emissive: 0xff7b00,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  // 1. Heavy cylindrical turbine drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.44, 20), yellowMat);
  drum.rotation.x = Math.PI / 2;
  group.add(drum);
  // 2. Flared steel jet exhaust shroud
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.14, 20), gunmetalMat);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0, -0.27);
  group.add(shroud);
  // 3. Underslung fuel canister
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 14), gunmetalMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, -0.135, 0.03);
  group.add(tank);
  // 4. Steel roll-cage handle on top
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 18, Math.PI), steelMat);
  cage.position.set(0, 0.11, 0.02);
  cage.rotation.y = Math.PI / 2;
  group.add(cage);
  // 5. Internal glowing combustion core
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.095, 18), glowMat);
  core.rotation.y = Math.PI;
  core.position.set(0, 0, -0.33);
  group.add(core);
  // 6. Turbine spinner
  const fan = new THREE.Group();
  fan.position.set(0, 0, -0.335);
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.008), steelMat);
    fin.rotation.z = (i * Math.PI) / 6;
    fan.add(fin);
  }
  group.add(fan);

  return {
    group,
    fan,
    glowMat,
    nozzleOffset: new THREE.Vector3(0, 0, -0.36),
    beamColor: 0xffb703,
    beamRadius: 0.72,
    beamLength: 4.3,
  };
}

function buildThermalMelter(): ModelRefs {
  const group = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.78 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.24, metalness: 0.88 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52, metalness: 0.12 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });

  // 1. Sleek twin-rail plasma chassis
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.56), obsidianMat);
  group.add(spine);
  // 2. White ceramic upper cowl
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.4), ceramicMat);
  cowl.position.set(0, 0.095, 0.04);
  group.add(cowl);
  // 3. Copper radiator heat-sink rings
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 10, 20), copperMat);
    ring.position.set(0, 0, -0.1 - i * 0.085);
    group.add(ring);
  }
  // 4. Twin side induction rails
  const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 12), copperMat);
  railL.rotation.x = Math.PI / 2;
  railL.position.set(-0.11, 0, -0.15);
  group.add(railL);
  const railR = railL.clone();
  railR.position.x = 0.11;
  group.add(railR);
  // 5. Rotating plasma emitter ring
  const fan = new THREE.Group();
  fan.position.set(0, 0, -0.4);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.014, 10, 20), glowMat);
  fan.add(halo);
  for (let i = 0; i < 3; i++) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), obsidianMat);
    prong.rotation.z = (i * Math.PI) / 3;
    fan.add(prong);
  }
  group.add(fan);
  // 6. Central thermal core orb
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), glowMat);
  orb.position.set(0, 0, -0.38);
  group.add(orb);

  return {
    group,
    fan,
    glowMat,
    nozzleOffset: new THREE.Vector3(0, 0, -0.43),
    beamColor: 0x38bdf8,
    beamRadius: 0.95,
    beamLength: 5.5,
  };
}

export function createHeldEquipmentRig(): HeldEquipmentRig {
  const root = new THREE.Group();
  // Positioned naturally in lower-right first-person view
  const basePos = new THREE.Vector3(0.34, -0.27, -0.56);
  root.position.copy(basePos);

  const models: Record<EquipmentId, ModelRefs> = {
    mini_heater: buildMiniHeater(),
    hair_dryer: buildHairDryer(),
    heater_fan: buildHeaterFan(),
    industrial_blower: buildIndustrialBlower(),
    thermal_melter: buildThermalMelter(),
  };

  Object.values(models).forEach((m) => {
    m.group.visible = false;
    root.add(m.group);
  });

  // Volumetric translucent heat-wave cone extending forward from nozzle
  const coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true);
  // Orient cone so apex is at origin and opens along -Z
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffa94d,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const heatCone = new THREE.Mesh(coneGeo, coneMat);
  root.add(heatCone);

  let activeId: EquipmentId = 'mini_heater';
  models[activeId].group.visible = true;

  const setEquipment = (id: EquipmentId) => {
    if (activeId === id) return;
    models[activeId].group.visible = false;
    activeId = id;
    const m = models[activeId];
    m.group.visible = true;
    coneMat.color.setHex(m.beamColor);
  };

  let recoil = 0;

  const update = (
    dt: number,
    firing: boolean,
    heatLevel: number,
    walkPhase: number,
    moveAmt: number,
  ) => {
    const m = models[activeId];

    // Smooth sway synced to footsteps + subtle firing recoil vibration
    const targetRecoil = firing ? 0.032 : 0;
    recoil += (targetRecoil - recoil) * Math.min(1, dt * 12);
    const vibX = firing ? Math.sin(performance.now() * 0.055) * 0.004 : 0;
    const vibY = firing ? Math.cos(performance.now() * 0.068) * 0.004 : 0;

    const bobX = Math.cos(walkPhase) * 0.016 * moveAmt;
    const bobY = Math.abs(Math.sin(walkPhase)) * 0.018 * moveAmt;

    root.position.set(
      basePos.x + bobX + vibX,
      basePos.y - bobY + vibY,
      basePos.z + recoil,
    );
    root.rotation.set(
      firing ? 0.05 : -0.02,
      -0.08 + bobX * 0.6,
      bobX * -1.4,
    );

    // Spin fan & glow heating element
    if (m.fan) {
      const spinSpeed = firing ? 26 : 2.5;
      m.fan.rotation.z += dt * spinSpeed;
    }
    m.glowMat.emissiveIntensity = 0.25 + heatLevel * 2.2;

    // Update heat cone visibility and shimmer
    heatCone.position.copy(m.nozzleOffset);
    const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.07;
    heatCone.scale.set(
      m.beamRadius * pulse,
      m.beamRadius * pulse,
      m.beamLength * (0.85 + heatLevel * 0.25),
    );
    coneMat.opacity = firing ? 0.14 + heatLevel * 0.14 : Math.max(0, coneMat.opacity - dt * 1.4);
    heatCone.visible = coneMat.opacity > 0.005;
  };

  const getNozzleWorldPosition = (out: THREE.Vector3) => {
    const m = models[activeId];
    out.copy(m.nozzleOffset);
    root.localToWorld(out);
    return out;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => mat.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  };

  return {
    root,
    setEquipment,
    update,
    getNozzleWorldPosition,
    dispose,
  };
}
