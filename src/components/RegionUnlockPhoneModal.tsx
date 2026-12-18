import React, { useState } from 'react';
import { CheckCircle2, Sparkles, Compass, Wrench, Snowflake } from 'lucide-react';
import { SNOW_TYPE_MAP } from '../game/catalog';
import { RegionUnlockEventPayload } from '../game/types';

interface RegionUnlockPhoneModalProps {
  payload: RegionUnlockEventPayload;
  onConfirm: () => void;
}

export const RegionUnlockPhoneModal: React.FC<RegionUnlockPhoneModalProps> = ({
  payload,
  onConfirm,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 24, 0.82)' }}
    >
      {/* Realistic Physical Smartphone Frame */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="신규 지역 해금 스마트폰 알림"
        data-testid="region-unlock-phone-modal"
        className="relative w-full max-w-[420px] max-h-[90vh] rounded-[36px] bg-[#0b1322] border-[5px] border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Physical Phone Bezel & Dynamic Notch */}
        <div className="bg-[#0e192d] px-6 pt-3 pb-2.5 border-b border-slate-800/90 shrink-0">
          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300">
            <span>09:42</span>
            <div className="w-24 h-4 rounded-full bg-slate-950 border border-slate-800 flex items-center justify-center">
              <span className="w-8 h-1 rounded-full bg-slate-700" aria-hidden="true" />
            </div>
            <span>5G · 98%</span>
          </div>
        </div>

        {/* Smartphone Notification Header */}
        <div className="px-5 pt-4 pb-3 bg-[#122238] border-b border-slate-700/70 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>지역 복구 100% 완료 · 긴급 해금 알림</span>
          </div>
          <h2 className="text-xl font-bold text-white mt-1 leading-snug">
            {payload.completedRegionName} 복구 완료!
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            모든 눈이 제거되어 가로등과 건물 조명이 다시 켜졌습니다. 완주 보너스{' '}
            <strong className="font-mono-num text-amber-300">
              +₩{payload.completionBonus.toLocaleString()}
            </strong>
            이 지급되었습니다.
          </p>
        </div>

        {/* Scrollable Phone Screen Content */}
        <div className="flex-1 overflow-y-auto ui-scroll p-5 space-y-4">
          {payload.nextRegionName && (
            <div className="rounded-2xl bg-[#15243a] border border-sky-500/40 overflow-hidden">
              {/* Newly Unlocked Region Preview Artwork */}
              <div className="relative w-full aspect-video bg-[#0f1c30] overflow-hidden">
                {payload.nextRegionImageUrl && !imgFailed ? (
                  <img
                    src={payload.nextRegionImageUrl}
                    alt={`${payload.nextRegionName} 설원 지역 전경`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-sky-950 text-sky-200">
                    <Compass className="w-8 h-8" />
                    <span className="text-sm font-bold">{payload.nextRegionName}</span>
                  </div>
                )}
                <div
                  className="absolute inset-x-0 bottom-0 px-4 py-3"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(8, 15, 28, 0.92), rgba(8, 15, 28, 0.45), transparent)',
                  }}
                >
                  <div className="text-[11px] font-semibold text-amber-300">신규 지역 해금</div>
                  <div className="text-lg font-extrabold text-white leading-tight">
                    {payload.nextRegionName}
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-2">
                {payload.nextRegionSubtitle && (
                  <div className="text-xs font-medium text-sky-300">
                    {payload.nextRegionSubtitle}
                  </div>
                )}
                {payload.nextRegionDescription && (
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {payload.nextRegionDescription}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* New Snow Types Info */}
          {payload.newSnowTypes.length > 0 && (
            <div className="rounded-xl bg-[#142034] border border-slate-700/80 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
                <Snowflake className="w-3.5 h-3.5" />
                <span>신규 눈 종류 관측</span>
              </div>
              <div className="space-y-1.5">
                {payload.newSnowTypes.map((st) => {
                  const spec = SNOW_TYPE_MAP[st];
                  return (
                    <div key={st} className="flex items-start gap-2.5 text-xs">
                      <span
                        className="w-3 h-3 rounded-sm mt-0.5 shrink-0 border border-slate-500"
                        style={{ backgroundColor: spec.badgeColor }}
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-bold text-white">{spec.name}</span>
                        <span className="text-slate-400"> · 저항 x{spec.resistance.toFixed(1)}</span>
                        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                          {spec.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Newly Unlocked Equipment / System */}
          {payload.unlockedEquipmentHint && (
            <div className="rounded-xl bg-[#1f2418] border border-amber-500/60 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Wrench className="w-3.5 h-3.5" />
                <span>신규 장비 · 시스템 해금</span>
              </div>
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{payload.unlockedEquipmentName ?? '업그레이드 해금'}</span>
              </div>
              <p className="text-xs text-amber-100/90 leading-relaxed">
                {payload.unlockedEquipmentHint} 집 안 컴퓨터에서 구매해 장착하세요.
              </p>
            </div>
          )}
        </div>

        {/* Confirm CTA & Phone Home Indicator */}
        <div className="p-4 bg-[#0e192d] border-t border-slate-800 shrink-0 space-y-3">
          <button
            type="button"
            data-testid="region-unlock-confirm-btn"
            onClick={onConfirm}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer shadow-lg"
          >
            확인하고 계속하기
          </button>
          <div className="flex justify-center">
            <span className="w-28 h-1 rounded-full bg-slate-600/80" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};
