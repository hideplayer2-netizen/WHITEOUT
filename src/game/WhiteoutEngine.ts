import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  EQUIPMENT_MAP,
  HOUSE_BOUNDS,
  RARITY_MAP,
  REGION_MAP,
  SNOW_TYPE_MAP,
  SPECIAL_ITEM_LIST,
  WEATHER_MAP,
} from './catalog';
import { SoundManager } from './audio';
import { createHeldEquipmentRig, HeldEquipmentRig } from './equipmentModels';
import {
  checkAutoCollectNearby,
  computeRegionSummaries,
  computeWorldRecoveryPercent,
  evaluateMilestonesForChangedCells,
  findTargetSnowCellInfo,
  getEffectiveEquipmentStats,
  getPowerFacilityBonusMultiplier,
  getRegionAtPosition,
  getSpecialItemPowerBonusMultiplier,
  interactWorldObject,
  meltSnowInCone,
  tickAutoDrones,
} from './simulation';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { TUTORIAL_STEP_MAP, updateTutorialProgress } from './tutorial';
import {
  ActiveModal,
  GamePhase,
  GameSettings,
  HomeActivityStation,
  HudSnapshot,
  InteractPrompt,
  ItemPickupToast,
  RegionId,
  RegionUnlockEventPayload,
  RewardEvent,
  SaveState,
  SuddenEventRecord,
  TopAlertBanner,
} from './types';
import {
  getAmbientTemperature,
  getEquipmentWarmupDuration,
  tickWeatherSystem,
  tryTriggerRandomEvent,
} from './weather';
import { AABB, buildWhiteoutWorld, WorldRefs } from './worldBuilder';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRewards: (rewards: RewardEvent[]) => void;
  onItemPickupToasts: (toasts: ItemPickupToast[]) => void;
  onInteractModal: (modal: ActiveModal) => void;
  onHomeStationInteract: (station: HomeActivityStation) => void;
  onTopAlertBanner: (banner: TopAlertBanner) => void;
  onMajorEventPopup: (event: SuddenEventRecord) => void;
  onStateMutated: () => void;
  onRegionUnlockEvent: (payload: RegionUnlockEventPayload) => void;
  onWorldRecovered: () => void;
  onIntroWakeReady: () => void;
  onStandupComplete: () => void;
  onTutorialCompleted: () => void;
  onSleepEndingStage: (stage: 'snowing' | 'frozen') => void;
}

interface BurstParticle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  kind: 'heat' | 'steam' | 'chip';
  colorHex: number;
}

const EYE_HEIGHT = 1.68;
const PLAYER_RADIUS = 0.42;

const _scratchVec = new THREE.Vector3();
const _scratchDir = new THREE.Vector3();
const _scratchDummy = new THREE.Object3D();
const _scratchColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const base = String(gl.getParameter(gl.RENDERER));
    const gpu = `${unmasked} ${base}`;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa/i.test(gpu);
  } catch {
    return true;
  }
}

export class WhiteoutEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private state: SaveState;
  private settings: GameSettings;
  private phase: GamePhase = 'title';
  private activeModal: ActiveModal = 'none';

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: WorldRefs;
  private equipmentRig: HeldEquipmentRig;
  public sound: SoundManager;

  // Lighting refs for dynamic weather / intro / sleep / victory transitions
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  // Ambient snowfall & pooled melt/heat particles
  private snowFallPoints: THREE.Points;
  private snowFallPositions: Float32Array;
  private burstMesh: THREE.InstancedMesh;
  private burstPool: BurstParticle[] = [];
  private burstCursor = 0;

  // Player state
  private playerX = 0;
  private playerZ = 3.0;
  private yaw = Math.PI; // Facing +Z (toward front door & Home Yard)
  private pitch = -0.06;
  private walkPhase = 0;
  private footstepAccum = 0;
  private doorAngle = 0;
  private heatLevel = 0;
  private warmupProgress = 0;
  private cameraShake = 0;
  private isFiring = false;
  private currentPrompt: InteractPrompt | null = null;

  // Cinematic timers
  private clockTime = 0;
  private introElapsed = 0;
  private standupElapsed = 0;
  private sleepElapsed = 0;
  private sleepStageSent: 'none' | 'snowing' | 'frozen' = 'none';
  private victoryBlend = 0;

  // Input tracking
  private keys = new Set<string>();
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pointerLocked = false;
  private pendingCameraTurnRadians = 0;

  // Loop & throttles
  private frameId = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private droneTickAccum = 0;
  private weatherTickAccum = 0;
  private autoCollectAccum = 0;
  private eventCheckAccum = 0;
  private rewardChimeCooldown = 0;
  private disposed = false;

  // Bound listeners
  private resizeObserver: ResizeObserver | null = null;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onWindowBlurBound: () => void;
  private onContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    initialState: SaveState,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.state = initialState;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.sound = new SoundManager();
    this.sound.setVolume(this.settings.masterVolume);
    this.sound.setMuted(this.settings.muted);

    this.isSoftwareGl = detectSoftwareGl();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'whiteout-canvas');
    this.container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment Map (always enabled on every device)
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xcbdbe9);
    this.scene.background = skyColor.clone();
    this.fog = new THREE.FogExp2(0xcbdbe9, 0.0155);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.08, 220);
    this.renderer.setSize(w, h, false);
    this.scene.add(this.camera);

    // Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x6b7f94, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    this.sunLight.position.set(28, 44, 24);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 130;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    // Procedural Textures & Seamless 3D World
    this.textures = createProceduralTextures(
      this.isSoftwareGl ? 1 : this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.world = buildWhiteoutWorld(this.scene, this.textures, this.state);

    // First-person Held Equipment Rig attached to Camera (hidden on title/intro)
    this.equipmentRig = createHeldEquipmentRig();
    this.equipmentRig.setEquipment(this.state.equippedEquipment);
    this.equipmentRig.root.visible = false;
    this.camera.add(this.equipmentRig.root);

    // Ambient Falling Snow Points
    const snowCount = 520;
    this.snowFallPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowFallPositions[i * 3] = (Math.random() - 0.5) * 60;
      this.snowFallPositions[i * 3 + 1] = Math.random() * 24;
      this.snowFallPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowFallPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.14,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.snowFallPoints = new THREE.Points(snowGeo, snowMat);
    this.snowFallPoints.frustumCulled = false;
    this.scene.add(this.snowFallPoints);

    // Pooled Zero-GC Melt Steam + Heat Ember InstancedMesh
    const poolCount = 160;
    const pGeo = new THREE.DodecahedronGeometry(0.08, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.burstMesh = new THREE.InstancedMesh(pGeo, pMat, poolCount);
    this.burstMesh.frustumCulled = false;
    for (let i = 0; i < poolCount; i++) {
      this.burstPool.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        kind: 'heat',
        colorHex: 0xffa94d,
      });
      _scratchDummy.position.set(0, -20, 0);
      _scratchDummy.scale.setScalar(0.0001);
      _scratchDummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, _scratchDummy.matrix);
      this.burstMesh.setColorAt(i, _scratchColor.setHex(0xffa94d));
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.burstMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Load initial player position
    this.playerX = this.state.playerPos.x;
    this.playerZ = this.state.playerPos.z;
    this.yaw = this.state.playerPos.yaw;
    this.doorAngle = this.state.frontDoorOpen ? -Math.PI * 0.52 : 0;
    this.world.frontDoorPivot.rotation.y = this.doorAngle;

    // Bind Input & Resize Listeners
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onPointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.emitHud(true);
    };
    this.onWindowBlurBound = () => {
      this.clearInputs();
    };
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Render first frame immediately so the 3D world appears on first paint
    this.lastTimestamp = performance.now();
    this.tick();
  }

  public setState(nextState: SaveState): void {
    this.state = nextState;
    this.playerX = nextState.playerPos.x;
    this.playerZ = nextState.playerPos.z;
    this.yaw = nextState.playerPos.yaw;
    this.pitch = -0.06;
    this.equipmentRig.setEquipment(nextState.equippedEquipment);
    this.world.syncSnowCells(nextState);
    this.world.syncWeatherMaterials(nextState);
    this.world.syncWorldUnlocksAndBuildings(nextState);
    this.victoryBlend = nextState.worldRecovered ? 1 : 0;
    this.emitHud(true);
  }

  public syncEquipmentAndWorld(): void {
    this.equipmentRig.setEquipment(this.state.equippedEquipment);
    this.world.syncSnowCells(this.state);
    this.world.syncWeatherMaterials(this.state);
    this.world.syncWorldUnlocksAndBuildings(this.state);
    this.emitHud(true);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.setVolume(next.masterVolume);
    this.sound.setMuted(next.muted);
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.clearInputs();

    if (phase !== 'playing') {
      this.sound.setBlowerActive(false, this.state.equippedEquipment, false);
      this.sound.setWeatherAmbience(this.state.weather.current, true, false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }

    if (phase === 'intro_wake') {
      this.introElapsed = 0;
      this.world.sleepSnowPile.visible = false;
      this.equipmentRig.root.visible = false;
      this.sound.startAlarmLoop();
    } else if (phase === 'intro_phone') {
      this.equipmentRig.root.visible = false;
      this.sound.stopAlarmLoop();
    } else if (phase === 'intro_standup') {
      this.standupElapsed = 0;
      this.world.sleepSnowPile.visible = false;
      this.equipmentRig.root.visible = false;
      this.sound.stopAlarmLoop();
      this.restoreIndoorLighting();
    } else if (phase === 'sleep_ending') {
      this.sleepElapsed = 0;
      this.sleepStageSent = 'none';
      this.world.sleepSnowPile.visible = true;
      this.world.sleepSnowPile.scale.set(1, 0.05, 1);
      this.equipmentRig.root.visible = false;
      this.sound.stopAlarmLoop();
      this.sound.playSleepChill();
    } else if (phase === 'playing') {
      this.world.sleepSnowPile.visible = false;
      this.equipmentRig.root.visible = true;
      this.sound.stopAlarmLoop();
      this.restoreIndoorLighting();
      this.emitHud(true);
    } else if (phase === 'title') {
      this.world.sleepSnowPile.visible = false;
      this.equipmentRig.root.visible = false;
      this.sound.stopAlarmLoop();
      this.restoreIndoorLighting();
    } else if (phase === 'victory') {
      this.equipmentRig.root.visible = false;
      this.sound.playVictoryFanfare();
    }
  }

  public setActiveModal(modal: ActiveModal): void {
    this.activeModal = modal;
    if (modal !== 'none') {
      this.clearInputs();
      this.sound.setBlowerActive(false, this.state.equippedEquipment, false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public startBedStandup(): void {
    this.standupElapsed = 0;
    this.setPhase('intro_standup');
  }

  public startFromBed(): void {
    // Position player right beside the bed looking seamlessly into open living room & front door
    this.playerX = -2.2;
    this.playerZ = -1.2;
    this.yaw = Math.atan2(-1.8, -4.4);
    this.pitch = -0.06;
    this.state.playerPos = { x: this.playerX, z: this.playerZ, yaw: this.yaw };
    this.setPhase('playing');
  }

  public notifyTutorialPhoneOpened(): void {
    if (!this.state.tutorial?.active) return;
    const res = updateTutorialProgress(this.state, { openedPhone: true });
    if (res.advanced) {
      this.sound.playTutorialStep();
      this.callbacks.onStateMutated();
      this.emitHud(true);
    }
  }

  public notifyTutorialComputerOpened(): void {
    if (!this.state.tutorial?.active) return;
    const res = updateTutorialProgress(this.state, { openedComputer: true });
    if (res.advanced) {
      this.sound.playTutorialStep();
      this.callbacks.onStateMutated();
      this.emitHud(true);
    }
  }

  public startAtFrontHall(): void {
    // Clean open spawn in living hall facing front door and snowy yard (?autostart=1)
    this.playerX = 0;
    this.playerZ = 3.2;
    this.yaw = Math.PI;
    this.pitch = -0.05;
    this.state.playerPos = { x: this.playerX, z: this.playerZ, yaw: this.yaw };
    this.setPhase('playing');
  }

  public teleportToRegion(regionId: RegionId): void {
    if (!this.state.unlockedRegions.includes(regionId)) return;
    const region = REGION_MAP[regionId];
    this.playerX = region.teleportPos.x;
    this.playerZ = region.teleportPos.z;
    this.yaw = region.teleportPos.yaw;
    this.pitch = -0.14;
    this.state.frontDoorOpen = true;
    this.state.playerPos = { x: this.playerX, z: this.playerZ, yaw: this.yaw };
    this.emitHud(true);
  }

  public teleportHome(): void {
    this.playerX = 0;
    this.playerZ = 2.4;
    this.yaw = 0; // Looking back toward living room, desk & bedroom
    this.pitch = -0.05;
    this.state.playerPos = { x: this.playerX, z: this.playerZ, yaw: this.yaw };
    this.emitHud(true);
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing' || this.activeModal !== 'none') return;
    if (!this.currentPrompt) return;

    if (this.currentPrompt.id === 'front_door') {
      this.state.frontDoorOpen = !this.state.frontDoorOpen;
      this.sound.playDoorToggle(this.state.frontDoorOpen);
      this.callbacks.onStateMutated();
      this.emitHud(true);
    } else if (this.currentPrompt.id === 'computer') {
      this.callbacks.onInteractModal('computer');
    } else if (this.currentPrompt.id === 'locker') {
      this.callbacks.onInteractModal('locker');
    } else if (this.currentPrompt.id === 'bed_phone') {
      this.callbacks.onInteractModal('phone');
    } else if (
      this.currentPrompt.id === 'bed_rest' ||
      this.currentPrompt.id === 'sofa_rest' ||
      this.currentPrompt.id === 'kitchen_meal' ||
      this.currentPrompt.id === 'workbench'
    ) {
      this.callbacks.onHomeStationInteract(this.currentPrompt.id);
    } else if (this.currentPrompt.id === 'world_object' && this.currentPrompt.objectId) {
      const res = interactWorldObject(this.state, this.currentPrompt.objectId);
      if (res.ok && res.reward) {
        this.sound.playRewardChime(true);
        this.world.syncWorldUnlocksAndBuildings(this.state);
        this.callbacks.onRewards([res.reward]);
        this.callbacks.onStateMutated();
        this.emitHud(true);
      }
    }
  }

  private restoreIndoorLighting(): void {
    this.world.indoorLights.forEach((l) => {
      l.intensity = 18;
      l.color.setHex(0xffd096);
    });
    this.world.heaterGlowMat.emissiveIntensity = 1.6;
  }

  private clearInputs(): void {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.isFiring = false;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase !== 'playing' || this.activeModal !== 'none') return;
    this.keys.add(e.code);
    if (e.code === 'KeyE' && !e.repeat) {
      this.triggerInteract();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.activeModal !== 'none') return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
      // Request PointerLock for immersive first-person look (non-blocking if denied/headless)
      if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
        try {
          const maybePromise = this.renderer.domElement.requestPointerLock() as unknown as
            | Promise<void>
            | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Ignore PointerLock refusal
        }
      }
    } else if (e.button === 2) {
      this.mouseRightDown = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.activeModal !== 'none') return;
    const sens = 0.0022 * this.settings.mouseSensitivity;
    if (this.pointerLocked) {
      const dyaw = e.movementX * sens;
      const dpitch = e.movementY * sens;
      this.yaw -= dyaw;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dpitch,
        -Math.PI * 0.44,
        Math.PI * 0.42,
      );
      this.pendingCameraTurnRadians += Math.abs(dyaw) + Math.abs(dpitch) * 0.6;
    } else if (this.mouseRightDown) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      const dyaw = dx * sens * 1.4;
      const dpitch = dy * sens * 1.4;
      this.yaw -= dyaw;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dpitch,
        -Math.PI * 0.44,
        Math.PI * 0.42,
      );
      this.pendingCameraTurnRadians += Math.abs(dyaw) + Math.abs(dpitch) * 0.6;
    }
  }

  private collidesAt(x: number, z: number): boolean {
    // World soft outer perimeter
    if (x < -46 || x > 44 || z < -44 || z > 52) return true;

    const checkBox = (box: AABB) =>
      x + PLAYER_RADIUS > box.minX &&
      x - PLAYER_RADIUS < box.maxX &&
      z + PLAYER_RADIUS > box.minZ &&
      z - PLAYER_RADIUS < box.maxZ;

    for (let i = 0; i < this.world.staticColliders.length; i++) {
      if (checkBox(this.world.staticColliders[i])) return true;
    }

    if (!this.state.frontDoorOpen && checkBox(this.world.doorCollider)) {
      return true;
    }

    // Locked region snow barriers
    for (const [rid, entry] of this.world.regionBarrierMeshes.entries()) {
      if (!this.state.unlockedRegions.includes(rid) && checkBox(entry.collider)) {
        return true;
      }
    }

    return false;
  }

  private spawnBurstParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    kind: 'heat' | 'steam' | 'chip',
    size: number,
    colorHex = 0xeef6ff,
  ): void {
    const p = this.burstPool[this.burstCursor];
    this.burstCursor = (this.burstCursor + 1) % this.burstPool.length;
    p.active = true;
    p.life = 0;
    p.maxLife =
      kind === 'heat'
        ? 0.34 + Math.random() * 0.2
        : kind === 'chip'
          ? 0.42 + Math.random() * 0.24
          : 0.55 + Math.random() * 0.3;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.kind = kind;
    p.colorHex = colorHex;
  }

  private spawnCollapseBurst(x: number, z: number): void {
    this.cameraShake = 0.45;
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 1.6 + Math.random() * 3.4;
      this.spawnBurstParticle(
        x + (Math.random() - 0.5) * 1.4,
        0.7 + Math.random() * 1.1,
        z + (Math.random() - 0.5) * 1.4,
        Math.cos(angle) * spd,
        1.8 + Math.random() * 2.5,
        Math.sin(angle) * spd,
        i % 3 === 0 ? 'steam' : 'chip',
        i % 3 === 0 ? 1.5 : 1.05,
        0xeaf4ff,
      );
    }
  }

  private spawnRarityPickupBurst(x: number, z: number, colorHex: number): void {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 0.9 + Math.random() * 1.8;
      this.spawnBurstParticle(
        x + (Math.random() - 0.5) * 0.35,
        0.72 + Math.random() * 0.3,
        z + (Math.random() - 0.5) * 0.35,
        Math.cos(angle) * spd,
        1.4 + Math.random() * 1.6,
        Math.sin(angle) * spd,
        i % 2 === 0 ? 'steam' : 'chip',
        i % 2 === 0 ? 0.9 : 0.65,
        colorHex,
      );
    }
  }

  private updateParticles(dt: number): void {
    const wType = this.state.weather.current;
    const isIndoors = getRegionAtPosition(this.playerX, this.playerZ) === 'house';
    const snowMat = this.snowFallPoints.material as THREE.PointsMaterial;

    let targetOpacity = 0.45;
    let targetSize = 0.14;
    let fallSpeed = 2.2;
    let windPush = 0.6;

    if (this.phase === 'sleep_ending') {
      targetOpacity = 0.95;
      fallSpeed = 5.6;
    } else if (this.state.worldRecovered && wType === 'clear') {
      targetOpacity = 0;
    } else if (wType === 'clear') {
      targetOpacity = 0.0;
    } else if (wType === 'heatwave') {
      targetOpacity = 0.0;
    } else if (wType === 'light_snow') {
      targetOpacity = 0.52;
      targetSize = 0.13;
      fallSpeed = 1.9;
      windPush = 1.1;
    } else if (wType === 'blizzard') {
      targetOpacity = isIndoors ? 0.35 : 0.96;
      targetSize = 0.21;
      fallSpeed = 6.2;
      windPush = 9.5;
    } else if (wType === 'strong_wind') {
      targetOpacity = isIndoors ? 0.3 : 0.86;
      targetSize = 0.17;
      fallSpeed = 3.1;
      windPush = 13.5;
    } else if (wType === 'coldwave') {
      targetOpacity = isIndoors ? 0.2 : 0.48;
      targetSize = 0.11;
      fallSpeed = 1.4;
      windPush = 2.8;
    }

    snowMat.opacity += (targetOpacity - snowMat.opacity) * Math.min(1, dt * 2.4);
    snowMat.size += (targetSize - snowMat.size) * Math.min(1, dt * 2.4);
    snowMat.color.setHex(wType === 'coldwave' ? 0xcce8ff : 0xffffff);
    this.snowFallPoints.visible = snowMat.opacity > 0.02;

    if (this.snowFallPoints.visible) {
      const posAttr = this.snowFallPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = this.snowFallPositions;
      const cx = this.phase === 'title' ? 0 : this.playerX;
      const cz = this.phase === 'title' ? 12 : this.playerZ;
      const wdx = this.state.weather.windDirX;
      const wdz = this.state.weather.windDirZ;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += (wdx * windPush + Math.sin(this.clockTime * 1.1 + i) * 0.7) * dt;
        arr[i + 1] -= fallSpeed * dt;
        arr[i + 2] += (wdz * windPush + Math.cos(this.clockTime * 0.9 + i) * 0.6) * dt;
        const outOfBounds =
          arr[i + 1] < 0.1 ||
          Math.abs(arr[i] - cx) > 32 ||
          Math.abs(arr[i + 2] - cz) > 32;
        if (outOfBounds) {
          arr[i] = cx + (Math.random() - 0.5) * 56;
          arr[i + 1] = 14 + Math.random() * 10;
          arr[i + 2] = cz + (Math.random() - 0.5) * 56;
        }
      }
      posAttr.needsUpdate = true;
    }

    // Heatwave: ambient rising vapor & water droplets off melting snow outdoors
    if (this.phase === 'playing' && !isIndoors && wType === 'heatwave' && Math.random() < dt * 10) {
      const rx = this.playerX + (Math.random() - 0.5) * 14;
      const rz = this.playerZ + (Math.random() - 0.5) * 14;
      const isDroplet = Math.random() < 0.45;
      this.spawnBurstParticle(
        rx,
        0.25 + Math.random() * 0.4,
        rz,
        (Math.random() - 0.5) * 0.4,
        isDroplet ? 0.8 : 1.1 + Math.random() * 0.6,
        (Math.random() - 0.5) * 0.4,
        isDroplet ? 'chip' : 'steam',
        isDroplet ? 0.52 : 1.0,
        isDroplet ? 0x60a5fa : 0xfff7ed,
      );
    }

    // Sway outdoor trees & streetlamps in strong wind / blizzard
    const windStr = WEATHER_MAP[wType].windStrength;
    const swayMult = windStr * (wType === 'strong_wind' ? 1.55 : wType === 'blizzard' ? 1.25 : 0.25);
    const swaySpeed = wType === 'strong_wind' ? 4.4 : wType === 'blizzard' ? 3.5 : 1.2;
    for (let i = 0; i < this.world.swayProps.length; i++) {
      const sp = this.world.swayProps[i];
      const wave = Math.sin(this.clockTime * swaySpeed + sp.phase) + Math.sin(this.clockTime * swaySpeed * 1.7 + sp.phase) * 0.35;
      sp.obj.rotation.z = wave * sp.amp * swayMult;
      sp.obj.rotation.x = Math.cos(this.clockTime * swaySpeed * 0.8 + sp.phase) * sp.amp * 0.5 * swayMult;
    }

    let anyChanged = false;
    const eqColor = EQUIPMENT_MAP[this.state.equippedEquipment].accentColor;
    for (let i = 0; i < this.burstPool.length; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _scratchDummy.position.set(0, -20, 0);
        _scratchDummy.scale.setScalar(0.0001);
        _scratchDummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, _scratchDummy.matrix);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'steam') {
        p.vy += 0.9 * dt;
      } else if (p.kind === 'chip') {
        p.vy -= 5.8 * dt;
      }

      const t = p.life / p.maxLife;
      const sc =
        p.size *
        (p.kind === 'steam' ? 0.7 + t * 1.4 : p.kind === 'chip' ? 0.85 * (1 - t * 0.65) : 1 - t * 0.75);
      _scratchDummy.position.set(p.x, Math.max(0.04, p.y), p.z);
      _scratchDummy.scale.setScalar(Math.max(0.01, sc));
      _scratchDummy.rotation.set(t * 4, t * 3, 0);
      _scratchDummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, _scratchDummy.matrix);

      if (p.kind === 'heat') {
        _scratchColor.set(eqColor);
      } else {
        _scratchColor.setHex(p.colorHex);
      }
      this.burstMesh.setColorAt(i, _scratchColor);
    }

    if (anyChanged) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
      if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateAtmosphere(dt: number): void {
    const loc = getRegionAtPosition(this.playerX, this.playerZ);
    const isIndoors = loc === 'house';
    const inCompletedRegion = loc !== 'house' && this.state.completedRegions.includes(loc);
    const progressWarmth = Math.min(0.65, this.state.completedRegions.length * 0.12);
    const targetWarmth = this.state.worldRecovered
      ? 1
      : inCompletedRegion
        ? Math.max(0.52, progressWarmth + 0.28)
        : progressWarmth;
    this.victoryBlend += (targetWarmth - this.victoryBlend) * Math.min(1, dt * 1.6);

    const bg = this.scene.background as THREE.Color;
    if (this.phase === 'sleep_ending') {
      const chill = Math.min(1, this.sleepElapsed / 4.2);
      bg.setRGB(
        THREE.MathUtils.lerp(0.76, 0.08, chill),
        THREE.MathUtils.lerp(0.84, 0.14, chill),
        THREE.MathUtils.lerp(0.91, 0.24, chill),
      );
      this.fog.color.copy(bg);
      this.fog.density = THREE.MathUtils.lerp(0.016, 0.045, chill);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.2, 0.18, chill);
      this.world.indoorLights.forEach((l) => {
        l.intensity = THREE.MathUtils.lerp(12, 1.4, chill);
        l.color.setHex(chill > 0.5 ? 0x60a5fa : 0xffd096);
      });
      this.world.heaterGlowMat.emissiveIntensity = THREE.MathUtils.lerp(1.6, 0.05, chill);
    } else if (this.phase === 'intro_wake' || this.phase === 'intro_phone') {
      const wakeBright = this.phase === 'intro_phone' ? 0.55 : Math.min(0.45, this.introElapsed * 0.2);
      this.world.indoorLights.forEach((l) => {
        l.intensity = 1.5 + wakeBright * 9;
      });
      this.sunLight.intensity = 0.75 + wakeBright * 0.5;
    } else {
      // Dynamic Weather Lighting & Visibility Palette!
      const wType = this.state.weather.current;
      let targetBgR = THREE.MathUtils.lerp(0.79, 0.86, this.victoryBlend);
      let targetBgG = THREE.MathUtils.lerp(0.86, 0.85, this.victoryBlend);
      let targetBgB = THREE.MathUtils.lerp(0.92, 0.81, this.victoryBlend);
      let targetFog = THREE.MathUtils.lerp(0.0145, 0.0075, this.victoryBlend);
      let targetSunR = 1.0;
      let targetSunG = THREE.MathUtils.lerp(0.94, 0.86, this.victoryBlend);
      let targetSunB = THREE.MathUtils.lerp(0.86, 0.66, this.victoryBlend);
      let targetSunInt = THREE.MathUtils.lerp(1.38, 1.82, this.victoryBlend);
      let hemiSkyHex = 0xd9ecff;

      if (wType === 'blizzard') {
        targetBgR = 0.48;
        targetBgG = 0.55;
        targetBgB = 0.64;
        targetFog = isIndoors ? 0.018 : 0.038; // Thick blizzard visibility reduction outdoors!
        targetSunR = 0.76;
        targetSunG = 0.84;
        targetSunB = 0.96;
        targetSunInt = 0.72;
        hemiSkyHex = 0x9ab0c8;
      } else if (wType === 'heatwave') {
        targetBgR = 0.95;
        targetBgG = 0.87;
        targetBgB = 0.74;
        targetFog = 0.0085;
        targetSunR = 1.0;
        targetSunG = 0.87;
        targetSunB = 0.6;
        targetSunInt = 2.15; // Intense golden sunlight
        hemiSkyHex = 0xfff0d4;
      } else if (wType === 'coldwave') {
        targetBgR = 0.56;
        targetBgG = 0.72;
        targetBgB = 0.92;
        targetFog = isIndoors ? 0.012 : 0.019;
        targetSunR = 0.72;
        targetSunG = 0.88;
        targetSunB = 1.0;
        targetSunInt = 1.25;
        hemiSkyHex = 0x99ccff;
      } else if (wType === 'strong_wind') {
        targetBgR = 0.68;
        targetBgG = 0.76;
        targetBgB = 0.85;
        targetFog = isIndoors ? 0.014 : 0.024;
        targetSunR = 0.92;
        targetSunG = 0.94;
        targetSunB = 0.98;
        targetSunInt = 1.12;
        hemiSkyHex = 0xc3d7eb;
      } else if (wType === 'clear') {
        targetBgR = 0.78;
        targetBgG = 0.89;
        targetBgB = 0.98;
        targetFog = 0.008;
        targetSunInt = Math.max(1.55, targetSunInt);
      }

      const blendRate = Math.min(1, dt * 1.8);
      bg.r += (targetBgR - bg.r) * blendRate;
      bg.g += (targetBgG - bg.g) * blendRate;
      bg.b += (targetBgB - bg.b) * blendRate;
      this.fog.color.copy(bg);
      this.fog.density += (targetFog - this.fog.density) * blendRate;

      this.sunLight.color.r += (targetSunR - this.sunLight.color.r) * blendRate;
      this.sunLight.color.g += (targetSunG - this.sunLight.color.g) * blendRate;
      this.sunLight.color.b += (targetSunB - this.sunLight.color.b) * blendRate;
      this.sunLight.intensity += (targetSunInt - this.sunLight.intensity) * blendRate;

      _scratchColor.setHex(hemiSkyHex);
      this.hemiLight.color.lerp(_scratchColor, blendRate);

      // House interior stays warm and cozy regardless of harsh outdoor weather
      this.world.indoorLights.forEach((l) => {
        l.intensity = 18;
        l.color.setHex(0xffd096);
      });
      this.world.heaterGlowMat.emissiveIntensity = 1.6;
    }
  }

  private updateTitleCamera(): void {
    // Serene aerial orbit showcasing the warm house, snow-covered yard, town, and distant alpine observatory
    const angle = this.clockTime * 0.14 + 0.55;
    const radius = 24;
    this.camera.position.set(
      Math.sin(angle) * radius,
      9.2 + Math.sin(this.clockTime * 0.35) * 1.1,
      Math.cos(angle) * radius + 6,
    );
    this.camera.lookAt(0, 2.2, 4);
  }

  private updateIntroCamera(dt: number): void {
    this.introElapsed += dt;
    // Start lying on bed (-4.6, 0.95, -3.4) looking up at ceiling/window, then rise toward bedside smartphone (-2.95, 0.85, -4.35)
    const t = Math.min(1, this.introElapsed / 2.4);
    const ease = 1 - Math.pow(1 - t, 3);
    this.camera.position.set(
      THREE.MathUtils.lerp(-4.55, -3.75, ease),
      THREE.MathUtils.lerp(1.05, 1.48, ease),
      THREE.MathUtils.lerp(-3.3, -3.75, ease),
    );
    _scratchVec.set(
      THREE.MathUtils.lerp(-5.8, -2.95, ease),
      THREE.MathUtils.lerp(2.1, 0.92, ease),
      THREE.MathUtils.lerp(-2.5, -4.35, ease),
    );
    this.camera.lookAt(_scratchVec);

    // Subtle phone screen ring pulse
    this.world.phoneScreenMat.emissiveIntensity =
      1.1 + Math.sin(this.clockTime * 8) * 0.55;

    if (this.phase === 'intro_wake' && this.introElapsed >= 2.2) {
      this.phase = 'intro_phone';
      this.sound.stopAlarmLoop();
      this.callbacks.onIntroWakeReady();
    }
  }

  private updateIntroStandup(dt: number): void {
    this.standupElapsed += dt;
    const duration = 1.35;
    const t = Math.min(1, this.standupElapsed / duration);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    // Smoothly stand up from the bedside (-3.75, 1.48, -3.75) to standing beside the bed (-2.2, 1.84, -1.2)
    // and turn gracefully toward the warm living room & front door.
    const liftArc = Math.sin(t * Math.PI) * 0.12;
    this.camera.position.set(
      THREE.MathUtils.lerp(-3.75, -2.2, ease),
      THREE.MathUtils.lerp(1.48, 0.16 + EYE_HEIGHT, ease) + liftArc,
      THREE.MathUtils.lerp(-3.75, -1.2, ease),
    );
    _scratchVec.set(
      THREE.MathUtils.lerp(-2.95, -0.4, ease),
      THREE.MathUtils.lerp(0.95, 1.55, ease),
      THREE.MathUtils.lerp(-4.35, 3.2, ease),
    );
    this.camera.lookAt(_scratchVec);

    if (this.standupElapsed >= duration) {
      this.startFromBed();
      this.callbacks.onStandupComplete();
    }
  }

  private updateSleepEnding(dt: number): void {
    this.sleepElapsed += dt;
    // Lower back onto bed looking out the bedroom window as snow piles high outside
    const t = Math.min(1, this.sleepElapsed / 1.8);
    this.camera.position.set(
      THREE.MathUtils.lerp(-3.75, -4.4, t),
      THREE.MathUtils.lerp(1.48, 1.12, t),
      THREE.MathUtils.lerp(-3.75, -2.6, t),
    );
    this.camera.lookAt(-6.5, 1.55, 0);

    // Grow snow drift right outside the bedroom window
    const snowGrow = Math.min(1, this.sleepElapsed / 3.8);
    this.world.sleepSnowPile.scale.set(1, 0.05 + snowGrow * 1.15, 1);
    this.world.sleepSnowPile.position.y = 0.05 + snowGrow * 1.1;

    if (this.sleepElapsed >= 1.4 && this.sleepStageSent === 'none') {
      this.sleepStageSent = 'snowing';
      this.callbacks.onSleepEndingStage('snowing');
    } else if (this.sleepElapsed >= 4.4 && this.sleepStageSent === 'snowing') {
      this.sleepStageSent = 'frozen';
      this.callbacks.onSleepEndingStage('frozen');
    }
  }

  private updatePlaying(dt: number): void {
    this.state.playTimeSeconds += dt;
    const isIndoorsNow =
      this.playerX >= HOUSE_BOUNDS.minX &&
      this.playerX <= HOUSE_BOUNDS.maxX &&
      this.playerZ >= HOUSE_BOUNDS.minZ &&
      this.playerZ <= HOUSE_BOUNDS.maxZ;
    const stats = getEffectiveEquipmentStats(this.state, isIndoorsNow);

    // Smooth front door swing animation
    const targetDoorAngle = this.state.frontDoorOpen ? -Math.PI * 0.52 : 0;
    this.doorAngle = THREE.MathUtils.damp(this.doorAngle, targetDoorAngle, 7, dt);
    this.world.frontDoorPivot.rotation.y = this.doorAngle;

    let moveAmt = 0;
    const prevPlayerX = this.playerX;
    const prevPlayerZ = this.playerZ;

    if (this.activeModal === 'none') {
      if (this.keys.has('ArrowLeft')) {
        const dYaw = 1.85 * dt;
        this.yaw += dYaw;
        this.pendingCameraTurnRadians += dYaw;
      }
      if (this.keys.has('ArrowRight')) {
        const dYaw = 1.85 * dt;
        this.yaw -= dYaw;
        this.pendingCameraTurnRadians += dYaw;
      }

      const fwd =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);

      if (fwd !== 0 || strafe !== 0) {
        const len = Math.hypot(fwd, strafe);
        const nf = fwd / len;
        const ns = strafe / len;
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const moveX = (-sinY * nf + cosY * ns) * stats.moveSpeed * dt;
        const moveZ = (-cosY * nf - sinY * ns) * stats.moveSpeed * dt;

        const nextX = this.playerX + moveX;
        if (!this.collidesAt(nextX, this.playerZ)) {
          this.playerX = nextX;
        }
        const nextZ = this.playerZ + moveZ;
        if (!this.collidesAt(this.playerX, nextZ)) {
          this.playerZ = nextZ;
        }

        const dist = Math.hypot(moveX, moveZ);
        moveAmt = 1;
        this.walkPhase += dist * 2.55;
        this.footstepAccum += dist;
        if (this.footstepAccum >= 1.95) {
          this.footstepAccum = 0;
          const indoors = getRegionAtPosition(this.playerX, this.playerZ) === 'house';
          this.sound.playFootstep(!indoors);
        }
      }
    }

    const actualMovedDelta = Math.hypot(this.playerX - prevPlayerX, this.playerZ - prevPlayerZ);

    this.state.playerPos.x = this.playerX;
    this.state.playerPos.z = this.playerZ;
    this.state.playerPos.yaw = this.yaw;

    // Position first-person camera with distance-synced head bob & micro-shake on snow collapse
    const headBob = Math.sin(this.walkPhase) * 0.045 * moveAmt;
    const isIndoors =
      this.playerX >= HOUSE_BOUNDS.minX &&
      this.playerX <= HOUSE_BOUNDS.maxX &&
      this.playerZ >= HOUSE_BOUNDS.minZ &&
      this.playerZ <= HOUSE_BOUNDS.maxZ;
    const floorOffset = isIndoors ? 0.16 : 0;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.005) {
      shakeX = (Math.random() - 0.5) * this.cameraShake * 0.14;
      shakeY = (Math.random() - 0.5) * this.cameraShake * 0.14;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.15);
    }

    this.camera.position.set(
      this.playerX + shakeX,
      floorOffset + EYE_HEIGHT + headBob + shakeY,
      this.playerZ,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;

    // Detect closest available interactable (house fixtures OR uncovered outdoor world objects!)
    let bestPrompt: InteractPrompt | null = null;
    let bestDist = Infinity;
    for (const anchor of this.world.interactables) {
      if (anchor.isAvailable && !anchor.isAvailable(this.state)) continue;
      const dist = Math.hypot(
        this.playerX - anchor.position.x,
        this.playerZ - anchor.position.z,
      );
      if (dist <= anchor.radius && dist < bestDist) {
        bestDist = dist;
        bestPrompt = {
          id: anchor.id,
          objectId: anchor.objectId,
          label: anchor.getLabel(this.state),
          key: 'E',
        };
      }
    }
    this.currentPrompt = bestPrompt;

    // Firing thermal equipment (Left click OR Space OR KeyC) with coldwave warmup ramp!
    const wantFire =
      this.activeModal === 'none' &&
      (this.mouseLeftDown || this.keys.has('Space') || this.keys.has('KeyC'));
    this.isFiring = wantFire;

    const warmupDur = getEquipmentWarmupDuration(this.state, isIndoors);
    if (wantFire) {
      this.warmupProgress = Math.min(1, this.warmupProgress + dt / Math.max(0.15, warmupDur));
    } else {
      this.warmupProgress = Math.max(0, this.warmupProgress - dt * 1.4);
    }
    this.heatLevel = THREE.MathUtils.damp(
      this.heatLevel,
      wantFire ? 0.25 + this.warmupProgress * 0.75 : 0,
      wantFire ? 8 : 4,
      dt,
    );

    // Ambient outdoor weather wind sound (muffled when inside house!)
    this.sound.setWeatherAmbience(this.state.weather.current, isIndoors, this.activeModal === 'none');

    // Compute world forward direction
    this.camera.getWorldDirection(_scratchDir);

    let meltingNow = false;
    let meltedThisStep = 0;
    if (wantFire) {
      this.equipmentRig.getNozzleWorldPosition(_scratchVec);
      if (Math.random() < 0.75) {
        this.spawnBurstParticle(
          _scratchVec.x,
          _scratchVec.y,
          _scratchVec.z,
          _scratchDir.x * (4.5 + stats.airflow * 2) + (Math.random() - 0.5) * 1.1,
          _scratchDir.y * 4.5 + (Math.random() - 0.5) * 0.6,
          _scratchDir.z * (4.5 + stats.airflow * 2) + (Math.random() - 0.5) * 1.1,
          'heat',
          0.65,
        );
      }

      const meltRes = meltSnowInCone(
        this.state,
        this.playerX,
        this.playerZ,
        _scratchDir.x,
        _scratchDir.z,
        dt,
        0.25 + this.warmupProgress * 0.75,
      );
      meltedThisStep = meltRes.meltedAmount;

      if (meltRes.changedCellIds.length > 0) {
        meltingNow = true;
        this.world.syncSnowCells(this.state, meltRes.changedCellIds);

        const sampleCount = Math.min(4, meltRes.changedCellIds.length);
        for (let i = 0; i < sampleCount; i++) {
          const cid =
            meltRes.changedCellIds[Math.floor(Math.random() * meltRes.changedCellIds.length)];
          const cell = this.state.cells[cid];
          if (cell) {
            const spec = SNOW_TYPE_MAP[cell.snowType];
            const isIceLike =
              cell.snowType === 'ice' ||
              cell.snowType === 'frozen' ||
              cell.snowType === 'permafrost';
            const isChip = isIceLike ? i % 3 !== 0 : i % 2 === 1;
            const spawnY = 0.2 + cell.thickness * (cell.amount / cell.maxAmount);
            this.spawnBurstParticle(
              cell.x + (Math.random() - 0.5) * cell.size * 0.55,
              spawnY,
              cell.z + (Math.random() - 0.5) * cell.size * 0.55,
              (Math.random() - 0.5) * (isChip ? (isIceLike ? 3.0 : 2.2) : 0.8),
              isChip ? 1.8 + Math.random() * 1.4 : 1.0 + Math.random() * 0.8,
              (Math.random() - 0.5) * (isChip ? (isIceLike ? 3.0 : 2.2) : 0.8),
              isChip ? 'chip' : 'steam',
              isChip ? (isIceLike ? 0.82 : 0.72) : 1.18,
              isChip ? spec.particleHex : 0xeef6ff,
            );
          }
        }

        // Check for Sudden Random Events while actively clearing snow outdoors!
        const locNow = getRegionAtPosition(this.playerX, this.playerZ);
        if (locNow !== 'house' && this.activeModal === 'none') {
          this.eventCheckAccum += dt;
          if (this.eventCheckAccum >= 1.5) {
            this.eventCheckAccum = 0;
            if (this.state.randomEvents.cooldownSeconds <= 0 && Math.random() < 0.35) {
              const evRes = tryTriggerRandomEvent(
                this.state,
                this.playerX,
                this.playerZ,
                locNow,
              );
              if (evRes.triggered) {
                if (evRes.changedCellIds.length > 0) {
                  this.world.syncSnowCells(this.state, evRes.changedCellIds);
                  const milestoneRes = evaluateMilestonesForChangedCells(
                    this.state,
                    evRes.changedCellIds,
                  );
                  this.handleMeltOutcome(milestoneRes);
                }
                if (evRes.collapsePos) {
                  this.spawnCollapseBurst(evRes.collapsePos.x, evRes.collapsePos.z);
                  this.sound.playCollapseRumble();
                } else if (evRes.event?.kind === 'equipment_malfunction') {
                  this.sound.playMalfunction();
                } else {
                  this.sound.playWeatherAlert(false);
                }
                if (evRes.rewards.length > 0) {
                  this.callbacks.onRewards(evRes.rewards);
                }
                if (evRes.banner) {
                  this.callbacks.onTopAlertBanner(evRes.banner);
                }
                if (evRes.majorPopup && this.activeModal === 'none') {
                  this.callbacks.onMajorEventPopup(evRes.majorPopup);
                }
                this.callbacks.onStateMutated();
              }
            }
          }
        }
      }

      this.handleMeltOutcome(meltRes);
    }

    // Update 3D special items, distance-scaled rarity outlines, and rarity sparkles
    this.world.updateSpecialItemsAndOutlines(
      this.state,
      this.playerX,
      this.playerZ,
      dt,
      this.clockTime,
      (x, y, z, vx, vy, vz, kind, size, colorHex) =>
        this.spawnBurstParticle(x, y, z, vx, vy, vz, kind, size, colorHex),
    );

    // Proximity auto-pickup for special items & uncovered non-power structures (~10Hz)
    if (this.activeModal === 'none') {
      this.autoCollectAccum += dt;
      if (this.autoCollectAccum >= 0.1) {
        this.autoCollectAccum = 0;
        const autoRes = checkAutoCollectNearby(this.state, this.playerX, this.playerZ);
        let anyAutoEvent = false;
        for (const item of autoRes.collectedItems) {
          anyAutoEvent = true;
          this.world.triggerSpecialItemPickupAnim(item.id);
          this.spawnRarityPickupBurst(item.x, item.z, RARITY_MAP[item.rarity].outlineHex);
          this.sound.playItemPickup(item.rarity);
        }
        for (const ho of autoRes.collectedStructures) {
          anyAutoEvent = true;
          const r = ho.rarity ?? 'uncommon';
          this.spawnRarityPickupBurst(ho.x, ho.z, RARITY_MAP[r].outlineHex);
          this.sound.playItemPickup(r);
        }
        if (autoRes.collectedStructures.length > 0) {
          this.world.syncWorldUnlocksAndBuildings(this.state);
        }
        if (autoRes.rewards.length > 0) {
          this.callbacks.onRewards(autoRes.rewards);
        }
        if (autoRes.toasts.length > 0) {
          this.callbacks.onItemPickupToasts(autoRes.toasts);
        }
        if (anyAutoEvent || autoRes.discoveredStructures.length > 0) {
          this.callbacks.onStateMutated();
          this.emitHud(true);
        }
      }
    }

    // Real-action 6-step tutorial tracking
    if (this.state.tutorial?.active) {
      const turnDelta = this.pendingCameraTurnRadians;
      this.pendingCameraTurnRadians = 0;
      const tutRes = updateTutorialProgress(this.state, {
        movedDelta: actualMovedDelta,
        cameraTurnDelta: turnDelta,
        playerX: this.playerX,
        playerZ: this.playerZ,
        isIndoors,
        frontDoorOpen: this.state.frontDoorOpen,
        snowMeltedDelta: meltedThisStep,
      });
      if (tutRes.advanced) {
        this.sound.playTutorialStep();
        this.callbacks.onStateMutated();
        this.emitHud(true);
      }
      if (tutRes.completedNow) {
        this.callbacks.onTutorialCompleted();
      }
    } else {
      this.pendingCameraTurnRadians = 0;
    }

    this.sound.setBlowerActive(wantFire, this.state.equippedEquipment, meltingNow);
    this.equipmentRig.update(dt, wantFire, this.heatLevel, this.walkPhase, moveAmt);

    // Tick Dynamic Weather System at ~4Hz (smooth visuals, zero frame spikes)
    if (this.activeModal === 'none') {
      this.weatherTickAccum += dt;
      if (this.weatherTickAccum >= 0.25) {
        const wDt = this.weatherTickAccum;
        this.weatherTickAccum = 0;
        const wRes = tickWeatherSystem(this.state, wDt, isIndoors);
        if (wRes.changedCellIds.length > 0) {
          this.world.syncSnowCells(this.state, wRes.changedCellIds);
        }
        this.world.syncWeatherMaterials(this.state);
        if (wRes.weatherTransitioned && wRes.banner) {
          this.sound.playWeatherAlert(WEATHER_MAP[this.state.weather.current].isSevere);
          this.callbacks.onTopAlertBanner(wRes.banner);
          this.callbacks.onStateMutated();
        }
      }
    }

    // Tick Auto-Clearing Thermal Drones (at ~5Hz for smooth visuals & low CPU)
    this.droneTickAccum += dt;
    if (this.droneTickAccum >= 0.2) {
      const droneDt = this.droneTickAccum;
      this.droneTickAccum = 0;
      const { result: dRes, targets } = tickAutoDrones(this.state, droneDt);
      if (dRes.changedCellIds.length > 0) {
        this.world.syncSnowCells(this.state, dRes.changedCellIds);
        this.handleMeltOutcome(dRes);
      }
      for (let i = 0; i < this.world.droneMeshes.length; i++) {
        const mesh = this.world.droneMeshes[i];
        const target = targets[i];
        if (i < stats.autoDroneCount && target) {
          mesh.visible = true;
          const hoverY = 4.2 + Math.sin(this.clockTime * 3 + i * 1.4) * 0.25;
          mesh.position.x = THREE.MathUtils.lerp(mesh.position.x || target.x, target.x, 0.25);
          mesh.position.y = hoverY;
          mesh.position.z = THREE.MathUtils.lerp(mesh.position.z || target.z, target.z, 0.25);
          mesh.rotation.y += droneDt * 1.8;
        } else {
          mesh.visible = false;
        }
      }
    }

    if (this.rewardChimeCooldown > 0) this.rewardChimeCooldown -= dt;

    // Throttle React HUD updates to <= 10Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private handleMeltOutcome(res: ReturnType<typeof meltSnowInCone>): void {
    if (
      res.newlyUnlockedRegions.length > 0 ||
      res.newlyRecoveredBuildings.length > 0 ||
      res.newlyCompletedRegions.length > 0 ||
      res.newlyFoundHiddenObjects.length > 0
    ) {
      this.world.syncWorldUnlocksAndBuildings(this.state);
      if (!res.regionUnlockEvent) {
        this.sound.playRewardChime(true);
      }
    } else if (res.clearedCellIds.length > 0 && this.rewardChimeCooldown <= 0) {
      this.sound.playRewardChime(false);
      this.rewardChimeCooldown = 0.22;
    }

    if (res.rewards.length > 0) {
      this.callbacks.onRewards(res.rewards);
      this.callbacks.onStateMutated();
    }

    // Forced smartphone unlock event on exact 100% region completion (non-repeating!)
    if (res.regionUnlockEvent) {
      this.clearInputs();
      this.sound.setBlowerActive(false, this.state.equippedEquipment, false);
      this.sound.playPhoneAlert();
      this.emitHud(true);
      this.callbacks.onRegionUnlockEvent(res.regionUnlockEvent);
    }

    if (res.worldRecoveredNow) {
      this.callbacks.onWorldRecovered();
    }
  }

  private emitHud(force: boolean): void {
    if (!force && this.phase !== 'playing') return;
    const regionLoc = getRegionAtPosition(this.playerX, this.playerZ);
    const isIndoors = regionLoc === 'house';
    const summaries = computeRegionSummaries(this.state);
    const activeSummary = isIndoors
      ? summaries[0]
      : summaries.find((s) => s.regionId === regionLoc) ?? summaries[0];
    const stats = getEffectiveEquipmentStats(this.state, isIndoors);
    const unread = this.state.notifications.filter((n) => !n.read).length;

    this.camera.getWorldDirection(_scratchDir);
    const targetSnow = isIndoors
      ? null
      : findTargetSnowCellInfo(
          this.state,
          this.playerX,
          this.playerZ,
          _scratchDir.x,
          _scratchDir.z,
        );

    const powerBonusPct = Math.round(
      (getPowerFacilityBonusMultiplier(this.state) * getSpecialItemPowerBonusMultiplier(this.state) -
        1) *
        100,
    );
    const w = this.state.weather;
    const wSpec = WEATHER_MAP[w.current];
    const nextSpec = WEATHER_MAP[w.nextForecast];
    const anomaly = this.state.randomEvents.tempAnomaly;
    const activeTempAnomalyText =
      anomaly && anomaly.regionId === regionLoc
        ? anomaly.kind === 'warm_pocket'
          ? '이상 고온 포켓 (+13°C)'
          : '국지 급속 한파 (-12°C)'
        : null;

    // Live tutorial waypoint telemetry (Computer desk / Front door direction & distance)
    const tut = this.state.tutorial;
    const tutorialActive = Boolean(tut?.active);
    const tutorialStep = tut?.step ?? 'step_1_move';
    let tutorialWaypointDistance: number | null = null;
    let tutorialWaypointDirection: string | null = null;
    if (tutorialActive) {
      const wp = TUTORIAL_STEP_MAP[tutorialStep]?.targetWaypoint;
      if (wp) {
        const dx = wp.x - this.playerX;
        const dz = wp.z - this.playerZ;
        tutorialWaypointDistance = Math.round(Math.hypot(dx, dz) * 10) / 10;
        const fwdX = -Math.sin(this.yaw);
        const fwdZ = -Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const dotFwd = dx * fwdX + dz * fwdZ;
        const dotRight = dx * rightX + dz * rightZ;
        if (dotFwd >= Math.abs(dotRight) * 0.7) tutorialWaypointDirection = '앞쪽';
        else if (dotFwd <= -Math.abs(dotRight) * 0.7) tutorialWaypointDirection = '뒤쪽';
        else tutorialWaypointDirection = dotRight >= 0 ? '오른쪽' : '왼쪽';
      }
    }

    this.callbacks.onHudUpdate({
      currentRegionId: regionLoc,
      currentRegionName: isIndoors ? '내 집 (안전지대)' : REGION_MAP[regionLoc].name,
      currentRegionRecovery: activeSummary.recoveryPercent,
      currentRegionCompleted: activeSummary.completed,
      worldRecovery: computeWorldRecoveryPercent(this.state),
      money: Math.round(this.state.money),
      equippedId: this.state.equippedEquipment,
      effectivePower: Math.round(stats.power),
      effectiveRange: Math.round(stats.range * 10) / 10,
      effectiveRadius: Math.round(stats.radius * 10) / 10,
      powerFacilityBonusPercent: powerBonusPct,
      isFiring: this.isFiring,
      heatLevel: this.heatLevel,
      warmupProgress: this.warmupProgress,
      isIndoors,
      pointerLocked: this.pointerLocked,
      interactPrompt: this.currentPrompt,
      targetSnow,
      unreadNotifications: unread,
      autoDroneCount: stats.autoDroneCount,
      weatherType: w.current,
      weatherName: wSpec.name,
      weatherTempC: getAmbientTemperature(this.state, regionLoc),
      weatherRemainingSeconds: Math.max(0, Math.ceil(w.remainingSeconds)),
      nextWeatherName: nextSpec.name,
      gameDay: w.gameDay,
      gameHour: w.gameHour,
      warmthBuffSeconds: Math.ceil(this.state.warmthBuffSeconds),
      equipmentCondition: Math.round(this.state.equipmentCondition),
      malfunctionActive: this.state.equipmentMalfunction.active,
      malfunctionMessage: this.state.equipmentMalfunction.message,
      activeTempAnomalyText,
      tutorialActive,
      tutorialStep,
      tutorialWaypointDistance,
      tutorialWaypointDirection,
      collectedSpecialCount: (this.state.collectedSpecialItems ?? []).length,
      totalSpecialCount: SPECIAL_ITEM_LIST.length,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 110);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      polls++;
      // Non-blocking clientWaitSync updates ANGLE/Vulkan fence status unlike cached getSyncParameter
      const waitRes = sync ? gl.clientWaitSync(sync, 0, 0) : gl.ALREADY_SIGNALED;
      const done =
        waitRes === gl.ALREADY_SIGNALED ||
        waitRes === gl.CONDITION_SATISFIED ||
        waitRes === gl.WAIT_FAILED ||
        polls >= 30;
      if (!done) {
        this.frameId = window.setTimeout(poll, 20);
      } else {
        if (sync) gl.deleteSync(sync);
        const pauseMs =
          this.phase === 'intro_phone' || this.activeModal !== 'none' ? 320 : 160;
        this.frameId = window.setTimeout(cb, pauseMs);
      }
    };
    this.frameId = window.setTimeout(poll, 16);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const wallDt = Math.min(1.0, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    const rawDt = Math.min(0.25, wallDt);
    this.lastTimestamp = now;
    this.clockTime += wallDt;

    if (this.phase === 'title' || this.phase === 'victory') {
      this.updateTitleCamera();
    } else if (this.phase === 'intro_wake' || this.phase === 'intro_phone') {
      this.updateIntroCamera(wallDt);
    } else if (this.phase === 'intro_standup') {
      this.updateIntroStandup(wallDt);
    } else if (this.phase === 'sleep_ending') {
      this.updateSleepEnding(wallDt);
    } else if (this.phase === 'playing') {
      // Sub-step gameplay physics in <= 0.05s slices so movement never tunnels through walls
      const steps = Math.max(1, Math.ceil(rawDt / 0.05));
      const stepDt = rawDt / steps;
      for (let i = 0; i < steps; i++) {
        this.updatePlaying(stepDt);
      }
    }

    if (this.isSoftwareGl && this.activeModal !== 'none') {
      this.frameId = window.setTimeout(() => this.tick(), 300);
      return;
    }

    this.updateAtmosphere(rawDt);
    this.updateParticles(rawDt);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.sound.dispose();
    this.equipmentRig.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.snowFallPoints.geometry.dispose();
    (this.snowFallPoints.material as THREE.Material).dispose();
    this.burstMesh.geometry.dispose();
    (this.burstMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
