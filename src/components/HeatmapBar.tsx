import React from 'react';
import type { HeatmapMode } from '../types/city';

type ActiveHeatmap = Exclude<HeatmapMode, 'none'>;

interface HeatmapBarProps {
  activeHeatmap: HeatmapMode;
  onToggleHeatmap: (mode: ActiveHeatmap) => void;
}

const HEATMAP_ITEMS: Array<{
  mode: ActiveHeatmap;
  icon: string;
  label: string;
  activeClass: string;
  legend: string;
}> = [
  {
    mode: 'power',
    icon: '⚡',
    label: 'Điện',
    activeClass: 'bg-amber-400 text-slate-950 border-amber-200',
    legend: 'Vàng: có điện · Đỏ: thiếu điện',
  },
  {
    mode: 'water',
    icon: '💧',
    label: 'Nước',
    activeClass: 'bg-sky-400 text-slate-950 border-sky-200',
    legend: 'Xanh: có nước · Đỏ: thiếu nước',
  },
  {
    mode: 'drainage',
    icon: '🌊',
    label: 'Thoát nước',
    activeClass: 'bg-cyan-400 text-slate-950 border-cyan-200',
    legend: 'Xanh: an toàn · Vàng/Cam/Đỏ: nguy cơ ngập',
  },
  {
    mode: 'traffic',
    icon: '🚗',
    label: 'Giao thông',
    activeClass: 'bg-rose-400 text-slate-950 border-rose-200',
    legend: 'Xanh: thông thoáng · Vàng: đông · Đỏ: kẹt xe',
  },
  {
    mode: 'pollution',
    icon: '🏭',
    label: 'Ô nhiễm',
    activeClass: 'bg-purple-400 text-slate-950 border-purple-200',
    legend: 'Xanh: sạch · Cam/Tím: ô nhiễm',
  },
  {
    mode: 'happiness',
    icon: '😊',
    label: 'Hạnh phúc',
    activeClass: 'bg-emerald-400 text-slate-950 border-emerald-200',
    legend: 'Xanh: cao · Vàng: trung bình · Đỏ: thấp',
  },
];

export const HeatmapBar: React.FC<HeatmapBarProps> = ({
  activeHeatmap,
  onToggleHeatmap,
}) => {
  const activeItem = HEATMAP_ITEMS.find((item) => item.mode === activeHeatmap);

  return (
    <div className="pointer-events-auto fixed left-4 top-1/2 z-20 flex -translate-y-1/2 items-start gap-2">
      <div className="flex flex-col gap-1 rounded-2xl border border-white/20 bg-slate-900/80 p-1.5 text-white shadow-xl backdrop-blur-md">
        <span className="px-1.5 pt-0.5 text-center text-[9px] font-bold uppercase tracking-wider text-sky-200/70">
          Lớp phủ
        </span>
        {HEATMAP_ITEMS.map((item) => {
          const isActive = activeHeatmap === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => onToggleHeatmap(item.mode)}
              title={`${item.label} — ${item.legend}`}
              className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                isActive
                  ? `${item.activeClass} shadow-md`
                  : 'border-transparent text-sky-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="text-sm leading-none">{item.icon}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div className="rounded-xl border border-white/20 bg-slate-900/85 px-3 py-1.5 text-[11px] text-white shadow-lg backdrop-blur-md">
          <div className="font-bold text-amber-300">
            {activeItem.icon} Heatmap {activeItem.label}
          </div>
          <div className="mt-0.5 text-[10px] text-sky-100/85">{activeItem.legend}</div>
        </div>
      )}
    </div>
  );
};
