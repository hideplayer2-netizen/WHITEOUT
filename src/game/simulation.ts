import {
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  EQUIPMENT_SNOW_EFFICIENCY,
  HOUSE_BOUNDS,
  NEWS_CATALOG,
  RARITY_MAP,
  REGION_LIST,
  REGION_MAP,
  SNOW_TYPE_MAP,
  SPECIAL_ITEM_LIST,
  SPECIAL_ITEM_MAP,
  UPGRADE_MAP,
  WEATHER_MAP,
} from './catalog';
import {
  EffectiveStats,
  EquipmentId,
  HiddenObjectBlueprint,
  ItemPickupToast,
  PhoneNewsItem,
  PhoneNotification,
  RegionId,
  RegionProgressSummary,
  RegionUnlockEventPayload,
  RewardEvent,
  SaveState,
  SnowCell,
  SnowType,
  SpecialItemBlueprint,
  TargetSnowInfo,
  TerrainType,
  UpgradeId,
} from './types';
import { createInitialTutorialState } from './tutorial';
import {
  createInitialRandomEventsState,
  createInitialWeatherState,
  getAmbientTemperature,
  getWeatherEquipmentEfficiency,
  getWeatherResistanceMultiplier,
} from './weather';

export const SAVE_STORAGE_KEY = 'whiteout_save_v1';
export const SAVE_VERSION = 4;

let rewardSeq = 1;
let notifSeq = 1;

function makeNotification(
  category: PhoneNotification['category'],
  title: string,
  body: string,
  timestamp = '방금 전',
): PhoneNotification {
  return {
    id: `n_${Date.now()}_${notifSeq++}`,
    category,
    title,
    body,
    timestamp,
    read: false,
  };
}

function isInsideBuilding(
  x: number,
  z: number,
  regionId: RegionId,
): { inside: boolean; nearBuildingId?: string } {
  const region = REGION_MAP[regionId];
  let nearBuildingId: string | undefined;
  for (const b of region.buildings) {
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    if (
      x > b.x - hw - 0.35 &&
      x < b.x + hw + 0.35 &&
      z > b.z - hd - 0.35 &&
      z < b.z + hd + 0.35
    ) {
      return { inside: true };
    }
    if (
      x > b.x - hw - 3.6 &&
      x < b.x + hw + 3.6 &&
      z > b.z - hd - 3.6 &&
      z < b.z + hd + 3.6
    ) {
      nearBuildingId = b.id;
    }
  }
  return { inside: false, nearBuildingId };
}

/**
 * Natural terrain classification per region.
 * Home Yard follows exact residential sequence:
 * House -> Porch & Stairs -> Front Yard (lawn + flowerbeds + walkway) -> Fence & Gate ->
 * Private Driveway & Parking -> Narrow Alley -> Neighborhood Connecting Road.
 */
function determineTerrainType(regionId: RegionId, x: number, z: number): TerrainType {
  if (regionId === 'home_yard') {
    if (z >= 21.8) return 'road'; // Neighborhood connecting street (far south of the yard)
    if (z >= 14.5 && x >= 4.2 && x <= 10.6) return 'driveway'; // Private driveway & parking pad
    if (z >= 14.6 && z < 21.8 && Math.abs(x) <= 1.85) return 'alley'; // Narrow residential alley
    if (z < 14.6 && Math.abs(x) <= 1.45) return 'walkway'; // Stepping stone garden path from porch steps to gate
    return 'grass'; // Front lawn & flowerbeds
  }
  if (regionId === 'residential') {
    if (Math.abs(z - 22.8) <= 2.4 || Math.abs(x - 17.0) <= 2.2) return 'road';
    if (Math.abs(z - 9.5) <= 2.0) return 'alley';
    return 'grass';
  }
  if (regionId === 'commercial') {
    if (Math.abs(x) <= 3.2 || Math.abs(z - 28.5) <= 2.3) return 'road';
    if (z >= 33.5 && z <= 44.5 && Math.abs(x) <= 8.2) return 'parking'; // Large commercial parking lot
    return 'plaza';
  }
  if (regionId === 'downtown') {
    if (Math.abs(x + 18.5) <= 2.8 || Math.abs(z - 9.5) <= 2.8) return 'road';
    return 'concrete';
  }
  if (regionId === 'industrial') {
    if (Math.abs(z + 14) <= 2.8) return 'road';
    return 'concrete';
  }
  return 'alpine';
}

/**
 * Assigns distinct snow types within each region so players experience
 * progressive variety and real equipment specialization.
 */
function determineCellSnowType(
  regionId: RegionId,
  x: number,
  z: number,
  terrainType: TerrainType,
  hiddenObjectId?: string,
): SnowType {
  if (regionId === 'home_yard') {
    return 'normal';
  }
  if (regionId === 'residential') {
    // Deeper snow in lawns/yards, compacted snow along lanes and parked vehicles
    if (terrainType === 'road' || terrainType === 'alley' || hiddenObjectId === 'h_res_mound') {
      return 'compacted';
    }
    const wave = Math.sin(x * 0.25 + z * 0.31);
    return wave > 0.35 ? 'compacted' : 'deep';
  }
  if (regionId === 'commercial') {
    // Thick compacted snow in parking lot + frozen snow near storefront entrances & pipes
    if (
      hiddenObjectId === 'h_com_entrance' ||
      hiddenObjectId === 'h_com_pipe' ||
      z > 37.5 ||
      Math.abs(x) > 8.5
    ) {
      return 'frozen';
    }
    return 'compacted';
  }
  if (regionId === 'downtown') {
    // Thick ice sheets on avenues and building entrances, frozen snow on plazas
    if (terrainType === 'road' || hiddenObjectId === 'h_dt_entrance' || x < -22) {
      return 'ice';
    }
    return 'frozen';
  }
  if (regionId === 'industrial') {
    // Thick ice across heavy plant & power nodes, layered compacted/frozen snow elsewhere
    if (
      hiddenObjectId === 'h_ind_power' ||
      hiddenObjectId === 'h_ind_pipe' ||
      z < -18
    ) {
      return 'ice';
    }
    return Math.sin(x * 0.3 + z * 0.25) > 0 ? 'frozen' : 'compacted';
  }
  // Mountain: permafrost & glacial ice
  if (terrainType === 'alpine' && (z < -16 || x > 10 || hiddenObjectId)) {
    return 'permafrost';
  }
  return Math.sin(x * 0.22 - z * 0.27) > -0.25 ? 'permafrost' : 'ice';
}

export function generateWorldSnowCells(): SnowCell[] {
  const cells: SnowCell[] = [];
  let id = 0;

  for (const region of REGION_LIST) {
    // Balanced cell grid (~65 cells in Home Yard so 100% completion is brisk & rewarding,
    // and ~520-620 total cells across the whole 6-region world for smooth WebGL)
    const step =
      region.id === 'home_yard'
        ? 2.4
        : region.id === 'residential' || region.id === 'commercial'
          ? 2.8
          : 3.1;

    const { minX, maxX, minZ, maxZ } = region.bounds;
    for (let x = minX + step * 0.5; x < maxX; x += step) {
      for (let z = minZ + step * 0.5; z < maxZ; z += step) {
        // Never place snow inside house or directly on the elevated porch stairs (z <= 8.0, |x| <= 2.5)
        if (
          x > HOUSE_BOUNDS.minX - 0.6 &&
          x < HOUSE_BOUNDS.maxX + 0.6 &&
          z > HOUSE_BOUNDS.minZ - 0.6 &&
          z < HOUSE_BOUNDS.maxZ + 0.6
        ) {
          continue;
        }
        if (region.id === 'home_yard' && z < 8.15 && Math.abs(x) < 2.6) {
          continue;
        }

        const buildingCheck = isInsideBuilding(x, z, region.id);
        if (buildingCheck.inside) continue;

        let hiddenObjectId: string | undefined;
        for (const ho of region.hiddenObjects) {
          const dx = x - ho.x;
          const dz = z - ho.z;
          const coverRadius = ho.kind === 'car' ? step * 1.05 : step * 0.88;
          if (dx * dx + dz * dz <= coverRadius * coverRadius) {
            hiddenObjectId = ho.id;
            break;
          }
        }

        const terrainType = determineTerrainType(region.id, x, z);
        const snowType = determineCellSnowType(region.id, x, z, terrainType, hiddenObjectId);
        const snowSpec = SNOW_TYPE_MAP[snowType];

        const wave = Math.sin(x * 0.37 + z * 0.29) * 0.12;
        const maxAmount = Math.max(
          14,
          Math.round(region.baseSnowAmount * (0.7 + snowSpec.hpMultiplier * 0.3) * (1 + wave)),
        );
        const thickness = Math.max(
          0.26,
          Math.min(2.1, region.baseDepth * (0.65 + snowSpec.depthMultiplier * 0.35) * (1 + wave * 0.7)),
        );

        cells.push({
          id: id++,
          regionId: region.id,
          x: Math.round(x * 100) / 100,
          z: Math.round(z * 100) / 100,
          size: step * 0.96,
          maxAmount,
          amount: maxAmount,
          thickness,
          snowType,
          terrainType,
          cleared: false,
          buildingId: buildingCheck.nearBuildingId,
          hiddenObjectId,
        });
      }
    }
  }

  return cells;
}

export function createInitialSaveState(): SaveState {
  return {
    version: SAVE_VERSION,
    money: 0,
    totalMoneyEarned: 0,
    totalSnowCleared: 0,
    playTimeSeconds: 0,
    ownedEquipment: ['mini_heater'],
    equippedEquipment: 'mini_heater',
    upgrades: {
      power: 0,
      range: 0,
      airflow: 0,
      efficiency: 0,
      speed: 0,
      auto_drone: 0,
    },
    unlockedRegions: ['home_yard'],
    completedRegions: [],
    celebratedRegionCompletions: [],
    recoveredBuildings: [],
    foundHiddenObjects: [],
    claimedWorldObjects: [],
    restoredPowerFacilities: [],
    roadBonusesClaimed: [],
    cells: generateWorldSnowCells(),
    notifications: [
      makeNotification(
        'alert',
        '긴급 기상 알림',
        '전국적인 폭설로 모든 도로와 마을이 눈에 묻혔습니다. 현관 계단을 내려가 앞마당과 골목의 눈부터 100% 치워보세요.',
        '07:00',
      ),
      makeNotification(
        'unlock',
        '초기 장비 지급: 미니 온풍기',
        '미니 온풍기가 준비되었습니다. 집 안 컴퓨터에서 새로운 장비를 구매하고 업그레이드할 수 있습니다.',
        '07:01',
      ),
    ],
    worldRecovered: false,
    endlessModeUnlocked: false,
    frontDoorOpen: false,
    playerPos: { x: 0, z: 0.5, yaw: Math.PI },
    weather: createInitialWeatherState(),
    equipmentCondition: 100,
    equipmentMalfunction: {
      active: false,
      kind: null,
      remainingSeconds: 0,
      message: '',
    },
    warmthBuffSeconds: 0,
    randomEvents: createInitialRandomEventsState(),
    collectedSpecialItems: [],
    discoveredStructures: [],
    tutorial: createInitialTutorialState(false),
  };
}

export function getAllWorldObjects(): HiddenObjectBlueprint[] {
  return REGION_LIST.flatMap((r) => r.hiddenObjects);
}

export function getWorldObjectById(objectId: string): HiddenObjectBlueprint | undefined {
  for (const r of REGION_LIST) {
    const found = r.hiddenObjects.find((h) => h.id === objectId);
    if (found) return found;
  }
  return undefined;
}

export function getPowerFacilityBonusMultiplier(state: SaveState): number {
  let bonusPct = 0;
  for (const id of state.restoredPowerFacilities) {
    const obj = getWorldObjectById(id);
    bonusPct += obj?.powerBonusPercent ?? 15;
  }
  return 1 + bonusPct / 100;
}

export function getSpecialItemPowerBonusMultiplier(state: SaveState): number {
  let bonusPct = 0;
  for (const id of state.collectedSpecialItems ?? []) {
    const item = SPECIAL_ITEM_MAP[id];
    if (item?.powerBonusPercent) {
      bonusPct += item.powerBonusPercent;
    }
  }
  return 1 + bonusPct / 100;
}

export function getUpgradeCost(upgradeId: UpgradeId, currentLevel: number): number {
  const spec = UPGRADE_MAP[upgradeId];
  return Math.round(spec.baseCost * Math.pow(spec.costMultiplier, currentLevel));
}

export function isUpgradeUnlocked(state: SaveState, upgradeId: UpgradeId): boolean {
  if ((state.upgrades[upgradeId] ?? 0) > 0) return true;
  const spec = UPGRADE_MAP[upgradeId];
  if (!spec.unlockRegion) return true;
  return state.unlockedRegions.includes(spec.unlockRegion);
}

export function getEffectiveEquipmentStats(state: SaveState, isIndoors = false): EffectiveStats {
  const equip = EQUIPMENT_MAP[state.equippedEquipment];
  const powerMult = 1 + state.upgrades.power * UPGRADE_MAP.power.effectPerLevel;
  const rangeMult = 1 + state.upgrades.range * UPGRADE_MAP.range.effectPerLevel;
  const airflowMult = 1 + state.upgrades.airflow * UPGRADE_MAP.airflow.effectPerLevel;
  const powerFacilityBonus = getPowerFacilityBonusMultiplier(state);
  const specialItemBonus = getSpecialItemPowerBonusMultiplier(state);
  const weatherEfficiencyMult = getWeatherEquipmentEfficiency(state, isIndoors);
  const upgradeModifier =
    powerMult * airflowMult * powerFacilityBonus * specialItemBonus * weatherEfficiencyMult;

  const efficiencyMult =
    (1 + state.upgrades.efficiency * UPGRADE_MAP.efficiency.effectPerLevel) *
    (1 + state.restoredPowerFacilities.length * 0.1);
  const moveSpeed = 5.4 * (1 + state.upgrades.speed * UPGRADE_MAP.speed.effectPerLevel);
  const autoDroneCount = state.upgrades.auto_drone;
  const autoDronePower =
    autoDroneCount > 0
      ? 22 * powerMult * powerFacilityBonus * specialItemBonus * (1 + autoDroneCount * 0.35)
      : 0;

  return {
    power: equip.basePower * equip.baseAirflow * upgradeModifier,
    upgradeModifier,
    powerFacilityBonus: powerFacilityBonus * specialItemBonus,
    weatherEfficiencyMult,
    range: equip.baseRange * rangeMult,
    radius: equip.baseRadius * (1 + state.upgrades.range * 0.13),
    airflow: equip.baseAirflow * airflowMult,
    efficiencyMultiplier: efficiencyMult,
    moveSpeed,
    autoDroneCount,
    autoDronePower,
  };
}

/**
 * Separated 5-factor snow-clearing speed calculation:
 * 1. 장비 기본 출력 (equipmentBaseOutput)
 * 2. 업그레이드 + 전력시설 + 특수아이템 + 컨디션 보정 (upgradeModifier)
 * 3. 눈 저항값 × 날씨 경도 (snowResistance)
 * 4. 기온 보정 (temperatureModifier, clamped so temperature never overrides equipment/snow tier)
 * 5. 날씨 보정 (weatherModifier, clamped so heatwave boosts modestly without wiping hard snow)
 */
export function computeSnowMeltRate(
  state: SaveState,
  snowType: SnowType,
  equipmentId: EquipmentId = state.equippedEquipment,
  regionId: RegionId = 'home_yard',
  isIndoors = false,
): {
  meltRate: number;
  snowEfficiency: number;
  upgradeModifier: number;
  equipmentBaseOutput: number;
  snowResistance: number;
  temperatureModifier: number;
  weatherModifier: number;
  rating: 'optimal' | 'slow' | 'ineffective';
} {
  const equip = EQUIPMENT_MAP[equipmentId];
  const snowSpec = SNOW_TYPE_MAP[snowType];
  const snowEfficiency = EQUIPMENT_SNOW_EFFICIENCY[equipmentId][snowType];
  const equipmentBaseOutput = equip.basePower * equip.baseAirflow;

  // Factor 2: Upgrades, restored power nodes, collected special items, meal buff, condition/malfunction
  const powerMult = 1 + state.upgrades.power * UPGRADE_MAP.power.effectPerLevel;
  const airflowMult = 1 + state.upgrades.airflow * UPGRADE_MAP.airflow.effectPerLevel;
  const powerFacilityBonus = getPowerFacilityBonusMultiplier(state);
  const specialItemBonus = getSpecialItemPowerBonusMultiplier(state);
  const mealMult = state.warmthBuffSeconds > 0 ? 1.15 : 1.0;
  const conditionMult = state.equipmentCondition < 35 ? 0.85 : 1.0;
  const malfunctionMult = state.equipmentMalfunction.active ? 0.15 : 1.0;
  const upgradeModifier =
    powerMult *
    airflowMult *
    powerFacilityBonus *
    specialItemBonus *
    mealMult *
    conditionMult *
    malfunctionMult;

  // Factor 3: Snow type resistance + weather hardness
  const weatherResistMult = getWeatherResistanceMultiplier(state, regionId, snowType);
  const snowResistance = snowSpec.resistance * weatherResistMult;

  const isHardSnow =
    snowType === 'compacted' ||
    snowType === 'frozen' ||
    snowType === 'ice' ||
    snowType === 'permafrost';

  // Factor 4: Temperature modifier (strictly capped [0.84, 1.14], halved positive bonus on hard snow)
  let temperatureModifier = 1.0;
  if (!isIndoors) {
    const tempC = getAmbientTemperature(state, regionId);
    const rawTempMod = Math.max(0.84, Math.min(1.14, 1 + ((tempC + 5) / 60) * 0.22));
    temperatureModifier =
      isHardSnow && rawTempMod > 1 ? 1 + (rawTempMod - 1) * 0.5 : rawTempMod;
  }

  // Factor 5: Weather modifier (strictly capped [0.76, 1.14], halved positive bonus on hard snow)
  let weatherModifier = 1.0;
  if (!isIndoors) {
    const rawWeatherMod = Math.max(
      0.76,
      Math.min(1.14, WEATHER_MAP[state.weather.current].outdoorEfficiencyMult),
    );
    weatherModifier =
      isHardSnow && rawWeatherMod > 1 ? 1 + (rawWeatherMod - 1) * 0.5 : rawWeatherMod;
  }

  const meltRate =
    (equipmentBaseOutput *
      snowEfficiency *
      upgradeModifier *
      temperatureModifier *
      weatherModifier) /
    snowResistance;

  const rating: 'optimal' | 'slow' | 'ineffective' =
    snowEfficiency >= 0.6 ? 'optimal' : snowEfficiency >= 0.18 ? 'slow' : 'ineffective';

  return {
    meltRate,
    snowEfficiency,
    upgradeModifier,
    equipmentBaseOutput,
    snowResistance,
    temperatureModifier,
    weatherModifier,
    rating,
  };
}

export function isEquipmentUnlocked(state: SaveState, equipmentId: EquipmentId): boolean {
  if (state.ownedEquipment.includes(equipmentId)) return true;
  const spec = EQUIPMENT_MAP[equipmentId];
  return state.unlockedRegions.includes(spec.unlockRegion);
}

export function buyEquipment(
  state: SaveState,
  equipmentId: EquipmentId,
): { ok: boolean; reason?: string } {
  const spec = EQUIPMENT_MAP[equipmentId];
  if (!spec) return { ok: false, reason: '존재하지 않는 장비입니다.' };
  if (state.ownedEquipment.includes(equipmentId)) {
    state.equippedEquipment = equipmentId;
    return { ok: true };
  }
  if (!isEquipmentUnlocked(state, equipmentId)) {
    return { ok: false, reason: `해금 조건 미달: ${spec.unlockRequirementText}` };
  }
  if (state.money < spec.price) {
    return { ok: false, reason: '보유 자금이 부족합니다.' };
  }
  state.money -= spec.price;
  state.ownedEquipment.push(equipmentId);
  state.equippedEquipment = equipmentId;
  state.notifications.unshift(
    makeNotification(
      'unlock',
      `장비 구매 완료: ${spec.name}`,
      `${spec.name}을(를) 장착했습니다. ${spec.role}`,
    ),
  );
  if (state.notifications.length > 40) state.notifications.length = 40;
  return { ok: true };
}

export function equipEquipment(state: SaveState, equipmentId: EquipmentId): boolean {
  if (!state.ownedEquipment.includes(equipmentId)) return false;
  state.equippedEquipment = equipmentId;
  return true;
}

export function buyUpgrade(
  state: SaveState,
  upgradeId: UpgradeId,
): { ok: boolean; reason?: string; newLevel?: number } {
  const spec = UPGRADE_MAP[upgradeId];
  if (!isUpgradeUnlocked(state, upgradeId)) {
    return {
      ok: false,
      reason: `해금 조건 미달: ${spec.unlockRequirementText ?? '지역 해금 필요'}`,
    };
  }
  const level = state.upgrades[upgradeId] ?? 0;
  if (level >= spec.maxLevel) {
    return { ok: false, reason: '이미 최고 레벨입니다.' };
  }
  const cost = getUpgradeCost(upgradeId, level);
  if (state.money < cost) {
    return { ok: false, reason: '보유 자금이 부족합니다.' };
  }
  state.money -= cost;
  state.upgrades[upgradeId] = level + 1;
  if (upgradeId === 'auto_drone' && level === 0) {
    state.notifications.unshift(
      makeNotification(
        'upgrade',
        '자동 제설 드론 가동 시작!',
        '해금된 구역 상공에 열풍 드론이 배치되어 자동으로 눈을 녹이기 시작했습니다.',
      ),
    );
  }
  return { ok: true, newLevel: level + 1 };
}

/**
 * Interacting with an uncovered world object (car, mailbox, chest, pipe, power facility, etc.)
 */
export function interactWorldObject(
  state: SaveState,
  objectId: string,
): { ok: boolean; reward?: RewardEvent; reason?: string } {
  const obj = getWorldObjectById(objectId);
  if (!obj) return { ok: false, reason: '오브젝트를 찾을 수 없습니다.' };
  if (!state.foundHiddenObjects.includes(objectId)) {
    return { ok: false, reason: '먼저 주변의 눈을 제거해야 합니다.' };
  }
  if (state.claimedWorldObjects.includes(objectId)) {
    return { ok: false, reason: '이미 조사/복구가 완료된 오브젝트입니다.' };
  }

  state.claimedWorldObjects.push(objectId);
  const stats = getEffectiveEquipmentStats(state);
  const bonusAmount = Math.round(obj.bonusReward * stats.efficiencyMultiplier);
  state.money += bonusAmount;
  state.totalMoneyEarned += bonusAmount;

  let kind: RewardEvent['kind'] = 'hidden';
  if (obj.kind === 'power_facility') {
    kind = 'power';
    if (!state.restoredPowerFacilities.includes(obj.id)) {
      state.restoredPowerFacilities.push(obj.id);
    }
    state.notifications.unshift(
      makeNotification(
        'upgrade',
        `전력 시설 복구: ${obj.name}`,
        `${obj.rewardDescription} (+₩${bonusAmount.toLocaleString()})`,
      ),
    );
  } else {
    state.notifications.unshift(
      makeNotification(
        'reward',
        `오브젝트 조사 완료: ${obj.name}`,
        `${obj.rewardDescription} (+₩${bonusAmount.toLocaleString()})`,
      ),
    );
  }
  if (state.notifications.length > 40) state.notifications.length = 40;

  return {
    ok: true,
    reward: {
      id: rewardSeq++,
      label:
        obj.kind === 'power_facility'
          ? `${obj.name} 복구 (출력 +${obj.powerBonusPercent ?? 15}%)`
          : `${obj.name} 회수`,
      amount: bonusAmount,
      kind,
      rarity: obj.rarity,
    },
  };
}

let toastSeq = 1;

/**
 * Collects a special world item once (never respawns or duplicates).
 */
export function collectSpecialItem(
  state: SaveState,
  itemId: string,
): {
  ok: boolean;
  item?: SpecialItemBlueprint;
  reward?: RewardEvent;
  toast?: ItemPickupToast;
} {
  const item = SPECIAL_ITEM_MAP[itemId];
  if (!item) return { ok: false };
  if (!state.collectedSpecialItems) state.collectedSpecialItems = [];
  if (state.collectedSpecialItems.includes(itemId)) return { ok: false };

  state.collectedSpecialItems.push(itemId);
  const stats = getEffectiveEquipmentStats(state);
  const moneyGain = Math.round(item.moneyReward * stats.efficiencyMultiplier);
  state.money += moneyGain;
  state.totalMoneyEarned += moneyGain;

  if (item.warmthBonusSeconds && item.warmthBonusSeconds > 0) {
    state.warmthBuffSeconds = Math.max(state.warmthBuffSeconds, item.warmthBonusSeconds);
  }

  const raritySpec = RARITY_MAP[item.rarity];
  const bonusParts: string[] = [`+₩${moneyGain.toLocaleString()}`];
  if (item.powerBonusPercent) {
    bonusParts.push(`제설 출력 영구 +${item.powerBonusPercent}%`);
  }
  if (item.warmthBonusSeconds) {
    bonusParts.push(`보온 버프 ${Math.round(item.warmthBonusSeconds / 60)}분`);
  }
  const rewardSummary = bonusParts.join(' · ');

  state.notifications.unshift(
    makeNotification(
      'reward',
      `[${raritySpec.label}] ${item.name} 획득`,
      `${rewardSummary} — ${item.rewardText}`,
    ),
  );
  if (state.notifications.length > 45) state.notifications.length = 45;

  return {
    ok: true,
    item,
    reward: {
      id: rewardSeq++,
      label: `[${raritySpec.label}] ${item.name}`,
      amount: moneyGain,
      kind: 'special_item',
      rarity: item.rarity,
    },
    toast: {
      id: `toast_${Date.now()}_${toastSeq++}`,
      rarity: item.rarity,
      rarityLabel: raritySpec.label,
      title: `${item.name} 획득`,
      rewardSummary,
    },
  };
}

export interface AutoCollectResult {
  collectedItems: SpecialItemBlueprint[];
  collectedStructures: HiddenObjectBlueprint[];
  discoveredStructures: HiddenObjectBlueprint[];
  rewards: RewardEvent[];
  toasts: ItemPickupToast[];
}

/**
 * Checks proximity to:
 * 1) Special items -> auto-pickup within item.pickupRadius (no key required)
 * 2) Special structures -> discovery notice on approach; auto-collect uncovered reward structures
 *    within pickupRadius. Power facilities strictly DO NOT auto-collect (manual [E] required).
 */
export function checkAutoCollectNearby(
  state: SaveState,
  playerX: number,
  playerZ: number,
): AutoCollectResult {
  const result: AutoCollectResult = {
    collectedItems: [],
    collectedStructures: [],
    discoveredStructures: [],
    rewards: [],
    toasts: [],
  };

  if (!state.collectedSpecialItems) state.collectedSpecialItems = [];
  if (!state.discoveredStructures) state.discoveredStructures = [];

  // 1. Special items auto-pickup
  for (const item of SPECIAL_ITEM_LIST) {
    if (state.collectedSpecialItems.includes(item.id)) continue;
    if (!state.unlockedRegions.includes(item.regionId)) continue;
    const dist = Math.hypot(playerX - item.x, playerZ - item.z);
    if (dist <= item.pickupRadius) {
      const res = collectSpecialItem(state, item.id);
      if (res.ok && res.item) {
        result.collectedItems.push(res.item);
        if (res.reward) result.rewards.push(res.reward);
        if (res.toast) result.toasts.push(res.toast);
      }
    }
  }

  // 2. Special structures discovery + auto-collect (excluding power_facility)
  for (const region of REGION_LIST) {
    if (!state.unlockedRegions.includes(region.id)) continue;
    for (const ho of region.hiddenObjects) {
      if (state.claimedWorldObjects.includes(ho.id)) continue;
      const dist = Math.hypot(playerX - ho.x, playerZ - ho.z);
      const rarity = ho.rarity ?? 'uncommon';
      const raritySpec = RARITY_MAP[rarity];
      const detectDist = (ho.detectRadius ?? 12) * 0.68;

      if (!state.discoveredStructures.includes(ho.id) && dist <= detectDist) {
        state.discoveredStructures.push(ho.id);
        result.discoveredStructures.push(ho);
        const isPower = ho.kind === 'power_facility' || ho.autoCollectOnApproach === false;
        const uncovered = state.foundHiddenObjects.includes(ho.id);
        result.toasts.push({
          id: `toast_${Date.now()}_${toastSeq++}`,
          rarity,
          rarityLabel: raritySpec.label,
          title: `${ho.name} 발견`,
          rewardSummary: isPower
            ? uncovered
              ? '전력 시설 — 가까이서 [E] 키로 복구하세요'
              : '눈을 치운 뒤 [E] 키로 복구 가능'
            : uncovered
              ? '가까이 다가가면 자동으로 보상을 획득합니다'
              : '주변 눈을 치우면 보상을 획득할 수 있습니다',
          isDiscovery: true,
        });
      }

      // Strictly preserve manual [E] interaction for power facilities
      if (ho.kind === 'power_facility' || ho.autoCollectOnApproach === false) {
        continue;
      }

      const pickupDist = ho.pickupRadius ?? 2.35;
      if (state.foundHiddenObjects.includes(ho.id) && dist <= pickupDist) {
        const res = interactWorldObject(state, ho.id);
        if (res.ok && res.reward) {
          result.collectedStructures.push(ho);
          result.rewards.push(res.reward);
          result.toasts.push({
            id: `toast_${Date.now()}_${toastSeq++}`,
            rarity,
            rarityLabel: raritySpec.label,
            title: `${ho.name} 획득`,
            rewardSummary: `+₩${res.reward.amount.toLocaleString()} · ${ho.rewardDescription}`,
          });
        }
      }
    }
  }

  return result;
}

export function computeRegionSummaries(state: SaveState): RegionProgressSummary[] {
  const byRegion = new Map<
    RegionId,
    { totalSnow: number; remainingSnow: number; totalCells: number; clearedCells: number }
  >();

  for (const region of REGION_LIST) {
    byRegion.set(region.id, {
      totalSnow: 0,
      remainingSnow: 0,
      totalCells: 0,
      clearedCells: 0,
    });
  }

  for (const cell of state.cells) {
    const bucket = byRegion.get(cell.regionId);
    if (!bucket) continue;
    bucket.totalSnow += cell.maxAmount;
    bucket.remainingSnow += cell.amount;
    bucket.totalCells += 1;
    if (cell.cleared) bucket.clearedCells += 1;
  }

  return REGION_LIST.map((region) => {
    const stats = byRegion.get(region.id)!;
    let recoveryPercent = 100;
    if (stats.totalSnow > 0) {
      if (stats.clearedCells === stats.totalCells) {
        recoveryPercent = 100;
      } else {
        const raw = ((stats.totalSnow - stats.remainingSnow) / stats.totalSnow) * 100;
        recoveryPercent = Math.min(99.9, Math.round(raw * 10) / 10);
      }
    }

    const recoveredBuildings = region.buildings.filter((b) =>
      state.recoveredBuildings.includes(b.id),
    ).length;
    const foundHiddenObjects = region.hiddenObjects.filter((h) =>
      state.foundHiddenObjects.includes(h.id),
    ).length;
    const claimedHiddenObjects = region.hiddenObjects.filter((h) =>
      state.claimedWorldObjects.includes(h.id),
    ).length;

    const prevId = region.unlockRequirement.previousRegionId;
    const unlockHint = prevId
      ? `${REGION_MAP[prevId].name} 복구율 ${region.unlockRequirement.minRecoveryPercent}% 달성`
      : '기본 해금';

    return {
      regionId: region.id,
      name: region.name,
      subtitle: region.subtitle,
      description: region.description,
      imageUrl: region.imageUrl,
      unlocked: state.unlockedRegions.includes(region.id),
      completed: state.completedRegions.includes(region.id),
      recoveryPercent,
      remainingSnow: Math.round(stats.remainingSnow),
      totalSnow: Math.round(stats.totalSnow),
      clearedCells: stats.clearedCells,
      totalCells: stats.totalCells,
      recoveredBuildings,
      totalBuildings: region.buildings.length,
      foundHiddenObjects,
      claimedHiddenObjects,
      totalHiddenObjects: region.hiddenObjects.length,
      featuredSnowTypes: region.featuredSnowTypes,
      unlockHint,
    };
  });
}

export function computeWorldRecoveryPercent(state: SaveState): number {
  let total = 0;
  let remaining = 0;
  let allCleared = true;
  for (const cell of state.cells) {
    total += cell.maxAmount;
    remaining += cell.amount;
    if (!cell.cleared) allCleared = false;
  }
  if (total <= 0 || allCleared || remaining <= 0.01) return 100;
  const pct = ((total - remaining) / total) * 100;
  return Math.min(99.9, Math.round(pct * 10) / 10);
}

export function getRegionAtPosition(x: number, z: number): RegionId | 'house' {
  if (
    x >= HOUSE_BOUNDS.minX &&
    x <= HOUSE_BOUNDS.maxX &&
    z >= HOUSE_BOUNDS.minZ &&
    z <= HOUSE_BOUNDS.maxZ
  ) {
    return 'house';
  }
  for (const r of REGION_LIST) {
    if (
      x >= r.bounds.minX - 1.5 &&
      x <= r.bounds.maxX + 1.5 &&
      z >= r.bounds.minZ - 1.5 &&
      z <= r.bounds.maxZ + 1.5
    ) {
      return r.id;
    }
  }
  return 'home_yard';
}

export function getUnlockedNews(state: SaveState): PhoneNewsItem[] {
  const worldPct = computeWorldRecoveryPercent(state);
  const staticNews = NEWS_CATALOG.filter((item) => {
    if (item.unlockedAtWorldPercent > worldPct) return false;
    if (item.requiredRegion && !state.unlockedRegions.includes(item.requiredRegion)) {
      return false;
    }
    return true;
  }).reverse();
  const dynamic = state.randomEvents?.dynamicNews ?? [];
  return [...dynamic, ...staticNews];
}

/**
 * Finds the snow cell the player is currently aiming at / clearing so the HUD can show
 * live snow type, remaining thickness %, and current equipment efficiency.
 */
export function findTargetSnowCellInfo(
  state: SaveState,
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
): TargetSnowInfo | null {
  const stats = getEffectiveEquipmentStats(state);
  const len = Math.hypot(dirX, dirZ);
  const ndx = len > 0.0001 ? dirX / len : 0;
  const ndz = len > 0.0001 ? dirZ / len : 1;

  let bestCell: SnowCell | null = null;
  let bestScore = Infinity;

  const inspectRange = stats.range + 2.5;
  for (const cell of state.cells) {
    if (cell.cleared) continue;
    if (!state.unlockedRegions.includes(cell.regionId)) continue;

    const vx = cell.x - originX;
    const vz = cell.z - originZ;
    const along = vx * ndx + vz * ndz;
    if (along < 0.2 || along > inspectRange) continue;

    const px = vx - ndx * along;
    const pz = vz - ndz * along;
    const perpDist = Math.hypot(px, pz);
    if (perpDist > Math.max(stats.radius * 0.95, cell.size * 0.85)) continue;

    const score = perpDist * 2.2 + along * 0.45;
    if (score < bestScore) {
      bestScore = score;
      bestCell = cell;
    }
  }

  if (!bestCell) return null;

  const snowSpec = SNOW_TYPE_MAP[bestCell.snowType];
  const calc = computeSnowMeltRate(
    state,
    bestCell.snowType,
    state.equippedEquipment,
    bestCell.regionId,
    false,
  );
  const recommended = EQUIPMENT_MAP[snowSpec.recommendedEquip];

  return {
    snowType: bestCell.snowType,
    snowName: snowSpec.name,
    remainingPercent: Math.max(1, Math.round((bestCell.amount / bestCell.maxAmount) * 100)),
    efficiencyPercent: Math.round(calc.snowEfficiency * 100),
    effectiveRate: Math.round(calc.meltRate * 10) / 10,
    rating: calc.rating,
    recommendedEquipmentName: recommended.name,
  };
}

export interface MeltStepResult {
  meltedAmount: number;
  changedCellIds: number[];
  clearedCellIds: number[];
  rewards: RewardEvent[];
  newlyUnlockedRegions: RegionId[];
  newlyCompletedRegions: RegionId[];
  newlyRecoveredBuildings: string[];
  newlyFoundHiddenObjects: string[];
  regionUnlockEvent: RegionUnlockEventPayload | null;
  worldRecoveredNow: boolean;
}

function buildRegionUnlockPayload(completedRegionId: RegionId): RegionUnlockEventPayload {
  const completed = REGION_MAP[completedRegionId];
  const nextRegion = REGION_LIST.find(
    (r) => r.unlockRequirement.previousRegionId === completedRegionId,
  );

  let unlockedEquipmentName: string | null = null;
  if (nextRegion?.unlockedEquipmentId) {
    unlockedEquipmentName = EQUIPMENT_MAP[nextRegion.unlockedEquipmentId].name;
  } else if (nextRegion?.unlockedUpgradeId) {
    unlockedEquipmentName = UPGRADE_MAP[nextRegion.unlockedUpgradeId].name;
  }

  return {
    completedRegionId: completed.id,
    completedRegionName: completed.name,
    completionBonus: completed.completionBonus,
    nextRegionId: nextRegion?.id ?? null,
    nextRegionName: nextRegion?.name ?? null,
    nextRegionSubtitle: nextRegion?.subtitle ?? null,
    nextRegionDescription: nextRegion?.description ?? null,
    nextRegionImageUrl: nextRegion?.imageUrl,
    newSnowTypes: nextRegion?.featuredSnowTypes ?? [],
    unlockedEquipmentName,
    unlockedEquipmentHint: nextRegion?.unlockEquipmentHint ?? null,
  };
}

function evaluateMilestones(
  state: SaveState,
  affectedRegions: Set<RegionId>,
  result: MeltStepResult,
): void {
  const summaries = computeRegionSummaries(state);
  const summaryMap = new Map(summaries.map((s) => [s.regionId, s]));

  for (const regionId of affectedRegions) {
    const region = REGION_MAP[regionId];

    // Hidden / Interactive world objects uncovered when surrounding snow is cleared
    for (const ho of region.hiddenObjects) {
      if (state.foundHiddenObjects.includes(ho.id)) continue;
      const relatedCells = state.cells.filter((c) => c.hiddenObjectId === ho.id);
      if (relatedCells.length > 0 && relatedCells.every((c) => c.cleared)) {
        state.foundHiddenObjects.push(ho.id);
        const discoveryBonus = Math.round(ho.bonusReward * 0.35);
        state.money += discoveryBonus;
        state.totalMoneyEarned += discoveryBonus;
        result.newlyFoundHiddenObjects.push(ho.id);
        const isManualPower = ho.kind === 'power_facility' || ho.autoCollectOnApproach === false;
        result.rewards.push({
          id: rewardSeq++,
          label: isManualPower
            ? `눈 속에서 발견: ${ho.name} (E로 복구)`
            : `눈 속에서 발견: ${ho.name} (접근 시 자동 획득)`,
          amount: discoveryBonus,
          kind: 'hidden',
          rarity: ho.rarity,
        });
        state.notifications.unshift(
          makeNotification(
            'reward',
            `오브젝트 발견: ${ho.name}`,
            isManualPower
              ? `${region.name}에서 ${ho.name}이(가) 드러났습니다! 가까이 다가가 [E] 키로 복구하세요.`
              : `${region.name}에서 ${ho.name}이(가) 드러났습니다! 가까이 다가가면 보상을 자동으로 획득합니다.`,
          ),
        );
      }
    }

    // Road recovery bonus
    if (!state.roadBonusesClaimed.includes(regionId)) {
      const roadCells = state.cells.filter(
        (c) =>
          c.regionId === regionId &&
          (c.terrainType === 'road' || c.terrainType === 'alley' || c.terrainType === 'driveway'),
      );
      if (roadCells.length > 0) {
        const clearedRoads = roadCells.filter((c) => c.cleared).length;
        if (clearedRoads / roadCells.length >= 0.85) {
          state.roadBonusesClaimed.push(regionId);
          const roadBonus = Math.round(region.completionBonus * 0.4);
          state.money += roadBonus;
          state.totalMoneyEarned += roadBonus;
          result.rewards.push({
            id: rewardSeq++,
            label: `${region.name} 도로·진입로 복구 보너스`,
            amount: roadBonus,
            kind: 'road',
          });
          state.notifications.unshift(
            makeNotification(
              'reward',
              `${region.name} 도로 통행 복구`,
              `주요 진입로와 도로 제설을 완료해 ₩${roadBonus.toLocaleString()} 보너스를 받았습니다.`,
            ),
          );
        }
      }
    }

    // Building recovery
    for (const b of region.buildings) {
      if (state.recoveredBuildings.includes(b.id)) continue;
      const bCells = state.cells.filter((c) => c.buildingId === b.id);
      const clearedCount = bCells.filter((c) => c.cleared).length;
      if (bCells.length === 0 || clearedCount / bCells.length >= 0.75) {
        state.recoveredBuildings.push(b.id);
        state.money += b.bonusReward;
        state.totalMoneyEarned += b.bonusReward;
        result.newlyRecoveredBuildings.push(b.id);
        result.rewards.push({
          id: rewardSeq++,
          label: `건물 복구: ${b.name}`,
          amount: b.bonusReward,
          kind: 'building',
        });
        state.notifications.unshift(
          makeNotification(
            'region',
            `건물 복구 완료: ${b.name}`,
            `${b.name}의 전력이 복구되었습니다! (+₩${b.bonusReward.toLocaleString()})`,
          ),
        );
      }
    }

    // Region 100% completion -> auto-reveal any remaining buildings/objects + fire forced phone unlock event ONCE
    const summary = summaryMap.get(regionId);
    if (
      summary &&
      summary.clearedCells === summary.totalCells &&
      !state.completedRegions.includes(regionId)
    ) {
      state.completedRegions.push(regionId);
      state.money += region.completionBonus;
      state.totalMoneyEarned += region.completionBonus;
      result.newlyCompletedRegions.push(regionId);

      // Ensure all buildings & hidden objects in the 100%-cleared region are marked discovered/recovered
      for (const b of region.buildings) {
        if (!state.recoveredBuildings.includes(b.id)) {
          state.recoveredBuildings.push(b.id);
          result.newlyRecoveredBuildings.push(b.id);
        }
      }
      for (const ho of region.hiddenObjects) {
        if (!state.foundHiddenObjects.includes(ho.id)) {
          state.foundHiddenObjects.push(ho.id);
          result.newlyFoundHiddenObjects.push(ho.id);
        }
      }

      result.rewards.push({
        id: rewardSeq++,
        label: `${region.name} 100% 복구 완료!`,
        amount: region.completionBonus,
        kind: 'region',
      });
      state.notifications.unshift(
        makeNotification(
          'region',
          `지역 복구 완료: ${region.name}`,
          `${region.name}의 모든 눈이 제거되고 가로등과 건물 조명이 복구되었습니다! (+₩${region.completionBonus.toLocaleString()})`,
        ),
      );
    }
  }

  // Check region unlocks (triggers at 100% completion of previous region)
  for (const region of REGION_LIST) {
    if (state.unlockedRegions.includes(region.id)) continue;
    const prevId = region.unlockRequirement.previousRegionId;
    if (!prevId) continue;
    const prevSummary = summaryMap.get(prevId);
    const prevCompleted =
      state.completedRegions.includes(prevId) ||
      (prevSummary && prevSummary.recoveryPercent >= region.unlockRequirement.minRecoveryPercent);
    if (prevCompleted) {
      state.unlockedRegions.push(region.id);
      result.newlyUnlockedRegions.push(region.id);
      state.notifications.unshift(
        makeNotification(
          'unlock',
          `신규 지역 해금: ${region.name}`,
          `${region.name} 진입로가 열렸습니다! (${region.unlockEquipmentHint})`,
        ),
      );

      if (region.unlockedEquipmentId && !state.ownedEquipment.includes(region.unlockedEquipmentId)) {
        const eq = EQUIPMENT_MAP[region.unlockedEquipmentId];
        state.notifications.unshift(
          makeNotification(
            'upgrade',
            `신규 장비 해금: ${eq.name}`,
            `집 안 컴퓨터 상점에서 [${eq.name}]을(를) 구매할 수 있습니다.`,
          ),
        );
      } else if (region.unlockedUpgradeId) {
        const upg = UPGRADE_MAP[region.unlockedUpgradeId];
        state.notifications.unshift(
          makeNotification(
            'upgrade',
            `신규 시스템 해금: ${upg.name}`,
            `집 안 컴퓨터 업그레이드 메뉴에서 [${upg.name}]을(를) 가동할 수 있습니다.`,
          ),
        );
      }
    }
  }

  // Trigger forced Smartphone Region Completion Event strictly ONCE per region (never duplicates!)
  for (const completedId of result.newlyCompletedRegions) {
    if (!state.celebratedRegionCompletions.includes(completedId)) {
      state.celebratedRegionCompletions.push(completedId);
      // Only show forced region-unlock phone event when not simultaneously finishing the entire world
      const worldDoneNow = state.cells.every((c) => c.cleared);
      if (!worldDoneNow || completedId !== 'mountain') {
        result.regionUnlockEvent = buildRegionUnlockPayload(completedId);
      }
    }
  }

  // Check world recovery completion
  if (!state.worldRecovered && state.cells.every((c) => c.cleared)) {
    state.worldRecovered = true;
    state.endlessModeUnlocked = true;
    result.worldRecoveredNow = true;
    state.notifications.unshift(
      makeNotification(
        'region',
        '세계 복구 100% 달성!',
        '모든 지역의 눈과 빙하가 녹아 세상이 따뜻함을 되찾았습니다. 무한 제설 모드가 해금되었습니다.',
      ),
    );
  }

  if (state.notifications.length > 45) {
    state.notifications.length = 45;
  }
}

/**
 * Pure snow melting step along a player's thermal beam cone.
 * Uses exact formula: 실제 제설 속도 = 장비 출력 × 눈 종류별 효율 × 업그레이드 보정값 (÷ 눈 저항값)
 */
export function meltSnowInCone(
  state: SaveState,
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
  dt: number,
  warmupScale = 1.0,
): MeltStepResult {
  const result: MeltStepResult = {
    meltedAmount: 0,
    changedCellIds: [],
    clearedCellIds: [],
    rewards: [],
    newlyUnlockedRegions: [],
    newlyCompletedRegions: [],
    newlyRecoveredBuildings: [],
    newlyFoundHiddenObjects: [],
    regionUnlockEvent: null,
    worldRecoveredNow: false,
  };

  if (dt <= 0) return result;
  const stats = getEffectiveEquipmentStats(state, false);
  const clampedWarmup = Math.max(0.22, Math.min(1, warmupScale));
  const len = Math.hypot(dirX, dirZ);
  const ndx = len > 0.0001 ? dirX / len : 0;
  const ndz = len > 0.0001 ? dirZ / len : 1;

  const affectedRegions = new Set<RegionId>();
  let totalSnowReward = 0;

  for (const cell of state.cells) {
    if (cell.cleared) continue;
    if (!state.unlockedRegions.includes(cell.regionId)) continue;

    const vx = cell.x - originX;
    const vz = cell.z - originZ;
    const along = vx * ndx + vz * ndz;
    if (along < -0.45 || along > stats.range + cell.size * 0.45) continue;

    const clampedAlong = Math.max(0, Math.min(stats.range, along));
    const px = vx - ndx * clampedAlong;
    const pz = vz - ndz * clampedAlong;
    const perpDist = Math.hypot(px, pz);

    const effectiveRadius =
      stats.radius * (0.62 + 0.48 * (clampedAlong / Math.max(1, stats.range)));
    if (perpDist > effectiveRadius + cell.size * 0.42) continue;

    // Gentle radial falloff for smooth progressive edge melting
    const radialFactor = Math.max(0.32, 1 - perpDist / (effectiveRadius + cell.size * 0.65));
    const { meltRate } = computeSnowMeltRate(
      state,
      cell.snowType,
      state.equippedEquipment,
      cell.regionId,
      false,
    );
    const meltDelta = meltRate * radialFactor * clampedWarmup * dt;
    if (meltDelta <= 0) continue;

    const prevAmount = cell.amount;
    cell.amount = Math.max(0, cell.amount - meltDelta);
    const actualMelted = prevAmount - cell.amount;
    if (actualMelted <= 0) continue;

    result.meltedAmount += actualMelted;
    state.totalSnowCleared += actualMelted;
    result.changedCellIds.push(cell.id);
    affectedRegions.add(cell.regionId);

    if (cell.amount <= 0.01) {
      cell.amount = 0;
      cell.cleared = true;
      result.clearedCellIds.push(cell.id);
      const region = REGION_MAP[cell.regionId];
      const snowSpec = SNOW_TYPE_MAP[cell.snowType];
      const cellReward = Math.round(
        region.baseRewardPerCell * (0.85 + snowSpec.resistance * 0.15) * stats.efficiencyMultiplier,
      );
      state.money += cellReward;
      state.totalMoneyEarned += cellReward;
      totalSnowReward += cellReward;
    }
  }

  // Gentle equipment wear during heavy outdoor work (repaired at Home Workbench)
  if (result.meltedAmount > 0) {
    const wearMult = state.weather.current === 'coldwave' || state.weather.current === 'blizzard' ? 0.35 : 0.16;
    state.equipmentCondition = Math.max(15, state.equipmentCondition - dt * wearMult);
  }

  if (totalSnowReward > 0) {
    result.rewards.push({
      id: rewardSeq++,
      label: '제설 보상',
      amount: totalSnowReward,
      kind: 'snow',
    });
  }

  if (affectedRegions.size > 0) {
    evaluateMilestones(state, affectedRegions, result);
  }

  return result;
}

/**
 * Re-evaluates milestones after external snow-clearing events (e.g. Snow Mound Collapse).
 */
export function evaluateMilestonesForChangedCells(
  state: SaveState,
  changedCellIds: number[],
): MeltStepResult {
  const result: MeltStepResult = {
    meltedAmount: 0,
    changedCellIds: [...changedCellIds],
    clearedCellIds: [],
    rewards: [],
    newlyUnlockedRegions: [],
    newlyCompletedRegions: [],
    newlyRecoveredBuildings: [],
    newlyFoundHiddenObjects: [],
    regionUnlockEvent: null,
    worldRecoveredNow: false,
  };
  const affectedRegions = new Set<RegionId>();
  for (const cid of changedCellIds) {
    const cell = state.cells[cid];
    if (cell) {
      affectedRegions.add(cell.regionId);
      if (cell.cleared) result.clearedCellIds.push(cell.id);
    }
  }
  if (affectedRegions.size > 0) {
    evaluateMilestones(state, affectedRegions, result);
  }
  return result;
}

/**
 * Autonomous thermal drones melt snow in unlocked regions passively.
 */
export function tickAutoDrones(
  state: SaveState,
  dt: number,
): { result: MeltStepResult; targets: Array<{ x: number; z: number }> } {
  const result: MeltStepResult = {
    meltedAmount: 0,
    changedCellIds: [],
    clearedCellIds: [],
    rewards: [],
    newlyUnlockedRegions: [],
    newlyCompletedRegions: [],
    newlyRecoveredBuildings: [],
    newlyFoundHiddenObjects: [],
    regionUnlockEvent: null,
    worldRecoveredNow: false,
  };
  const targets: Array<{ x: number; z: number }> = [];

  const stats = getEffectiveEquipmentStats(state);
  if (stats.autoDroneCount <= 0 || dt <= 0) {
    return { result, targets };
  }

  const affectedRegions = new Set<RegionId>();
  let totalReward = 0;

  let picked = 0;
  for (const cell of state.cells) {
    if (picked >= stats.autoDroneCount) break;
    if (cell.cleared || !state.unlockedRegions.includes(cell.regionId)) continue;

    targets.push({ x: cell.x, z: cell.z });
    picked++;

    const region = REGION_MAP[cell.regionId];
    const snowSpec = SNOW_TYPE_MAP[cell.snowType];
    const eqEff = EQUIPMENT_SNOW_EFFICIENCY[state.equippedEquipment][cell.snowType];
    const droneEfficiency = Math.max(0.45, eqEff);
    const meltDelta = (stats.autoDronePower * droneEfficiency * dt) / snowSpec.resistance;
    const prev = cell.amount;
    cell.amount = Math.max(0, cell.amount - meltDelta);
    const actual = prev - cell.amount;
    if (actual > 0) {
      result.meltedAmount += actual;
      state.totalSnowCleared += actual;
      result.changedCellIds.push(cell.id);
      affectedRegions.add(cell.regionId);
    }

    if (cell.amount <= 0.01) {
      cell.amount = 0;
      cell.cleared = true;
      result.clearedCellIds.push(cell.id);
      const reward = Math.round(region.baseRewardPerCell * stats.efficiencyMultiplier);
      state.money += reward;
      state.totalMoneyEarned += reward;
      totalReward += reward;
    }
  }

  if (totalReward > 0) {
    result.rewards.push({
      id: rewardSeq++,
      label: '자동 드론 제설 수익',
      amount: totalReward,
      kind: 'snow',
    });
  }

  if (affectedRegions.size > 0) {
    evaluateMilestones(state, affectedRegions, result);
  }

  return { result, targets };
}

/**
 * Endless mode snowfall refill: resets snow in a chosen region (or all regions) while keeping
 * equipment, money, and celebratedRegionCompletions (so unlock popups never repeat!).
 */
export function triggerEndlessSnowfall(state: SaveState, targetRegionId?: RegionId): number {
  let refilled = 0;
  for (const cell of state.cells) {
    if (targetRegionId && cell.regionId !== targetRegionId) continue;
    cell.amount = cell.maxAmount;
    cell.cleared = false;
    refilled++;
  }
  state.notifications.unshift(
    makeNotification(
      'alert',
      targetRegionId
        ? `무한 제설: ${REGION_MAP[targetRegionId].name} 신규 폭설`
        : '무한 제설: 전 지역 신규 폭설 생성',
      '새로운 눈이 쌓였습니다! 업그레이드된 장비로 마음껏 제설을 즐기세요.',
    ),
  );
  return refilled;
}

export function serializeSaveState(state: SaveState): string {
  const compact = {
    ...state,
    version: SAVE_VERSION,
    cells: undefined,
    cellAmounts: state.cells.map((c) => Math.round(c.amount * 100) / 100),
  };
  return JSON.stringify(compact);
}

export function deserializeSaveState(raw: string): SaveState | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      (parsed.version !== SAVE_VERSION &&
        parsed.version !== 3 &&
        parsed.version !== 2 &&
        parsed.version !== 1)
    ) {
      return null;
    }
    const base = createInitialSaveState();

    // Restore exact cellAmounts for v2, v3, v4 (identical grid layout!)
    if (
      (parsed.version === SAVE_VERSION || parsed.version === 3 || parsed.version === 2) &&
      Array.isArray(parsed.cellAmounts)
    ) {
      const amounts: number[] = parsed.cellAmounts;
      for (let i = 0; i < base.cells.length && i < amounts.length; i++) {
        const a = Math.max(0, Math.min(base.cells[i].maxAmount, Number(amounts[i]) || 0));
        base.cells[i].amount = a;
        base.cells[i].cleared = a <= 0.01;
      }
    } else if (parsed.version === 1 && Array.isArray(parsed.completedRegions)) {
      // Graceful migration from v1: clear cells in already-completed regions
      const done = new Set<string>(parsed.completedRegions);
      for (const cell of base.cells) {
        if (done.has(cell.regionId)) {
          cell.amount = 0;
          cell.cleared = true;
        }
      }
    }

    const completedRegions: RegionId[] = Array.isArray(parsed.completedRegions)
      ? parsed.completedRegions
      : [];
    const celebratedRegionCompletions: RegionId[] = Array.isArray(
      parsed.celebratedRegionCompletions,
    )
      ? parsed.celebratedRegionCompletions
      : [...completedRegions];

    const weather =
      parsed.weather && typeof parsed.weather === 'object'
        ? { ...base.weather, ...parsed.weather }
        : base.weather;

    const randomEvents =
      parsed.randomEvents && typeof parsed.randomEvents === 'object'
        ? {
            ...base.randomEvents,
            ...parsed.randomEvents,
            triggeredSpotKeys: Array.isArray(parsed.randomEvents.triggeredSpotKeys)
              ? parsed.randomEvents.triggeredSpotKeys
              : [],
            recentEvents: Array.isArray(parsed.randomEvents.recentEvents)
              ? parsed.randomEvents.recentEvents
              : [],
            dynamicNews: Array.isArray(parsed.randomEvents.dynamicNews)
              ? parsed.randomEvents.dynamicNews
              : [],
          }
        : base.randomEvents;

    const equipmentMalfunction =
      parsed.equipmentMalfunction && typeof parsed.equipmentMalfunction === 'object'
        ? { ...base.equipmentMalfunction, ...parsed.equipmentMalfunction }
        : base.equipmentMalfunction;

    return {
      ...base,
      version: SAVE_VERSION,
      money: Number(parsed.money) || 0,
      totalMoneyEarned: Number(parsed.totalMoneyEarned) || 0,
      totalSnowCleared: Number(parsed.totalSnowCleared) || 0,
      playTimeSeconds: Number(parsed.playTimeSeconds) || 0,
      ownedEquipment:
        Array.isArray(parsed.ownedEquipment) && parsed.ownedEquipment.length > 0
          ? parsed.ownedEquipment
          : ['mini_heater'],
      equippedEquipment: EQUIPMENT_MAP[parsed.equippedEquipment as EquipmentId]
        ? parsed.equippedEquipment
        : 'mini_heater',
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      unlockedRegions:
        Array.isArray(parsed.unlockedRegions) && parsed.unlockedRegions.length > 0
          ? parsed.unlockedRegions
          : ['home_yard'],
      completedRegions,
      celebratedRegionCompletions,
      recoveredBuildings: Array.isArray(parsed.recoveredBuildings)
        ? parsed.recoveredBuildings
        : [],
      foundHiddenObjects: Array.isArray(parsed.foundHiddenObjects)
        ? parsed.foundHiddenObjects
        : [],
      claimedWorldObjects: Array.isArray(parsed.claimedWorldObjects)
        ? parsed.claimedWorldObjects
        : [],
      restoredPowerFacilities: Array.isArray(parsed.restoredPowerFacilities)
        ? parsed.restoredPowerFacilities
        : [],
      roadBonusesClaimed: Array.isArray(parsed.roadBonusesClaimed)
        ? parsed.roadBonusesClaimed
        : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : base.notifications,
      worldRecovered: Boolean(parsed.worldRecovered),
      endlessModeUnlocked: Boolean(parsed.endlessModeUnlocked),
      frontDoorOpen: Boolean(parsed.frontDoorOpen),
      playerPos: parsed.playerPos || base.playerPos,
      weather,
      equipmentCondition:
        typeof parsed.equipmentCondition === 'number'
          ? Math.max(0, Math.min(100, parsed.equipmentCondition))
          : 100,
      equipmentMalfunction,
      warmthBuffSeconds: Math.max(0, Number(parsed.warmthBuffSeconds) || 0),
      randomEvents,
      collectedSpecialItems: Array.isArray(parsed.collectedSpecialItems)
        ? parsed.collectedSpecialItems
        : [],
      discoveredStructures: Array.isArray(parsed.discoveredStructures)
        ? parsed.discoveredStructures
        : [],
      tutorial:
        parsed.tutorial && typeof parsed.tutorial === 'object'
          ? { ...createInitialTutorialState(false), ...parsed.tutorial }
          : createInitialTutorialState(false),
    };
  } catch {
    return null;
  }
}

export function loadSaveFromLocalStorage(): SaveState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
  if (!raw) return null;
  return deserializeSaveState(raw);
}

export function writeSaveToLocalStorage(state: SaveState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSaveState(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearSaveFromLocalStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(SAVE_STORAGE_KEY);
}
