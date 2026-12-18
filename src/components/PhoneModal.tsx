import React, { useState } from 'react';
import {
  X,
  Newspaper,
  MapPin,
  Bell,
  Globe,
  Home,
  Navigation,
  Snowflake,
  CloudSun,
  Wind,
  Sun,
  ThermometerSnowflake,
  CloudSnow,
  Zap,
} from 'lucide-react';
import { REGION_MAP, SNOW_TYPE_MAP, WEATHER_MAP } from '../game/catalog';
import {
  computeRegionSummaries,
  computeWorldRecoveryPercent,
  getUnlockedNews,
} from '../game/simulation';
import { getRegionalWeatherAdvisories } from '../game/weather';
import { RegionId, SaveState, WeatherType } from '../game/types';

interface PhoneModalProps {
  state: SaveState;
  initialTab?: PhoneTab;
  onClose: () => void;
  onTeleportRegion: (regionId: RegionId) => void;
  onTeleportHome: () => void;
  onTriggerEndlessSnow: (regionId?: RegionId) => void;
}

export type PhoneTab = 'weather' | 'news' | 'regions' | 'alerts' | 'world';

function formatRemaining(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function WeatherGlyph({ type, className = 'w-5 h-5' }: { type: WeatherType; className?: string }) {
  if (type === 'heatwave' || type === 'clear') return <Sun className={className} />;
  if (type === 'strong_wind') return <Wind className={className} />;
  if (type === 'coldwave') return <ThermometerSnowflake className={className} />;
  return <CloudSnow className={className} />;
}

export const PhoneModal: React.FC<PhoneModalProps> = ({
  state,
  initialTab = 'weather',
  onClose,
  onTeleportRegion,
  onTeleportHome,
  onTriggerEndlessSnow,
}) => {
  const [tab, setTab] = useState<PhoneTab>(initialTab);
  const summaries = computeRegionSummaries(state);
  const worldPercent = computeWorldRecoveryPercent(state);
  const news = getUnlockedNews(state);
  const advisories = getRegionalWeatherAdvisories(state);
  const weatherSpec = WEATHER_MAP[state.weather.current];
  const nextSpec = WEATHER_MAP[state.weather.nextForecast];
  const totalBuildings = summaries.reduce((acc, s) => acc + s.totalBuildings, 0);
  const recoveredBuildings = summaries.reduce((acc, s) => acc + s.recoveredBuildings, 0);
  const totalHidden = summaries.reduce((acc, s) => acc + s.totalHiddenObjects, 0);
  const foundHidden = summaries.reduce((acc, s) => acc + s.foundHiddenObjects, 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 15, 28, 0.72)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="휴대폰 정보 단말기"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-[min(700px,88vh)] rounded-3xl bg-[#0e1726] border-2 border-slate-600/80 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Phone Status Bar */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#172338] border-b border-slate-700/80">
          <div className="flex items-center gap-2 text-xs text-slate-300 font-mono-num">
            <span>WHITEOUT OS</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">복구 {worldPercent.toFixed(1)}%</span>
          </div>
          <button
            type="button"
            aria-label="휴대폰 닫기"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-5 gap-1 p-2 bg-[#111c2e] border-b border-slate-800">
          {(
            [
              { id: 'weather', label: '기상', icon: CloudSun },
              { id: 'regions', label: '지역', icon: MapPin },
              { id: 'news', label: '뉴스', icon: Newspaper },
              { id: 'alerts', label: '알림', icon: Bell },
              { id: 'world', label: '세계', icon: Globe },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`phone-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto ui-scroll p-4 space-y-3">
          {tab === 'weather' && (
            <div data-testid="phone-weather-panel" className="space-y-3">
              {/* Current Weather Hero Card */}
              <div className="rounded-2xl bg-[#162235] border border-slate-700/80 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center border border-slate-600/70"
                      style={{ backgroundColor: '#0e1726', color: weatherSpec.badgeColor }}
                    >
                      <WeatherGlyph type={state.weather.current} className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        현재 기상 · Day {state.weather.gameDay}{' '}
                        {String(Math.floor(state.weather.gameHour) % 24).padStart(2, '0')}:
                        {String(
                          Math.floor((state.weather.gameHour - Math.floor(state.weather.gameHour)) * 60),
                        ).padStart(2, '0')}
                      </div>
                      <div className="text-lg font-extrabold text-white">{weatherSpec.name}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-2xl font-extrabold text-sky-300">
                      {Math.round(state.weather.temperatureC)}°C
                    </div>
                    <div className="text-[11px] text-slate-400">
                      종료 {formatRemaining(state.weather.remainingSeconds)}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{weatherSpec.description}</p>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-[#0e1726] border border-slate-700/70 px-3 py-2">
                    <div className="text-slate-400">예상 날씨 변화</div>
                    <div className="font-bold text-amber-300 mt-0.5 flex items-center gap-1.5">
                      <WeatherGlyph type={state.weather.nextForecast} className="w-3.5 h-3.5" />
                      <span>{nextSpec.name} ({nextSpec.baseTempC}°C)</span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0e1726] border border-slate-700/70 px-3 py-2">
                    <div className="text-slate-400">야외 작업 효율</div>
                    <div className="font-mono-num font-bold text-white mt-0.5">
                      {Math.round(weatherSpec.outdoorEfficiencyMult * 100)}%
                      {weatherSpec.warmupSeconds > 1.2 ? ' · 예열 지연' : ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Regional Advisories */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-400">지역별 기상 특보</div>
                {advisories.map((adv) => (
                  <div
                    key={adv.regionId}
                    className="rounded-xl bg-[#162235] border border-slate-700/70 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <span>{adv.regionName}</span>
                        <span className="font-mono-num text-sky-300">{adv.tempC}°C</span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5 truncate">{adv.advisory}</div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${
                        adv.severity === 'warn'
                          ? 'bg-rose-500/20 text-rose-300'
                          : adv.severity === 'opportunity'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {adv.severity === 'warn' ? '특보' : adv.severity === 'opportunity' ? '기회' : '정상'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Recent Sudden Events */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  <span>신규 돌발 이벤트 알림 ({state.randomEvents.recentEvents.length}건)</span>
                </div>
                {state.randomEvents.recentEvents.length === 0 ? (
                  <div className="rounded-xl bg-[#162235] border border-slate-700/60 p-3.5 text-xs text-slate-400">
                    아직 발생한 돌발 이벤트가 없습니다. 야외 제설 작업을 진행하면 다양한 현장 이벤트가 발생합니다.
                  </div>
                ) : (
                  state.randomEvents.recentEvents.slice(0, 6).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-[#162235] border border-slate-700/70 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="font-semibold text-amber-300">
                          {REGION_MAP[ev.regionId]?.name ?? '현장'} · {ev.title}
                        </span>
                        <span className="font-mono-num">{ev.timestamp}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{ev.description}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'news' && (
            <>
              <div className="text-xs text-slate-400">
                현재 세계 상황 및 기상 속보 ({news.length}건)
              </div>
              {news.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl bg-[#162235] border border-slate-700/70 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold text-sky-300">{item.tag}</span>
                    <span>{item.timeLabel}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
                </article>
              ))}
            </>
          )}

          {tab === 'regions' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">지역별 제설 진행 현황 (6개 구역)</span>
                <button
                  type="button"
                  onClick={() => {
                    onTeleportHome();
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-200 font-medium cursor-pointer whitespace-nowrap"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>집으로 귀환</span>
                </button>
              </div>

              {summaries.map((s) => (
                <div
                  key={s.regionId}
                  className={`rounded-xl overflow-hidden border ${
                    s.unlocked
                      ? 'bg-[#162235] border-slate-700/80'
                      : 'bg-[#111927] border-slate-800 opacity-75'
                  }`}
                >
                  {s.imageUrl && s.unlocked && (
                    <div className="relative h-24 w-full bg-slate-900 overflow-hidden">
                      <img
                        src={s.imageUrl}
                        alt={`${s.name} 전경`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(to top, rgba(22, 34, 53, 0.95), rgba(22, 34, 53, 0.2))',
                        }}
                      />
                    </div>
                  )}
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-white">{s.name}</h3>
                          <span className="text-[11px] text-slate-400">
                            {s.completed ? '복구 완료' : s.unlocked ? '개방됨' : '잠김'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{s.subtitle}</p>
                      </div>
                      <span className="font-mono-num text-sm font-bold text-sky-300">
                        {s.recoveryPercent.toFixed(1)}%
                      </span>
                    </div>

                    {/* Featured snow types */}
                    <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-slate-400">주요 눈:</span>
                      {s.featuredSnowTypes.map((st, idx) => (
                        <span key={st} className="inline-flex items-center gap-1">
                          <span
                            className="w-2 h-2 rounded-xs inline-block"
                            style={{ backgroundColor: SNOW_TYPE_MAP[st].badgeColor }}
                            aria-hidden="true"
                          />
                          <span>{SNOW_TYPE_MAP[st].name}</span>
                          {idx < s.featuredSnowTypes.length - 1 && (
                            <span className="text-slate-600 ml-1" aria-hidden="true">·</span>
                          )}
                        </span>
                      ))}
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          s.completed ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.min(100, s.recoveryPercent)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span className="font-mono-num">
                        남은 눈 {s.remainingSnow.toLocaleString()} · 건물 {s.recoveredBuildings}/
                        {s.totalBuildings} · 오브젝트 {s.claimedHiddenObjects}/{s.totalHiddenObjects}
                      </span>
                      {s.unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            onTeleportRegion(s.regionId);
                            onClose();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>빠른 이동</span>
                        </button>
                      ) : (
                        <span className="text-amber-300/90 text-[11px]">해금: {s.unlockHint}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === 'alerts' && (
            <>
              <div className="text-xs text-slate-400">
                진행 알림 및 보상 기록 ({state.notifications.length}건)
              </div>
              {state.notifications.length === 0 ? (
                <div className="rounded-xl bg-[#162235] p-6 text-center text-sm text-slate-400">
                  수신된 알림이 없습니다.
                </div>
              ) : (
                state.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-semibold text-amber-300">
                        {n.category === 'unlock'
                          ? '해금 알림'
                          : n.category === 'region'
                            ? '복구 완료'
                            : n.category === 'reward'
                              ? '보너스 보상'
                              : n.category === 'upgrade'
                                ? '장비 업그레이드'
                                : n.category === 'weather'
                                  ? '기상 특보'
                                  : n.category === 'event'
                                    ? '돌발 이벤트'
                                    : '긴급 알림'}
                      </span>
                      <span>{n.timestamp}</span>
                    </div>
                    <div className="text-sm font-semibold text-white">{n.title}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{n.body}</p>
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'world' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#162235] border border-slate-700/80 p-5 text-center space-y-2">
                <div className="text-xs text-slate-400">전 세계 복구 진행률</div>
                <div className="font-mono-num text-4xl font-extrabold text-amber-300">
                  {worldPercent.toFixed(1)}%
                </div>
                <div className="h-3 rounded-full bg-slate-800 overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${Math.min(100, worldPercent)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-300 pt-1">
                  {state.worldRecovered
                    ? '모든 눈이 제거되어 세상이 따뜻함을 되찾았습니다!'
                    : '모든 지역의 눈을 100% 제거하면 세계 복구가 완료됩니다.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5">
                  <div className="text-[11px] text-slate-400">누적 제설량</div>
                  <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                    {Math.round(state.totalSnowCleared).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5">
                  <div className="text-[11px] text-slate-400">누적 수익</div>
                  <div className="font-mono-num text-lg font-bold text-amber-300 mt-0.5">
                    ₩{Math.round(state.totalMoneyEarned).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5">
                  <div className="text-[11px] text-slate-400">복구된 건물</div>
                  <div className="font-mono-num text-lg font-bold text-sky-300 mt-0.5">
                    {recoveredBuildings} / {totalBuildings}
                  </div>
                </div>
                <div className="rounded-xl bg-[#162235] border border-slate-700/70 p-3.5">
                  <div className="text-[11px] text-slate-400">숨겨진 발견</div>
                  <div className="font-mono-num text-lg font-bold text-emerald-300 mt-0.5">
                    {foundHidden} / {totalHidden}
                  </div>
                </div>
              </div>

              {state.endlessModeUnlocked && (
                <div className="rounded-xl bg-[#152538] border border-sky-600/60 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-sky-200">
                    <Snowflake className="w-4 h-4" />
                    <span>무한 제설 모드 제어</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    장비와 자금을 유지한 채 원하는 지역에 새로운 눈을 내리게 할 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerEndlessSnow();
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    전 지역 신규 폭설 생성
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
