import { useCallback, useEffect, useRef, useState } from 'react';
import { ComputerModal, ComputerTab } from './components/ComputerModal';
import { GameHud } from './components/GameHud';
import { HomeActivityModal } from './components/HomeActivityModal';
import { IntroOverlay } from './components/IntroOverlay';
import { MajorEventPhoneModal } from './components/MajorEventPhoneModal';
import { PhoneModal, PhoneTab } from './components/PhoneModal';
import { RegionUnlockPhoneModal } from './components/RegionUnlockPhoneModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { VictoryModal } from './components/VictoryModal';
import {
  buyEquipment,
  buyUpgrade,
  clearSaveFromLocalStorage,
  computeWorldRecoveryPercent,
  createInitialSaveState,
  equipEquipment,
  loadSaveFromLocalStorage,
  triggerEndlessSnowfall,
  writeSaveToLocalStorage,
} from './game/simulation';
import { SPECIAL_ITEM_LIST } from './game/catalog';
import { skipTutorial, startTutorial } from './game/tutorial';
import { performHomeMeal, performHomeRepair, performHomeRest } from './game/weather';
import {
  ActiveModal,
  EquipmentId,
  GamePhase,
  GameSettings,
  HomeActivityStation,
  HudSnapshot,
  ItemPickupToast,
  RegionId,
  RegionUnlockEventPayload,
  RewardEvent,
  SaveState,
  SuddenEventRecord,
  TopAlertBanner,
  UpgradeId,
} from './game/types';
import { WhiteoutEngine } from './game/WhiteoutEngine';

const DEFAULT_SETTINGS: GameSettings = {
  mouseSensitivity: 1.0,
  masterVolume: 0.65,
  muted: false,
};

const INITIAL_HUD: HudSnapshot = {
  currentRegionId: 'house',
  currentRegionName: '내 집 (안전지대)',
  currentRegionRecovery: 0,
  currentRegionCompleted: false,
  worldRecovery: 0,
  money: 0,
  equippedId: 'mini_heater',
  effectivePower: 14,
  effectiveRange: 3.6,
  effectiveRadius: 1.25,
  powerFacilityBonusPercent: 0,
  isFiring: false,
  heatLevel: 0,
  warmupProgress: 0,
  isIndoors: true,
  pointerLocked: false,
  interactPrompt: null,
  targetSnow: null,
  unreadNotifications: 2,
  autoDroneCount: 0,
  weatherType: 'light_snow',
  weatherName: '약한 눈',
  weatherTempC: 22,
  weatherRemainingSeconds: 95,
  nextWeatherName: '맑음',
  gameDay: 1,
  gameHour: 7.0,
  warmthBuffSeconds: 0,
  equipmentCondition: 100,
  malfunctionActive: false,
  malfunctionMessage: '',
  activeTempAnomalyText: null,
  tutorialActive: false,
  tutorialStep: 'step_1_move',
  tutorialWaypointDistance: null,
  tutorialWaypointDirection: null,
  collectedSpecialCount: 0,
  totalSpecialCount: SPECIAL_ITEM_LIST.length,
};

function getBodyDataState(phase: GamePhase, modal: ActiveModal): string {
  if (phase === 'title') return 'title';
  if (phase === 'paused' || modal === 'settings') return 'paused';
  if (phase === 'victory' || phase === 'sleep_ending') return 'gameover';
  return 'playing';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WhiteoutEngine | null>(null);

  const initialLoaded = useRef<SaveState | null>(loadSaveFromLocalStorage());
  const stateRef = useRef<SaveState>(initialLoaded.current ?? createInitialSaveState());

  const [hasSave, setHasSave] = useState<boolean>(Boolean(initialLoaded.current));
  const [savedWorldPercent, setSavedWorldPercent] = useState<number>(
    initialLoaded.current ? computeWorldRecoveryPercent(initialLoaded.current) : 0,
  );
  const [phase, setPhase] = useState<GamePhase>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('weather');
  const [homeStation, setHomeStation] = useState<HomeActivityStation>('bed_rest');
  const [pendingRegionUnlock, setPendingRegionUnlock] =
    useState<RegionUnlockEventPayload | null>(null);
  const [pendingMajorEvent, setPendingMajorEvent] = useState<SuddenEventRecord | null>(null);
  const [topAlertBanner, setTopAlertBanner] = useState<TopAlertBanner | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const [computerTab, setComputerTab] = useState<ComputerTab>('shop');
  const [sleepStage, setSleepStage] = useState<'none' | 'snowing' | 'frozen'>('none');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [recentRewards, setRecentRewards] = useState<RewardEvent[]>([]);
  const [itemToasts, setItemToasts] = useState<ItemPickupToast[]>([]);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [uiVersion, setUiVersion] = useState(0);

  const phaseRef = useRef(phase);
  const modalRef = useRef(activeModal);
  phaseRef.current = phase;
  modalRef.current = activeModal;

  const bumpUi = useCallback(() => setUiVersion((v) => v + 1), []);

  const showTopBanner = useCallback((banner: TopAlertBanner) => {
    setTopAlertBanner(banner);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setTopAlertBanner((cur) => (cur?.id === banner.id ? null : cur));
    }, 5200);
  }, []);

  // Sync document.body.dataset.state for crisp state machine & testing visibility
  useEffect(() => {
    document.body.dataset.state = getBodyDataState(phase, activeModal);
  }, [phase, activeModal]);

  const pushRewards = useCallback((rewards: RewardEvent[]) => {
    if (rewards.length === 0) return;
    setRecentRewards((prev) => [...rewards, ...prev].slice(0, 4));
    const ids = new Set(rewards.map((r) => r.id));
    window.setTimeout(() => {
      setRecentRewards((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 3200);
  }, []);

  const pushItemToasts = useCallback((toasts: ItemPickupToast[]) => {
    if (toasts.length === 0) return;
    setItemToasts((prev) => [...toasts, ...prev].slice(0, 3));
    const ids = new Set(toasts.map((t) => t.id));
    window.setTimeout(() => {
      setItemToasts((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 4200);
  }, []);

  const openModal = useCallback(
    (modal: ActiveModal, tab?: ComputerTab, initialPhoneTab?: PhoneTab) => {
      if (modal === 'computer' || modal === 'locker') {
        setComputerTab(tab ?? (modal === 'locker' ? 'locker' : 'shop'));
        if (modal === 'computer') {
          engineRef.current?.notifyTutorialComputerOpened();
        }
      }
      if (modal === 'phone') {
        if (initialPhoneTab) setPhoneTab(initialPhoneTab);
        stateRef.current.notifications.forEach((n) => {
          n.read = true;
        });
        engineRef.current?.notifyTutorialPhoneOpened();
      }
      setActiveModal(modal);
      engineRef.current?.setActiveModal(modal);
      bumpUi();
    },
    [bumpUi],
  );

  const closeModal = useCallback(() => {
    setActiveModal('none');
    engineRef.current?.setActiveModal('none');
    if (phaseRef.current === 'paused') {
      setPhase('playing');
      engineRef.current?.setPhase('playing');
    }
    bumpUi();
  }, [bumpUi]);

  // Mount Three.js engine ONCE (never tears down on HUD updates)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new WhiteoutEngine(container, stateRef.current, DEFAULT_SETTINGS, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onRewards: (rewards) => pushRewards(rewards),
      onItemPickupToasts: (toasts) => pushItemToasts(toasts),
      onInteractModal: (modal) => openModal(modal),
      onHomeStationInteract: (station) => {
        setHomeStation(station);
        setActiveModal('home_activity');
        engine.setActiveModal('home_activity');
        bumpUi();
      },
      onTopAlertBanner: (banner) => showTopBanner(banner),
      onMajorEventPopup: (event) => {
        // Region 100% unlock popup always has top priority
        if (modalRef.current === 'region_unlock') return;
        writeSaveToLocalStorage(stateRef.current);
        setPendingMajorEvent(event);
        setActiveModal('event_alert');
        engine.setActiveModal('event_alert');
        bumpUi();
      },
      onStateMutated: () => {
        setHasSave(true);
        setSavedWorldPercent(computeWorldRecoveryPercent(stateRef.current));
      },
      onRegionUnlockEvent: (payload) => {
        writeSaveToLocalStorage(stateRef.current);
        setHasSave(true);
        setSavedWorldPercent(computeWorldRecoveryPercent(stateRef.current));
        setPendingMajorEvent(null);
        setPendingRegionUnlock(payload);
        setActiveModal('region_unlock');
        engine.setActiveModal('region_unlock');
        bumpUi();
      },
      onWorldRecovered: () => {
        writeSaveToLocalStorage(stateRef.current);
        setPendingRegionUnlock(null);
        setPendingMajorEvent(null);
        setActiveModal('none');
        setPhase('victory');
        engine.setPhase('victory');
      },
      onIntroWakeReady: () => {
        setPhase('intro_phone');
      },
      onStandupComplete: () => {
        setPhase('playing');
      },
      onTutorialCompleted: () => {
        writeSaveToLocalStorage(stateRef.current);
        showTopBanner({
          id: `tut_done_${Date.now()}`,
          category: 'info',
          title: '기본 조작 튜토리얼 완료!',
          subtitle: '앞마당의 눈과 특수 아이템을 모아 더 강력한 제설 장비를 장만해보세요.',
        });
      },
      onSleepEndingStage: (stage) => {
        setSleepStage(stage);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into active 3D gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const loaded = loadSaveFromLocalStorage();
      const fresh = loaded ?? createInitialSaveState();
      stateRef.current = fresh;
      engine.setState(fresh);
      setPhase('playing');
      if (loaded) {
        engine.setPhase('playing');
      } else {
        engine.startAtFrontHall();
      }
    }

    // Periodic autosave every 10 seconds while playing
    const saveTimer = window.setInterval(() => {
      if (phaseRef.current === 'playing') {
        writeSaveToLocalStorage(stateRef.current);
        setHasSave(true);
        setSavedWorldPercent(computeWorldRecoveryPercent(stateRef.current));
      }
    }, 10000);

    return () => {
      window.clearInterval(saveTimer);
      engine.dispose();
      engineRef.current = null;
    };
  }, [bumpUi, openModal, pushItemToasts, pushRewards, showTopBanner]);

  // Global keyboard shortcuts (F Phone, Tab Equipment, Esc/P Pause, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const p = phaseRef.current;
      const m = modalRef.current;

      if (p !== 'playing' && p !== 'paused') return;
      // Forced smartphone region-unlock & major event alert require clicking Confirm
      if (m === 'region_unlock' || m === 'event_alert') return;

      if (e.code === 'KeyF') {
        e.preventDefault();
        if (m === 'phone') closeModal();
        else openModal('phone');
      } else if (e.code === 'Tab') {
        e.preventDefault();
        if (m === 'locker' || m === 'computer') closeModal();
        else openModal('locker', 'locker');
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (m !== 'none') {
          closeModal();
        } else {
          setPhase('paused');
          openModal('settings');
          engineRef.current?.setPhase('paused');
        }
      } else if (e.code === 'KeyM') {
        setSettings((prev) => {
          const next = { ...prev, muted: !prev.muted };
          engineRef.current?.updateSettings(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeModal, openModal]);

  // Game Flow Handlers
  const handleStartNew = useCallback(() => {
    const fresh = createInitialSaveState();
    stateRef.current = fresh;
    engineRef.current?.setState(fresh);
    setSleepStage('none');
    setActiveModal('none');
    setPhase('intro_wake');
    engineRef.current?.setPhase('intro_wake');
  }, []);

  const handleContinue = useCallback(() => {
    const loaded = loadSaveFromLocalStorage() ?? stateRef.current;
    stateRef.current = loaded;
    engineRef.current?.setState(loaded);
    setActiveModal('none');
    setPhase('playing');
    engineRef.current?.setPhase('playing');
  }, []);

  const handleChooseClearSnow = useCallback(() => {
    startTutorial(stateRef.current);
    writeSaveToLocalStorage(stateRef.current);
    setHasSave(true);
    setSavedWorldPercent(computeWorldRecoveryPercent(stateRef.current));
    setPhase('intro_standup');
    engineRef.current?.startBedStandup();
  }, []);

  const handleChooseSleep = useCallback(() => {
    setSleepStage('none');
    setPhase('sleep_ending');
    engineRef.current?.setPhase('sleep_ending');
  }, []);

  const handleSkipTutorial = useCallback(() => {
    skipTutorial(stateRef.current);
    writeSaveToLocalStorage(stateRef.current);
    engineRef.current?.syncEquipmentAndWorld();
    bumpUi();
  }, [bumpUi]);

  const handleReplayTutorial = useCallback(() => {
    startTutorial(stateRef.current);
    engineRef.current?.teleportHome();
    setActiveModal('none');
    engineRef.current?.setActiveModal('none');
    setPhase('playing');
    engineRef.current?.setPhase('playing');
    engineRef.current?.syncEquipmentAndWorld();
    writeSaveToLocalStorage(stateRef.current);
    bumpUi();
  }, [bumpUi]);

  const handleReturnToTitle = useCallback(() => {
    setActiveModal('none');
    setSleepStage('none');
    setPhase('title');
    engineRef.current?.setActiveModal('none');
    engineRef.current?.setPhase('title');
  }, []);

  const handleBuyEquipment = useCallback(
    (id: EquipmentId) => {
      const res = buyEquipment(stateRef.current, id);
      if (res.ok) {
        engineRef.current?.sound.playPurchase();
        engineRef.current?.syncEquipmentAndWorld();
        writeSaveToLocalStorage(stateRef.current);
        bumpUi();
      }
    },
    [bumpUi],
  );

  const handleEquipEquipment = useCallback(
    (id: EquipmentId) => {
      if (equipEquipment(stateRef.current, id)) {
        engineRef.current?.syncEquipmentAndWorld();
        writeSaveToLocalStorage(stateRef.current);
        bumpUi();
      }
    },
    [bumpUi],
  );

  const handleBuyUpgrade = useCallback(
    (id: UpgradeId) => {
      const res = buyUpgrade(stateRef.current, id);
      if (res.ok) {
        engineRef.current?.sound.playPurchase();
        engineRef.current?.syncEquipmentAndWorld();
        writeSaveToLocalStorage(stateRef.current);
        bumpUi();
      }
    },
    [bumpUi],
  );

  const handleTeleportRegion = useCallback((regionId: RegionId) => {
    engineRef.current?.teleportToRegion(regionId);
    writeSaveToLocalStorage(stateRef.current);
  }, []);

  const handleTeleportHome = useCallback(() => {
    engineRef.current?.teleportHome();
    writeSaveToLocalStorage(stateRef.current);
  }, []);

  const handleTriggerEndlessSnow = useCallback(
    (regionId?: RegionId) => {
      triggerEndlessSnowfall(stateRef.current, regionId);
      engineRef.current?.syncEquipmentAndWorld();
      writeSaveToLocalStorage(stateRef.current);
      bumpUi();
    },
    [bumpUi],
  );

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleManualSave = useCallback(() => {
    writeSaveToLocalStorage(stateRef.current);
    setHasSave(true);
    setSavedWorldPercent(computeWorldRecoveryPercent(stateRef.current));
  }, []);

  const handleResetSave = useCallback(() => {
    clearSaveFromLocalStorage();
    const fresh = createInitialSaveState();
    stateRef.current = fresh;
    engineRef.current?.setState(fresh);
    setHasSave(false);
    setSavedWorldPercent(0);
    setActiveModal('none');
    setPhase('title');
    engineRef.current?.setActiveModal('none');
    engineRef.current?.setPhase('title');
  }, []);

  // Keep reference to uiVersion so modals always reflect live SaveState mutations
  void uiVersion;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1320]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleScreen
          hasSave={hasSave}
          savedWorldPercent={savedWorldPercent}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
        />
      )}

      {/* Intro Awakening / Emergency Phone / Cold Sleep Ending */}
      {(phase === 'intro_wake' || phase === 'intro_phone' || phase === 'sleep_ending') && (
        <IntroOverlay
          phase={phase}
          sleepStage={sleepStage}
          onChooseClearSnow={handleChooseClearSnow}
          onChooseSleep={handleChooseSleep}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Active Gameplay HUD */}
      {(phase === 'playing' || phase === 'paused') && (
        <GameHud
          hud={hud}
          recentRewards={recentRewards}
          itemToasts={itemToasts}
          topAlertBanner={topAlertBanner}
          muted={settings.muted}
          onOpenPhone={() => openModal('phone', undefined, 'weather')}
          onOpenLocker={() => openModal('locker', 'locker')}
          onOpenSettings={() => {
            setPhase('paused');
            openModal('settings');
            engineRef.current?.setPhase('paused');
          }}
          onToggleMute={() =>
            handleUpdateSettings({ ...settings, muted: !settings.muted })
          }
          onInteractClick={() => engineRef.current?.triggerInteract()}
          onSkipTutorial={handleSkipTutorial}
        />
      )}

      {/* Forced Smartphone Region 100% Completion & Unlock Event */}
      {activeModal === 'region_unlock' && pendingRegionUnlock && (
        <RegionUnlockPhoneModal
          payload={pendingRegionUnlock}
          onConfirm={() => {
            setPendingRegionUnlock(null);
            setActiveModal('none');
            engineRef.current?.setActiveModal('none');
            writeSaveToLocalStorage(stateRef.current);
            bumpUi();
          }}
        />
      )}

      {/* Prominent Smartphone Major Sudden Event Alert */}
      {activeModal === 'event_alert' && pendingMajorEvent && (
        <MajorEventPhoneModal
          event={pendingMajorEvent}
          onConfirm={() => {
            setPendingMajorEvent(null);
            setActiveModal('none');
            engineRef.current?.setActiveModal('none');
            writeSaveToLocalStorage(stateRef.current);
            bumpUi();
          }}
        />
      )}

      {/* Home Safe Zone Rest, Meal & Equipment Maintenance Modal */}
      {activeModal === 'home_activity' && (
        <HomeActivityModal
          station={homeStation}
          state={stateRef.current}
          onRest={(mode) => {
            const summary = performHomeRest(stateRef.current, mode);
            engineRef.current?.sound.playRestComplete();
            engineRef.current?.syncEquipmentAndWorld();
            writeSaveToLocalStorage(stateRef.current);
            bumpUi();
            return summary;
          }}
          onEatMeal={() => {
            const res = performHomeMeal(stateRef.current);
            engineRef.current?.sound.playRestComplete();
            engineRef.current?.syncEquipmentAndWorld();
            writeSaveToLocalStorage(stateRef.current);
            bumpUi();
            return res;
          }}
          onRepair={() => {
            const res = performHomeRepair(stateRef.current);
            engineRef.current?.sound.playRepairSound();
            engineRef.current?.syncEquipmentAndWorld();
            writeSaveToLocalStorage(stateRef.current);
            bumpUi();
            return res;
          }}
          onOpenPhone={() => openModal('phone', undefined, 'weather')}
          onClose={closeModal}
        />
      )}

      {/* Smartphone Overlay */}
      {activeModal === 'phone' && (
        <PhoneModal
          state={stateRef.current}
          initialTab={phoneTab}
          onClose={closeModal}
          onTeleportRegion={handleTeleportRegion}
          onTeleportHome={handleTeleportHome}
          onTriggerEndlessSnow={handleTriggerEndlessSnow}
        />
      )}

      {/* Computer Shop & Equipment Locker Overlay */}
      {(activeModal === 'computer' || activeModal === 'locker') && (
        <ComputerModal
          state={stateRef.current}
          initialTab={computerTab}
          onClose={closeModal}
          onBuyEquipment={handleBuyEquipment}
          onEquipEquipment={handleEquipEquipment}
          onBuyUpgrade={handleBuyUpgrade}
        />
      )}

      {/* Pause & Settings Overlay */}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          worldRecovery={computeWorldRecoveryPercent(stateRef.current)}
          money={Math.round(stateRef.current.money)}
          onUpdateSettings={handleUpdateSettings}
          onManualSave={handleManualSave}
          onTeleportHome={handleTeleportHome}
          onReplayTutorial={handleReplayTutorial}
          onResetSave={handleResetSave}
          onReturnTitle={handleReturnToTitle}
          onResume={closeModal}
        />
      )}

      {/* World Recovery Victory Overlay */}
      {phase === 'victory' && (
        <VictoryModal
          state={stateRef.current}
          onContinueEndless={() => {
            setPhase('playing');
            engineRef.current?.setPhase('playing');
          }}
          onSnowfallAndContinue={() => {
            handleTriggerEndlessSnow();
            setPhase('playing');
            engineRef.current?.setPhase('playing');
          }}
        />
      )}
    </div>
  );
}
