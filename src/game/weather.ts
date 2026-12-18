import {
  HEATWAVE_NATURAL_MELT_RATE,
  REGION_LIST,
  REGION_MAP,
  WEATHER_MAP,
  WEATHER_REGION_MODIFIERS,
} from './catalog';
import {
  HomeRestSummary,
  PhoneNewsItem,
  PhoneNotification,
  RandomEventKind,
  RandomEventsState,
  RegionId,
  RewardEvent,
  SaveState,
  SnowCell,
  SnowType,
  SuddenEventRecord,
  TopAlertBanner,
  WeatherState,
  WeatherType,
} from './types';

let weatherNotifSeq = 1;
let weatherRewardSeq = 50000;
let eventSeq = 1;

function makeTimeLabel(weather: WeatherState): string {
  const h = Math.floor(weather.gameHour) % 24;
  const m = Math.floor((weather.gameHour - Math.floor(weather.gameHour)) * 60);
  return `Day ${weather.gameDay} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function pushWeatherNotification(
  state: SaveState,
  category: PhoneNotification['category'],
  title: string,
  body: string,
): void {
  state.notifications.unshift({
    id: `wn_${Date.now()}_${weatherNotifSeq++}`,
    category,
    title,
    body,
    timestamp: makeTimeLabel(state.weather),
    read: false,
  });
  if (state.notifications.length > 50) {
    state.notifications.length = 50;
  }
}

export function createInitialWeatherState(): WeatherState {
  return {
    current: 'light_snow',
    nextForecast: 'clear',
    remainingSeconds: 95,
    durationSeconds: 95,
    temperatureC: -7,
    windDirX: 0.82,
    windDirZ: 0.57,
    heatwaveIceWeakening: 0,
    coldwaveHardening: 0,
    puddleIntensity: 0,
    gameDay: 1,
    gameHour: 7.0,
    cycleIndex: 0,
    lastAlertedCycle: 0,
  };
}

export function createInitialRandomEventsState(): RandomEventsState {
  return {
    cooldownSeconds: 32,
    triggeredSpotKeys: [],
    recentEvents: [],
    dynamicNews: [],
    tempAnomaly: null,
  };
}

/**
 * Picks the next weather type based on unlocked regions & current weather so storms never chain unfairly
 * and each stage of progression feels varied and authentic.
 */
export function pickNextWeather(
  state: SaveState,
  excludeWeather: WeatherType,
  rng: () => number = Math.random,
): WeatherType {
  const unlockedCount = state.unlockedRegions.length;
  const weights: Array<{ type: WeatherType; weight: number }> = [
    { type: 'clear', weight: 28 },
    { type: 'light_snow', weight: 22 },
    { type: 'heatwave', weight: 16 },
    { type: 'strong_wind', weight: unlockedCount >= 2 ? 14 : 9 },
    { type: 'blizzard', weight: unlockedCount >= 2 ? 13 : 8 },
    { type: 'coldwave', weight: unlockedCount >= 3 ? 14 : 7 },
  ];

  // After a severe storm, favor clear or opportunity weather so pacing stays fair and rewarding
  if (WEATHER_MAP[excludeWeather].isSevere) {
    for (const w of weights) {
      if (w.type === 'clear' || w.type === 'heatwave') w.weight *= 1.8;
      if (WEATHER_MAP[w.type].isSevere) w.weight *= 0.35;
    }
  }

  // Mountain / late-game slightly increases coldwave & blizzard presence
  if (state.unlockedRegions.includes('mountain')) {
    for (const w of weights) {
      if (w.type === 'coldwave' || w.type === 'blizzard') w.weight *= 1.25;
    }
  }

  const filtered = weights.filter((w) => w.type !== excludeWeather);
  const total = filtered.reduce((acc, w) => acc + w.weight, 0);
  let r = rng() * total;
  for (const w of filtered) {
    r -= w.weight;
    if (r <= 0) return w.type;
  }
  return 'clear';
}

export function getAmbientTemperature(state: SaveState, regionId: RegionId | 'house'): number {
  if (regionId === 'house') return 22;
  const base = state.weather.temperatureC;
  const regOffset = WEATHER_REGION_MODIFIERS[regionId].tempOffsetC;
  const anomalyOffset =
    state.randomEvents.tempAnomaly && state.randomEvents.tempAnomaly.regionId === regionId
      ? state.randomEvents.tempAnomaly.tempDeltaC
      : 0;
  return Math.round(base + regOffset + anomalyOffset);
}

/**
 * Resistance multiplier applied to a snow cell based on current weather + regional anomaly.
 * - Heatwave softens snow & weakens ice layers (resistance goes DOWN -> easier to clear).
 * - Coldwave hardens snow & thickens ice (resistance goes UP -> tougher to clear).
 */
export function getWeatherResistanceMultiplier(
  state: SaveState,
  regionId: RegionId,
  snowType: SnowType,
): number {
  const mod = WEATHER_REGION_MODIFIERS[regionId];
  let mult = 1.0;

  if (state.weather.heatwaveIceWeakening > 0.01) {
    // Weather helps modestly without ever overriding snow resistance or letting basic gear bypass ice
    const iceFactor =
      snowType === 'ice' || snowType === 'frozen' || snowType === 'permafrost' ? 0.16 : 0.14;
    mult *= 1 - state.weather.heatwaveIceWeakening * iceFactor * Math.min(1.1, mod.heatwaveScale);
  }
  if (state.weather.coldwaveHardening > 0.01) {
    const freezeFactor =
      snowType === 'ice' || snowType === 'frozen' || snowType === 'permafrost' ? 0.28 : 0.22;
    mult *= 1 + state.weather.coldwaveHardening * freezeFactor * mod.coldwaveScale;
  }

  const anomaly = state.randomEvents.tempAnomaly;
  if (anomaly && anomaly.regionId === regionId) {
    if (anomaly.kind === 'warm_pocket') mult *= 0.85;
    else if (anomaly.kind === 'flash_freeze') mult *= 1.25;
  }

  return Math.max(0.75, Math.min(1.55, mult));
}

/**
 * Effective equipment efficiency multiplier from outdoor weather, warm meal buff, and malfunction.
 * When indoors, outdoor weather penalties NEVER apply.
 */
export function getWeatherEquipmentEfficiency(
  state: SaveState,
  isIndoors: boolean,
): number {
  let mult = 1.0;

  if (!isIndoors) {
    const spec = WEATHER_MAP[state.weather.current];
    mult *= spec.outdoorEfficiencyMult;
  }

  // Warm meal buff from home kitchen
  if (state.warmthBuffSeconds > 0) {
    mult *= 1.15;
  }

  // Low condition slight drag
  if (state.equipmentCondition < 35) {
    mult *= 0.85;
  }

  // Equipment malfunction cuts output drastically until repaired at home or cooled down
  if (state.equipmentMalfunction.active) {
    mult *= 0.15;
  }

  return mult;
}

export function getEquipmentWarmupDuration(state: SaveState, isIndoors: boolean): number {
  if (isIndoors) return 0.25;
  return WEATHER_MAP[state.weather.current].warmupSeconds;
}

/**
 * Generates regional weather advisories for the Phone Weather screen.
 */
export function getRegionalWeatherAdvisories(
  state: SaveState,
): Array<{ regionId: RegionId; regionName: string; tempC: number; advisory: string; severity: 'normal' | 'warn' | 'opportunity' }> {
  const weather = state.weather.current;
  const spec = WEATHER_MAP[weather];
  return REGION_LIST.filter((r) => state.unlockedRegions.includes(r.id)).map((r) => {
    const mod = WEATHER_REGION_MODIFIERS[r.id];
    const tempC = getAmbientTemperature(state, r.id);
    const anomaly = state.randomEvents.tempAnomaly;
    let advisory = mod.advisoryLabel;
    let severity: 'normal' | 'warn' | 'opportunity' = spec.isSevere
      ? 'warn'
      : spec.isOpportunity
        ? 'opportunity'
        : 'normal';

    if (anomaly && anomaly.regionId === r.id) {
      advisory =
        anomaly.kind === 'warm_pocket'
          ? '이상 고온 포켓 발생 — 주변 눈 빠른 자연 융해'
          : '국지 급속 결빙 발생 — 눈/얼음 저항 급상승';
      severity = anomaly.kind === 'warm_pocket' ? 'opportunity' : 'warn';
    } else if (weather === 'blizzard') {
      advisory =
        mod.blizzardScale >= 1.1
          ? `폭설 집중 경보 (${mod.advisoryLabel})`
          : `폭설 재적설 주의 (${mod.advisoryLabel})`;
    } else if (weather === 'heatwave') {
      advisory =
        mod.heatwaveScale >= 1.1
          ? `고온 융해 가속 (${mod.advisoryLabel})`
          : `자연 융해 진행 중 (${mod.advisoryLabel})`;
    } else if (weather === 'coldwave') {
      advisory = `강한 한파 결빙 (${mod.advisoryLabel})`;
    } else if (weather === 'strong_wind') {
      advisory = `강풍 표류 적설 (${mod.advisoryLabel})`;
    }

    return {
      regionId: r.id,
      regionName: r.name,
      tempC,
      advisory,
      severity,
    };
  });
}

export interface WeatherTransitionOutput {
  changed: boolean;
  banner: TopAlertBanner | null;
  majorEventPopup: SuddenEventRecord | null;
}

/**
 * Transitions weather cleanly, ensuring deduplicated phone notifications and top alert banners.
 */
export function transitionWeather(
  state: SaveState,
  targetWeather?: WeatherType,
  rng: () => number = Math.random,
): WeatherTransitionOutput {
  const nextType = targetWeather ?? state.weather.nextForecast;
  const spec = WEATHER_MAP[nextType];
  const duration = Math.round(spec.minDuration + rng() * (spec.maxDuration - spec.minDuration));
  const windAngle = rng() * Math.PI * 2;

  state.weather.current = nextType;
  state.weather.nextForecast = pickNextWeather(state, nextType, rng);
  state.weather.durationSeconds = duration;
  state.weather.remainingSeconds = duration;
  state.weather.temperatureC = spec.baseTempC;
  state.weather.windDirX = Math.cos(windAngle);
  state.weather.windDirZ = Math.sin(windAngle);
  state.weather.cycleIndex += 1;

  // Deduplicate alerts strictly by cycleIndex
  if (state.weather.lastAlertedCycle === state.weather.cycleIndex) {
    return { changed: true, banner: null, majorEventPopup: null };
  }
  state.weather.lastAlertedCycle = state.weather.cycleIndex;

  let banner: TopAlertBanner | null = null;
  let majorEventPopup: SuddenEventRecord | null = null;

  if (nextType === 'blizzard') {
    const title = '긴급 기상 경보: 폭설 발생';
    const body =
      '강한 눈보라가 몰아치며 시야가 급격히 줄어들고 눈이 다시 쌓입니다. 집으로 돌아가 휴식하거나 장비를 점검할 수 있습니다.';
    pushWeatherNotification(state, 'weather', title, body);
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'warning',
      title,
      subtitle: '시야 감소 · 재적설 발생 · 실내 대피 및 휴식 가능',
    };
  } else if (nextType === 'heatwave') {
    const title = '이상 고온 현상 발생';
    const body =
      '주변의 눈이 빠르게 녹기 시작했습니다. 일부 얼음 지형의 강도가 감소합니다. 지금이 제설 절호의 기회입니다!';
    pushWeatherNotification(state, 'weather', title, body);
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'weather',
      title,
      subtitle: '주변의 눈 자연 융해 시작 · 얼음 지형 강도 감소',
    };
  } else if (nextType === 'coldwave') {
    const title = '기상 특보: 한파 경보';
    const body =
      '기온이 급락해 눈이 단단하게 굳고 얼음층이 두꺼워집니다. 장비 예열 시간이 길어지니 집에서 따뜻한 식사 후 작업하세요.';
    pushWeatherNotification(state, 'weather', title, body);
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'warning',
      title,
      subtitle: '눈·얼음 경화 · 장비 예열 시간 증가',
    };
  } else if (nextType === 'strong_wind') {
    const title = '기상 주의보: 강풍 발생';
    const body =
      '거센 바람을 타고 눈이 이동하며 골목과 특정 지형에 눈더미가 쌓입니다. 이미 치운 도로에도 눈이 날려올 수 있습니다.';
    pushWeatherNotification(state, 'weather', title, body);
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'weather',
      title,
      subtitle: '바람 방향 눈 표류 · 일부 구역 재적설 주의',
    };
  } else if (nextType === 'clear') {
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'info',
      title: '기상 회복: 맑은 날씨',
      subtitle: '눈보라가 잦아들고 시야가 트였습니다. 정상 효율로 제설을 진행하세요.',
    };
  } else {
    banner = {
      id: `wb_${state.weather.cycleIndex}`,
      category: 'info',
      title: '기상 변화: 약한 눈',
      subtitle: '가벼운 눈발이 흩날립니다.',
    };
  }

  return { changed: true, banner, majorEventPopup };
}

export interface WeatherTickResult {
  changedCellIds: number[];
  weatherTransitioned: boolean;
  banner: TopAlertBanner | null;
  naturalMeltedAmount: number;
  accumulatedAmount: number;
  driftedAmount: number;
  malfunctionCleared: boolean;
}

/**
 * Advances dynamic weather simulation by `dt` seconds:
 * - Updates game clock & remaining weather duration
 * - Applies Blizzard accumulation, Heatwave natural melt & ice weakening,
 *   Coldwave hardening & ice thickening, Strong Wind snow transport, and Temp Anomalies.
 * - Respects player progress (never wipes completed regions' completion flags or clears all snow instantly).
 */
export function tickWeatherSystem(
  state: SaveState,
  dt: number,
  isIndoors: boolean,
  rng: () => number = Math.random,
): WeatherTickResult {
  const result: WeatherTickResult = {
    changedCellIds: [],
    weatherTransitioned: false,
    banner: null,
    naturalMeltedAmount: 0,
    accumulatedAmount: 0,
    driftedAmount: 0,
    malfunctionCleared: false,
  };
  if (dt <= 0) return result;

  // Advance in-game clock (1 real second = 1 in-game minute => 60s = 1 hour)
  state.weather.gameHour += dt / 60;
  if (state.weather.gameHour >= 24) {
    state.weather.gameHour -= 24;
    state.weather.gameDay += 1;
  }

  // Tick buffs, malfunction cooldown, random event cooldown, and temp anomaly
  if (state.warmthBuffSeconds > 0) {
    state.warmthBuffSeconds = Math.max(0, state.warmthBuffSeconds - dt);
  }
  if (state.equipmentMalfunction.active) {
    // Recovers 2.5x faster indoors
    const coolRate = isIndoors ? 2.5 : 1.0;
    state.equipmentMalfunction.remainingSeconds = Math.max(
      0,
      state.equipmentMalfunction.remainingSeconds - dt * coolRate,
    );
    if (state.equipmentMalfunction.remainingSeconds <= 0) {
      state.equipmentMalfunction.active = false;
      state.equipmentMalfunction.kind = null;
      state.equipmentMalfunction.message = '';
      result.malfunctionCleared = true;
    }
  }
  if (state.randomEvents.cooldownSeconds > 0) {
    state.randomEvents.cooldownSeconds = Math.max(0, state.randomEvents.cooldownSeconds - dt);
  }
  if (state.randomEvents.tempAnomaly) {
    state.randomEvents.tempAnomaly.remainingSeconds -= dt;
    if (state.randomEvents.tempAnomaly.remainingSeconds <= 0) {
      state.randomEvents.tempAnomaly = null;
    }
  }

  // Countdown current weather and transition when expired
  state.weather.remainingSeconds -= dt;
  if (state.weather.remainingSeconds <= 0) {
    const trans = transitionWeather(state, undefined, rng);
    result.weatherTransitioned = trans.changed;
    result.banner = trans.banner;
  }

  const current = state.weather.current;
  const spec = WEATHER_MAP[current];
  // Smooth temperature approach
  state.weather.temperatureC += (spec.baseTempC - state.weather.temperatureC) * Math.min(1, dt * 0.25);

  // Smooth heatwave weakening, coldwave hardening, and puddle fade
  if (current === 'heatwave') {
    state.weather.heatwaveIceWeakening = Math.min(1, state.weather.heatwaveIceWeakening + dt * 0.04);
    state.weather.coldwaveHardening = Math.max(0, state.weather.coldwaveHardening - dt * 0.08);
    state.weather.puddleIntensity = Math.min(1, state.weather.puddleIntensity + dt * 0.05);
  } else if (current === 'coldwave') {
    state.weather.coldwaveHardening = Math.min(1, state.weather.coldwaveHardening + dt * 0.045);
    state.weather.heatwaveIceWeakening = Math.max(0, state.weather.heatwaveIceWeakening - dt * 0.08);
    state.weather.puddleIntensity = Math.max(0, state.weather.puddleIntensity - dt * 0.09);
  } else {
    state.weather.heatwaveIceWeakening = Math.max(0, state.weather.heatwaveIceWeakening - dt * 0.03);
    state.weather.coldwaveHardening = Math.max(0, state.weather.coldwaveHardening - dt * 0.03);
    state.weather.puddleIntensity = Math.max(0, state.weather.puddleIntensity - dt * 0.015);
  }

  // Do not alter outdoor snow if the entire world is already recovered (unless player chose endless mode snow)
  const changedSet = new Set<number>();

  // 1) HEATWAVE: Natural snow melting by snow type (separate from equipment!)
  if (current === 'heatwave') {
    for (const cell of state.cells) {
      if (cell.cleared || !state.unlockedRegions.includes(cell.regionId)) continue;
      const mod = WEATHER_REGION_MODIFIERS[cell.regionId];
      const baseNaturalRate = HEATWAVE_NATURAL_MELT_RATE[cell.snowType];
      // Cap natural heatwave melt so it softens and shrinks piles dramatically but never wipes an entire cell from 100% -> 0% instantly
      const meltDelta = baseNaturalRate * mod.heatwaveScale * dt;
      if (meltDelta <= 0) continue;

      // Leave a solid slush/snow floor (22% normal, 40% thick/hard) so heatwave softens piles without removing clearing challenge
      const naturalFloor = cell.snowType === 'normal' ? cell.maxAmount * 0.22 : cell.maxAmount * 0.4;
      if (cell.amount > naturalFloor) {
        const nextAmt = Math.max(naturalFloor, cell.amount - meltDelta);
        const diff = cell.amount - nextAmt;
        if (diff > 0.001) {
          cell.amount = nextAmt;
          result.naturalMeltedAmount += diff;
          changedSet.add(cell.id);
        }
      }
    }
  }

  // 2) BLIZZARD & LIGHT SNOW: Snow accumulation on unlocked regions (blizzard can also dust cleared cells)
  if (current === 'blizzard' || current === 'light_snow') {
    const isBlizzard = current === 'blizzard';
    for (const cell of state.cells) {
      if (!state.unlockedRegions.includes(cell.regionId)) continue;
      const regionCompleted = state.completedRegions.includes(cell.regionId);
      // Never unfairly re-bury an already 100% completed region during light snow, and keep blizzard dusting gentle on completed zones
      if (regionCompleted && !isBlizzard) continue;

      const mod = WEATHER_REGION_MODIFIERS[cell.regionId];
      const rate = spec.snowAccumulationRate * mod.blizzardScale;

      if (!cell.cleared) {
        // Partially cleared or uncleared cells accumulate snow faster during blizzard
        if (cell.amount < cell.maxAmount) {
          const add = rate * dt;
          const nextAmt = Math.min(cell.maxAmount, cell.amount + add);
          if (nextAmt > cell.amount + 0.001) {
            result.accumulatedAmount += nextAmt - cell.amount;
            cell.amount = nextAmt;
            changedSet.add(cell.id);
          }
        }
      } else if (isBlizzard) {
        // Blizzard can selectively re-deposit thin drifts on cleared roads/alleys/yards (max ~35% cap so progress is respected)
        const deterministicSpot = ((cell.id * 17 + state.weather.cycleIndex * 7) % 5) === 0;
        if (deterministicSpot && !regionCompleted) {
          const add = rate * 0.55 * dt;
          const cap = cell.maxAmount * 0.42;
          cell.amount = Math.min(cap, cell.amount + add);
          if (cell.amount > 0.25) {
            cell.cleared = false;
          }
          result.accumulatedAmount += add;
          changedSet.add(cell.id);
        }
      }
    }
  }

  // 3) COLDWAVE: Ice & frozen layers thicken slightly over time
  if (current === 'coldwave') {
    for (const cell of state.cells) {
      if (!state.unlockedRegions.includes(cell.regionId) || cell.cleared) continue;
      if (cell.snowType === 'ice' || cell.snowType === 'frozen' || cell.snowType === 'compacted') {
        const mod = WEATHER_REGION_MODIFIERS[cell.regionId];
        if (cell.amount < cell.maxAmount) {
          const add = 0.35 * mod.coldwaveScale * dt;
          const nextAmt = Math.min(cell.maxAmount, cell.amount + add);
          if (nextAmt > cell.amount + 0.001) {
            result.accumulatedAmount += nextAmt - cell.amount;
            cell.amount = nextAmt;
            changedSet.add(cell.id);
          }
        }
      }
    }
  }

  // 4) STRONG WIND: Snow physically shifts along wind vector (erodes upwind, piles downwind & drifts onto cleared alleys/lanes)
  if (current === 'strong_wind') {
    const wx = state.weather.windDirX;
    const wz = state.weather.windDirZ;
    for (const cell of state.cells) {
      if (!state.unlockedRegions.includes(cell.regionId)) continue;
      if (state.completedRegions.includes(cell.regionId)) continue;
      const mod = WEATHER_REGION_MODIFIERS[cell.regionId];
      // Dot product of position along wind determines upwind erosion vs downwind drift accumulation
      const projection = Math.sin((cell.x * wx + cell.z * wz) * 0.24);
      const driftRate = 0.85 * mod.windDriftScale * dt;

      if (projection < -0.25 && !cell.cleared && cell.amount > cell.maxAmount * 0.25) {
        // Upwind exposed snow blows away slightly
        const lose = Math.min(cell.amount - cell.maxAmount * 0.25, driftRate * 0.75);
        if (lose > 0.001) {
          cell.amount -= lose;
          result.driftedAmount += lose;
          changedSet.add(cell.id);
        }
      } else if (projection > 0.32) {
        // Downwind sheltered pockets & roads/alleys accumulate windblown snowdrifts
        const isDriftTarget =
          !cell.cleared ||
          ((cell.terrainType === 'alley' || cell.terrainType === 'road' || cell.terrainType === 'driveway') &&
            (cell.id % 3 === 0));
        if (isDriftTarget) {
          const cap = cell.cleared ? cell.maxAmount * 0.35 : cell.maxAmount;
          if (cell.amount < cap) {
            const gain = Math.min(cap - cell.amount, driftRate);
            if (gain > 0.001) {
              cell.amount += gain;
              if (cell.cleared && cell.amount > 0.3) {
                cell.cleared = false;
              }
              result.driftedAmount += gain;
              changedSet.add(cell.id);
            }
          }
        }
      }
    }
  }

  // 5) LOCALIZED TEMP ANOMALY EVENT
  const anomaly = state.randomEvents.tempAnomaly;
  if (anomaly && state.unlockedRegions.includes(anomaly.regionId)) {
    for (const cell of state.cells) {
      if (cell.regionId !== anomaly.regionId || cell.cleared) continue;
      if (anomaly.kind === 'warm_pocket') {
        const floor = cell.maxAmount * 0.15;
        if (cell.amount > floor) {
          const nextAmt = Math.max(floor, cell.amount - 0.65 * dt);
          result.naturalMeltedAmount += cell.amount - nextAmt;
          cell.amount = nextAmt;
          changedSet.add(cell.id);
        }
      } else if (anomaly.kind === 'flash_freeze') {
        if (cell.amount < cell.maxAmount) {
          const nextAmt = Math.min(cell.maxAmount, cell.amount + 0.45 * dt);
          result.accumulatedAmount += nextAmt - cell.amount;
          cell.amount = nextAmt;
          changedSet.add(cell.id);
        }
      }
    }
  }

  result.changedCellIds = Array.from(changedSet);
  return result;
}

/**
 * Home Rest system (Bed or Sofa): advances time, clears severe weather if waiting out storm,
 * restores equipment cooldown, and pushes a post-rest briefing to the player's smartphone.
 */
export function performHomeRest(
  state: SaveState,
  mode: 'short' | 'wait_weather' | 'sofa',
  rng: () => number = Math.random,
): HomeRestSummary {
  const previousWeather = state.weather.current;
  let simSecondsPassed = 30;
  let activityName = '침대에서 휴식';

  if (mode === 'sofa') {
    simSecondsPassed = 25;
    activityName = '소파에서 휴식';
  } else if (mode === 'wait_weather') {
    // Advance past the current severe weather into the next calm/favorable cycle
    simSecondsPassed = Math.max(40, state.weather.remainingSeconds + 5);
    activityName = '폭설·악천후 종료까지 대기';
  } else {
    simSecondsPassed = 45;
    activityName = '침대에서 깊은 휴식';
  }

  // Advance clock (1 real sec = 1 game min)
  const hoursPassed = Math.round((simSecondsPassed / 60) * 10) / 10;
  state.weather.gameHour += simSecondsPassed / 60;
  while (state.weather.gameHour >= 24) {
    state.weather.gameHour -= 24;
    state.weather.gameDay += 1;
  }

  // Advance weather timer & transition if expired (ensure wait_weather exits severe weather)
  state.weather.remainingSeconds -= simSecondsPassed;
  if (state.weather.remainingSeconds <= 0 || mode === 'wait_weather') {
    let target = state.weather.nextForecast;
    if (mode === 'wait_weather' && WEATHER_MAP[target].isSevere) {
      target = rng() < 0.35 ? 'heatwave' : 'clear';
    }
    transitionWeather(state, target, rng);
  }

  // Recover equipment overheat/freeze jam cleanly while resting indoors
  if (state.equipmentMalfunction.active) {
    state.equipmentMalfunction.active = false;
    state.equipmentMalfunction.kind = null;
    state.equipmentMalfunction.remainingSeconds = 0;
    state.equipmentMalfunction.message = '';
  }
  state.equipmentCondition = Math.min(100, state.equipmentCondition + (mode === 'sofa' ? 12 : 25));

  // Compute remaining work for phone post-rest briefing
  let totalSnow = 0;
  let remainingSnow = 0;
  for (const c of state.cells) {
    totalSnow += c.maxAmount;
    remainingSnow += c.amount;
  }
  const worldPct =
    totalSnow > 0 ? Math.min(100, Math.round(((totalSnow - remainingSnow) / totalSnow) * 1000) / 10) : 100;
  const remainingRegionsCount = REGION_LIST.length - state.completedRegions.length;
  const newSpec = WEATHER_MAP[state.weather.current];
  const note =
    previousWeather !== state.weather.current
      ? `휴식하는 사이 날씨가 [${WEATHER_MAP[previousWeather].name}]에서 [${newSpec.name}] (${Math.round(state.weather.temperatureC)}°C)로 바뀌었습니다.`
      : `현재 외부 날씨는 [${newSpec.name}] (${Math.round(state.weather.temperatureC)}°C)이며 약 ${Math.ceil(state.weather.remainingSeconds)}초 남았습니다.`;

  pushWeatherNotification(
    state,
    'weather',
    `휴식 완료 · 현재 날씨: ${newSpec.name}`,
    `${note} 전체 복구율 ${worldPct.toFixed(1)}% (남은 미복구 구역 ${remainingRegionsCount}곳)`,
  );

  return {
    activityName,
    hoursPassed: Math.max(0.4, hoursPassed),
    previousWeather,
    newWeather: state.weather.current,
    temperatureC: Math.round(state.weather.temperatureC),
    worldRecoveryPercent: worldPct,
    remainingRegionsCount,
    note,
  };
}

/**
 * Kitchen Meal: eating a warm meal grants a 150s Warmth Buff (+15% work efficiency outdoors).
 */
export function performHomeMeal(state: SaveState): {
  buffSeconds: number;
  message: string;
} {
  state.warmthBuffSeconds = 150;
  state.weather.gameHour += 0.25;
  if (state.weather.gameHour >= 24) {
    state.weather.gameHour -= 24;
    state.weather.gameDay += 1;
  }
  const message = '따뜻한 식사로 체온을 완전히 회복했습니다! (150초간 제설 출력 +15%)';
  pushWeatherNotification(state, 'alert', '식사 완료: 온기 버프 활성화', message);
  return { buffSeconds: 150, message };
}

/**
 * Workbench Inspection & Maintenance: repairs any equipment malfunction and restores condition to 100%.
 */
export function performHomeRepair(state: SaveState): {
  repairedMalfunction: boolean;
  conditionAfter: number;
  message: string;
} {
  const hadMalfunction = state.equipmentMalfunction.active;
  state.equipmentMalfunction.active = false;
  state.equipmentMalfunction.kind = null;
  state.equipmentMalfunction.remainingSeconds = 0;
  state.equipmentMalfunction.message = '';
  state.equipmentCondition = 100;
  const message = hadMalfunction
    ? '장비 과열·결빙 이상을 완전히 수리하고 발열 코일을 100% 정비했습니다!'
    : '장비 노즐과 발열 코일을 100% 최상 상태로 점검·정비했습니다.';
  pushWeatherNotification(state, 'upgrade', '장비 점검 및 정비 완료', message);
  return {
    repairedMalfunction: hadMalfunction,
    conditionAfter: 100,
    message,
  };
}

export interface RandomEventTriggerResult {
  triggered: boolean;
  event: SuddenEventRecord | null;
  banner: TopAlertBanner | null;
  rewards: RewardEvent[];
  changedCellIds: number[];
  collapsePos?: { x: number; z: number };
  majorPopup: SuddenEventRecord | null;
}

/**
 * Evaluates and triggers one of the 7 sudden random events during active outdoor snow clearing.
 * Strictly prevents infinite repetition at the same location via `triggeredSpotKeys`.
 */
export function tryTriggerRandomEvent(
  state: SaveState,
  playerX: number,
  playerZ: number,
  regionId: RegionId,
  forceKind?: RandomEventKind,
  rng: () => number = Math.random,
): RandomEventTriggerResult {
  const empty: RandomEventTriggerResult = {
    triggered: false,
    event: null,
    banner: null,
    rewards: [],
    changedCellIds: [],
    majorPopup: null,
  };

  if (!forceKind && state.randomEvents.cooldownSeconds > 0) {
    return empty;
  }

  // Spot key bucket (6m x 6m cell) prevents infinite repeating events in the same spot
  const spotX = Math.round(playerX / 6);
  const spotZ = Math.round(playerZ / 6);
  const spotKey = `${regionId}_${spotX}_${spotZ}`;

  const pool: RandomEventKind[] = [
    'snow_collapse',
    'buried_car',
    'power_discovery',
    'equipment_malfunction',
    'temp_anomaly',
    'breaking_news',
    'hidden_find',
  ];

  // Filter out spot-bound events if this spot already fired one (unless forced in tests)
  let chosenKind: RandomEventKind;
  if (forceKind) {
    chosenKind = forceKind;
  } else {
    const spotAlreadyUsed = state.randomEvents.triggeredSpotKeys.includes(spotKey);
    const candidates = pool.filter((k) => {
      if (spotAlreadyUsed && (k === 'snow_collapse' || k === 'buried_car' || k === 'hidden_find' || k === 'power_discovery')) {
        return false;
      }
      if (k === 'equipment_malfunction' && state.equipmentMalfunction.active) return false;
      if (k === 'temp_anomaly' && state.randomEvents.tempAnomaly !== null) return false;
      return true;
    });
    if (candidates.length === 0) return empty;
    chosenKind = candidates[Math.floor(rng() * candidates.length)];
  }

  // Cooldown 55–80s so sudden events feel exciting and never spammy
  state.randomEvents.cooldownSeconds = 55 + Math.round(rng() * 25);
  if (
    !state.randomEvents.triggeredSpotKeys.includes(spotKey) &&
    (chosenKind === 'snow_collapse' ||
      chosenKind === 'buried_car' ||
      chosenKind === 'hidden_find' ||
      chosenKind === 'power_discovery')
  ) {
    state.randomEvents.triggeredSpotKeys.push(spotKey);
  }

  const region = REGION_MAP[regionId];
  const timestamp = makeTimeLabel(state.weather);
  const eventId = `ev_${Date.now()}_${eventSeq++}`;
  const rewards: RewardEvent[] = [];
  const changedCellIds: number[] = [];
  let collapsePos: { x: number; z: number } | undefined;

  let record: SuddenEventRecord;
  let banner: TopAlertBanner;
  let majorPopup: SuddenEventRecord | null = null;

  if (chosenKind === 'snow_collapse') {
    // Collapses up to 3 nearby uncleared snow cells in the region, opening a path + salvage bonus
    const nearby: SnowCell[] = state.cells
      .filter((c) => !c.cleared && c.regionId === regionId)
      .sort(
        (a, b) =>
          Math.hypot(a.x - playerX, a.z - playerZ) - Math.hypot(b.x - playerX, b.z - playerZ),
      )
      .slice(0, 3);

    for (const c of nearby) {
      c.amount = Math.max(0, c.amount * 0.25);
      if (c.amount <= 1.5) {
        c.amount = 0;
        c.cleared = true;
      }
      changedCellIds.push(c.id);
    }
    if (nearby.length > 0) {
      collapsePos = { x: nearby[0].x, z: nearby[0].z };
    } else {
      collapsePos = { x: playerX, z: playerZ + 2 };
    }

    const bonus = Math.round(region.baseRewardPerCell * 5.5);
    state.money += bonus;
    state.totalMoneyEarned += bonus;
    rewards.push({
      id: weatherRewardSeq++,
      label: '눈더미 붕괴 · 매몰 물자 발견',
      amount: bonus,
      kind: 'event',
    });

    record = {
      id: eventId,
      kind: 'snow_collapse',
      title: '돌발 이벤트: 눈더미 붕괴!',
      headline: `${region.name}에서 쌓여 있던 거대 눈더미가 무너졌습니다!`,
      description: `무너진 눈더미 아래 숨어 있던 통로와 비상 보급품(+₩${bonus.toLocaleString()})이 드러났습니다.`,
      regionId,
      timestamp,
      rewardAmount: bonus,
      isMajor: true,
      x: collapsePos.x,
      z: collapsePos.z,
    };
    banner = {
      id: eventId,
      category: 'event',
      title: '눈더미 붕괴 발생!',
      subtitle: `${region.name} 주변 눈이 무너지며 길이 열렸습니다 (+₩${bonus.toLocaleString()})`,
    };
    majorPopup = record;
  } else if (chosenKind === 'buried_car') {
    const bonus = Math.round(120 + region.order * 95);
    state.money += bonus;
    state.totalMoneyEarned += bonus;
    rewards.push({
      id: weatherRewardSeq++,
      label: '묻혀 있던 차량 발견 보상',
      amount: bonus,
      kind: 'event',
    });

    record = {
      id: eventId,
      kind: 'buried_car',
      title: '돌발 발견: 눈에 묻힌 차량 확인',
      headline: `${region.name} 눈 속에서 고립된 차량을 발견했습니다!`,
      description: `차량 주변 제설 신호를 등록해 긴급 견인·복구 보상금 ₩${bonus.toLocaleString()}을 지급받았습니다.`,
      regionId,
      timestamp,
      rewardAmount: bonus,
      isMajor: false,
      x: playerX,
      z: playerZ,
    };
    banner = {
      id: eventId,
      category: 'event',
      title: '묻혀 있던 자동차 발견!',
      subtitle: `긴급 차량 구조 신고 보상 +₩${bonus.toLocaleString()}`,
    };
  } else if (chosenKind === 'power_discovery') {
    const bonus = Math.round(160 + region.order * 130);
    state.money += bonus;
    state.totalMoneyEarned += bonus;
    // Also gives 120s auxiliary power surge buff (via warmthBuffSeconds boost)
    state.warmthBuffSeconds = Math.max(state.warmthBuffSeconds, 120);
    rewards.push({
      id: weatherRewardSeq++,
      label: '보조 전력 중계기 복구 (출력 부스트)',
      amount: bonus,
      kind: 'power',
    });

    record = {
      id: eventId,
      kind: 'power_discovery',
      title: '돌발 발견: 보조 전력 시설 가동',
      headline: `${region.name}에서 동결된 보조 배전 중계기를 복구했습니다!`,
      description: `집과 장비에 보조 전력이 공급되어 120초간 열 출력이 +15% 상승하며 복구 지원금 ₩${bonus.toLocaleString()}을 받았습니다.`,
      regionId,
      timestamp,
      rewardAmount: bonus,
      isMajor: true,
      x: playerX,
      z: playerZ,
    };
    banner = {
      id: eventId,
      category: 'event',
      title: '전력 시설 발견 및 복구!',
      subtitle: `120초간 출력 +15% 보너스 · +₩${bonus.toLocaleString()}`,
    };
    majorPopup = record;
  } else if (chosenKind === 'equipment_malfunction') {
    const isCold = state.weather.current === 'coldwave' || state.weather.current === 'blizzard';
    state.equipmentMalfunction = {
      active: true,
      kind: isCold ? 'freeze_jam' : 'overheat',
      remainingSeconds: 28,
      message: isCold
        ? '노즐 결빙 발생! 출력 급감 — 집 정비대에서 즉시 수리 가능'
        : '발열 코일 과열! 출력 급감 — 집 정비대에서 즉시 정비 가능',
    };
    state.equipmentCondition = Math.max(20, state.equipmentCondition - 25);

    record = {
      id: eventId,
      kind: 'equipment_malfunction',
      title: isCold ? '장비 이상: 노즐 결빙' : '장비 이상: 발열 코일 과열',
      headline: isCold
        ? '극한 냉기로 제설 장비 노즐이 일시적으로 얼어붙었습니다!'
        : '연속 가동으로 제설 장비가 과열되어 출력이 크게 떨어졌습니다!',
      description:
        '집 안 [장비 정비대]에서 즉시 수리·정비하거나 잠시 작동을 멈추고 대기하면 정상 복구됩니다.',
      regionId,
      timestamp,
      isMajor: true,
    };
    banner = {
      id: eventId,
      category: 'warning',
      title: record.title,
      subtitle: '출력 저하 — 집 정비 작업대에서 즉시 수리할 수 있습니다.',
    };
    majorPopup = record;
  } else if (chosenKind === 'temp_anomaly') {
    const isWarm = rng() < 0.55;
    state.randomEvents.tempAnomaly = {
      regionId,
      kind: isWarm ? 'warm_pocket' : 'flash_freeze',
      remainingSeconds: 45,
      tempDeltaC: isWarm ? 13 : -12,
    };
    record = {
      id: eventId,
      kind: 'temp_anomaly',
      title: isWarm ? '돌발 기상: 국지 이상 고온' : '돌발 기상: 국지 급속 한파',
      headline: isWarm
        ? `${region.name} 일대의 기온이 갑자기 +13°C 상승했습니다!`
        : `${region.name} 일대에 급격한 냉기가 유입되어 눈이 빠르게 얼어붙습니다!`,
      description: isWarm
        ? '45초 동안 해당 지역의 눈이 자연적으로 녹고 저항값이 낮아집니다.'
        : '45초 동안 해당 지역의 눈과 얼음이 단단해지니 주의하세요.',
      regionId,
      timestamp,
      isMajor: false,
    };
    banner = {
      id: eventId,
      category: isWarm ? 'weather' : 'warning',
      title: record.title,
      subtitle: `${region.name} 45초간 ${isWarm ? '빠른 자연 융해' : '눈·얼음 경화'}`,
    };
  } else if (chosenKind === 'breaking_news') {
    const otherRegions = REGION_LIST.filter((r) => r.id !== regionId);
    const targetRegion = otherRegions[Math.floor(rng() * otherRegions.length)];
    const newsItem: PhoneNewsItem = {
      id: `dnews_${eventId}`,
      tag: '돌발 상황',
      title: `[기상 관측] ${targetRegion.name} 일대 특이 기상 전선 포착`,
      summary: `기상 레이더 분석 결과 ${targetRegion.name} 상공에 급격한 기압 변화가 감지되었습니다. 곧 전 지역 날씨에 영향을 줄 수 있습니다.`,
      timeLabel: timestamp,
      unlockedAtWorldPercent: 0,
    };
    state.randomEvents.dynamicNews.unshift(newsItem);
    if (state.randomEvents.dynamicNews.length > 12) {
      state.randomEvents.dynamicNews.length = 12;
    }

    record = {
      id: eventId,
      kind: 'breaking_news',
      title: '긴급 뉴스 수신',
      headline: newsItem.title,
      description: newsItem.summary,
      regionId: targetRegion.id,
      timestamp,
      isMajor: false,
    };
    banner = {
      id: eventId,
      category: 'info',
      title: '긴급 기상 뉴스 도착',
      subtitle: `${targetRegion.name} 기상 변화 관측 — 휴대폰 뉴스 탭에서 확인하세요.`,
    };
  } else {
    // hidden_find
    const bonus = Math.round(145 + region.order * 115);
    state.money += bonus;
    state.totalMoneyEarned += bonus;
    rewards.push({
      id: weatherRewardSeq++,
      label: '눈 속 숨겨진 보급 상자 발견',
      amount: bonus,
      kind: 'hidden',
    });

    record = {
      id: eventId,
      kind: 'hidden_find',
      title: '숨겨진 물건 발견!',
      headline: `${region.name} 눈층 아래서 오래된 제설 부품과 자원 상자를 발견했습니다!`,
      description: `회수한 희귀 열선 부품과 자원으로 ₩${bonus.toLocaleString()}의 복구 자금을 확보했습니다.`,
      regionId,
      timestamp,
      rewardAmount: bonus,
      isMajor: false,
      x: playerX,
      z: playerZ,
    };
    banner = {
      id: eventId,
      category: 'event',
      title: '숨겨진 보급품 발견!',
      subtitle: `자원 및 오래된 제설 부품 회수 (+₩${bonus.toLocaleString()})`,
    };
  }

  state.randomEvents.recentEvents.unshift(record);
  if (state.randomEvents.recentEvents.length > 20) {
    state.randomEvents.recentEvents.length = 20;
  }

  pushWeatherNotification(state, 'event', record.title, record.description);

  return {
    triggered: true,
    event: record,
    banner,
    rewards,
    changedCellIds,
    collapsePos,
    majorPopup,
  };
}
