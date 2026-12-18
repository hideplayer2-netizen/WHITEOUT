import React, { useState } from 'react';
import {
  X,
  BedDouble,
  Armchair,
  UtensilsCrossed,
  Wrench,
  CloudSnow,
  Sun,
  Wind,
  ThermometerSnowflake,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import { EQUIPMENT_MAP, WEATHER_MAP } from '../game/catalog';
import { HomeActivityStation, HomeRestSummary, SaveState } from '../game/types';

interface HomeActivityModalProps {
  station: HomeActivityStation;
  state: SaveState;
  onRest: (mode: 'short' | 'wait_weather' | 'sofa') => HomeRestSummary;
  onEatMeal: () => { buffSeconds: number; message: string };
  onRepair: () => { repairedMalfunction: boolean; conditionAfter: number; message: string };
  onOpenPhone: () => void;
  onClose: () => void;
}

function formatClock(day: number, hourFloat: number): string {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  return `Day ${day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const HomeActivityModal: React.FC<HomeActivityModalProps> = ({
  station,
  state,
  onRest,
  onEatMeal,
  onRepair,
  onOpenPhone,
  onClose,
}) => {
  const [restSummary, setRestSummary] = useState<HomeRestSummary | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const weatherSpec = WEATHER_MAP[state.weather.current];
  const nextSpec = WEATHER_MAP[state.weather.nextForecast];
  const equipSpec = EQUIPMENT_MAP[state.equippedEquipment];

  const titleMap: Record<HomeActivityStation, { title: string; subtitle: string; icon: React.ReactNode }> = {
    bed_rest: {
      title: '침대 휴식',
      subtitle: '따뜻한 실내에서 휴식을 취하며 악천후가 지나가기를 기다릴 수 있습니다.',
      icon: <BedDouble className="w-5 h-5 text-amber-300" />,
    },
    sofa_rest: {
      title: '거실 소파 휴식',
      subtitle: '난로 옆 소파에서 잠시 몸을 녹이며 외부 기상 변화를 지켜봅니다.',
      icon: <Armchair className="w-5 h-5 text-amber-300" />,
    },
    kitchen_meal: {
      title: '주방 · 따뜻한 식사',
      subtitle: '따뜻한 음식으로 체온을 높여 야외 제설 효율을 +15% 끌어올립니다.',
      icon: <UtensilsCrossed className="w-5 h-5 text-amber-300" />,
    },
    workbench: {
      title: '장비 점검 및 정비대',
      subtitle: '제설 장비의 발열 코일과 노즐 상태를 점검하고 과열·결빙 이상을 즉시 수리합니다.',
      icon: <Wrench className="w-5 h-5 text-sky-300" />,
    },
  };

  const info = titleMap[station];

  const renderWeatherIcon = (w: string) => {
    if (w === 'heatwave' || w === 'clear') return <Sun className="w-4 h-4 text-amber-300" />;
    if (w === 'strong_wind') return <Wind className="w-4 h-4 text-teal-300" />;
    if (w === 'coldwave') return <ThermometerSnowflake className="w-4 h-4 text-indigo-300" />;
    return <CloudSnow className="w-4 h-4 text-sky-300" />;
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 15, 28, 0.74)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={info.title}
        data-testid="home-activity-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#111b2d] border border-slate-700/90 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#18263d] border-b border-slate-700/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-600/80 flex items-center justify-center">
              {info.icon}
            </div>
            <div>
              <h2 className="text-base font-bold text-white">{info.title}</h2>
              <p className="text-xs text-slate-400 font-mono-num">
                실내 안전지대 (+22°C) · {formatClock(state.weather.gameDay, state.weather.gameHour)}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">{info.subtitle}</p>

          {/* Outdoor Weather Live Box */}
          <div className="rounded-xl bg-[#0c1423] border border-slate-700/80 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {renderWeatherIcon(state.weather.current)}
              <div>
                <div className="text-xs font-bold text-white">
                  외부 날씨: {weatherSpec.name} ({Math.round(state.weather.temperatureC)}°C)
                </div>
                <div className="text-[11px] text-slate-400">
                  남은 시간 약 {Math.ceil(state.weather.remainingSeconds)}초 · 다음 예보: {nextSpec.name}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 whitespace-nowrap">
              {weatherSpec.isSevere ? '악천후 주의' : weatherSpec.isOpportunity ? '제설 기회' : '양호'}
            </span>
          </div>

          {/* Post-Rest Phone Briefing */}
          {restSummary && (
            <div
              data-testid="rest-summary-card"
              className="rounded-xl bg-[#132638] border border-sky-500/60 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <Smartphone className="w-4 h-4" />
                  휴식 완료 · 휴대폰 기상 브리핑
                </span>
                <span className="font-mono-num text-slate-300">+{restSummary.hoursPassed}시간 경과</span>
              </div>
              <p className="text-xs text-white leading-relaxed">{restSummary.note}</p>
              <div className="flex items-center justify-between text-xs text-slate-300 pt-1 border-t border-slate-700/70">
                <span>
                  세계 복구율{' '}
                  <strong className="text-amber-300 font-mono-num">
                    {restSummary.worldRecoveryPercent.toFixed(1)}%
                  </strong>
                </span>
                <span>
                  남은 미완료 지역{' '}
                  <strong className="text-sky-300 font-mono-num">
                    {restSummary.remainingRegionsCount}곳
                  </strong>
                </span>
              </div>
            </div>
          )}

          {actionMessage && (
            <div
              data-testid="home-action-feedback"
              className="rounded-xl bg-emerald-950/70 border border-emerald-500/50 p-3.5 flex items-start gap-2.5 text-xs text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{actionMessage}</span>
            </div>
          )}

          {/* Station-Specific Controls */}
          {(station === 'bed_rest' || station === 'sofa_rest') && (
            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="btn-wait-weather"
                onClick={() => {
                  const summary = onRest('wait_weather');
                  setRestSummary(summary);
                  setActionMessage(null);
                }}
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors flex items-center justify-between"
              >
                <span>
                  {weatherSpec.isSevere
                    ? `${weatherSpec.name} 종료까지 휴식하며 대기하기`
                    : '다음 날씨 변화까지 휴식하기'}
                </span>
                <span className="text-xs font-mono-num opacity-85">
                  → {nextSpec.name}
                </span>
              </button>

              <button
                type="button"
                data-testid="btn-short-rest"
                onClick={() => {
                  const summary = onRest(station === 'sofa_rest' ? 'sofa' : 'short');
                  setRestSummary(summary);
                  setActionMessage(null);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer transition-colors"
              >
                {station === 'sofa_rest'
                  ? '소파에서 잠시 쉬기 (+25분 · 장비 상태 회복)'
                  : '침대에서 짧게 쉬기 (+45분 · 장비 상태 회복)'}
              </button>
            </div>
          )}

          {station === 'kitchen_meal' && (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5 text-xs text-slate-300 flex items-center justify-between">
                <span>현재 온기 버프 상태</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {state.warmthBuffSeconds > 0
                    ? `${Math.ceil(state.warmthBuffSeconds)}초 남음 (+15% 출력)`
                    : '없음'}
                </span>
              </div>
              <button
                type="button"
                data-testid="btn-eat-meal"
                onClick={() => {
                  const res = onEatMeal();
                  setActionMessage(res.message);
                }}
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
              >
                따뜻한 수프와 커피 마시기 (150초간 출력 +15%)
              </button>
            </div>
          )}

          {station === 'workbench' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">장착 장비: <strong className="text-white">{equipSpec.name}</strong></span>
                  <span
                    className={`font-mono-num font-bold ${
                      state.equipmentMalfunction.active
                        ? 'text-rose-400'
                        : state.equipmentCondition >= 70
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                    }`}
                  >
                    컨디션 {Math.round(state.equipmentCondition)}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      state.equipmentMalfunction.active
                        ? 'bg-rose-500'
                        : state.equipmentCondition >= 70
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.round(state.equipmentCondition)}%` }}
                  />
                </div>
                {state.equipmentMalfunction.active && (
                  <p className="text-xs text-rose-300 font-semibold">
                    이상 감지: {state.equipmentMalfunction.message}
                  </p>
                )}
              </div>

              <button
                type="button"
                data-testid="btn-repair-equipment"
                onClick={() => {
                  const res = onRepair();
                  setActionMessage(res.message);
                }}
                className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
              >
                {state.equipmentMalfunction.active
                  ? '장비 이상 즉시 수리 및 100% 정비'
                  : '장비 점검 및 100% 컨디션 정비'}
              </button>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPhone();
              }}
              className="text-xs text-sky-300 hover:text-sky-200 font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>휴대폰 기상 상세 확인</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
            >
              돌아가기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
