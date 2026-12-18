import React, { useEffect } from 'react';

interface TitleScreenProps {
  hasSave: boolean;
  savedWorldPercent: number;
  onStartNew: () => void;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  savedWorldPercent,
  onStartNew,
  onContinue,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (hasSave) onContinue();
        else onStartNew();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasSave, onContinue, onStartNew]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
      {/* Subtle directional readability scrim on left third only, leaving 3D winter world clear */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(11,19,32,0.78) 0%, rgba(11,19,32,0.42) 42%, rgba(11,19,32,0.08) 100%)',
        }}
      />

      {/* Top-Left Title Emblem & Actions */}
      <div className="relative z-10 max-w-xl mt-10 md:mt-20 pointer-events-auto">
        {/* Custom inline SVG Winter Crest + WHITEOUT Display Lockup */}
        <div className="flex items-center gap-4 mb-5">
          <svg
            width="52"
            height="52"
            viewBox="0 0 52 52"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="3"
              y="3"
              width="46"
              height="46"
              rx="10"
              fill="rgba(15, 23, 42, 0.82)"
              stroke="#e2e8f0"
              strokeWidth="1.5"
            />
            <path
              d="M26 10V42M12.14 18L39.86 34M39.86 18L12.14 34"
              stroke="#bae6fd"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="26" cy="26" r="5.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
            <path d="M26 10L22 14.5M26 10L30 14.5M26 42L22 37.5M26 42L30 37.5" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <div>
            <h1 className="font-display text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-none drop-shadow-md">
              WHITEOUT
            </h1>
            <p className="text-sm md:text-base text-sky-100/85 mt-1.5 tracking-wide">
              3D 싱글 플레이 제설 시뮬레이터
            </p>
          </div>
        </div>

        <p className="text-base text-slate-200/90 leading-relaxed max-w-md mb-8">
          어느 날 갑자기 온 세상이 깊은 눈에 묻혔다. 난방이 살아 있는 작은 집에서 깨어나,
          직접 열풍 장비를 들고 눈 덮인 세계를 복구하라.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {hasSave ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onContinue();
                }}
                className="px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-base transition-colors shadow-lg whitespace-nowrap cursor-pointer"
              >
                이어하기 ({savedWorldPercent.toFixed(1)}%)
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStartNew();
                }}
                className="px-6 py-3.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-100 font-semibold text-base border border-slate-600/80 transition-colors whitespace-nowrap cursor-pointer"
              >
                새 게임 시작
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartNew();
              }}
              className="px-8 py-4 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-base transition-colors shadow-lg whitespace-nowrap cursor-pointer"
            >
              게임 시작
            </button>
          )}
        </div>
      </div>

      {/* Bottom Flat Borderless Control Hint */}
      <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs md:text-sm text-slate-200/85">
        <span>WASD 이동</span>
        <span aria-hidden="true">·</span>
        <span>마우스 시점</span>
        <span aria-hidden="true">·</span>
        <span>좌클릭 / Space 제설</span>
        <span aria-hidden="true">·</span>
        <span>E 상호작용</span>
        <span aria-hidden="true">·</span>
        <span>F 휴대폰</span>
        <span aria-hidden="true">·</span>
        <span>Tab 장비</span>
        <span aria-hidden="true">·</span>
        <span>Esc 설정</span>
      </div>
    </div>
  );
};
