import React from 'react';
import { getBiomeDefinition } from '../engine/biomes';
import { getDayNightModeIcon, getDayNightModeLabel } from '../engine/dayNight';
import { computeTierProgress } from '../engine/progression';
import {
  getSeasonalProfile,
  getTotalRepairCost,
  getWeatherIcon,
  getWeatherLabel,
} from '../engine/weather';
import { Minimap, type CameraViewportSnapshot } from './Minimap';
import type { OverviewTabId } from './CityOverviewModal';
import type {
  DayNightMode,
  Elevation,
  RegionState,
  SimulationSpeed,
  Tile,
} from '../types/city';

interface GameHudProps {
  region: RegionState;
  zoom: number;
  simulationSpeed: SimulationSpeed;
  dayNightMode: DayNightMode;
  viewportRef: React.RefObject<CameraViewportSnapshot>;
  hoveredTile: Tile | null;
  stormDamageEnabled: boolean;
  onChangeSpeed: (speed: SimulationSpeed) => void;
  onCycleDayNight: () => void;
  onNavigateMinimap: (gx: number, gy: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onBackToSelector: () => void;
  onOpenProgression: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onOpenOverview: (tab: OverviewTabId) => void;
  onRepairAll: () => void;
}

const ELEVATION_LABELS: Record<Elevation, string> = {
  0: 'Nước sâu',
  1: 'Đất thấp',
  2: 'Đồng bằng',
  3: 'Đồi cao',
};

const RciBar: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => {
  const normalized = Math.max(0, Math.min(100, (value + 100) / 2));
  return (
    <div className="flex flex-col items-center gap-0.5" title={`${label}: ${value}`}>
      <div className="relative h-7 w-2.5 overflow-hidden rounded-sm bg-white/10">
        <div
          className="absolute inset-x-0 bottom-0 rounded-sm transition-all duration-300"
          style={{ height: `${normalized}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[9px] font-bold text-white/80">{label}</span>
    </div>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  region,
  zoom,
  simulationSpeed,
  dayNightMode,
  viewportRef,
  hoveredTile,
  stormDamageEnabled,
  onChangeSpeed,
  onCycleDayNight,
  onNavigateMinimap,
  onZoomIn,
  onZoomOut,
  onResetView,
  onBackToSelector,
  onOpenProgression,
  onOpenSettings,
  onOpenGuide,
  onOpenOverview,
  onRepairAll,
}) => {
  const biome = getBiomeDefinition(region.biome);
  const netIncome = region.lastNetIncome ?? 0;
  const repairSummary = getTotalRepairCost(region);
  const weather = region.weather;
  const tierProgress = computeTierProgress(
    region.tier ?? 1,
    region.population,
    region.budget,
  );
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - tierProgress.overallProgress / 100);
  const happyColor =
    region.happiness >= 70
      ? 'text-emerald-300'
      : region.happiness >= 45
        ? 'text-amber-300'
        : 'text-rose-400';

  const dateText = `${String(region.day ?? 1).padStart(2, '0')}/${String(
    region.month ?? 1,
  ).padStart(2, '0')}/${region.year ?? 2026}`;

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: City Name, Population, Happiness & RCI Bars (clickable to open Overview / Demand) */}
        <div className="pointer-events-auto flex items-center gap-3.5 rounded-2xl border border-white/20 bg-slate-900/80 px-3 py-2 text-white shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => onOpenOverview('overview')}
            className="flex cursor-pointer flex-col rounded-xl px-1.5 py-0.5 text-left transition hover:bg-white/10"
            title="Bấm để xem Tổng quan thành phố"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight">{region.name}</span>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                {biome.name}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs">
              <span className="font-semibold text-sky-100">
                👥 {region.population.toLocaleString('vi-VN')}
              </span>
              <span className="text-white/30">|</span>
              <span className={`font-semibold ${happyColor}`}>
                😊 {region.happiness}%
              </span>
            </div>
          </button>

          <div className="h-9 w-px bg-white/15" />

          {/* RCI Demand Bars */}
          <button
            type="button"
            onClick={() => onOpenOverview('demand')}
            className="flex cursor-pointer items-end gap-1.5 rounded-xl px-1.5 py-1 transition hover:bg-white/10"
            title="Bấm để xem biểu đồ Nhu cầu RCI (Dân cư · Thương mại · Sản xuất)"
          >
            <RciBar label="R" value={region.rci?.residential ?? 0} color="#4ade80" />
            <RciBar label="C" value={region.rci?.commercial ?? 0} color="#60a5fa" />
            <RciBar label="I" value={region.rci?.industrial ?? 0} color="#fbbf24" />
          </button>
        </div>

        {/* Top-Right: Weather & Forecast Widget, Tier Ring, Zoom & Settings */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {/* Weather & Short-term Forecast Widget */}
            {weather && (() => {
              const season = getSeasonalProfile(region.biome, region.month);
              return (
                <div
                  className="flex items-center gap-2.5 rounded-2xl border border-white/20 bg-slate-900/80 px-3 py-1.5 text-white shadow-xl backdrop-blur-md"
                  title={`${season.seasonLabel} (Tháng ${region.month}) · Hiện tại: ${getWeatherLabel(weather.current)} (còn ~${weather.daysRemaining} ngày)${weather.highTide ? ' · Triều cường' : ''} · Hư hại bão: ${stormDamageEnabled ? 'Bật' : 'Tắt'}`}
                >
                  <span className="text-lg leading-none">{getWeatherIcon(weather.current)}</span>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold leading-tight text-white">
                        {getWeatherLabel(weather.current)}
                      </span>
                      <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] font-semibold text-amber-200">
                        {season.seasonLabel}
                      </span>
                      {weather.highTide && (
                        <span className="rounded bg-cyan-500/30 px-1 py-0.5 text-[9px] font-bold text-cyan-200">
                          Triều cường
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-sky-200/80">
                      <span>Dự báo:</span>
                      {weather.forecast.slice(0, 3).map((w, idx) => (
                        <span key={idx} title={getWeatherLabel(w)}>
                          {getWeatherIcon(w)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              onClick={onOpenProgression}
              className="group flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/20 bg-slate-900/80 px-3 py-1.5 text-left text-white shadow-xl backdrop-blur-md transition hover:border-amber-300/70 hover:bg-slate-800/90"
              title={
                tierProgress.nextTier
                  ? `Tiến trình lên Cấp ${tierProgress.nextTier.tier} (${tierProgress.nextTier.title}): ${tierProgress.overallProgress}% — Bấm để xem chi tiết`
                  : 'Đã đạt cấp tối đa: Thành Phố — Bấm để xem chi tiết'
              }
            >
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke={tierProgress.currentDef.accentColor}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <span className="absolute text-[10px] font-extrabold text-white">
                  C{tierProgress.currentTier}
                </span>
              </div>
              <div className="hidden flex-col sm:flex">
                <span className="text-xs font-bold leading-tight text-white group-hover:text-amber-300">
                  {tierProgress.currentDef.title}
                </span>
                <span className="mt-0.5 text-[10px] font-semibold tabular-nums text-sky-200/80">
                  {tierProgress.isMaxTier
                    ? 'Tối đa · 100%'
                    : `Tiến trình ${tierProgress.overallProgress}%`}
                </span>
              </div>
            </button>

            <div className="flex items-center gap-1 rounded-2xl border border-white/20 bg-slate-900/75 p-1.5 text-white shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={onZoomOut}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-base font-bold transition hover:bg-white/15"
                title="Thu nhỏ"
              >
                −
              </button>
              <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-sky-100">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={onZoomIn}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-base font-bold transition hover:bg-white/15"
                title="Phóng to"
              >
                +
              </button>
              <div className="mx-0.5 h-5 w-px bg-white/15" />
              <button
                type="button"
                onClick={onResetView}
                className="cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-white/15"
                title="Căn giữa bản đồ"
              >
                Căn giữa
              </button>
              <div className="mx-0.5 h-5 w-px bg-white/15" />
              <button
                type="button"
                onClick={onCycleDayNight}
                className="flex h-8 cursor-pointer items-center gap-1 rounded-xl px-2 text-xs font-semibold text-sky-100 transition hover:bg-white/15"
                title={`Ánh sáng Ngày/Đêm: ${getDayNightModeLabel(dayNightMode)} (bấm để chuyển: Tự động → Luôn ngày → Luôn đêm)`}
              >
                <span className="text-sm leading-none">{getDayNightModeIcon(dayNightMode)}</span>
                <span className="hidden xl:inline">{getDayNightModeLabel(dayNightMode)}</span>
              </button>
              <div className="mx-0.5 h-5 w-px bg-white/15" />
              <button
                type="button"
                onClick={onOpenGuide}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm font-bold text-amber-200 transition hover:bg-white/15 hover:text-amber-100"
                title="Hướng dẫn người chơi mới"
              >
                ?
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm transition hover:bg-white/15"
                title="Cài đặt thời tiết, bão lớn & âm thanh"
              >
                ⚙️
              </button>
            </div>
          </div>

          {/* Floating Repair All Action when storm damage exists */}
          {repairSummary.count > 0 && (
            <button
              type="button"
              onClick={onRepairAll}
              className="flex cursor-pointer items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-500/90 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xl backdrop-blur-md transition hover:bg-amber-400"
              title="Sửa chữa toàn bộ công trình hư hại nhẹ"
            >
              <span>🔧 Sửa tất cả ({repairSummary.count})</span>
              <span className="rounded-lg bg-slate-950/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                -{repairSummary.totalCost.toLocaleString('vi-VN')} VNĐ
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Back + Date & Speed Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToSelector}
            className="cursor-pointer rounded-2xl border border-white/20 bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-white shadow-xl backdrop-blur-md transition hover:border-amber-300/60 hover:bg-slate-800/90"
          >
            ← Bản đồ
          </button>

          <div className="flex items-center gap-2 rounded-2xl border border-white/20 bg-slate-900/80 px-3 py-1.5 text-white shadow-xl backdrop-blur-md">
            <span className="min-w-[82px] font-mono text-xs font-bold tabular-nums text-sky-100">
              {dateText}
            </span>
            <div className="h-4 w-px bg-white/15" />
            <div className="flex items-center gap-1" title="Phím Space để Tạm dừng / Tiếp tục">
              {(
                [
                  { speed: 0 as SimulationSpeed, label: '⏸' },
                  { speed: 1 as SimulationSpeed, label: '1x' },
                  { speed: 2 as SimulationSpeed, label: '2x' },
                  { speed: 3 as SimulationSpeed, label: '3x' },
                ]
              ).map(({ speed, label }) => {
                const active = simulationSpeed === speed;
                return (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => onChangeSpeed(speed)}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                      active
                        ? speed === 0
                          ? 'bg-rose-500/90 text-white'
                          : 'bg-amber-400 text-slate-950'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <span className="hidden text-[10px] text-white/45 lg:inline">Space</span>
          </div>
        </div>

        {/* Bottom-Right: Interactive Minimap, Hover Tile Chip & Budget */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <Minimap
            region={region}
            viewportRef={viewportRef}
            onNavigate={onNavigateMinimap}
          />

          {hoveredTile && (
            <div className="rounded-xl border border-amber-300/30 bg-slate-900/80 px-3 py-1 text-[11px] text-white shadow-lg backdrop-blur-md">
              <span className="font-mono text-sky-200">
                Ô ({hoveredTile.x}, {hoveredTile.y})
              </span>
              <span className="mx-1.5 text-white/30">·</span>
              <span className="font-semibold text-amber-300">
                Độ cao {hoveredTile.elevation}: {ELEVATION_LABELS[hoveredTile.elevation]}
              </span>
              {hoveredTile.hasPower && (
                <span className="ml-2 text-amber-300" title="Có điện">
                  ⚡
                </span>
              )}
              {hoveredTile.hasWater && (
                <span className="ml-1 text-sky-300" title="Có nước">
                  💧
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-900/85 px-4 py-2 text-white shadow-xl backdrop-blur-md">
            <div className="text-right">
              <div className="text-sm font-bold tabular-nums text-amber-300">
                {region.budget.toLocaleString('vi-VN')} VNĐ
              </div>
              <div
                className={`text-[11px] font-semibold tabular-nums ${
                  netIncome >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
                title={`Thuế: +${(region.lastTaxIncome ?? 0).toLocaleString('vi-VN')} | Bảo trì: -${(region.lastUpkeepCost ?? 0).toLocaleString('vi-VN')}`}
              >
                {netIncome >= 0 ? '+' : ''}
                {netIncome.toLocaleString('vi-VN')} VNĐ/tháng
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
