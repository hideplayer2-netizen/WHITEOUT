import React from 'react';
import { GamePhase } from '../game/types';

interface IntroOverlayProps {
  phase: GamePhase;
  sleepStage: 'none' | 'snowing' | 'frozen';
  onChooseClearSnow: () => void;
  onChooseSleep: () => void;
  onReturnToTitle: () => void;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  phase,
  sleepStage,
  onChooseClearSnow,
  onChooseSleep,
  onReturnToTitle,
}) => {
  if (phase === 'intro_wake') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-end pb-14 pointer-events-none">
        <div className="px-6 py-3 rounded-lg bg-slate-950/88 border border-slate-700/80 text-slate-100 text-base shadow-xl">
          휴대폰 알람이 울리고 있습니다… 침대 옆 휴대폰을 확인합니다.
        </div>
      </div>
    );
  }

  if (phase === 'intro_phone') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(8, 15, 28, 0.72)' }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="긴급 휴대폰 알림"
          className="w-full max-w-md rounded-2xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden"
        >
          {/* Smartphone Top Bar */}
          <div className="flex items-center justify-between px-5 py-3 bg-[#1e293b] border-b border-slate-700 text-xs text-slate-300 font-mono-num">
            <span>07:00 AM</span>
            <span>통신 신호 없음 · 긴급 수신</span>
          </div>

          <div className="p-5 space-y-4">
            {/* Emergency Weather Alert */}
            <div className="rounded-xl bg-[#2a1215] border border-rose-700/70 p-4 space-y-1.5">
              <div className="text-xs font-bold tracking-wide text-rose-300">
                [긴급 기상 알림]
              </div>
              <p className="text-sm text-rose-50 leading-relaxed">
                전국적인 폭설로 인해 모든 도로와 주요 시설이 눈에 뒤덮였습니다. 현재 외부 활동이
                어려운 상황이며, 일부 지역에서는 통신이 두절되었습니다.
              </p>
            </div>

            {/* Breaking News Alert */}
            <div className="rounded-xl bg-[#172338] border border-sky-700/60 p-4 space-y-1.5">
              <div className="text-xs font-bold tracking-wide text-sky-300">
                [뉴스 알림]
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">
                전 세계적으로 기록적인 폭설이 발생했습니다. 도시와 도로가 눈에 묻혔으며, 생존 여부를
                확인할 수 없는 상황입니다.
              </p>
            </div>

            <p className="text-xs text-slate-400 pt-1">
              창밖은 온통 하얀 눈뿐이지만, 집 안의 전기와 난방은 정상적으로 작동하고 있습니다.
            </p>

            {/* Intro Decision Choices */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChooseClearSnow();
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-sm transition-colors cursor-pointer text-center"
              >
                밖으로 나가 눈을 치운다.
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChooseSleep();
                }}
                className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm border border-slate-600 transition-colors cursor-pointer text-center"
              >
                이런 날에는 그냥 잠이나 자자.
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'sleep_ending') {
    const isFrozen = sleepStage === 'frozen';
    return (
      <div
        className="fixed inset-0 z-40 flex flex-col items-center justify-center p-8 transition-colors duration-1000"
        style={{
          backgroundColor: isFrozen
            ? 'rgba(4, 9, 18, 0.96)'
            : sleepStage === 'snowing'
              ? 'rgba(8, 18, 34, 0.52)'
              : 'rgba(8, 18, 34, 0.18)',
        }}
      >
        {sleepStage === 'snowing' && (
          <div className="text-center space-y-3 max-w-lg">
            <p className="text-2xl md:text-3xl font-semibold text-sky-100 tracking-wide drop-shadow">
              눈은 계속 쌓이고 있었다.
            </p>
            <p className="text-sm text-sky-200/80">
              실내 온도가 서서히 내려가고 있습니다…
            </p>
          </div>
        )}

        {isFrozen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="엔딩"
            className="text-center max-w-lg space-y-6"
          >
            <p className="text-xs font-mono-num tracking-widest text-sky-400">
              ENDING · COLD SILENCE
            </p>
            <h2 className="text-2xl md:text-3xl font-bold text-white leading-snug">
              당신은 세상이 끝나는 날, 잠을 선택했다.
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              창문 너머로 쌓인 눈은 끝내 집 전체를 삼켰고, 멈춰 버린 난방과 함께 긴 겨울이
              찾아왔습니다.
            </p>
            <div className="pt-2">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnToTitle();
                }}
                className="px-7 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                시작 화면으로 돌아가기
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};
