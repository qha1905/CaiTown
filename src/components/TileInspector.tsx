import React, { useEffect } from 'react';
import {
  getRoadDefinition,
  getStructureDefinition,
  getZoneDefinition,
} from '../data/catalog';
import { anchorKey } from '../engine/cityActions';
import { computeTileEconomics } from '../engine/simulation';
import {
  FLOOD_THRESHOLD,
  getStructureRepairCost,
  SEVERE_FLOOD_THRESHOLD,
} from '../engine/weather';
import type {
  Elevation,
  RegionState,
  ServiceCoverageType,
  TerrainSurface,
  Tile,
} from '../types/city';

interface TileInspectorProps {
  region: RegionState;
  tile: Tile;
  onClose: () => void;
  onRepair?: (x: number, y: number) => void;
}

const ELEVATION_LABELS: Record<Elevation, string> = {
  0: 'Nước sâu',
  1: 'Đất thấp',
  2: 'Đồng bằng',
  3: 'Đồi cao',
};

const SURFACE_LABELS: Record<TerrainSurface, string> = {
  deep_water: 'Biển sâu',
  river: 'Sông / Kênh',
  sand: 'Bãi cát',
  alluvial: 'Đất phù sa',
  grass: 'Cỏ xanh',
  meadow: 'Đồng cỏ',
  highland: 'Đồi cao',
};

const SERVICE_LABELS: Record<ServiceCoverageType, { label: string; color: string }> = {
  power: { label: 'Điện', color: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  water: { label: 'Nước', color: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  police: { label: 'Công an', color: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40' },
  fire: { label: 'PCCC', color: 'bg-red-500/20 text-red-200 border-red-400/40' },
  health: { label: 'Y tế', color: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' },
  education: { label: 'Trường học', color: 'bg-violet-500/20 text-violet-200 border-violet-400/40' },
  park: { label: 'Công viên', color: 'bg-green-500/20 text-green-200 border-green-400/40' },
  landmark: { label: 'Địa danh', color: 'bg-yellow-500/25 text-yellow-200 border-yellow-400/50' },
  market: { label: 'Chợ', color: 'bg-orange-500/20 text-orange-200 border-orange-400/40' },
  waste: { label: 'Xử lý rác', color: 'bg-lime-500/20 text-lime-200 border-lime-400/40' },
  flood: { label: 'Chống ngập', color: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' },
};

export const TileInspector: React.FC<TileInspectorProps> = ({
  region,
  tile,
  onClose,
  onRepair,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const econ = computeTileEconomics(region, tile);
  const structure = tile.structureAnchor
    ? region.structures[anchorKey(tile.structureAnchor.x, tile.structureAnchor.y)]
    : undefined;
  const structureDef = structure ? getStructureDefinition(structure.defId) : undefined;
  const zoneDef = tile.zone ? getZoneDefinition(tile.zone) : undefined;
  const roadDef = tile.road ? getRoadDefinition(tile.road.type) : undefined;
  const nonUtilityServices = (tile.services ?? []).filter(
    (s) => s !== 'power' && s !== 'water',
  );
  const pollution = tile.pollution ?? 0;
  const waterPct = Math.round((tile.waterAccumulation ?? 0) * 100);
  const floodLabel =
    tile.elevation === 0
      ? 'Mặt nước'
      : tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
        ? 'Ngập sâu'
        : tile.waterAccumulation >= FLOOD_THRESHOLD
          ? 'Ngập nhẹ'
          : tile.waterAccumulation >= 0.15
            ? 'Ẩm ướt'
            : 'Khô ráo';
  const repairCost = structure?.damaged ? getStructureRepairCost(structure) : 0;

  return (
    <div className="pointer-events-auto fixed right-4 top-20 z-30 w-76 overflow-hidden rounded-2xl border border-white/20 bg-slate-900/90 text-white shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm">🔍</span>
          <div>
            <div className="text-xs font-bold text-amber-300">
              Kiểm tra ô ({tile.x}, {tile.y})
            </div>
            <div className="text-[11px] text-sky-100/75">
              Độ cao {tile.elevation}: {ELEVATION_LABELS[tile.elevation]} ·{' '}
              {SURFACE_LABELS[tile.surface]}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-xs text-white/60 transition hover:bg-white/15 hover:text-white"
          title="Đóng"
        >
          ✕
        </button>
      </div>

      <div className="flex flex-col gap-2.5 p-3.5 text-xs">
        {/* Utilities */}
        <div className="grid grid-cols-2 gap-2">
          <div
            className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 font-semibold ${
              tile.hasPower
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <span>⚡ Điện</span>
            <span>{tile.hasPower ? 'Có' : 'Thiếu'}</span>
          </div>
          <div
            className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 font-semibold ${
              tile.hasWater
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <span>💧 Nước</span>
            <span>{tile.hasWater ? 'Có' : 'Thiếu'}</span>
          </div>
        </div>

        {/* Water Accumulation / Flood Status */}
        {tile.elevation > 0 && (
          <div
            className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 font-semibold ${
              tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
                ? 'border-cyan-300/60 bg-cyan-500/25 text-cyan-100'
                : tile.waterAccumulation >= FLOOD_THRESHOLD
                  ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-white/5 text-slate-300'
            }`}
          >
            <span>🌊 Tích nước</span>
            <span className="tabular-nums">
              {floodLabel} ({waterPct}%)
            </span>
          </div>
        )}

        {/* Structure / Zone / Road info */}
        {(structureDef || zoneDef || roadDef || tile.embankment) && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
            {structureDef && structure && (
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{structureDef.name}</span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                    {structure.isManual
                      ? `${structure.width}×${structure.height}`
                      : `Cấp ${structure.level ?? 1}`}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-sky-100/70">
                  {structure.damaged
                    ? '🔧 Hư hại nhẹ · Hoạt động 50% hiệu suất'
                    : structureDef.description}
                </div>
                {structure.damaged && onRepair && (
                  <button
                    type="button"
                    onClick={() => onRepair(tile.x, tile.y)}
                    className="mt-2 flex w-full cursor-pointer items-center justify-between rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300"
                  >
                    <span>🔧 Sửa chữa</span>
                    <span className="tabular-nums">
                      -{repairCost.toLocaleString('vi-VN')} VNĐ
                    </span>
                  </button>
                )}
              </div>
            )}

            {zoneDef && (
              <div className="flex items-center justify-between">
                <span className="text-sky-100/75">Quy hoạch</span>
                <span
                  className="rounded-md border px-1.5 py-0.5 text-[10px] font-bold text-white"
                  style={{
                    backgroundColor: zoneDef.fillColor,
                    borderColor: zoneDef.borderColor,
                  }}
                >
                  {zoneDef.name}
                </span>
              </div>
            )}

            {roadDef && tile.road && (
              <div className="flex items-center justify-between">
                <span className="text-sky-100/75">Giao thông</span>
                <span className="font-semibold text-slate-200">
                  {roadDef.name}
                  {tile.road.drainageLevel > 0 ? ` · Cống C${tile.road.drainageLevel}` : ''}
                </span>
              </div>
            )}

            {tile.embankment && (
              <div className="flex items-center justify-between">
                <span className="text-sky-100/75">Đê bao</span>
                <span className="font-semibold text-cyan-200">
                  Kè đá Cấp {tile.embankment.level}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Services & Pollution */}
        <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-sky-100/80">Dịch vụ phủ sóng</span>
            <span
              className={`text-[10px] font-semibold ${
                pollution > 20 ? 'text-orange-300' : 'text-emerald-300'
              }`}
            >
              Ô nhiễm: {pollution}%
            </span>
          </div>
          {nonUtilityServices.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {nonUtilityServices.map((srv) => {
                const info = SERVICE_LABELS[srv];
                return (
                  <span
                    key={srv}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${info.color}`}
                  >
                    {info.label}
                  </span>
                );
              })}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">Chưa có dịch vụ công cộng phủ sóng</div>
          )}
        </div>

        {/* Economics */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-2 text-center">
          <div>
            <div className="text-[10px] text-sky-100/60">Thuế</div>
            <div className="font-semibold text-emerald-300">
              +{econ.taxIncome.toLocaleString('vi-VN')}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-sky-100/60">Bảo trì</div>
            <div className="font-semibold text-rose-300">
              -{econ.upkeepCost.toLocaleString('vi-VN')}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-sky-100/60">Ròng/tháng</div>
            <div
              className={`font-bold ${
                econ.netIncome >= 0 ? 'text-amber-300' : 'text-red-400'
              }`}
            >
              {econ.netIncome >= 0 ? '+' : ''}
              {econ.netIncome.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
