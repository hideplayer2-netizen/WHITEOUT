import React, { useState } from 'react';
import { X, ShoppingBag, ArrowUpCircle, Package, Check, Lock } from 'lucide-react';
import {
  EQUIPMENT_LIST,
  EQUIPMENT_MAP,
  EQUIPMENT_SNOW_EFFICIENCY,
  SNOW_TYPE_LIST,
  UPGRADE_LIST,
} from '../game/catalog';
import {
  getEffectiveEquipmentStats,
  getUpgradeCost,
  isEquipmentUnlocked,
  isUpgradeUnlocked,
} from '../game/simulation';
import { EquipmentId, SaveState, UpgradeId } from '../game/types';

export type ComputerTab = 'shop' | 'upgrades' | 'locker';

interface ComputerModalProps {
  state: SaveState;
  initialTab?: ComputerTab;
  onClose: () => void;
  onBuyEquipment: (id: EquipmentId) => void;
  onEquipEquipment: (id: EquipmentId) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
}

export const ComputerModal: React.FC<ComputerModalProps> = ({
  state,
  initialTab = 'shop',
  onClose,
  onBuyEquipment,
  onEquipEquipment,
  onBuyUpgrade,
}) => {
  const [tab, setTab] = useState<ComputerTab>(initialTab);
  const currentSpec = EQUIPMENT_MAP[state.equippedEquipment];
  const effectiveStats = getEffectiveEquipmentStats(state);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 15, 28, 0.78)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="제설 장비 컴퓨터 상점"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[min(680px,88vh)] rounded-2xl bg-[#0e1726] border border-slate-600/80 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Desktop Workstation Title Bar */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[#162235] border-b border-slate-700/80">
          <div className="flex items-center gap-4 min-w-0">
            <h2 className="text-base md:text-lg font-bold text-white whitespace-nowrap">
              THERMAL-NET 장비 관리 터미널
            </h2>
            <span className="hidden sm:inline text-xs text-slate-400">
              장착 중: <strong className="text-sky-300">{currentSpec.name}</strong>
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">보유 자금</div>
              <div className="font-mono-num text-base font-bold text-amber-300">
                ₩{Math.round(state.money).toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              aria-label="컴퓨터 닫기"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 px-6 py-3 bg-[#111c2e] border-b border-slate-800">
          {(
            [
              { id: 'shop', label: '장비 구매', icon: ShoppingBag },
              { id: 'upgrades', label: '장비 업그레이드', icon: ArrowUpCircle },
              { id: 'locker', label: `장비 보관함 (${state.ownedEquipment.length}/5)`, icon: Package },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto ui-scroll p-6">
          {tab === 'shop' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {EQUIPMENT_LIST.map((item) => {
                const owned = state.ownedEquipment.includes(item.id);
                const equipped = state.equippedEquipment === item.id;
                const unlocked = isEquipmentUnlocked(state, item.id);
                const canAfford = state.money >= item.price;

                const powerDelta = item.basePower - currentSpec.basePower;
                const rangeDelta = Math.round((item.baseRange - currentSpec.baseRange) * 10) / 10;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl p-5 border flex flex-col justify-between gap-4 ${
                      equipped
                        ? 'bg-[#19283e] border-amber-400/80'
                        : 'bg-[#141f32] border-slate-700/80'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: item.accentColor }}
                              aria-hidden="true"
                            />
                            <h3 className="text-base font-bold text-white">{item.name}</h3>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">{item.role}</div>
                        </div>
                        <div className="font-mono-num text-sm font-bold text-amber-300 shrink-0">
                          {item.price === 0 ? '기본 지급' : `₩${item.price.toLocaleString()}`}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>

                      {/* Spec Comparison Grid */}
                      <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono-num">
                        <div className="rounded-lg bg-[#0d1626] px-2.5 py-2">
                          <div className="text-[10px] text-slate-400">기본 출력</div>
                          <div className="text-white font-bold mt-0.5">
                            {item.basePower}
                            {!equipped && powerDelta !== 0 && (
                              <span
                                className={
                                  powerDelta > 0 ? 'text-emerald-400 ml-1' : 'text-rose-400 ml-1'
                                }
                              >
                                ({powerDelta > 0 ? `+${powerDelta}` : powerDelta})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#0d1626] px-2.5 py-2">
                          <div className="text-[10px] text-slate-400">사거리</div>
                          <div className="text-white font-bold mt-0.5">
                            {item.baseRange}m
                            {!equipped && rangeDelta !== 0 && (
                              <span
                                className={
                                  rangeDelta > 0 ? 'text-emerald-400 ml-1' : 'text-rose-400 ml-1'
                                }
                              >
                                ({rangeDelta > 0 ? `+${rangeDelta}` : rangeDelta})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#0d1626] px-2.5 py-2">
                          <div className="text-[10px] text-slate-400">제설 폭</div>
                          <div className="text-white font-bold mt-0.5">{item.baseRadius}m</div>
                        </div>
                      </div>

                      {/* Snow-Type Efficiency Table */}
                      <div className="rounded-lg bg-[#0d1626] p-2.5 space-y-1.5">
                        <div className="text-[10px] text-slate-400">눈 종류별 제설 효율</div>
                        <div className="grid grid-cols-6 gap-1 text-center font-mono-num">
                          {SNOW_TYPE_LIST.map((st) => {
                            const eff = Math.round(
                              EQUIPMENT_SNOW_EFFICIENCY[item.id][st.id] * 100,
                            );
                            return (
                              <div key={st.id} className="space-y-0.5">
                                <div className="text-[10px] text-slate-400 truncate">
                                  {st.shortName}
                                </div>
                                <div
                                  className={`text-[11px] font-bold ${
                                    eff >= 75
                                      ? 'text-emerald-300'
                                      : eff >= 20
                                        ? 'text-amber-300'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {eff}%
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700/60">
                      <span className="text-[11px] text-slate-400">
                        조건: {item.unlockRequirementText}
                      </span>
                      {equipped ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                          <Check className="w-4 h-4" /> 장착 중
                        </span>
                      ) : owned ? (
                        <button
                          type="button"
                          onClick={() => onEquipEquipment(item.id)}
                          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                        >
                          장착하기
                        </button>
                      ) : !unlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="w-3.5 h-3.5" /> 잠김
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyEquipment(item.id)}
                          className={`px-4 py-2 rounded-lg font-bold text-xs whitespace-nowrap transition-colors ${
                            canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {canAfford ? '구매 및 장착' : '자금 부족'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UPGRADE_LIST.map((u) => {
                const level = state.upgrades[u.id] ?? 0;
                const isMax = level >= u.maxLevel;
                const unlocked = isUpgradeUnlocked(state, u.id);
                const cost = isMax ? 0 : getUpgradeCost(u.id, level);
                const canAfford = unlocked && !isMax && state.money >= cost;

                return (
                  <div
                    key={u.id}
                    className={`rounded-xl bg-[#141f32] border border-slate-700/80 p-5 flex flex-col justify-between gap-4 ${
                      !unlocked ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-white">{u.name}</h3>
                        <span className="font-mono-num text-xs font-bold text-sky-300">
                          Lv.{level} / {u.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{u.description}</p>

                      {/* Level Pips */}
                      <div className="flex items-center gap-1.5 pt-1">
                        {Array.from({ length: u.maxLevel }).map((_, idx) => (
                          <div
                            key={idx}
                            className={`h-2 flex-1 rounded-sm ${
                              idx < level ? 'bg-amber-400' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-xs text-emerald-300/90 font-medium">
                        강화 효과: 레벨당 {u.unitLabel}
                      </div>
                      {!unlocked && u.unlockRequirementText && (
                        <div className="text-[11px] text-amber-300">
                          해금 조건: {u.unlockRequirementText}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-700/60">
                      <span className="font-mono-num text-sm font-bold text-amber-300">
                        {!unlocked
                          ? '잠김'
                          : isMax
                            ? '최대 강화 완료'
                            : `₩${cost.toLocaleString()}`}
                      </span>
                      {!unlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="w-3.5 h-3.5" /> 해금 필요
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isMax || !canAfford}
                          onClick={() => onBuyUpgrade(u.id)}
                          className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                            isMax
                              ? 'bg-emerald-900/50 text-emerald-300 cursor-default'
                              : canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isMax ? 'MAX' : canAfford ? '업그레이드' : '자금 부족'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'locker' && (
            <div className="space-y-5">
              {/* Current Effective Performance Banner */}
              <div className="rounded-xl bg-[#162235] border border-slate-700/80 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                <div>
                  <div className="text-[11px] text-slate-400">실효 제설 출력</div>
                  <div className="text-lg font-bold text-amber-300">
                    {Math.round(effectiveStats.power)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">유효 사거리 / 폭</div>
                  <div className="text-lg font-bold text-sky-300">
                    {effectiveStats.range.toFixed(1)}m / {effectiveStats.radius.toFixed(1)}m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">보상 효율 배율</div>
                  <div className="text-lg font-bold text-emerald-300">
                    x{effectiveStats.efficiencyMultiplier.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">이동 속도 / 드론</div>
                  <div className="text-lg font-bold text-white">
                    {effectiveStats.moveSpeed.toFixed(1)} / {effectiveStats.autoDroneCount}대
                  </div>
                </div>
              </div>

              {/* Owned Equipment Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {state.ownedEquipment.map((eqId) => {
                  const spec = EQUIPMENT_MAP[eqId];
                  const active = state.equippedEquipment === eqId;
                  return (
                    <div
                      key={eqId}
                      className={`rounded-xl p-4 border flex items-center justify-between gap-4 ${
                        active
                          ? 'bg-[#1a2b44] border-amber-400'
                          : 'bg-[#141f32] border-slate-700/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: spec.accentColor }}
                            aria-hidden="true"
                          />
                          <h3 className="text-sm font-bold text-white">{spec.name}</h3>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{spec.role}</p>
                        <div className="text-xs font-mono-num text-slate-300 mt-1.5">
                          출력 {spec.basePower} · 사거리 {spec.baseRange}m · 폭 {spec.baseRadius}m
                        </div>
                      </div>
                      {active ? (
                        <span className="text-xs font-bold text-amber-300 whitespace-nowrap">
                          사용 중
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onEquipEquipment(eqId)}
                          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                        >
                          교체 장착
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
