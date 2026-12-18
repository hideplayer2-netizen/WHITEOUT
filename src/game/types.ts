export type GamePhase =
  | 'title'
  | 'intro_wake'
  | 'intro_phone'
  | 'intro_standup'
  | 'sleep_ending'
  | 'playing'
  | 'paused'
  | 'victory';

export type ActiveModal =
  | 'none'
  | 'phone'
  | 'computer'
  | 'locker'
  | 'settings'
  | 'region_unlock'
  | 'home_activity'
  | 'event_alert';

export type WeatherType =
  | 'clear'
  | 'light_snow'
  | 'blizzard'
  | 'heatwave'
  | 'coldwave'
  | 'strong_wind';

export interface WeatherSpec {
  id: WeatherType;
  name: string;
  shortName: string;
  description: string;
  advisoryText: string;
  baseTempC: number;
  minDuration: number;
  maxDuration: number;
  outdoorEfficiencyMult: number;
  warmupSeconds: number;
  snowAccumulationRate: number; // Base snow units/sec added outdoors
  windStrength: number; // 0..1
  isSevere: boolean;
  isOpportunity: boolean;
  badgeColor: string;
}

export interface WeatherState {
  current: WeatherType;
  nextForecast: WeatherType;
  remainingSeconds: number;
  durationSeconds: number;
  temperatureC: number;
  windDirX: number;
  windDirZ: number;
  heatwaveIceWeakening: number; // 0..1
  coldwaveHardening: number; // 0..1
  puddleIntensity: number; // 0..1
  gameDay: number;
  gameHour: number; // 0..24 float
  cycleIndex: number;
  lastAlertedCycle: number;
}

export type RandomEventKind =
  | 'snow_collapse'
  | 'buried_car'
  | 'power_discovery'
  | 'equipment_malfunction'
  | 'temp_anomaly'
  | 'breaking_news'
  | 'hidden_find';

export interface SuddenEventRecord {
  id: string;
  kind: RandomEventKind;
  title: string;
  headline: string;
  description: string;
  regionId: RegionId;
  timestamp: string;
  rewardAmount?: number;
  isMajor: boolean;
  x?: number;
  z?: number;
}

export interface EquipmentMalfunctionState {
  active: boolean;
  kind: 'overheat' | 'freeze_jam' | null;
  remainingSeconds: number;
  message: string;
}

export interface TempAnomalyState {
  regionId: RegionId;
  kind: 'warm_pocket' | 'flash_freeze';
  remainingSeconds: number;
  tempDeltaC: number;
}

export interface RandomEventsState {
  cooldownSeconds: number;
  triggeredSpotKeys: string[];
  recentEvents: SuddenEventRecord[];
  dynamicNews: PhoneNewsItem[];
  tempAnomaly: TempAnomalyState | null;
}

export interface HomeRestSummary {
  activityName: string;
  hoursPassed: number;
  previousWeather: WeatherType;
  newWeather: WeatherType;
  temperatureC: number;
  worldRecoveryPercent: number;
  remainingRegionsCount: number;
  note: string;
}

export type HomeActivityStation = 'bed_rest' | 'sofa_rest' | 'kitchen_meal' | 'workbench';

export type EquipmentId =
  | 'mini_heater'
  | 'hair_dryer'
  | 'heater_fan'
  | 'industrial_blower'
  | 'thermal_melter';

export type UpgradeId =
  | 'power'
  | 'range'
  | 'airflow'
  | 'efficiency'
  | 'speed'
  | 'auto_drone';

export type RegionId =
  | 'home_yard'
  | 'residential'
  | 'commercial'
  | 'downtown'
  | 'industrial'
  | 'mountain';

/**
 * 6 distinct snow/ice types with unique resistance, thickness, visual sheen, and equipment efficiency.
 */
export type SnowType =
  | 'normal'
  | 'deep'
  | 'compacted'
  | 'frozen'
  | 'ice'
  | 'permafrost';

export type TerrainType =
  | 'grass'
  | 'walkway'
  | 'driveway'
  | 'alley'
  | 'road'
  | 'parking'
  | 'plaza'
  | 'concrete'
  | 'alpine';

export interface SnowTypeSpec {
  id: SnowType;
  name: string;
  shortName: string;
  description: string;
  resistance: number;
  hpMultiplier: number;
  depthMultiplier: number;
  colorHex: number;
  meltTintHex: number;
  particleHex: number;
  roughness: number;
  metalness: number;
  recommendedEquip: EquipmentId;
  badgeColor: string;
}

export interface EquipmentSpec {
  id: EquipmentId;
  name: string;
  englishName: string;
  role: string;
  description: string;
  price: number;
  basePower: number; // Base thermal power units/sec
  baseRange: number; // Forward reach in meters
  baseRadius: number; // Beam spread radius in meters
  baseAirflow: number; // Thermal response factor
  unlockRegion: RegionId;
  unlockRequirementText: string;
  accentColor: string;
  bodyColor: string;
  bestForSnow: SnowType[];
}

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  unitLabel: string;
  effectPerLevel: number;
  unlockRegion?: RegionId;
  unlockRequirementText?: string;
}

export interface BuildingBlueprint {
  id: string;
  regionId: RegionId;
  name: string;
  kind: 'house' | 'shop' | 'tower' | 'factory' | 'observatory' | 'cabin';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  roofColor: string;
  bonusReward: number;
}

export type ItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface RaritySpec {
  id: ItemRarity;
  label: string; // 일반, 고급, 희귀, 영웅, 전설, 신화
  outlineHex: number;
  uiColor: string;
  bgTint: string;
  borderColor: string;
  glowStrength: number; // 0.35..1.65
  particleRate: number; // 0 for common/uncommon, >0 for epic/legendary/mythic
}

export type SpecialItemKind = 'part' | 'core' | 'relic' | 'supply' | 'cache' | 'device';

export interface SpecialItemBlueprint {
  id: string;
  regionId: RegionId;
  name: string;
  rarity: ItemRarity;
  kind: SpecialItemKind;
  x: number;
  z: number;
  pickupRadius: number; // Auto-pickup trigger radius in meters
  detectRadius: number; // Outline visibility distance in meters
  moneyReward: number;
  rewardText: string;
  powerBonusPercent?: number; // Permanent thermal output boost
  warmthBonusSeconds?: number; // Temporary warmth buff
}

export interface ItemPickupToast {
  id: string;
  rarity: ItemRarity;
  rarityLabel: string;
  title: string;
  rewardSummary: string;
  isDiscovery?: boolean;
}

export type TutorialStepId =
  | 'step_1_move'
  | 'step_2_look'
  | 'step_3_explore_computer'
  | 'step_4_phone'
  | 'step_5_front_door'
  | 'step_6_use_equipment';

export interface TutorialState {
  active: boolean;
  completed: boolean;
  skipped: boolean;
  step: TutorialStepId;
  movedDistance: number;
  cameraTurnRadians: number;
  phoneOpened: boolean;
  computerVisited: boolean;
  exitedHouse: boolean;
  snowMeltedInTutorial: number;
}

export type WorldObjectKind =
  | 'car'
  | 'mailbox'
  | 'chest'
  | 'entrance'
  | 'snow_mound'
  | 'pipe'
  | 'power_facility'
  | 'abandoned_gear';

export interface HiddenObjectBlueprint {
  id: string;
  regionId: RegionId;
  name: string;
  kind: WorldObjectKind;
  rarity?: ItemRarity;
  autoCollectOnApproach?: boolean; // True for reward structures; strictly false for power_facility
  pickupRadius?: number;
  detectRadius?: number;
  x: number;
  z: number;
  bonusReward: number;
  interactLabel: string;
  rewardDescription: string;
  powerBonusPercent?: number; // Permanent thermal output boost when restored
}

export interface RegionBlueprint {
  id: RegionId;
  name: string;
  subtitle: string;
  description: string;
  imageUrl?: string;
  order: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  teleportPos: { x: number; z: number; yaw: number };
  snowType: SnowType;
  secondarySnowType?: SnowType;
  featuredSnowTypes: SnowType[];
  baseDepth: number;
  baseSnowAmount: number;
  snowResistance: number;
  baseRewardPerCell: number;
  completionBonus: number;
  unlockRequirement: {
    previousRegionId?: RegionId;
    minRecoveryPercent: number;
  };
  unlockEquipmentHint: string;
  unlockedEquipmentId?: EquipmentId;
  unlockedUpgradeId?: UpgradeId;
  buildings: BuildingBlueprint[];
  hiddenObjects: HiddenObjectBlueprint[];
}

export interface RegionUnlockEventPayload {
  completedRegionId: RegionId;
  completedRegionName: string;
  completionBonus: number;
  nextRegionId: RegionId | null;
  nextRegionName: string | null;
  nextRegionSubtitle: string | null;
  nextRegionDescription: string | null;
  nextRegionImageUrl?: string;
  newSnowTypes: SnowType[];
  unlockedEquipmentName: string | null;
  unlockedEquipmentHint: string | null;
}

export interface SnowCell {
  id: number;
  regionId: RegionId;
  x: number;
  z: number;
  size: number;
  maxAmount: number;
  amount: number;
  thickness: number;
  snowType: SnowType;
  terrainType: TerrainType;
  cleared: boolean;
  buildingId?: string;
  hiddenObjectId?: string;
}

export interface PhoneNotification {
  id: string;
  category: 'unlock' | 'region' | 'reward' | 'upgrade' | 'alert' | 'weather' | 'event';
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
}

export interface PhoneNewsItem {
  id: string;
  tag: '긴급 속보' | '기상 특보' | '지역 현황' | '복구 리포트' | '돌발 상황';
  title: string;
  summary: string;
  timeLabel: string;
  unlockedAtWorldPercent: number;
  requiredRegion?: RegionId;
}

export interface RewardEvent {
  id: number;
  label: string;
  amount: number;
  kind: 'snow' | 'road' | 'building' | 'hidden' | 'region' | 'power' | 'event' | 'special_item';
  rarity?: ItemRarity;
}

export interface GameSettings {
  mouseSensitivity: number;
  masterVolume: number;
  muted: boolean;
}

export interface SaveState {
  version: number;
  money: number;
  totalMoneyEarned: number;
  totalSnowCleared: number;
  playTimeSeconds: number;
  ownedEquipment: EquipmentId[];
  equippedEquipment: EquipmentId;
  upgrades: Record<UpgradeId, number>;
  unlockedRegions: RegionId[];
  completedRegions: RegionId[];
  celebratedRegionCompletions: RegionId[];
  recoveredBuildings: string[];
  foundHiddenObjects: string[]; // Uncovered from snow
  claimedWorldObjects: string[]; // Player interacted with uncovered object
  restoredPowerFacilities: string[]; // Restored power nodes granting permanent thermal bonus
  roadBonusesClaimed: RegionId[];
  cells: SnowCell[];
  notifications: PhoneNotification[];
  worldRecovered: boolean;
  endlessModeUnlocked: boolean;
  frontDoorOpen: boolean;
  playerPos: { x: number; z: number; yaw: number };
  // Dynamic Weather, Home Buffs, Equipment Maintenance & Sudden Events
  weather: WeatherState;
  equipmentCondition: number; // 0..100 (repaired at home workbench)
  equipmentMalfunction: EquipmentMalfunctionState;
  warmthBuffSeconds: number; // From eating a warm meal in the kitchen (+15% output)
  randomEvents: RandomEventsState;
  // Special Items, Discovered Structures & Interactive Onboarding Tutorial
  collectedSpecialItems: string[];
  discoveredStructures: string[];
  tutorial: TutorialState;
}

export interface RegionProgressSummary {
  regionId: RegionId;
  name: string;
  subtitle: string;
  description: string;
  imageUrl?: string;
  unlocked: boolean;
  completed: boolean;
  recoveryPercent: number;
  remainingSnow: number;
  totalSnow: number;
  clearedCells: number;
  totalCells: number;
  recoveredBuildings: number;
  totalBuildings: number;
  foundHiddenObjects: number;
  claimedHiddenObjects: number;
  totalHiddenObjects: number;
  featuredSnowTypes: SnowType[];
  unlockHint: string;
}

export interface EffectiveStats {
  power: number; // Base equipment power * upgrade modifier (before snow-type efficiency)
  upgradeModifier: number;
  powerFacilityBonus: number;
  weatherEfficiencyMult: number;
  range: number;
  radius: number;
  airflow: number;
  efficiencyMultiplier: number;
  moveSpeed: number;
  autoDroneCount: number;
  autoDronePower: number;
}

export interface TargetSnowInfo {
  snowType: SnowType;
  snowName: string;
  remainingPercent: number; // 0..100 remaining thickness
  efficiencyPercent: number; // e.g. 100%, 22%, 6%
  effectiveRate: number;
  rating: 'optimal' | 'slow' | 'ineffective';
  recommendedEquipmentName: string;
}

export interface InteractPrompt {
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
  label: string;
  key: string;
}

export interface TopAlertBanner {
  id: string;
  category: 'weather' | 'event' | 'warning' | 'info';
  title: string;
  subtitle: string;
}

export interface HudSnapshot {
  currentRegionId: RegionId | 'house';
  currentRegionName: string;
  currentRegionRecovery: number;
  currentRegionCompleted: boolean;
  worldRecovery: number;
  money: number;
  equippedId: EquipmentId;
  effectivePower: number;
  effectiveRange: number;
  effectiveRadius: number;
  powerFacilityBonusPercent: number;
  isFiring: boolean;
  heatLevel: number;
  warmupProgress: number; // 0..1 (slower during coldwave)
  isIndoors: boolean;
  pointerLocked: boolean;
  interactPrompt: InteractPrompt | null;
  targetSnow: TargetSnowInfo | null;
  unreadNotifications: number;
  autoDroneCount: number;
  // Weather, Home Safe Zone & Equipment Status
  weatherType: WeatherType;
  weatherName: string;
  weatherTempC: number;
  weatherRemainingSeconds: number;
  nextWeatherName: string;
  gameDay: number;
  gameHour: number;
  warmthBuffSeconds: number;
  equipmentCondition: number;
  malfunctionActive: boolean;
  malfunctionMessage: string;
  activeTempAnomalyText: string | null;
  // Interactive Tutorial Live Telemetry
  tutorialActive: boolean;
  tutorialStep: TutorialStepId;
  tutorialWaypointDistance: number | null;
  tutorialWaypointDirection: string | null;
  collectedSpecialCount: number;
  totalSpecialCount: number;
}
