import { RegionId, SaveState, TutorialState, TutorialStepId } from './types';

export interface TutorialStepSpec {
  id: TutorialStepId;
  index: number; // 1..6
  title: string;
  instruction: string;
  subHint: string;
  highlightKey: string;
  targetWaypoint?: { x: number; z: number; label: string };
}

export const TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    id: 'step_1_move',
    index: 1,
    title: 'STEP 1. 이동하기',
    instruction: '이동하려면 WASD 키를 사용하세요.',
    subHint: '방 안을 몇 걸음 걸어보세요.',
    highlightKey: 'W A S D',
  },
  {
    id: 'step_2_look',
    index: 2,
    title: 'STEP 2. 시점 조작하기',
    instruction: '마우스를 움직여 주변을 둘러보세요.',
    subHint: '화면을 클릭하거나 우클릭 드래그로 카메라를 회전할 수 있습니다.',
    highlightKey: '마우스',
  },
  {
    id: 'step_3_explore_computer',
    index: 3,
    title: 'STEP 3. 집 내부 둘러보기',
    instruction:
      '집 안을 자유롭게 둘러보세요. 책상에 있는 컴퓨터에서 장비를 구매하고 업그레이드할 수 있습니다.',
    subHint: '거실 왼쪽 책상의 컴퓨터 근처로 다가가 확인해보세요.',
    highlightKey: 'E',
    targetWaypoint: { x: -4.6, z: 2.6, label: '책상 컴퓨터' },
  },
  {
    id: 'step_4_phone',
    index: 4,
    title: 'STEP 4. 휴대폰 확인하기',
    instruction: 'F 키를 눌러 휴대폰을 확인할 수 있습니다.',
    subHint: '휴대폰에서 뉴스, 날씨, 지역 정보, 세계 복구율을 언제든 확인하세요.',
    highlightKey: 'F',
  },
  {
    id: 'step_5_front_door',
    index: 5,
    title: 'STEP 5. 현관으로 이동하기',
    instruction: '이제 현관문으로 이동해 밖으로 나가세요.',
    subHint: '현관문 앞에서 E 키로 문을 열고 바깥 앞마당으로 나가세요.',
    highlightKey: 'E',
    targetWaypoint: { x: 0, z: 5.5, label: '현관문 (출구)' },
  },
  {
    id: 'step_6_use_equipment',
    index: 6,
    title: 'STEP 6. 제설 장비 사용하기',
    instruction: '좌클릭을 눌러 미니 온풍기를 사용하세요.',
    subHint: '눈더미를 향해 좌클릭(또는 Space)을 길게 눌러 눈을 녹여보세요.',
    highlightKey: '좌클릭',
  },
];

export const TUTORIAL_STEP_MAP: Record<TutorialStepId, TutorialStepSpec> = TUTORIAL_STEPS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<TutorialStepId, TutorialStepSpec>,
);

export function createInitialTutorialState(active = false): TutorialState {
  return {
    active,
    completed: false,
    skipped: false,
    step: 'step_1_move',
    movedDistance: 0,
    cameraTurnRadians: 0,
    phoneOpened: false,
    computerVisited: false,
    exitedHouse: false,
    snowMeltedInTutorial: 0,
  };
}

export function startTutorial(state: SaveState): void {
  state.tutorial = createInitialTutorialState(true);
}

export function skipTutorial(state: SaveState): void {
  state.tutorial.active = false;
  state.tutorial.skipped = true;
}

export interface TutorialProgressInput {
  movedDelta?: number;
  cameraTurnDelta?: number;
  playerX?: number;
  playerZ?: number;
  isIndoors?: boolean;
  frontDoorOpen?: boolean;
  openedPhone?: boolean;
  openedComputer?: boolean;
  snowMeltedDelta?: number;
  currentRegionId?: RegionId | 'house';
}

export interface TutorialStepAdvanceResult {
  advanced: boolean;
  completedNow: boolean;
  newStep: TutorialStepId;
}

/**
 * Pure state machine for the 6-step onboarding tutorial.
 * Requires real player actions (actual distance walked, real camera rotation,
 * visiting the computer desk, opening the phone, stepping outside through the front door,
 * and actually melting outdoor snow) before advancing each step.
 */
export function updateTutorialProgress(
  state: SaveState,
  input: TutorialProgressInput,
): TutorialStepAdvanceResult {
  const tut = state.tutorial;
  if (!tut || !tut.active || tut.completed || tut.skipped) {
    return {
      advanced: false,
      completedNow: false,
      newStep: tut?.step ?? 'step_1_move',
    };
  }

  const prevStep = tut.step;

  if (input.movedDelta && input.movedDelta > 0) {
    tut.movedDistance += input.movedDelta;
  }
  if (input.cameraTurnDelta && input.cameraTurnDelta > 0) {
    tut.cameraTurnRadians += input.cameraTurnDelta;
  }
  if (tut.step === 'step_3_explore_computer') {
    if (input.openedComputer) {
      tut.computerVisited = true;
    } else if (
      typeof input.playerX === 'number' &&
      typeof input.playerZ === 'number' &&
      Math.hypot(input.playerX - -4.6, input.playerZ - 2.6) <= 3.6
    ) {
      tut.computerVisited = true;
    }
  }
  if (tut.step === 'step_4_phone' && input.openedPhone) {
    tut.phoneOpened = true;
  }
  if (
    tut.step === 'step_5_front_door' &&
    input.isIndoors === false &&
    typeof input.playerZ === 'number' &&
    input.playerZ > 5.75
  ) {
    tut.exitedHouse = true;
  }
  if (
    tut.step === 'step_6_use_equipment' &&
    input.snowMeltedDelta &&
    input.snowMeltedDelta > 0 &&
    input.isIndoors === false
  ) {
    tut.snowMeltedInTutorial += input.snowMeltedDelta;
  }

  let completedNow = false;

  if (tut.step === 'step_1_move') {
    if (tut.movedDistance >= 1.15) {
      tut.step = 'step_2_look';
      tut.cameraTurnRadians = 0; // Require fresh camera turn on step 2
    }
  } else if (tut.step === 'step_2_look') {
    if (tut.cameraTurnRadians >= 0.42) {
      tut.step = 'step_3_explore_computer';
      tut.computerVisited = false;
    }
  } else if (tut.step === 'step_3_explore_computer') {
    if (tut.computerVisited) {
      tut.step = 'step_4_phone';
      tut.phoneOpened = false;
    }
  } else if (tut.step === 'step_4_phone') {
    if (tut.phoneOpened) {
      tut.step = 'step_5_front_door';
    }
  } else if (tut.step === 'step_5_front_door') {
    if (tut.exitedHouse) {
      tut.step = 'step_6_use_equipment';
      tut.snowMeltedInTutorial = 0;
    }
  } else if (tut.step === 'step_6_use_equipment') {
    if (tut.snowMeltedInTutorial >= 4.5) {
      tut.completed = true;
      tut.active = false;
      completedNow = true;
    }
  }

  return {
    advanced: tut.step !== prevStep || completedNow,
    completedNow,
    newStep: tut.step,
  };
}
