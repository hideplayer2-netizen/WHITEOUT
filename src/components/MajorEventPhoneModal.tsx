import React from 'react';
import { AlertTriangle, Zap, Snowflake, CheckCircle2, Smartphone } from 'lucide-react';
import { REGION_MAP } from '../game/catalog';
import { SuddenEventRecord } from '../game/types';

interface MajorEventPhoneModalProps {
  event: SuddenEventRecord;
  onConfirm: () => void;
}

export const MajorEventPhoneModal: React.FC<MajorEventPhoneModalProps> = ({
  event,
  onConfirm,
}) => {
  const regionName = REGION_MAP[event.regionId]?.name ?? '현장';
  const isWarning = event.kind === 'equipment_malfunction';
  const isPower = event.kind === 'power_discovery';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 24, 0.72)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={event.title}
        data-testid="major-event-phone-modal"
        className="w-full max-w-[390px] rounded-[34px] bg-[#0c1424] border-[3px] border-slate-500/80 shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Top Phone Speaker Notch */}
        <div className="flex items-center justify-between px-5 pt-3 pb-2 bg-[#142036] border-b border-slate-700/80">
          <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-slate-300">
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            <span>WHITEOUT ALERT</span>
          </div>
          <div className="w-14 h-1.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="text-[11px] font-mono-num text-amber-300">{event.timestamp}</span>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                isWarning
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                  : isPower
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
              }`}
            >
              {isWarning ? (
                <AlertTriangle className="w-5 h-5" />
              ) : isPower ? (
                <Zap className="w-5 h-5" />
              ) : (
                <Snowflake className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                돌발 현장 알림 · {regionName}
              </div>
              <h2 className="text-base font-extrabold text-white leading-snug">{event.title}</h2>
            </div>
          </div>

          <div className="rounded-2xl bg-[#152238] border border-slate-700/80 p-4 space-y-2">
            <div className="text-sm font-bold text-white leading-snug">{event.headline}</div>
            <p className="text-xs text-slate-300 leading-relaxed">{event.description}</p>
            {event.rewardAmount && event.rewardAmount > 0 && (
              <div className="pt-2 border-t border-slate-700/70 flex items-center justify-between text-xs">
                <span className="text-slate-400">획득 보상</span>
                <span className="font-mono-num font-bold text-amber-300">
                  +₩{event.rewardAmount.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="major-event-confirm-btn"
            onClick={onConfirm}
            className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>확인하고 계속 진행</span>
          </button>
        </div>
      </div>
    </div>
  );
};
