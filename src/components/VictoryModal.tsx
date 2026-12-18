import React from 'react';
import { Sun, Snowflake, Play } from 'lucide-react';
import { SaveState } from '../game/types';

interface VictoryModalProps {
  state: SaveState;
  onContinueEndless: () => void;
  onSnowfallAndContinue: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  state,
  onContinueEndless,
  onSnowfallAndContinue,
}) => {
  const mins = Math.floor(state.playTimeSeconds / 60);
  const secs = Math.floor(state.playTimeSeconds % 60);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(18, 22, 32, 0.72)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="세계 복구 완료"
        className="w-full max-w-lg rounded-2xl bg-[#181e2c] border border-amber-400/70 shadow-2xl overflow-hidden text-center p-7 space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/60 mx-auto flex items-center justify-center text-amber-300">
          <Sun className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-mono-num tracking-widest text-amber-300">
            WORLD RESTORED · 100%
          </div>
          <h2 className="text-3xl font-extrabold text-white">세계 복구 완료!</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            세상을 뒤덮었던 모든 눈이 사라지고, 도로와 도시, 그리고 산맥에 따뜻한 햇살이
            돌아왔습니다. 이제 무한 제설 모드가 해금되었습니다.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 font-mono-num text-left">
          <div className="rounded-xl bg-[#111722] border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">총 제설량</div>
            <div className="text-base font-bold text-sky-300 mt-0.5">
              {Math.round(state.totalSnowCleared).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#111722] border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">누적 자금</div>
            <div className="text-base font-bold text-amber-300 mt-0.5">
              ₩{Math.round(state.totalMoneyEarned).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-[#111722] border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400">복구 시간</div>
            <div className="text-base font-bold text-emerald-300 mt-0.5">
              {mins}분 {secs}초
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onContinueEndless}
            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>무한 제설 모드로 자유 탐색</span>
          </button>
          <button
            type="button"
            onClick={onSnowfallAndContinue}
            className="w-full py-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Snowflake className="w-4 h-4" />
            <span>전 지역 신규 폭설 내리고 다시 제설하기</span>
          </button>
        </div>
      </div>
    </div>
  );
};
