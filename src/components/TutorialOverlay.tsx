import React from 'react';
import { Compass, SkipForward, Keyboard } from 'lucide-react';
import { TUTORIAL_STEPS, TUTORIAL_STEP_MAP } from '../game/tutorial';
import { HudSnapshot } from '../game/types';

interface TutorialOverlayProps {
  hud: HudSnapshot;
  onSkip: () => void;
}

const BASIC_CONTROLS: Array<{ keyLabel: string; action: string }> = [
  { keyLabel: 'WASD', action: '이동' },
  { keyLabel: '마우스', action: '시점 회전' },
  { keyLabel: '좌클릭', action: '장비 사용' },
  { keyLabel: 'E', action: '상호작용' },
  { keyLabel: 'F', action: '휴대폰 열기' },
  { keyLabel: 'Tab', action: '장비 확인' },
  { keyLabel: 'ESC', action: '설정' },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({ hud, onSkip }) => {
  if (!hud.tutorialActive) return null;

  const spec = TUTORIAL_STEP_MAP[hud.tutorialStep] ?? TUTORIAL_STEPS[0];

  return (
    <div
      data-testid="tutorial-overlay"
      className="fixed left-4 top-[194px] w-72 rounded-xl bg-[#0d1626]/92 border border-sky-500/70 px-3.5 py-3 shadow-xl pointer-events-auto select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-sky-300 tracking-tight">조작 가이드</span>
          <span
            data-testid="tutorial-step-counter"
            className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200"
          >
            {spec.index} / {TUTORIAL_STEPS.length}
          </span>
        </div>
        <button
          type="button"
          data-testid="tutorial-skip-btn"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onSkip();
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <SkipForward className="w-3 h-3" />
          <span>건너뛰기</span>
        </button>
      </div>

      {/* 6-step Progress Bar */}
      <div className="grid grid-cols-6 gap-1 mt-2" aria-hidden="true">
        {TUTORIAL_STEPS.map((s) => (
          <div
            key={s.id}
            className={`h-1 rounded-full transition-colors ${
              s.index < spec.index
                ? 'bg-emerald-400'
                : s.index === spec.index
                  ? 'bg-amber-400'
                  : 'bg-slate-700'
            }`}
          />
        ))}
      </div>

      {/* Current Step Objective */}
      <div className="mt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span
            data-testid="tutorial-step-title"
            className="text-xs font-extrabold text-amber-300"
          >
            {spec.title}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-mono-num text-[10px] font-bold shrink-0">
            {spec.highlightKey}
          </span>
        </div>
        <p className="text-xs text-white font-semibold leading-snug mt-1">{spec.instruction}</p>
        <p className="text-[11px] text-slate-300/90 leading-snug mt-1">{spec.subHint}</p>

        {/* Live Waypoint Guidance for Computer / Front Door */}
        {spec.targetWaypoint && hud.tutorialWaypointDistance !== null && (
          <div
            data-testid="tutorial-waypoint"
            className="mt-2 px-2.5 py-1.5 rounded-lg bg-[#15243b] border border-sky-400/40 flex items-center justify-between text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 text-sky-200 font-semibold">
              <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{spec.targetWaypoint.label}</span>
            </span>
            <span className="font-mono-num text-amber-300 font-bold">
              {hud.tutorialWaypointDirection ? `${hud.tutorialWaypointDirection} ` : ''}
              {hud.tutorialWaypointDistance.toFixed(1)}m
            </span>
          </div>
        )}
      </div>

      {/* Compact Controls Reference */}
      <div className="mt-2.5 pt-2 border-t border-slate-700/80">
        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 mb-1.5">
          <Keyboard className="w-3 h-3 text-slate-400" />
          <span>기본 조작법</span>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
          {BASIC_CONTROLS.map((ctrl) => (
            <div key={ctrl.keyLabel} className="flex items-center gap-1.5 min-w-0">
              <span className="px-1 py-0.5 rounded bg-slate-800 border border-slate-600/80 text-slate-200 font-mono-num font-bold text-[9px] shrink-0">
                {ctrl.keyLabel}
              </span>
              <span className="text-slate-300 truncate">{ctrl.action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
