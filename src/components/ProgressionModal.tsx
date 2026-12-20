import React, { useEffect } from 'react';
import {
  TIER_DEFINITIONS,
  computeTierProgress,
  formatBudgetShort,
  getUnlockedItemsForTier,
} from '../engine/progression';
import type { RegionState } from '../types/city';

interface ProgressionModalProps {
  region: RegionState;
  onClose: () => void;
}

export const ProgressionModal: React.FC<ProgressionModalProps> = ({
  region,
  onClose,
}) => {
  const currentTier = region.tier ?? 1;
  const progress = computeTierProgress(
    currentTier,
    region.population,
    region.budget,
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/20 bg-slate-900/95 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-lg px-2.5 py-0.5 text-xs font-extrabold text-slate-950"
                style={{ backgroundColor: progress.currentDef.accentColor }}
              >
                Cấp {currentTier}
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                {progress.currentDef.title} — Tiến trình Đô thị
              </h2>
            </div>
            <p className="mt-1 text-xs text-sky-100/75">
              Cần đạt đủ <strong>điều kiện kép</strong> (Dân số VÀ Ngân sách) để thăng cấp và mở khóa công trình mới.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm font-bold text-white/70 transition hover:bg-white/10 hover:text-white"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        {/* Next Tier Progress Summary */}
        <div className="border-b border-white/10 bg-slate-950/40 px-6 py-4">
          {progress.isMaxTier ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-amber-300">
                  🏆 Đã đạt cấp độ tối đa: Cấp 5 — Thành Phố
                </div>
                <div className="mt-0.5 text-xs text-sky-100/70">
                  Toàn bộ công trình và địa danh Việt Nam đã được mở khóa.
                </div>
              </div>
              <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300">
                100%
              </span>
            </div>
          ) : (
            progress.nextTier && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-sky-100">
                    Mục tiêu tiếp theo:{' '}
                    <span className="font-bold text-amber-300">
                      Cấp {progress.nextTier.tier} — {progress.nextTier.title}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {progress.overallProgress}%
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Population Requirement */}
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-sky-100">
                        {progress.popMet ? '✅' : '👥'} Dân số
                      </span>
                      <span className="font-mono font-bold text-white">
                        {region.population.toLocaleString('vi-VN')} /{' '}
                        {progress.nextTier.minPopulation.toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          progress.popMet ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${progress.popProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Budget Requirement */}
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-sky-100">
                        {progress.budgetMet ? '✅' : '💰'} Ngân sách
                      </span>
                      <span className="font-mono font-bold text-amber-300">
                        {formatBudgetShort(region.budget)} /{' '}
                        {formatBudgetShort(progress.nextTier.minBudget)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          progress.budgetMet ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${progress.budgetProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )
          )}
        </div>

        {/* All 5 Tiers Timeline */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-4">
          {TIER_DEFINITIONS.map((def) => {
            const reached = currentTier >= def.tier;
            const isCurrent = currentTier === def.tier;
            const isNext = currentTier + 1 === def.tier;
            const items = getUnlockedItemsForTier(def.tier);

            return (
              <div
                key={def.tier}
                className={`rounded-2xl border p-3.5 transition ${
                  isCurrent
                    ? 'border-amber-300/70 bg-amber-400/10'
                    : reached
                      ? 'border-emerald-400/35 bg-emerald-500/5'
                      : isNext
                        ? 'border-sky-400/45 bg-sky-500/10'
                        : 'border-white/10 bg-white/5 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold text-slate-950"
                      style={{ backgroundColor: def.accentColor }}
                    >
                      {def.tier}
                    </span>
                    <span className="text-sm font-bold text-white">
                      Cấp {def.tier}: {def.title}
                    </span>
                    {reached && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        {isCurrent ? 'Hiện tại' : 'Đã đạt'}
                      </span>
                    )}
                    {isNext && (
                      <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        Tiếp theo
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] font-semibold text-amber-200">
                    {def.tier === 1
                      ? 'Mở sẵn'
                      : `${def.minPopulation.toLocaleString('vi-VN')} dân + ${formatBudgetShort(def.minBudget)}`}
                  </span>
                </div>

                <p className="mt-1 text-xs text-sky-100/70">{def.description}</p>

                {items.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {items.map((item) => (
                      <span
                        key={`${item.kind}-${item.id}`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                          reached
                            ? 'border-white/15 bg-white/10 text-white'
                            : 'border-white/10 bg-slate-950/50 text-white/60'
                        }`}
                        title={item.description}
                      >
                        <span>{reached ? '✓' : '🔒'}</span>
                        <span>{item.name}</span>
                        {item.sizeLabel && (
                          <span className="text-[10px] text-sky-200/70">
                            {item.sizeLabel}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-white/10 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
