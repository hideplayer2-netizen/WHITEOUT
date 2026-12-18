import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buyEquipment,
  buyUpgrade,
  checkAutoCollectNearby,
  collectSpecialItem,
  computeRegionSummaries,
  computeSnowMeltRate,
  computeWorldRecoveryPercent,
  createInitialSaveState,
  deserializeSaveState,
  evaluateMilestonesForChangedCells,
  getEffectiveEquipmentStats,
  getSpecialItemPowerBonusMultiplier,
  getUnlockedNews,
  getWorldObjectById,
  interactWorldObject,
  meltSnowInCone,
  SAVE_VERSION,
  serializeSaveState,
  tickAutoDrones,
  triggerEndlessSnowfall,
} from './simulation';
import { RARITY_MAP, SPECIAL_ITEM_LIST } from './catalog';
import { skipTutorial, startTutorial, updateTutorialProgress } from './tutorial';
import {
  getAmbientTemperature,
  getEquipmentWarmupDuration,
  getRegionalWeatherAdvisories,
  getWeatherEquipmentEfficiency,
  getWeatherResistanceMultiplier,
  performHomeMeal,
  performHomeRepair,
  performHomeRest,
  tickWeatherSystem,
  transitionWeather,
  tryTriggerRandomEvent,
} from './weather';
import { RandomEventKind, SnowType } from './types';

test('initial world generates all 6 snow types across all 6 regions and keeps house & porch stairs snow-free', () => {
  const state = createInitialSaveState();
  assert.ok(state.cells.length > 350, 'Should generate substantial snow grid');
  const regionsPresent = new Set(state.cells.map((c) => c.regionId));
  assert.equal(regionsPresent.size, 6, 'All 6 regions should contain snow cells');

  const snowTypesPresent = new Set<SnowType>(state.cells.map((c) => c.snowType));
  for (const st of ['normal', 'deep', 'compacted', 'frozen', 'ice', 'permafrost'] as SnowType[]) {
    assert.ok(snowTypesPresent.has(st), `World should contain snow type: ${st}`);
  }
  assert.equal(computeWorldRecoveryPercent(state), 0);

  // Verify no snow cell overlaps the house interior or elevated front porch steps
  const insideHouse = state.cells.some(
    (c) => c.x > -6.5 && c.x < 6.5 && c.z > -5.5 && c.z < 5.5,
  );
  assert.equal(insideHouse, false, 'House interior must stay snow-free');

  const onPorchSteps = state.cells.some(
    (c) => c.regionId === 'home_yard' && c.z < 8.15 && Math.abs(c.x) < 2.6,
  );
  assert.equal(onPorchSteps, false, 'Front porch stairs must stay snow-free');
});

test('snow melting is gradual per snow type and respects exact equipment-vs-snow efficiency', () => {
  const state = createInitialSaveState();
  state.weather.current = 'clear';

  const miniNormal = computeSnowMeltRate(state, 'normal', 'mini_heater', 'home_yard');
  const miniDeep = computeSnowMeltRate(state, 'deep', 'mini_heater', 'residential');
  const miniIce = computeSnowMeltRate(state, 'ice', 'mini_heater', 'downtown');

  assert.equal(miniNormal.rating, 'optimal');
  assert.ok(miniNormal.meltRate > miniDeep.meltRate * 2.5, 'Mini heater melts normal snow much faster than deep snow');
  assert.ok(miniIce.meltRate < miniNormal.meltRate * 0.08, 'Mini heater should barely affect ice');
  assert.equal(miniIce.rating, 'ineffective');

  // High-tier equipment excels on hard snow
  const thermalIce = computeSnowMeltRate(state, 'ice', 'thermal_melter', 'downtown');
  assert.ok(thermalIce.meltRate > miniIce.meltRate * 40, 'Thermal melter should dramatically outperform mini heater on ice');

  // Gradual melting: a brief 0.1s burst should reduce snow without instantly wiping it
  const firstCell = state.cells.find((c) => c.regionId === 'home_yard')!;
  const initialAmt = firstCell.amount;
  const briefStep = meltSnowInCone(state, firstCell.x, firstCell.z - 1.2, 0, 1, 0.1);
  assert.ok(briefStep.meltedAmount > 0);
  assert.equal(firstCell.cleared, false, 'Normal snow should not vanish instantaneously in 0.1s');
  assert.ok(firstCell.amount < initialAmt && firstCell.amount > 0);

  // Sustained clearing finishes the cell gradually (~3.5-5s with mini_heater) and awards money
  for (let i = 0; i < 40 && !firstCell.cleared; i++) {
    meltSnowInCone(state, firstCell.x, firstCell.z - 1.2, 0, 1, 0.25);
  }
  assert.equal(firstCell.cleared, true);
  assert.equal(firstCell.amount, 0);
  assert.ok(state.money > 0);
});

test('100% home_yard completion unlocks residential + hair_dryer, emits regionUnlockEvent once, and never duplicates', () => {
  const state = createInitialSaveState();
  state.weather.current = 'clear';
  const yardCells = state.cells.filter((c) => c.regionId === 'home_yard');
  assert.ok(yardCells.length > 20);

  let unlockEventsCount = 0;
  let lastPayload = null;

  // Clear every cell in home_yard gradually
  for (const cell of yardCells) {
    let guard = 0;
    while (!cell.cleared && guard < 80) {
      const step = meltSnowInCone(state, cell.x, cell.z - 0.5, 0, 1, 0.5);
      if (step.regionUnlockEvent) {
        unlockEventsCount++;
        lastPayload = step.regionUnlockEvent;
      }
      guard++;
    }
  }

  assert.ok(state.completedRegions.includes('home_yard'), 'home_yard must be completed');
  assert.ok(state.unlockedRegions.includes('residential'), 'residential must unlock at 100% home_yard');
  assert.equal(unlockEventsCount, 1, 'regionUnlockEvent must fire strictly ONCE');
  assert.ok(lastPayload);
  assert.equal(lastPayload!.completedRegionId, 'home_yard');
  assert.equal(lastPayload!.nextRegionId, 'residential');

  // Buying hair_dryer works after residential unlock
  assert.ok(state.money >= 220, 'Clearing home_yard should earn enough to buy hair_dryer');
  const buyRes = buyEquipment(state, 'hair_dryer');
  assert.equal(buyRes.ok, true);
  assert.equal(state.equippedEquipment, 'hair_dryer');

  // Refilling home_yard via endless snowfall & re-clearing must NEVER re-trigger regionUnlockEvent
  triggerEndlessSnowfall(state, 'home_yard');
  let repeatEvents = 0;
  for (const cell of yardCells) {
    let guard = 0;
    while (!cell.cleared && guard < 80) {
      const step = meltSnowInCone(state, cell.x, cell.z - 0.5, 0, 1, 0.6);
      if (step.regionUnlockEvent) repeatEvents++;
      guard++;
    }
  }
  assert.equal(repeatEvents, 0, 'regionUnlockEvent must never duplicate after already celebrated');
});

test('world object interaction requires snow clearing first, power facility boosts output, and auto_drone is gated by industrial', () => {
  const state = createInitialSaveState();
  state.money = 100000;

  // Auto drone is locked until industrial is unlocked
  const lockedDrone = buyUpgrade(state, 'auto_drone');
  assert.equal(lockedDrone.ok, false, 'auto_drone should be locked before industrial unlock');

  state.unlockedRegions.push('industrial');
  const unlockedDrone = buyUpgrade(state, 'auto_drone');
  assert.equal(unlockedDrone.ok, true);
  assert.equal(getEffectiveEquipmentStats(state).autoDroneCount, 1);

  const droneStep = tickAutoDrones(state, 1.5);
  assert.ok(droneStep.result.meltedAmount > 0);
  assert.equal(droneStep.targets.length, 1);

  // Power facility cannot be interacted before uncovering snow
  const failInteract = interactWorldObject(state, 'h_ind_power');
  assert.equal(failInteract.ok, false);

  // Mark power facility uncovered, then restore it
  const powerBefore = getEffectiveEquipmentStats(state).power;
  state.foundHiddenObjects.push('h_ind_power');
  const okInteract = interactWorldObject(state, 'h_ind_power');
  assert.equal(okInteract.ok, true);
  assert.ok(state.restoredPowerFacilities.includes('h_ind_power'));

  const powerAfter = getEffectiveEquipmentStats(state).power;
  assert.ok(powerAfter > powerBefore * 1.15, 'Restoring power facility must permanently increase equipment output');
});

test('Blizzard accumulates snow & reduces outdoor efficiency while keeping indoor house safe (zero penalty)', () => {
  const state = createInitialSaveState();
  transitionWeather(state, 'blizzard', () => 0.5);
  assert.equal(state.weather.current, 'blizzard');

  // Efficiency check: penalty outdoors, NO penalty indoors
  const outdoorEff = getWeatherEquipmentEfficiency(state, false);
  const indoorEff = getWeatherEquipmentEfficiency(state, true);
  assert.ok(outdoorEff < 0.85, 'Blizzard must reduce outdoor clearing efficiency');
  assert.equal(indoorEff, 1.0, 'Indoors must have zero outdoor weather penalty');
  assert.equal(getAmbientTemperature(state, 'house'), 22);

  // Partially clear some home_yard cells and completely clear others
  const yardCells = state.cells.filter((c) => c.regionId === 'home_yard');
  for (let i = 0; i < 15; i++) {
    yardCells[i].amount = yardCells[i].maxAmount * 0.4;
    yardCells[i].cleared = false;
  }
  for (let i = 15; i < 30; i++) {
    yardCells[i].amount = 0;
    yardCells[i].cleared = true;
  }

  const tick = tickWeatherSystem(state, 6.0, false, () => 0.5);
  assert.ok(tick.accumulatedAmount > 0, 'Blizzard must accumulate snow on unlocked regions');
  assert.ok(tick.changedCellIds.length > 0);
  // At least one cleared deterministic spot should get a thin drift back
  const redrifted = yardCells.slice(15, 30).some((c) => c.amount > 0);
  assert.equal(redrifted, true, 'Blizzard can selectively deposit drifts on cleared non-completed zones');
});

test('Heatwave naturally melts snow by type without wiping all snow instantly, weakens ice resistance, and stays separate from equipment', () => {
  const state = createInitialSaveState();
  state.unlockedRegions = ['home_yard', 'residential', 'downtown'];
  transitionWeather(state, 'heatwave', () => 0.5);
  assert.equal(state.weather.current, 'heatwave');

  // Verify phone alert arrived
  assert.ok(
    state.notifications.some((n) => n.title.includes('이상 고온')),
    'Heatwave transition should send phone weather notification',
  );

  const normalCell = state.cells.find((c) => c.regionId === 'home_yard' && c.snowType === 'normal')!;
  const iceCell = state.cells.find((c) => c.regionId === 'downtown' && c.snowType === 'ice')!;
  const normalStart = normalCell.amount;
  const iceStart = iceCell.amount;

  const tick = tickWeatherSystem(state, 10.0, false, () => 0.5);
  assert.ok(tick.naturalMeltedAmount > 0, 'Heatwave must naturally melt snow');
  assert.ok(normalStart - normalCell.amount > iceStart - iceCell.amount, 'Normal snow must melt naturally faster than ice');
  assert.equal(normalCell.cleared, false, 'Heatwave must NOT instantly wipe all snow to zero');
  assert.ok(normalCell.amount >= normalCell.maxAmount * 0.08 - 0.01, 'Heatwave respects natural slush floor');

  // Ice resistance weakens & puddle intensity increases
  assert.ok(state.weather.heatwaveIceWeakening > 0);
  assert.ok(state.weather.puddleIntensity > 0);
  const iceResistMult = getWeatherResistanceMultiplier(state, 'downtown', 'ice');
  assert.ok(iceResistMult < 1.0, 'Heatwave must weaken ice resistance');
});

test('Coldwave hardens snow/ice, thickens ice, reduces outdoor efficiency, and extends equipment warmup', () => {
  const state = createInitialSaveState();
  state.unlockedRegions = ['home_yard', 'downtown'];
  transitionWeather(state, 'coldwave', () => 0.5);

  const iceCell = state.cells.find((c) => c.regionId === 'downtown' && c.snowType === 'ice')!;
  iceCell.amount = iceCell.maxAmount * 0.6;
  const beforeAmt = iceCell.amount;

  tickWeatherSystem(state, 8.0, false, () => 0.5);
  assert.ok(state.weather.coldwaveHardening > 0);
  assert.ok(iceCell.amount > beforeAmt, 'Coldwave should thicken partially melted ice layers');
  assert.ok(getWeatherResistanceMultiplier(state, 'downtown', 'ice') > 1.0, 'Coldwave must raise ice resistance');
  assert.ok(getWeatherEquipmentEfficiency(state, false) < 0.85, 'Coldwave reduces outdoor efficiency');
  assert.ok(getEquipmentWarmupDuration(state, false) >= 2.0, 'Coldwave increases outdoor warmup duration');
  assert.ok(getEquipmentWarmupDuration(state, true) < 0.5, 'Indoor warmup stays fast');
});

test('Strong wind transports snow along wind direction and advisories reflect regional differences', () => {
  const state = createInitialSaveState();
  state.unlockedRegions = ['home_yard', 'downtown', 'mountain'];
  transitionWeather(state, 'strong_wind', () => 0.25);

  const tick = tickWeatherSystem(state, 8.0, false, () => 0.25);
  assert.ok(tick.driftedAmount > 0, 'Strong wind must shift snow along the wind vector');
  assert.ok(tick.changedCellIds.length > 0);

  const advisories = getRegionalWeatherAdvisories(state);
  assert.equal(advisories.length, 3);
  const yardAdv = advisories.find((a) => a.regionId === 'home_yard')!;
  const mtnAdv = advisories.find((a) => a.regionId === 'mountain')!;
  assert.ok(mtnAdv.tempC < yardAdv.tempC, 'Mountain must be colder than home_yard');
});

test('Home Rest, Kitchen Warm Meal, and Workbench Repair work cleanly and update notifications', () => {
  const state = createInitialSaveState();
  transitionWeather(state, 'blizzard', () => 0.4);
  state.weather.nextForecast = 'coldwave'; // Even if next forecast is severe, wait_weather exits severe weather
  state.equipmentCondition = 45;
  state.equipmentMalfunction = {
    active: true,
    kind: 'freeze_jam',
    remainingSeconds: 25,
    message: '결빙',
  };

  // Workbench repairs malfunction and restores 100% condition
  const repairRes = performHomeRepair(state);
  assert.equal(repairRes.repairedMalfunction, true);
  assert.equal(state.equipmentMalfunction.active, false);
  assert.equal(state.equipmentCondition, 100);

  // Kitchen meal grants 150s warmth buff (+15% efficiency)
  const effBeforeMeal = getWeatherEquipmentEfficiency(state, true);
  const mealRes = performHomeMeal(state);
  assert.equal(mealRes.buffSeconds, 150);
  assert.equal(state.warmthBuffSeconds, 150);
  const effAfterMeal = getWeatherEquipmentEfficiency(state, true);
  assert.ok(effAfterMeal > effBeforeMeal * 1.14);

  // Waiting out storm in bed transitions out of severe weather and pushes post-rest phone notification
  const prevHour = state.weather.gameHour;
  const summary = performHomeRest(state, 'wait_weather', () => 0.7);
  assert.equal(summary.previousWeather, 'blizzard');
  assert.notEqual(summary.newWeather, 'blizzard');
  assert.notEqual(summary.newWeather, 'coldwave');
  assert.ok(state.weather.gameHour !== prevHour || state.weather.gameDay > 1);
  assert.ok(
    state.notifications.some((n) => n.title.includes('휴식 완료')),
    'Home rest must post a briefing notification to the phone',
  );
});

test('All 7 sudden random events mutate game state accurately and prevent infinite repetition at the same spot', () => {
  const allKinds: RandomEventKind[] = [
    'snow_collapse',
    'buried_car',
    'power_discovery',
    'equipment_malfunction',
    'temp_anomaly',
    'breaking_news',
    'hidden_find',
  ];

  const state = createInitialSaveState();
  state.weather.current = 'clear';
  const yardCell = state.cells.find((c) => c.regionId === 'home_yard')!;

  for (const kind of allKinds) {
    const moneyBefore = state.money;
    const res = tryTriggerRandomEvent(state, yardCell.x, yardCell.z, 'home_yard', kind, () => 0.3);
    assert.equal(res.triggered, true, `Event ${kind} should trigger`);
    assert.ok(res.event);
    assert.ok(res.banner);

    if (kind === 'snow_collapse') {
      assert.ok(res.changedCellIds.length > 0, 'Snow collapse must alter nearby snow cells');
      assert.ok(res.majorPopup, 'Snow collapse should produce a major popup');
      assert.ok(state.money > moneyBefore);
      evaluateMilestonesForChangedCells(state, res.changedCellIds);
    } else if (kind === 'buried_car' || kind === 'hidden_find') {
      assert.ok(state.money > moneyBefore);
    } else if (kind === 'power_discovery') {
      assert.ok(state.money > moneyBefore);
      assert.ok(state.warmthBuffSeconds >= 120);
      assert.ok(res.majorPopup);
    } else if (kind === 'equipment_malfunction') {
      assert.equal(state.equipmentMalfunction.active, true);
      assert.ok(getWeatherEquipmentEfficiency(state, false) < 0.25);
      assert.ok(res.majorPopup);
      // Repair it so later assertions stay clean
      performHomeRepair(state);
    } else if (kind === 'temp_anomaly') {
      assert.ok(state.randomEvents.tempAnomaly !== null);
    } else if (kind === 'breaking_news') {
      assert.ok(state.randomEvents.dynamicNews.length > 0);
      assert.ok(
        getUnlockedNews(state).some((n) => n.tag === '돌발 상황'),
        'Breaking news must appear in getUnlockedNews',
      );
    }
  }

  // Spot deduplication check: spot key was recorded for (yardCell.x, yardCell.z)
  state.randomEvents.cooldownSeconds = 0;
  state.randomEvents.tempAnomaly = {
    regionId: 'home_yard',
    kind: 'warm_pocket',
    remainingSeconds: 30,
    tempDeltaC: 13,
  };
  state.equipmentMalfunction.active = true;
  // With spot already used, malfunction active, and tempAnomaly active, only breaking_news can fire — never spot-bound events
  const repeatRes = tryTriggerRandomEvent(state, yardCell.x, yardCell.z, 'home_yard', undefined, () => 0.1);
  assert.equal(repeatRes.triggered, true);
  assert.equal(repeatRes.event!.kind, 'breaking_news');
});

test('Alert deduplication & v2 -> v3 save migration + v3 serialization round-trip preserve weather and events', () => {
  const state = createInitialSaveState();
  transitionWeather(state, 'heatwave', () => 0.5);
  state.money = 1234;
  state.warmthBuffSeconds = 90;
  state.equipmentCondition = 78;
  tryTriggerRandomEvent(state, 2, 12, 'home_yard', 'hidden_find', () => 0.5);
  const expectedMoney = state.money;
  assert.ok(expectedMoney > 1234, 'hidden_find should add bonus money');

  // Round-trip v3
  const rawV3 = serializeSaveState(state);
  const loadedV3 = deserializeSaveState(rawV3);
  assert.ok(loadedV3);
  assert.equal(loadedV3!.version, SAVE_VERSION);
  assert.equal(loadedV3!.money, expectedMoney);
  assert.equal(loadedV3!.weather.current, 'heatwave');
  assert.equal(loadedV3!.warmthBuffSeconds, 90);
  assert.equal(loadedV3!.equipmentCondition, 78);
  assert.equal(loadedV3!.randomEvents.recentEvents.length, 1);

  // Backward compatibility: simulate a legacy v2 save without weather/randomEvents fields
  const parsedObj = JSON.parse(rawV3);
  parsedObj.version = 2;
  delete parsedObj.weather;
  delete parsedObj.randomEvents;
  delete parsedObj.equipmentCondition;
  delete parsedObj.equipmentMalfunction;
  delete parsedObj.warmthBuffSeconds;

  const migrated = deserializeSaveState(JSON.stringify(parsedObj));
  assert.ok(migrated);
  assert.equal(migrated!.version, SAVE_VERSION);
  assert.equal(migrated!.money, expectedMoney);
  assert.equal(migrated!.weather.current, 'light_snow');
  assert.equal(migrated!.equipmentCondition, 100);
  assert.equal(migrated!.equipmentMalfunction.active, false);
  assert.deepEqual(migrated!.collectedSpecialItems, []);
  assert.equal(migrated!.tutorial.active, false);
});

test('Special items auto-pickup within radius, grant permanent bonus, never duplicate, and cover all 6 rarities', () => {
  const raritiesPresent = new Set(SPECIAL_ITEM_LIST.map((i) => i.rarity));
  for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const) {
    assert.ok(raritiesPresent.has(r), `Special item catalog must contain rarity: ${r}`);
    assert.ok(RARITY_MAP[r], `RARITY_MAP must define rarity: ${r}`);
  }

  const state = createInitialSaveState();
  state.unlockedRegions.push('commercial');
  const coil = SPECIAL_ITEM_LIST.find((i) => i.id === 'si_yard_coil')!;
  const insulator = SPECIAL_ITEM_LIST.find((i) => i.id === 'si_yard_insulator')!;
  const epicCore = SPECIAL_ITEM_LIST.find((i) => i.id === 'si_com_core')!;

  // Far away -> nothing collected
  const farRes = checkAutoCollectNearby(state, 0, 0);
  assert.equal(farRes.collectedItems.length, 0);

  // Approach si_yard_insulator (uncommon, grants warmth buff + money)
  const nearRes = checkAutoCollectNearby(state, insulator.x + 0.4, insulator.z - 0.3);
  assert.equal(nearRes.collectedItems.length, 1);
  assert.equal(nearRes.collectedItems[0].id, insulator.id);
  assert.ok(state.money >= insulator.moneyReward);
  assert.ok(state.warmthBuffSeconds >= 60);
  assert.ok(nearRes.toasts.some((t) => t.rarity === 'uncommon' && t.title.includes(insulator.name)));

  // Approach si_com_core (epic, grants permanent +6% thermal power bonus)
  const bonusBefore = getSpecialItemPowerBonusMultiplier(state);
  const coreRes = checkAutoCollectNearby(state, epicCore.x, epicCore.z);
  assert.equal(coreRes.collectedItems.length, 1);
  assert.ok(
    getSpecialItemPowerBonusMultiplier(state) > bonusBefore,
    'Collecting powerBonusPercent item must permanently increase thermal output',
  );

  // Walking over same spot again NEVER duplicates
  const moneyAfterFirst = state.money;
  const repeatRes = checkAutoCollectNearby(state, insulator.x, insulator.z);
  assert.equal(repeatRes.collectedItems.length, 0);
  assert.equal(state.money, moneyAfterFirst);

  // Direct duplicate call also fails
  assert.equal(collectSpecialItem(state, insulator.id).ok, false);
  assert.equal(collectSpecialItem(state, coil.id).ok, true);

  // v4 persistence round-trip preserves collectedSpecialItems
  const loaded = deserializeSaveState(serializeSaveState(state));
  assert.ok(loaded);
  assert.ok(loaded!.collectedSpecialItems.includes(insulator.id));
  assert.ok(loaded!.collectedSpecialItems.includes(epicCore.id));
  assert.ok(loaded!.collectedSpecialItems.includes(coil.id));
});

test('Special structures auto-collect when uncovered EXCEPT power_facility which strictly requires manual [E]', () => {
  const state = createInitialSaveState();
  state.unlockedRegions.push('industrial');

  const mailbox = getWorldObjectById('h_yard_mailbox')!;
  const powerNode = getWorldObjectById('h_ind_power')!;

  // Mark home_yard mailbox & industrial power facility as uncovered from snow
  state.foundHiddenObjects.push(mailbox.id, powerNode.id);

  // Approaching uncovered mailbox auto-collects reward structure
  const mailboxRes = checkAutoCollectNearby(state, mailbox.x, mailbox.z);
  assert.equal(mailboxRes.collectedStructures.length, 1);
  assert.equal(mailboxRes.collectedStructures[0].id, mailbox.id);
  assert.ok(state.claimedWorldObjects.includes(mailbox.id));

  // Approaching uncovered power_facility emits discovery notice ONLY — MUST NOT auto-collect!
  const powerApproach = checkAutoCollectNearby(state, powerNode.x, powerNode.z);
  assert.equal(powerApproach.collectedStructures.length, 0, 'Power facility must NEVER auto-collect');
  assert.equal(state.claimedWorldObjects.includes(powerNode.id), false);
  assert.equal(state.restoredPowerFacilities.includes(powerNode.id), false);
  assert.ok(state.discoveredStructures.includes(powerNode.id));

  // Manual [E] interaction restores power_facility properly
  const manualRes = interactWorldObject(state, powerNode.id);
  assert.equal(manualRes.ok, true);
  assert.ok(state.restoredPowerFacilities.includes(powerNode.id));
});

test('5-factor computeSnowMeltRate bounds temperature & weather so heatwave never bypasses ice resistance', () => {
  const state = createInitialSaveState();
  state.unlockedRegions = ['home_yard', 'residential', 'commercial', 'downtown', 'industrial', 'mountain'];
  transitionWeather(state, 'heatwave', () => 0.5);
  state.weather.heatwaveIceWeakening = 1.0;

  // Even in peak Heatwave, mini_heater cannot bypass ice resistance!
  const miniIceHeatwave = computeSnowMeltRate(state, 'ice', 'mini_heater', 'downtown', false);
  assert.ok(miniIceHeatwave.temperatureModifier <= 1.14 && miniIceHeatwave.temperatureModifier >= 0.84);
  assert.ok(miniIceHeatwave.weatherModifier <= 1.14 && miniIceHeatwave.weatherModifier >= 0.76);
  assert.ok(miniIceHeatwave.meltRate < 0.15, 'Heatwave must NOT let mini_heater melt ice quickly');

  // Clear progression across all 5 equipment tiers on compacted snow
  const tiers = [
    computeSnowMeltRate(state, 'compacted', 'mini_heater', 'commercial', false).meltRate,
    computeSnowMeltRate(state, 'compacted', 'hair_dryer', 'commercial', false).meltRate,
    computeSnowMeltRate(state, 'compacted', 'heater_fan', 'commercial', false).meltRate,
    computeSnowMeltRate(state, 'compacted', 'industrial_blower', 'commercial', false).meltRate,
    computeSnowMeltRate(state, 'compacted', 'thermal_melter', 'commercial', false).meltRate,
  ];
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i] > tiers[i - 1] * 1.4, `Tier ${i} must meaningfully outperform tier ${i - 1}`);
  }
});

test('6-step onboarding tutorial requires real player actions, supports skip and replay', () => {
  const state = createInitialSaveState();
  assert.equal(state.tutorial.active, false, 'Default save starts inactive until Choice 1');

  startTutorial(state);
  assert.equal(state.tutorial.active, true);
  assert.equal(state.tutorial.step, 'step_1_move');

  // Step 1: small movement insufficient, real >= 1.15m advances to Step 2
  assert.equal(updateTutorialProgress(state, { movedDelta: 0.4 }).advanced, false);
  const s1 = updateTutorialProgress(state, { movedDelta: 0.9 });
  assert.equal(s1.advanced, true);
  assert.equal(state.tutorial.step, 'step_2_look');

  // Step 2: real camera rotation >= 0.42 rad advances to Step 3
  assert.equal(updateTutorialProgress(state, { cameraTurnDelta: 0.2 }).advanced, false);
  const s2 = updateTutorialProgress(state, { cameraTurnDelta: 0.35 });
  assert.equal(s2.advanced, true);
  assert.equal(state.tutorial.step, 'step_3_explore_computer');

  // Step 3: approaching computer desk (-4.6, 2.6) advances to Step 4
  const s3 = updateTutorialProgress(state, { playerX: -4.1, playerZ: 2.0 });
  assert.equal(s3.advanced, true);
  assert.equal(state.tutorial.step, 'step_4_phone');

  // Step 4: opening phone advances to Step 5
  const s4 = updateTutorialProgress(state, { openedPhone: true });
  assert.equal(s4.advanced, true);
  assert.equal(state.tutorial.step, 'step_5_front_door');

  // Step 5: stepping outdoors past front door advances to Step 6
  assert.equal(updateTutorialProgress(state, { isIndoors: true, playerZ: 4.5 }).advanced, false);
  const s5 = updateTutorialProgress(state, { isIndoors: false, playerZ: 7.2 });
  assert.equal(s5.advanced, true);
  assert.equal(state.tutorial.step, 'step_6_use_equipment');

  // Step 6: melting outdoor snow >= 4.5 completes tutorial
  assert.equal(
    updateTutorialProgress(state, { isIndoors: false, snowMeltedDelta: 2.0 }).completedNow,
    false,
  );
  const s6 = updateTutorialProgress(state, { isIndoors: false, snowMeltedDelta: 3.0 });
  assert.equal(s6.completedNow, true);
  assert.equal(state.tutorial.completed, true);
  assert.equal(state.tutorial.active, false);

  // Replay & Skip
  startTutorial(state);
  assert.equal(state.tutorial.active, true);
  assert.equal(state.tutorial.step, 'step_1_move');
  skipTutorial(state);
  assert.equal(state.tutorial.active, false);
  assert.equal(state.tutorial.skipped, true);
});

