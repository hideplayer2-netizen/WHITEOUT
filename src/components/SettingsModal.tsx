import React, { useState } from 'react';
import { X, Save, RotateCcw, Home, LogOut, Play, BookOpen } from 'lucide-react';
import { GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  worldRecovery: number;
  money: number;
  onUpdateSettings: (next: GameSettings) => void;
  onManualSave: () => void;
  onTeleportHome: () => void;
  onReplayTutorial: () => void;
  onResetSave: () => void;
  onReturnTitle: () => void;
  onResume: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  worldRecovery,
  money,
  onUpdateSettings,
  onManualSave,
  onTeleportHome,
  onReplayTutorial,
  onResetSave,
  onReturnTitle,
  onResume,
}) => {
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 15, 28, 0.78)' }}
      onClick={onResume}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="설정 및 일시정지 메뉴"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#0e1726] border border-slate-600/80 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#162235] border-b border-slate-700/80">
          <h2 className="text-base font-bold text-white">일시정지 및 설정</h2>
          <button
            type="button"
            aria-label="계속하기"
            onClick={onResume}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Quick Run Summary */}
          <div className="grid grid-cols-2 gap-3 font-mono-num">
            <div className="rounded-xl bg-[#141f32] border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400">세계 복구율</div>
              <div className="text-lg font-bold text-sky-300">{worldRecovery.toFixed(1)}%</div>
            </div>
            <div className="rounded-xl bg-[#141f32] border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400">보유 자금</div>
              <div className="text-lg font-bold text-amber-300">₩{money.toLocaleString()}</div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span>마우스 시점 감도</span>
                <span className="font-mono-num text-sky-300">
                  {settings.mouseSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={settings.mouseSensitivity}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    mouseSensitivity: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span>효과음 볼륨</span>
                <span className="font-mono-num text-sky-300">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    masterVolume: parseFloat(e.target.value),
                    muted: false,
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>게임 계속하기</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onManualSave();
                  setSavedFeedback(true);
                  window.setTimeout(() => setSavedFeedback(false), 1800);
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-sky-300" />
                <span>{savedFeedback ? '저장 완료!' : '진행 상황 저장'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTeleportHome();
                  onResume();
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-amber-300" />
                <span>집 안으로 이동</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="btn-replay-tutorial"
              onClick={onReplayTutorial}
              className="w-full py-2.5 px-3 rounded-xl bg-[#162740] hover:bg-[#1e3454] border border-sky-500/40 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-300" />
              <span>조작 튜토리얼 다시 보기</span>
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onReturnTitle}
                className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>시작 화면으로</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-rose-950/70 border border-rose-800/60 text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>저장 초기화</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetSave();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  정말 초기화할까요?
                </button>
              )}
            </div>
          </div>

          {/* Controls Quick Reference */}
          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            WASD 이동 · 마우스 시점 (우클릭 드래그 / 방향키 회전 지원) · 좌클릭/Space 제설 · E 상호작용 · F 휴대폰 · Tab 장비 · Esc 설정
          </div>
        </div>
      </div>
    </div>
  );
};
