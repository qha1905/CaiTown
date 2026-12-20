import React from 'react';
import type { QuickEditTarget } from '../engine/cityActions';

export interface QuickEditMenuState {
  target: QuickEditTarget;
  screenX: number;
  screenY: number;
}

interface QuickEditMenuProps {
  menu: QuickEditMenuState;
  budget: number;
  onStartMove: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const QuickEditMenu: React.FC<QuickEditMenuProps> = ({
  menu,
  budget,
  onStartMove,
  onDelete,
  onClose,
}) => {
  const { target, screenX, screenY } = menu;
  const menuW = 228;
  const menuH = target.canMove ? 176 : 128;
  const margin = 12;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  const left = Math.min(Math.max(margin, screenX - menuW / 2), vw - menuW - margin);
  const top = Math.min(Math.max(margin, screenY - menuH - 18), vh - menuH - margin);
  const canAffordMove = budget >= target.moveCost;

  return (
    <div
      className="fixed inset-0 z-40"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="menu"
        aria-label={`Chỉnh sửa nhanh ${target.label}`}
        style={{ left, top, width: menuW }}
        className="absolute rounded-2xl border border-amber-300/40 bg-slate-900/95 p-3 text-slate-100 shadow-2xl backdrop-blur-md"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="mb-2.5 flex items-start justify-between gap-2 border-b border-slate-700/70 pb-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-amber-200">{target.label}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              {target.canMove
                ? `Công trình đặt tay · ${target.width}×${target.height}`
                : target.kind === 'zone_building'
                  ? 'Nhà khu quy hoạch (chỉ phá dỡ)'
                  : target.kind === 'road'
                    ? 'Hạ tầng giao thông (chỉ xóa)'
                    : target.kind === 'embankment'
                      ? 'Đê bao ven nước (chỉ xóa)'
                      : 'Khu quy hoạch (chỉ phá dỡ)'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-md px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          {target.canMove && (
            <button
              type="button"
              onClick={onStartMove}
              disabled={!canAffordMove}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                canAffordMove
                  ? 'bg-emerald-600/90 text-white hover:bg-emerald-500'
                  : 'cursor-not-allowed bg-slate-800 text-slate-500'
              }`}
            >
              <span>Di chuyển</span>
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                -{target.moveCost.toLocaleString('vi-VN')} (10%)
              </span>
            </button>
          )}

          {target.canDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="flex w-full items-center justify-between rounded-xl bg-red-600/90 px-3 py-2 text-left text-xs font-semibold text-white transition hover:bg-red-500"
            >
              <span>{target.deleteLabel}</span>
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                +{target.deleteRefund.toLocaleString('vi-VN')} (50%)
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-0.5 w-full rounded-xl bg-slate-800 px-3 py-1.5 text-center text-[11px] font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            Hủy (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
