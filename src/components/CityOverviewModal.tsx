import React, { useEffect, useMemo, useState } from 'react';
import { getStructureDefinition } from '../data/catalog';
import { getBiomeDefinition } from '../engine/biomes';
import {
  TIER_DEFINITIONS,
  computeTierProgress,
  formatBudgetShort,
} from '../engine/progression';
import {
  FLOOD_THRESHOLD,
  SEVERE_FLOOD_THRESHOLD,
  getSeasonalProfile,
  getTotalRepairCost,
  getWeatherIcon,
  getWeatherLabel,
} from '../engine/weather';
import type { RegionState } from '../types/city';

export type OverviewTabId =
  | 'overview'
  | 'demand'
  | 'rating'
  | 'finance'
  | 'utilities'
  | 'services'
  | 'tiers';

interface CityOverviewModalProps {
  region: RegionState;
  initialTab?: OverviewTabId;
  onClose: () => void;
}

const TABS: Array<{ id: OverviewTabId; icon: string; label: string }> = [
  { id: 'overview', icon: '🏙️', label: 'Tổng quan' },
  { id: 'demand', icon: '📊', label: 'Nhu cầu' },
  { id: 'rating', icon: '😊', label: 'Đánh giá' },
  { id: 'finance', icon: '💰', label: 'Tài chính' },
  { id: 'utilities', icon: '⚡', label: 'Điện · Nước' },
  { id: 'services', icon: '🏥', label: 'Dịch vụ' },
  { id: 'tiers', icon: '🏅', label: 'Cấp độ' },
];

const POWER_IDS = new Set(['power_substation', 'solar_plant']);
const WATER_IDS = new Set(['water_tower']);
const FLOOD_IDS = new Set(['pump_station', 'retention_lake']);

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export const CityOverviewModal: React.FC<CityOverviewModalProps> = ({
  region,
  initialTab = 'demand',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<OverviewTabId>(initialTab);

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

  const biome = getBiomeDefinition(region.biome);
  const season = getSeasonalProfile(region.biome, region.month);
  const tierProgress = computeTierProgress(region.tier ?? 1, region.population, region.budget);
  const repairSummary = getTotalRepairCost(region);

  const stats = useMemo(() => {
    let landTiles = 0;
    let roadTiles = 0;
    let bridgeTiles = 0;
    let drainTiles = 0;
    let embankmentTiles = 0;
    let floodedTiles = 0;
    let severeFloodTiles = 0;
    let poweredTiles = 0;
    let wateredTiles = 0;
    let zoneCount = 0;
    let resZones = 0;
    let comZones = 0;
    let indZones = 0;
    let pollutionSum = 0;
    let healthCovered = 0;
    let eduCovered = 0;
    let policeCovered = 0;
    let fireCovered = 0;
    let parkCovered = 0;
    let wasteCovered = 0;

    for (const row of region.tiles) {
      for (const tile of row) {
        if (tile.elevation > 0) {
          landTiles += 1;
          if (tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD) severeFloodTiles += 1;
          else if (tile.waterAccumulation >= FLOOD_THRESHOLD) floodedTiles += 1;
          pollutionSum += tile.pollution ?? 0;
        }
        if (tile.road) {
          roadTiles += 1;
          if (tile.elevation === 0) bridgeTiles += 1;
          if (tile.road.drainageLevel > 0) drainTiles += 1;
        }
        if (tile.embankment) embankmentTiles += 1;
        if (tile.zone) {
          zoneCount += 1;
          if (tile.zone === 'residential') resZones += 1;
          if (tile.zone === 'commercial') comZones += 1;
          if (tile.zone === 'industrial') indZones += 1;
          if (tile.hasPower) poweredTiles += 1;
          if (tile.hasWater) wateredTiles += 1;
          const services = tile.services ?? [];
          if (services.includes('health')) healthCovered += 1;
          if (services.includes('education')) eduCovered += 1;
          if (services.includes('police')) policeCovered += 1;
          if (services.includes('fire')) fireCovered += 1;
          if (services.includes('park')) parkCovered += 1;
          if (services.includes('waste')) wasteCovered += 1;
        }
      }
    }

    const structures = Object.values(region.structures);
    let powerSources = 0;
    let waterSources = 0;
    let floodSources = 0;
    let healthCount = 0;
    let eduCount = 0;
    let policeCount = 0;
    let fireCount = 0;
    let parkCount = 0;
    let wasteCount = 0;
    let landmarkCount = 0;
    let resLv1 = 0;
    let resLv2 = 0;
    let resLv3 = 0;
    let comLv1 = 0;
    let comLv2 = 0;
    let comLv3 = 0;
    let indLv1 = 0;
    let indLv2 = 0;
    let indLv3 = 0;

    for (const st of structures) {
      if (POWER_IDS.has(st.defId)) powerSources += 1;
      if (WATER_IDS.has(st.defId)) waterSources += 1;
      if (FLOOD_IDS.has(st.defId)) floodSources += 1;
      if (st.defId.includes('clinic') || st.defId.includes('hospital')) healthCount += 1;
      if (st.defId.includes('school') || st.defId.includes('university')) eduCount += 1;
      if (st.defId.includes('police')) policeCount += 1;
      if (st.defId.includes('fire')) fireCount += 1;
      if (st.defId.includes('park') || st.defId.includes('square')) parkCount += 1;
      if (st.defId.includes('waste') || st.defId.includes('garbage')) wasteCount += 1;
      const def = getStructureDefinition(st.defId);
      if (def.category === 'landmark') landmarkCount += 1;

      if (!st.isManual) {
        const lv = st.level ?? 1;
        if (st.defId.includes('res')) {
          if (lv === 1) resLv1 += 1;
          else if (lv === 2) resLv2 += 1;
          else resLv3 += 1;
        } else if (st.defId.includes('com')) {
          if (lv === 1) comLv1 += 1;
          else if (lv === 2) comLv2 += 1;
          else comLv3 += 1;
        } else if (st.defId.includes('ind')) {
          if (lv === 1) indLv1 += 1;
          else if (lv === 2) indLv2 += 1;
          else indLv3 += 1;
        }
      }
    }

    const denom = Math.max(1, zoneCount);
    const avgPollution = landTiles > 0 ? pollutionSum / landTiles : 0;

    return {
      landTiles,
      roadTiles,
      bridgeTiles,
      drainTiles,
      embankmentTiles,
      floodedTiles,
      severeFloodTiles,
      totalStructures: structures.length,
      zoneCount,
      resZones,
      comZones,
      indZones,
      powerSources,
      waterSources,
      floodSources,
      powerCoverage: zoneCount > 0 ? clampPct((poweredTiles / denom) * 100) : powerSources > 0 ? 100 : 0,
      waterCoverage: zoneCount > 0 ? clampPct((wateredTiles / denom) * 100) : waterSources > 0 ? 100 : 0,
      healthCoverage: zoneCount > 0 ? clampPct((healthCovered / denom) * 100) : healthCount > 0 ? 100 : 0,
      eduCoverage: zoneCount > 0 ? clampPct((eduCovered / denom) * 100) : eduCount > 0 ? 100 : 0,
      policeCoverage: zoneCount > 0 ? clampPct((policeCovered / denom) * 100) : policeCount > 0 ? 100 : 0,
      fireCoverage: zoneCount > 0 ? clampPct((fireCovered / denom) * 100) : fireCount > 0 ? 100 : 0,
      parkCoverage: zoneCount > 0 ? clampPct((parkCovered / denom) * 100) : parkCount > 0 ? 100 : 0,
      wasteCoverage: zoneCount > 0 ? clampPct((wasteCovered / denom) * 100) : wasteCount > 0 ? 100 : 0,
      envScore: clampPct(100 - avgPollution * 1.4),
      floodScore: clampPct(100 - ((floodedTiles + severeFloodTiles * 2) / Math.max(1, landTiles)) * 300),
      healthCount,
      eduCount,
      policeCount,
      fireCount,
      parkCount,
      wasteCount,
      landmarkCount,
      resLv1,
      resLv2,
      resLv3,
      comLv1,
      comLv2,
      comLv3,
      indLv1,
      indLv2,
      indLv3,
    };
  }, [region]);

  const activeTitle = TABS.find((t) => t.id === activeTab)?.label ?? 'Tổng quan';

  const demandColumns = [
    {
      label: 'Dân cư',
      tierLabel: 'Cấp I',
      sub: 'Nhà cấp 4',
      value: region.rci?.residential ?? 0,
      color: '#4ade80',
      bg: 'bg-emerald-500/10',
      count: stats.resLv1,
    },
    {
      label: 'Dân cư',
      tierLabel: 'Cấp II',
      sub: 'Nhà ống',
      value: Math.round((region.rci?.residential ?? 0) * (region.tier >= 2 ? 0.85 : 0.25)),
      color: '#22c55e',
      bg: 'bg-emerald-500/10',
      count: stats.resLv2,
    },
    {
      label: 'Dân cư',
      tierLabel: 'Cấp III',
      sub: 'Chung cư',
      value: Math.round((region.rci?.residential ?? 0) * (region.tier >= 4 ? 0.75 : 0.1)),
      color: '#16a34a',
      bg: 'bg-emerald-500/10',
      count: stats.resLv3,
    },
    {
      label: 'Thương mại',
      tierLabel: 'Cấp I',
      sub: 'Tạp hóa / CF',
      value: region.rci?.commercial ?? 0,
      color: '#60a5fa',
      bg: 'bg-sky-500/10',
      count: stats.comLv1,
    },
    {
      label: 'Thương mại',
      tierLabel: 'Cấp II',
      sub: 'Chợ / Shophouse',
      value: Math.round((region.rci?.commercial ?? 0) * (region.tier >= 2 ? 0.8 : 0.2)),
      color: '#3b82f6',
      bg: 'bg-sky-500/10',
      count: stats.comLv2,
    },
    {
      label: 'Thương mại',
      tierLabel: 'Cấp III',
      sub: 'TTTM / VP',
      value: Math.round((region.rci?.commercial ?? 0) * (region.tier >= 3 ? 0.7 : 0.1)),
      color: '#2563eb',
      bg: 'bg-sky-500/10',
      count: stats.comLv3,
    },
    {
      label: 'Sản xuất',
      tierLabel: 'Cấp I',
      sub: 'Nông trại',
      value: region.rci?.industrial ?? 0,
      color: '#fbbf24',
      bg: 'bg-amber-500/10',
      count: stats.indLv1,
    },
    {
      label: 'Sản xuất',
      tierLabel: 'Cấp II',
      sub: 'Xưởng thủ công',
      value: Math.round((region.rci?.industrial ?? 0) * (region.tier >= 2 ? 0.75 : 0.2)),
      color: '#f59e0b',
      bg: 'bg-amber-500/10',
      count: stats.indLv2,
    },
    {
      label: 'Sản xuất',
      tierLabel: 'Cấp III',
      sub: 'KCN hiện đại',
      value: Math.round((region.rci?.industrial ?? 0) * (region.tier >= 4 ? 0.7 : 0.1)),
      color: '#d97706',
      bg: 'bg-amber-500/10',
      count: stats.indLv3,
    },
  ];

  const ratingRows = [
    { label: 'Điện lực', pct: stats.powerCoverage, icon: '⚡' },
    { label: 'Nước sạch', pct: stats.waterCoverage, icon: '💧' },
    { label: 'Chống ngập', pct: stats.floodScore, icon: '🌊' },
    { label: 'Môi trường', pct: stats.envScore, icon: '🌿' },
    { label: 'Công viên', pct: stats.parkCoverage, icon: '🌳' },
    { label: 'Y tế', pct: stats.healthCoverage, icon: '🏥' },
    { label: 'Giáo dục', pct: stats.eduCoverage, icon: '🎓' },
    { label: 'An ninh', pct: stats.policeCoverage, icon: '👮' },
    { label: 'PCCC', pct: stats.fireCoverage, icon: '🚒' },
  ];

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/20 bg-slate-900/95 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Icon Tab Bar (inspired by TheoTown) */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-3 py-2">
          <div className="flex flex-1 gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-amber-300/70 bg-amber-400/20 text-amber-200 shadow'
                      : 'border-transparent bg-white/5 text-sky-100/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-sm text-white/60 transition hover:bg-white/15 hover:text-white"
            title="Đóng (Esc)"
          >
            ✕
          </button>
        </div>

        {/* Title Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-5 py-3">
          <div>
            <h2 className="text-sm font-extrabold text-amber-300">
              {activeTitle} — {region.name}
            </h2>
            <p className="text-[11px] text-sky-100/70">
              {biome.name} · Cỡ bản đồ {region.tiles.length}×{region.tiles[0]?.length ?? 0} ·{' '}
              {String(region.day).padStart(2, '0')}/{String(region.month).padStart(2, '0')}/{region.year}
            </p>
          </div>
          {region.weather && (
            <div className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-1.5 text-[11px]">
              <span className="mr-1">{getWeatherIcon(region.weather.current)}</span>
              <span className="font-bold">{getWeatherLabel(region.weather.current)}</span>
              <span className="ml-1.5 text-amber-200">({season.seasonLabel})</span>
            </div>
          )}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard label="Dân số" value={region.population.toLocaleString('vi-VN')} icon="👥" />
                <StatCard label="Hạnh phúc" value={`${region.happiness}%`} icon="😊" />
                <StatCard label="Cấp đô thị" value={`C${tierProgress.currentTier} · ${tierProgress.currentDef.title}`} icon="🏅" />
                <StatCard label="Ngân sách" value={formatBudgetShort(region.budget)} icon="💰" />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <InfoRow label="Tổng số công trình" value={String(stats.totalStructures)} />
                <InfoRow label="Ô quy hoạch (R / C / I)" value={`${stats.resZones} / ${stats.comZones} / ${stats.indZones}`} />
                <InfoRow label="Số ô đường xá" value={`${stats.roadTiles} (cầu: ${stats.bridgeTiles})`} />
                <InfoRow label="Cống thoát nước trên đường" value={String(stats.drainTiles)} />
                <InfoRow label="Đê bao / Kè ven nước" value={String(stats.embankmentTiles)} />
                <InfoRow
                  label="Tình trạng ngập"
                  value={
                    stats.floodedTiles + stats.severeFloodTiles === 0
                      ? 'Khô ráo ✓'
                      : `${stats.floodedTiles} nhẹ · ${stats.severeFloodTiles} sâu`
                  }
                />
              </div>
            </div>
          )}

          {/* 2. DEMAND (RCI 2-way bars like TheoTown) */}
          {activeTab === 'demand' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                <div className="rounded-lg bg-emerald-500/15 py-1 text-emerald-300">
                  Dân cư (R: {region.rci?.residential ?? 0})
                </div>
                <div className="rounded-lg bg-sky-500/15 py-1 text-sky-300">
                  Thương mại (C: {region.rci?.commercial ?? 0})
                </div>
                <div className="rounded-lg bg-amber-500/15 py-1 text-amber-300">
                  Sản xuất (I: {region.rci?.industrial ?? 0})
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
                <div className="relative">
                  {/* Zero baseline aligned strictly between upper (+0..100) and lower (-100..0) halves */}
                  <div className="pointer-events-none absolute inset-x-0 top-24 z-10 h-px bg-white/45" />
                  <div className="grid grid-cols-9 gap-1.5">
                    {demandColumns.map((col, idx) => {
                      const clamped = Math.max(-100, Math.min(100, col.value));
                      const heightPct = Math.abs(clamped);
                      const isPositive = clamped >= 0;
                      return (
                        <div key={idx} className="flex flex-col items-center">
                          <div className="flex h-24 w-full flex-col justify-end">
                            {isPositive && (
                              <div
                                className="mx-auto w-full max-w-8 rounded-t-md transition-all"
                                style={{
                                  height: `${Math.max(4, heightPct)}%`,
                                  backgroundColor: col.color,
                                }}
                                title={`${col.label} ${col.tierLabel}: ${clamped > 0 ? '+' : ''}${clamped}`}
                              />
                            )}
                          </div>
                          <div className="flex h-24 w-full flex-col justify-start">
                            {!isPositive && (
                              <div
                                className="mx-auto w-full max-w-8 rounded-b-md opacity-85 transition-all"
                                style={{
                                  height: `${Math.max(4, heightPct)}%`,
                                  backgroundColor: col.color,
                                }}
                                title={`${col.label} ${col.tierLabel}: ${clamped}`}
                              />
                            )}
                          </div>
                          <div className="mt-1.5 text-[10px] font-bold text-white">{col.tierLabel}</div>
                          <div className="truncate text-[9px] text-sky-100/65">{col.sub}</div>
                          <div className="mt-0.5 text-[9px] font-semibold text-white/50">
                            {col.count} nhà
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-[11px] text-sky-100/80">
                💡 <strong>Cách đọc:</strong> Cột hướng lên (dương) nghĩa là thành phố đang cần
                thêm loại khu đó. Hãy kẻ thêm <strong>Khu quy hoạch</strong> sát đường có đủ điện
                và nước để nhà tự mọc.
              </p>
            </div>
          )}

          {/* 3. RATING */}
          {activeTab === 'rating' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="text-sm font-bold text-white">Mức hạnh phúc tổng thể</span>
                <span
                  className={`text-xl font-black ${
                    region.happiness >= 70
                      ? 'text-emerald-400'
                      : region.happiness >= 45
                        ? 'text-amber-300'
                        : 'text-red-400'
                  }`}
                >
                  {region.happiness}%
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {ratingRows.map((row) => {
                  const barColor =
                    row.pct >= 70
                      ? 'bg-emerald-400'
                      : row.pct >= 40
                        ? 'bg-amber-400'
                        : 'bg-red-400';
                  return (
                    <div
                      key={row.label}
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2"
                    >
                      <span className="w-5 text-center text-sm">{row.icon}</span>
                      <span className="w-28 font-semibold text-white">{row.label}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-bold tabular-nums text-sky-100">
                        {row.pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. FINANCE */}
          {activeTab === 'finance' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard label="Ngân sách" value={`${region.budget.toLocaleString('vi-VN')} VNĐ`} icon="🏦" />
                <StatCard
                  label="Thu thuế / tháng"
                  value={`+${(region.lastTaxIncome ?? 0).toLocaleString('vi-VN')}`}
                  icon="📈"
                />
                <StatCard
                  label="Chi phí duy trì"
                  value={`-${(region.lastUpkeepCost ?? 0).toLocaleString('vi-VN')}`}
                  icon="📉"
                />
                <StatCard
                  label="Thu nhập ròng"
                  value={`${(region.lastNetIncome ?? 0) >= 0 ? '+' : ''}${(region.lastNetIncome ?? 0).toLocaleString('vi-VN')}`}
                  icon="💹"
                />
              </div>

              <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <div className="text-xs font-bold text-amber-300">Chi tiết cơ sở đóng thuế</div>
                <InfoRow label="Khu Dân cư (C1 / C2 / C3)" value={`${stats.resLv1} / ${stats.resLv2} / ${stats.resLv3} nhà`} />
                <InfoRow label="Khu Thương mại (C1 / C2 / C3)" value={`${stats.comLv1} / ${stats.comLv2} / ${stats.comLv3} cơ sở`} />
                <InfoRow label="Khu Sản xuất (C1 / C2 / C3)" value={`${stats.indLv1} / ${stats.indLv2} / ${stats.indLv3} cơ sở`} />
                <InfoRow
                  label="Chi phí sửa chữa hư hại bão"
                  value={
                    repairSummary.count === 0
                      ? 'Không có hư hại ✓'
                      : `${repairSummary.totalCost.toLocaleString('vi-VN')} VNĐ (${repairSummary.count} CT)`
                  }
                />
              </div>
            </div>
          )}

          {/* 5. UTILITIES & DRAINAGE */}
          {activeTab === 'utilities' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3.5">
                  <div className="text-xs font-bold text-amber-300">⚡ Điện lực</div>
                  <div className="mt-1.5 text-lg font-black">{stats.powerSources} nguồn</div>
                  <div className="mt-0.5 text-[11px] text-sky-100/80">
                    Độ phủ khu quy hoạch: <strong>{stats.powerCoverage}%</strong>
                  </div>
                </div>
                <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3.5">
                  <div className="text-xs font-bold text-sky-300">💧 Nước sạch</div>
                  <div className="mt-1.5 text-lg font-black">{stats.waterSources} nguồn</div>
                  <div className="mt-0.5 text-[11px] text-sky-100/80">
                    Độ phủ khu quy hoạch: <strong>{stats.waterCoverage}%</strong>
                  </div>
                </div>
                <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/10 p-3.5">
                  <div className="text-xs font-bold text-cyan-300">🌊 Chống ngập</div>
                  <div className="mt-1.5 text-lg font-black">{stats.floodSources} trạm/hồ</div>
                  <div className="mt-0.5 text-[11px] text-sky-100/80">
                    Cống trên đường: <strong>{stats.drainTiles}</strong> · Đê bao:{' '}
                    <strong>{stats.embankmentTiles}</strong>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <InfoRow label="Ô đang ngập nhẹ" value={`${stats.floodedTiles} ô`} />
                <InfoRow label="Ô đang ngập sâu" value={`${stats.severeFloodTiles} ô`} />
                <InfoRow label="Mùa hiện tại" value={`${season.seasonLabel} (Tháng ${region.month})`} />
              </div>
            </div>
          )}

          {/* 6. SERVICES */}
          {activeTab === 'services' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ServiceCard icon="🏥" name="Y tế" count={stats.healthCount} coverage={stats.healthCoverage} />
              <ServiceCard icon="🎓" name="Giáo dục" count={stats.eduCount} coverage={stats.eduCoverage} />
              <ServiceCard icon="👮" name="Công an / An ninh" count={stats.policeCount} coverage={stats.policeCoverage} />
              <ServiceCard icon="🚒" name="PCCC" count={stats.fireCount} coverage={stats.fireCoverage} />
              <ServiceCard icon="🌳" name="Công viên & Cây xanh" count={stats.parkCount} coverage={stats.parkCoverage} />
              <ServiceCard icon="♻️" name="Xử lý rác thải" count={stats.wasteCount} coverage={stats.wasteCoverage} />
              <ServiceCard icon="🏛️" name="Địa danh Việt Nam" count={stats.landmarkCount} coverage={stats.landmarkCount > 0 ? 100 : 0} />
            </div>
          )}

          {/* 7. TIERS */}
          {activeTab === 'tiers' && (
            <div className="flex flex-col gap-2">
              {TIER_DEFINITIONS.map((def) => {
                const reached = tierProgress.currentTier >= def.tier;
                const isNext = tierProgress.nextTier?.tier === def.tier;
                return (
                  <div
                    key={def.tier}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      reached
                        ? 'border-emerald-400/40 bg-emerald-500/10'
                        : isNext
                          ? 'border-amber-300/60 bg-amber-500/10'
                          : 'border-white/10 bg-slate-950/50 opacity-75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-white">
                          Cấp {def.tier}: {def.title}
                        </span>
                        {reached && (
                          <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                            ĐÃ ĐẠT
                          </span>
                        )}
                        {isNext && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                            TIẾP THEO
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-sky-100/75">{def.description}</p>
                      {def.tier > 1 && (
                        <p className="mt-1 text-[10px] font-semibold text-amber-200">
                          Yêu cầu: {def.minPopulation.toLocaleString('vi-VN')} dân &{' '}
                          {formatBudgetShort(def.minBudget)}
                        </p>
                      )}
                    </div>
                    <span className="text-lg">{reached ? '✅' : isNext ? '🎯' : '🔒'}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: string; icon: string }> = ({
  label,
  value,
  icon,
}) => (
  <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-3">
    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-sky-100/70">
      <span>{icon}</span>
      <span>{label}</span>
    </div>
    <div className="mt-1 text-sm font-extrabold text-white">{value}</div>
  </div>
);

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between border-b border-white/5 py-1.5 last:border-b-0">
    <span className="text-sky-100/75">{label}</span>
    <span className="font-bold text-white">{value}</span>
  </div>
);

const ServiceCard: React.FC<{
  icon: string;
  name: string;
  count: number;
  coverage: number;
}> = ({ icon, name, count, coverage }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/55 p-3">
    <span className="text-xl">{icon}</span>
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between">
        <span className="font-bold text-white">{name}</span>
        <span className="text-[11px] font-semibold text-amber-200">{count} cơ sở</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full ${
              coverage >= 70
                ? 'bg-emerald-400'
                : coverage >= 40
                  ? 'bg-amber-400'
                  : 'bg-red-400'
            }`}
            style={{ width: `${coverage}%` }}
          />
        </div>
        <span className="w-9 text-right text-[10px] font-bold tabular-nums text-sky-100">
          {coverage}%
        </span>
      </div>
    </div>
  </div>
);
