import React, { useMemo, useState } from 'react';
import { generateAdvisorAlerts } from '../engine/advisor';
import { getTotalRepairCost } from '../engine/weather';
import type { AdvisorAlert, RegionState } from '../types/city';

interface AdvisorBarProps {
  region: RegionState;
  onFocusTile: (x: number, y: number, category?: AdvisorAlert['category']) => void;
  onRepairAll: () => void;
}

export const AdvisorBar: React.FC<AdvisorBarProps> = ({
  region,
  onFocusTile,
  onRepairAll,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const alerts = useMemo(() => generateAdvisorAlerts(region), [region]);
  const repairSummary = useMemo(() => getTotalRepairCost(region), [region]);

  if (alerts.length === 0) {
    return null;
  }

  const safeIndex = Math.min(selectedIndex, alerts.length - 1);
  const current = alerts[safeIndex];

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => setDismissed(false)}
        className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-amber-300/60 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-amber-300 shadow-xl backdrop-blur-md transition hover:bg-slate-800"
        title="Mở Thanh Cố vấn Tiếng Việt"
      >
        <span>!</span>
        <span>Cố vấn ({alerts.length})</span>
      </button>
    );
  }

  const toneClass =
    current.severity === 'critical'
      ? 'border-red-400/70 bg-red-950/88 text-red-50'
      : current.severity === 'warning'
        ? 'border-amber-300/70 bg-slate-900/88 text-amber-50'
        : 'border-sky-300/60 bg-slate-900/88 text-sky-50';

  const badgeClass =
    current.severity === 'critical'
      ? 'bg-red-500 text-white'
      : 'bg-amber-400 text-slate-950';

  return (
    <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 w-[min(92vw,540px)] -translate-x-1/2">
      <div
        className={`flex flex-col gap-2 rounded-2xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-md ${toneClass}`}
      >
        <div className="flex items-start gap-2.5">
          <div
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${badgeClass}`}
          >
            !
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-extrabold">{current.title}</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white/90">
                Cố vấn {safeIndex + 1}/{alerts.length}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-white/85">
              {current.message}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm font-bold text-white/70 transition hover:bg-white/15 hover:text-white"
            title="Đóng Thanh Cố vấn"
          >
            ×
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
          <div className="flex flex-wrap items-center gap-1.5">
            {current.targetCoord && (
              <button
                type="button"
                onClick={() =>
                  onFocusTile(
                    current.targetCoord!.x,
                    current.targetCoord!.y,
                    current.category,
                  )
                }
                className="cursor-pointer rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/25"
              >
                📍 Đi tới vị trí
              </button>
            )}

            {repairSummary.count > 0 && (
              <button
                type="button"
                onClick={onRepairAll}
                className="cursor-pointer rounded-lg border border-amber-200/70 bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300"
              >
                🔧 Sửa tất cả ({repairSummary.count})
              </button>
            )}
          </div>

          {alerts.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setSelectedIndex((safeIndex - 1 + alerts.length) % alerts.length)
                }
                className="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-bold text-white/80 transition hover:bg-white/15 hover:text-white"
                title="Cảnh báo trước"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => setSelectedIndex((safeIndex + 1) % alerts.length)}
                className="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-bold text-white/80 transition hover:bg-white/15 hover:text-white"
                title="Cảnh báo tiếp"
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
