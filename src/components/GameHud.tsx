import React from 'react';
import {
  Volume2,
  VolumeX,
  Smartphone,
  Wrench,
  Settings,
  Zap,
  Sun,
  CloudSnow,
  Wind,
  ThermometerSnowflake,
  AlertTriangle,
  Flame,
  Sparkles,
} from 'lucide-react';
import { EQUIPMENT_MAP, RARITY_MAP, SNOW_TYPE_MAP, WEATHER_MAP } from '../game/catalog';
import {
  HudSnapshot,
  ItemPickupToast,
  RewardEvent,
  TopAlertBanner,
  WeatherType,
} from '../game/types';
import { TutorialOverlay } from './TutorialOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  recentRewards: RewardEvent[];
  itemToasts: ItemPickupToast[];
  topAlertBanner: TopAlertBanner | null;
  muted: boolean;
  onOpenPhone: () => void;
  onOpenLocker: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onInteractClick: () => void;
  onSkipTutorial: () => void;
}

function WeatherBadgeIcon({ type }: { type: WeatherType }) {
  if (type === 'heatwave' || type === 'clear') return <Sun className="w-4 h-4 text-amber-300" />;
  if (type === 'strong_wind') return <Wind className="w-4 h-4 text-teal-300" />;
  if (type === 'coldwave') return <ThermometerSnowflake className="w-4 h-4 text-indigo-300" />;
  return <CloudSnow className="w-4 h-4 text-sky-300" />;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  recentRewards,
  itemToasts,
  topAlertBanner,
  muted,
  onOpenPhone,
  onOpenLocker,
  onOpenSettings,
  onToggleMute,
  onInteractClick,
  onSkipTutorial,
}) => {
  const equip = EQUIPMENT_MAP[hud.equippedId];
  const targetSnow = hud.targetSnow;
  const targetSpec = targetSnow ? SNOW_TYPE_MAP[targetSnow.snowType] : null;
  const weatherSpec = WEATHER_MAP[hud.weatherType];

  // Subtle screen-edge weather framing when outdoors (zero backdrop-filter!)
  const outdoorVignetteStyle: React.CSSProperties | undefined = !hud.isIndoors
    ? hud.weatherType === 'coldwave'
      ? { boxShadow: 'inset 0 0 95px rgba(125, 211, 252, 0.38)' }
      : hud.weatherType === 'heatwave'
        ? { boxShadow: 'inset 0 0 95px rgba(251, 191, 36, 0.26)' }
        : hud.weatherType === 'blizzard'
          ? { boxShadow: 'inset 0 0 110px rgba(148, 163, 184, 0.42)' }
          : hud.weatherType === 'strong_wind'
            ? { boxShadow: 'inset 0 0 70px rgba(94, 234, 212, 0.18)' }
            : undefined
    : undefined;

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none transition-shadow duration-700"
      style={outdoorVignetteStyle}
    >
      {/* Subtle Center Reticle */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r={hud.isFiring ? 6.5 : 4.5}
            stroke={
              hud.isFiring
                ? targetSnow?.rating === 'ineffective'
                  ? '#f87171'
                  : '#fbbf24'
                : 'rgba(255,255,255,0.85)'
            }
            strokeWidth="1.6"
          />
          <circle cx="12" cy="12" r="1.4" fill={hud.isFiring ? '#fbbf24' : '#ffffff'} />
        </svg>
      </div>

      {/* TOP-LEFT: Current Region, Region Recovery %, World Recovery % */}
      <div className="fixed top-4 left-4 w-72 rounded-xl bg-[#0d1626]/90 border border-slate-700/80 px-4 py-3 shadow-lg">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-sky-300/90">현재 위치</span>
          <span className="text-[11px] text-slate-400">
            {hud.isIndoors
              ? '실내 난방 가동 중'
              : hud.currentRegionCompleted
                ? '지역 복구 완료'
                : '야외 제설 작업 중'}
          </span>
        </div>
        <div className="text-lg font-bold text-white tracking-tight mt-0.5">
          {hud.currentRegionName}
        </div>

        {/* Region Recovery Bar */}
        <div className="mt-2.5 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {hud.isIndoors ? '집 주변 복구율' : '현재 지역 복구율'}
            </span>
            <span
              data-testid="hud-region-recovery"
              className={`font-mono-num font-bold ${
                hud.currentRegionCompleted ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {hud.currentRegionRecovery.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-transform duration-150 origin-left ${
                hud.currentRegionCompleted ? 'bg-emerald-400' : 'bg-sky-400'
              }`}
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, hud.currentRegionRecovery / 100))})`,
              }}
            />
          </div>
        </div>

        {/* World Recovery Bar */}
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">세계 전체 복구율</span>
            <span data-testid="hud-world-recovery" className="font-mono-num font-bold text-amber-300">
              {hud.worldRecovery.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-400 transition-transform duration-150 origin-left"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, hud.worldRecovery / 100))})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* MID-LEFT: Interactive 6-Step Controls Tutorial (non-center, zero occlusion) */}
      <TutorialOverlay hud={hud} onSkip={onSkipTutorial} />

      {/* TOP-CENTER: Dynamic Weather Status Card + Sudden Weather/Event Alert Banner */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[min(460px,52vw)]">
        <div
          data-testid="hud-weather"
          className="rounded-xl bg-[#0d1626]/92 border border-slate-700/80 px-4 py-2 shadow-lg flex items-center gap-3"
        >
          <WeatherBadgeIcon type={hud.weatherType} />
          <div className="flex items-center gap-2 text-xs whitespace-nowrap">
            <span className="font-bold text-white">{hud.weatherName}</span>
            <span className="font-mono-num font-bold" style={{ color: weatherSpec.badgeColor }}>
              {hud.weatherTempC > 0 ? `+${hud.weatherTempC}°C` : `${hud.weatherTempC}°C`}
            </span>
            <span className="text-slate-500" aria-hidden="true">|</span>
            <span className="font-mono-num text-slate-300">
              남음 {formatSec(hud.weatherRemainingSeconds)}
            </span>
            <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-slate-400 hidden sm:inline">다음: {hud.nextWeatherName}</span>
          </div>
          {hud.isIndoors && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 whitespace-nowrap">
              실내 안전
            </span>
          )}
          {hud.warmthBuffSeconds > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 inline-flex items-center gap-1 whitespace-nowrap">
              <Flame className="w-3 h-3" /> 온기 {hud.warmthBuffSeconds}s
            </span>
          )}
        </div>

        {hud.activeTempAnomalyText && !hud.isIndoors && (
          <div className="px-3 py-1 rounded-lg bg-[#162235]/95 border border-sky-500/60 text-[11px] font-semibold text-sky-200 shadow-md">
            국지 기상 이상: {hud.activeTempAnomalyText}
          </div>
        )}

        {topAlertBanner && (
          <div
            data-testid="hud-top-alert-banner"
            className={`w-full rounded-xl px-4 py-2.5 shadow-xl border text-center ${
              topAlertBanner.category === 'warning'
                ? 'bg-[#2a1218]/95 border-rose-500/80 text-rose-100'
                : topAlertBanner.category === 'weather'
                  ? 'bg-[#1a2234]/95 border-amber-400/80 text-amber-100'
                  : 'bg-[#0f1d32]/95 border-sky-400/80 text-sky-100'
            }`}
          >
            <div className="text-xs font-extrabold">{topAlertBanner.title}</div>
            <div className="text-[11px] opacity-90 mt-0.5">{topAlertBanner.subtitle}</div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Funds, Utility Buttons, Reward Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="rounded-xl bg-[#0d1626]/90 border border-slate-700/80 px-4 py-2.5 shadow-lg text-right">
            <div className="text-[11px] text-slate-400">보유 자금</div>
            <div
              data-testid="hud-money"
              className="font-mono-num text-xl font-bold text-amber-300 leading-tight"
            >
              ₩{hud.money.toLocaleString()}
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-[#0d1626]/90 border border-slate-700/80 p-1.5 shadow-lg">
            <button
              type="button"
              tabIndex={-1}
              aria-label="휴대폰 열기 (F)"
              title="휴대폰 (F)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPhone();
              }}
              className="relative w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              {hud.unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-amber-500 text-slate-950 font-mono-num text-[10px] font-bold flex items-center justify-center">
                  {hud.unreadNotifications > 9 ? '9+' : hud.unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="장비 정보 (Tab)"
              title="장비 정보 (Tab)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLocker();
              }}
              className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? '음소거 해제 (M)' : '음소거 (M)'}
              title={muted ? '음소거 해제 (M)' : '음소거 (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="설정 메뉴 (Esc)"
              title="설정 (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Rarity-Coded Special Item Pickup & Structure Discovery Toasts */}
        {itemToasts.length > 0 && (
          <div className="flex flex-col items-end gap-1.5 max-w-[320px]">
            {itemToasts.map((toast) => {
              const rSpec = RARITY_MAP[toast.rarity];
              return (
                <div
                  key={toast.id}
                  data-testid="item-pickup-toast"
                  className="w-full px-3.5 py-2 rounded-xl shadow-xl border"
                  style={{
                    backgroundColor: '#0e1726ee',
                    borderColor: rSpec.borderColor,
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: rSpec.uiColor }} />
                    <span style={{ color: rSpec.uiColor }}>[{toast.rarityLabel}]</span>
                    <span className="text-white truncate">{toast.title}</span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {toast.rewardSummary}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Live Reward Toasts */}
        {recentRewards.length > 0 && (
          <div className="flex flex-col items-end gap-1.5 max-w-xs">
            {recentRewards.map((ev) => (
              <div
                key={ev.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shadow-md border ${
                  ev.kind === 'snow'
                    ? 'bg-[#0d1626]/90 border-slate-700 text-amber-200'
                    : ev.kind === 'power'
                      ? 'bg-[#122620]/95 border-emerald-500/80 text-emerald-200'
                      : 'bg-[#1a2417]/95 border-emerald-600/70 text-emerald-200'
                }`}
              >
                <span>{ev.label}</span>
                <span className="font-mono-num font-bold ml-2 text-amber-300">
                  +₩{ev.amount.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* LIVE TARGET SNOW & EQUIPMENT EFFICIENCY INDICATOR */}
      {!hud.isIndoors && targetSnow && targetSpec && (
        <div
          data-testid="hud-target-snow"
          className="fixed left-1/2 bottom-[92px] -translate-x-1/2 w-[min(430px,90vw)] rounded-xl bg-[#0d1626]/92 border border-slate-700/80 px-3.5 py-2 shadow-lg"
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0 border border-slate-500"
                style={{ backgroundColor: targetSpec.badgeColor }}
                aria-hidden="true"
              />
              <span className="font-bold text-white whitespace-nowrap">{targetSnow.snowName}</span>
              <span className="text-slate-400 font-mono-num whitespace-nowrap">
                두께 {targetSnow.remainingPercent}%
              </span>
            </div>
            <div className="font-mono-num whitespace-nowrap">
              <span className="text-slate-400 mr-1.5">효율</span>
              <span
                className={`font-bold ${
                  targetSnow.rating === 'optimal'
                    ? 'text-emerald-300'
                    : targetSnow.rating === 'slow'
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              >
                {targetSnow.efficiencyPercent}%
              </span>
              <span className="text-[11px] text-slate-300 ml-1.5">
                {targetSnow.rating === 'optimal'
                  ? '· 적합'
                  : targetSnow.rating === 'slow'
                    ? '· 느림'
                    : `· ${targetSnow.recommendedEquipmentName} 권장`}
              </span>
            </div>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-transform duration-100 origin-left"
              style={{
                backgroundColor: targetSpec.badgeColor,
                transform: `scaleX(${Math.max(0.02, targetSnow.remainingPercent / 100)})`,
              }}
            />
          </div>
        </div>
      )}

      {/* CENTER-LOWER INTERACT PROMPT */}
      {hud.interactPrompt && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 pointer-events-auto ${
            !hud.isIndoors && targetSnow ? 'bottom-[156px]' : 'bottom-28'
          }`}
        >
          <button
            type="button"
            data-testid="hud-interact-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onInteractClick();
            }}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0d1626]/95 hover:bg-slate-800 border border-amber-400/70 text-white text-sm font-semibold shadow-xl cursor-pointer transition-colors"
          >
            <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-mono-num text-xs font-bold">
              {hud.interactPrompt.key}
            </span>
            <span>{hud.interactPrompt.label}</span>
          </button>
        </div>
      )}

      {/* BOTTOM-CENTER: Equipment Status Bar */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(660px,94vw)] rounded-xl bg-[#0d1626]/92 border border-slate-700/80 px-4 py-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border border-slate-600"
              style={{ backgroundColor: '#162235' }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="6" width="13" height="12" rx="2.5" stroke={equip.accentColor} strokeWidth="2" />
                <path d="M16 9L21 7V17L16 15" stroke="#e2e8f0" strokeWidth="1.8" strokeLinejoin="round" />
                <circle cx="9.5" cy="12" r="2.6" fill={hud.isFiring ? equip.accentColor : '#64748b'} />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <span className="truncate">{equip.name}</span>
                {hud.malfunctionActive ? (
                  <span className="text-xs font-bold text-rose-400 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> 장비 이상 (집 정비대 수리 필요)
                  </span>
                ) : (
                  <span className="text-xs font-normal text-slate-400">
                    ·{' '}
                    {hud.isFiring
                      ? hud.warmupProgress < 0.92
                        ? `예열 중 ${Math.round(hud.warmupProgress * 100)}%`
                        : '열풍 가동 중'
                      : '대기 중 (좌클릭 / Space)'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300 mt-0.5 font-mono-num">
                <span>출력 {hud.effectivePower}</span>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span>사거리 {hud.effectiveRange}m</span>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span>정비 {hud.equipmentCondition}%</span>
                {hud.powerFacilityBonusPercent > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">/</span>
                    <span className="text-emerald-300 inline-flex items-center gap-0.5">
                      <Zap className="w-3 h-3" /> 전력 +{hud.powerFacilityBonusPercent}%
                    </span>
                  </>
                )}
                {hud.autoDroneCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">/</span>
                    <span className="text-sky-300">드론 {hud.autoDroneCount}대</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="w-28 shrink-0">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <span>{hud.weatherType === 'coldwave' && !hud.isIndoors ? '예열/출력' : '열출력'}</span>
              <span className="font-mono-num text-amber-300">
                {Math.round(hud.heatLevel * 100)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-transform duration-100 origin-left"
                style={{
                  backgroundColor: hud.malfunctionActive ? '#f43f5e' : equip.accentColor,
                  transform: `scaleX(${Math.max(0.04, hud.heatLevel)})`,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
