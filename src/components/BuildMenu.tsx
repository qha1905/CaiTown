import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILD_CATEGORIES,
  DRAIN_UPGRADE,
  EMBANKMENT_DEF,
  ROAD_DEFINITIONS,
  ZONE_DEFINITIONS,
  getRoadDefinition,
  getStructureDefinition,
  getStructuresByCategory,
  getZoneDefinition,
} from '../data/catalog';
import { getUnlockRequirementText } from '../engine/progression';
import { renderStructureThumbnail } from '../renderer/spriteCache';
import type { BuildCategoryId, CityTier, ToolSelection } from '../types/city';

export interface TutorialHighlight {
  button?: 'build_toggle' | null;
  category?: BuildCategoryId | null;
  itemId?: string | null;
}

interface BuildMenuProps {
  budget: number;
  cityTier: CityTier;
  activeTool: ToolSelection;
  newlyUnlockedIds: string[];
  openSignal?: number;
  tutorialHighlight?: TutorialHighlight | null;
  onMenuStateChange?: (menuOpen: boolean, selectedCategory: BuildCategoryId | null) => void;
  onAcknowledgeUnlock: (id: string) => void;
  onSelectTool: (tool: ToolSelection) => void;
}

const StructureThumb: React.FC<{ defId: string }> = ({ defId }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      renderStructureThumbnail(ref.current, defId);
    }
  }, [defId]);

  return <canvas ref={ref} width={56} height={56} className="h-12 w-12 shrink-0" />;
};

function getActiveToolLabel(tool: ToolSelection): string | null {
  switch (tool.kind) {
    case 'none':
      return null;
    case 'inspect':
      return 'Kiểm tra ô (nhấn vào ô để xem thông tin chi tiết)';
    case 'bulldoze':
      return 'Phá dỡ (kéo để xóa nhiều ô · hoàn 50%)';
    case 'road': {
      const def = getRoadDefinition(tool.roadType);
      return `${def.name} (${def.cost.toLocaleString('vi-VN')} VNĐ)`;
    }
    case 'bridge': {
      const def = getRoadDefinition(tool.roadType);
      const bridgeCost = Math.round(def.cost * def.bridgeCostMultiplier);
      return `Cầu qua sông · ${def.name} (${bridgeCost.toLocaleString('vi-VN')} VNĐ/ô · trên mặt nước)`;
    }
    case 'drain':
      return `${DRAIN_UPGRADE.name} (${DRAIN_UPGRADE.costPerLevel} VNĐ/cấp · đặt lên Đường)`;
    case 'power_line':
      return 'Dây điện (15 VNĐ/ô · kéo thẳng hoặc bấm 2 điểm)';
    case 'water_pipe':
      return 'Ống nước ngầm (15 VNĐ/ô · kéo thẳng hoặc bấm 2 điểm)';
    case 'canal':
      return 'Đường sông / Đào kênh (50 VNĐ/ô · kéo thẳng hoặc bấm 2 điểm tạo sông)';
    case 'embankment':
      return `${EMBANKMENT_DEF.name} (${EMBANKMENT_DEF.cost} VNĐ · dọc bờ nước)`;
    case 'zone': {
      const def = getZoneDefinition(tool.zoneType);
      return `${def.name} (${def.cost} VNĐ/ô)`;
    }
    case 'structure': {
      const def = getStructureDefinition(tool.defId);
      return `${def.name} · ${def.width}×${def.height} (${def.cost.toLocaleString('vi-VN')} VNĐ)`;
    }
  }
}

export const BuildMenu: React.FC<BuildMenuProps> = ({
  budget,
  cityTier,
  activeTool,
  newlyUnlockedIds,
  openSignal,
  tutorialHighlight,
  onMenuStateChange,
  onAcknowledgeUnlock,
  onSelectTool,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<BuildCategoryId | null>(null);
  const [trafficGroup, setTrafficGroup] = useState<'roads' | 'transit' | null>(null);
  const [serviceGroup, setServiceGroup] = useState<
    'fire' | 'education' | 'health' | 'police' | 'park' | null
  >(null);
  const [utilityGroup, setUtilityGroup] = useState<'power' | 'water' | 'waste' | null>(null);
  const [publicGroup, setPublicGroup] = useState<
    'park' | 'sport' | 'civic' | 'reward' | 'religion' | 'decor' | null
  >(null);

  useEffect(() => {
    onMenuStateChange?.(menuOpen, selectedCategory);
  }, [menuOpen, selectedCategory, onMenuStateChange]);

  const newUnlockSet = useMemo(() => new Set(newlyUnlockedIds), [newlyUnlockedIds]);

  const newCountByCategory = useMemo(() => {
    const counts: Record<BuildCategoryId, number> = {
      traffic: 0,
      zone: 0,
      utility: 0,
      service: 0,
      landmark: 0,
    };
    for (const road of ROAD_DEFINITIONS) {
      if (newUnlockSet.has(road.id) && road.unlockTier <= cityTier) {
        counts.traffic += 1;
      }
    }
    for (const cat of ['traffic', 'utility', 'service', 'landmark'] as const) {
      for (const st of getStructuresByCategory(cat)) {
        if (newUnlockSet.has(st.id) && st.unlockTier <= cityTier) {
          counts[cat] += 1;
        }
      }
    }
    return counts;
  }, [newUnlockSet, cityTier]);

  const totalNewUnlocks =
    newCountByCategory.traffic +
    newCountByCategory.utility +
    newCountByCategory.service +
    newCountByCategory.landmark;

  const chooseTool = (tool: ToolSelection) => {
    onSelectTool(tool);
    setMenuOpen(false);
  };

  useEffect(() => {
    if (openSignal && openSignal > 0) {
      setMenuOpen(true);
    }
  }, [openSignal]);

  const activeCategoryDef = useMemo(
    () => BUILD_CATEGORIES.find((c) => c.id === selectedCategory) ?? null,
    [selectedCategory],
  );

  const activeItemName = useMemo(() => {
    switch (activeTool.kind) {
      case 'road':
        return getRoadDefinition(activeTool.roadType).name;
      case 'bridge':
        return 'Cầu qua sông';
      case 'drain':
        return DRAIN_UPGRADE.name;
      case 'power_line':
        return 'Dây điện';
      case 'water_pipe':
        return 'Ống nước ngầm';
      case 'canal':
        return 'Đường sông / Đào kênh';
      case 'embankment':
        return EMBANKMENT_DEF.name;
      case 'zone':
        return getZoneDefinition(activeTool.zoneType).name;
      case 'structure':
        return getStructureDefinition(activeTool.defId).name;
      default:
        return null;
    }
  }, [activeTool]);

  const activeToolLabel = getActiveToolLabel(activeTool);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeTool.kind !== 'none') {
          onSelectTool({ kind: 'none' });
        } else if (selectedCategory === 'traffic' && trafficGroup !== null) {
          setTrafficGroup(null);
        } else if (selectedCategory === 'service' && serviceGroup !== null) {
          setServiceGroup(null);
        } else if (selectedCategory === 'utility' && utilityGroup !== null) {
          setUtilityGroup(null);
        } else if (selectedCategory === 'landmark' && publicGroup !== null) {
          setPublicGroup(null);
        } else if (selectedCategory !== null) {
          setSelectedCategory(null);
        } else if (menuOpen) {
          setMenuOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool.kind,
    menuOpen,
    onSelectTool,
    selectedCategory,
    trafficGroup,
    serviceGroup,
    utilityGroup,
    publicGroup,
  ]);

  const handleToggleBuildMenu = () => {
    setMenuOpen((prev) => !prev);
  };

  return (
    <>
      {/* Left Floating Toolbar */}
      <div className="pointer-events-auto fixed left-4 top-24 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleToggleBuildMenu}
          title={
            totalNewUnlocks > 0
              ? `Menu Xây dựng (${totalNewUnlocks} công trình mới mở khóa)`
              : 'Menu Xây dựng'
          }
          className={`relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl border text-lg shadow-xl backdrop-blur-md transition ${
            tutorialHighlight?.button === 'build_toggle'
              ? 'border-amber-300 bg-amber-400 text-slate-950 ring-4 ring-amber-300/70 animate-pulse'
              : menuOpen
                ? 'border-amber-300/80 bg-amber-500/90 text-slate-950'
                : 'border-white/20 bg-slate-900/80 text-white hover:bg-slate-800/90'
          }`}
        >
          🏗️
          {totalNewUnlocks > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-slate-950 shadow ring-2 ring-slate-950 animate-pulse">
              {totalNewUnlocks}
            </span>
          )}
          {tutorialHighlight?.button === 'build_toggle' && (
            <span className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 text-sm font-black text-amber-300 drop-shadow animate-bounce">
              ▲
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            onSelectTool(activeTool.kind === 'bulldoze' ? { kind: 'none' } : { kind: 'bulldoze' })
          }
          title="Phá dỡ (kéo xóa nhiều ô, hoàn 50%)"
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl border text-lg shadow-xl backdrop-blur-md transition ${
            activeTool.kind === 'bulldoze'
              ? 'border-red-400 bg-red-600/90 text-white'
              : 'border-white/20 bg-slate-900/80 text-white hover:bg-slate-800/90'
          }`}
        >
          🚧
        </button>

        <button
          type="button"
          onClick={() =>
            onSelectTool(activeTool.kind === 'inspect' ? { kind: 'none' } : { kind: 'inspect' })
          }
          title="Kiểm tra ô (kính lúp)"
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl border text-lg shadow-xl backdrop-blur-md transition ${
            activeTool.kind === 'inspect'
              ? 'border-sky-300 bg-sky-500/90 text-slate-950'
              : 'border-white/20 bg-slate-900/80 text-white hover:bg-slate-800/90'
          }`}
        >
          🔍
        </button>

        {activeTool.kind !== 'none' && (
          <button
            type="button"
            onClick={() => onSelectTool({ kind: 'none' })}
            title="Hủy công cụ (Esc)"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl border border-white/25 bg-slate-900/85 text-sm font-bold text-slate-200 shadow-xl backdrop-blur-md transition hover:bg-slate-700"
          >
            ✕
          </button>
        )}
      </div>

      {/* Full-Width Top Build Menu Drawer (covers top HUD like TheoTown) */}
      {menuOpen && (
        <div className="pointer-events-auto fixed inset-x-0 top-0 z-40 border-b border-white/15 bg-slate-950/92 text-white shadow-2xl backdrop-blur-md">
          <div className="mx-auto max-w-6xl">
            {/* Header & Breadcrumb Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {selectedCategory !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCategory === 'traffic' && trafficGroup !== null) {
                        setTrafficGroup(null);
                      } else if (selectedCategory === 'service' && serviceGroup !== null) {
                        setServiceGroup(null);
                      } else if (selectedCategory === 'utility' && utilityGroup !== null) {
                        setUtilityGroup(null);
                      } else if (selectedCategory === 'landmark' && publicGroup !== null) {
                        setPublicGroup(null);
                      } else {
                        setTrafficGroup(null);
                        setServiceGroup(null);
                        setUtilityGroup(null);
                        setPublicGroup(null);
                        setSelectedCategory(null);
                      }
                    }}
                    className="flex cursor-pointer items-center gap-1 rounded-xl border border-amber-300/70 bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
                    title="Quay lại"
                  >
                    <span>←</span>
                    <span>Quay lại</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setTrafficGroup(null);
                    setServiceGroup(null);
                    setUtilityGroup(null);
                    setPublicGroup(null);
                    setSelectedCategory(null);
                  }}
                  className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition ${
                    selectedCategory === null
                      ? 'bg-amber-400/20 text-amber-300'
                      : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  Tất cả
                </button>
                {activeCategoryDef && (
                  <>
                    <span className="text-white/35">›</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTrafficGroup(null);
                        setServiceGroup(null);
                        setUtilityGroup(null);
                        setPublicGroup(null);
                        onSelectTool({ kind: 'none' });
                      }}
                      className="cursor-pointer rounded-md px-2 py-0.5 font-semibold text-amber-300 hover:bg-white/10"
                    >
                      {activeCategoryDef.name}
                    </button>
                  </>
                )}
                {selectedCategory === 'traffic' && trafficGroup !== null && (
                  <>
                    <span className="text-white/35">›</span>
                    <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200">
                      {trafficGroup === 'roads' ? 'Đường xá' : 'Xe buýt & Ga tàu'}
                    </span>
                  </>
                )}
                {selectedCategory === 'service' && serviceGroup !== null && (
                  <>
                    <span className="text-white/35">›</span>
                    <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200">
                      {serviceGroup === 'fire'
                        ? 'Cứu hỏa'
                        : serviceGroup === 'education'
                          ? 'Giáo dục'
                          : serviceGroup === 'health'
                            ? 'Y tế'
                            : serviceGroup === 'police'
                              ? 'Công an'
                              : 'Công viên & Chợ'}
                    </span>
                  </>
                )}
                {selectedCategory === 'utility' && utilityGroup !== null && (
                  <>
                    <span className="text-white/35">›</span>
                    <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200">
                      {utilityGroup === 'power'
                        ? 'Điện'
                        : utilityGroup === 'water'
                          ? 'Nước & Chống ngập'
                          : 'Xử lý chất thải'}
                    </span>
                  </>
                )}
                {selectedCategory === 'landmark' && publicGroup !== null && (
                  <>
                    <span className="text-white/35">›</span>
                    <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200">
                      {publicGroup === 'park'
                        ? 'Công viên'
                        : publicGroup === 'sport'
                          ? 'Thể thao'
                          : publicGroup === 'civic'
                            ? 'Quản lý'
                            : publicGroup === 'reward'
                              ? 'Địa danh & Phần thưởng'
                              : publicGroup === 'religion'
                                ? 'Tôn giáo'
                                : 'Trang trí & Hàng rào'}
                    </span>
                  </>
                )}
                {activeItemName && (
                  <>
                    <span className="text-white/35">›</span>
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                      {activeItemName}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-white transition hover:bg-white/20"
                title="Đóng Menu Xây dựng (Esc)"
              >
                <span>✕</span>
                <span>Đóng</span>
              </button>
            </div>

            {/* Category List (Level 1) */}
            {selectedCategory === null && (
              <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-5">
                {BUILD_CATEGORIES.map((cat) => {
                  const newCount = newCountByCategory[cat.id];
                  const isTutTarget = tutorialHighlight?.category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`group relative flex cursor-pointer flex-col items-start rounded-xl border p-2.5 text-left transition ${
                        isTutTarget
                          ? 'border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                          : newCount > 0
                            ? 'border-amber-300/80 bg-amber-500/15 shadow-lg shadow-amber-500/10 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                      }`}
                    >
                      {newCount > 0 && !isTutTarget && (
                        <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                          MỚI ({newCount})
                        </span>
                      )}
                      {isTutTarget && (
                        <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                          CHỌN ▼
                        </span>
                      )}
                      <span
                        className="mb-1.5 inline-block h-2 w-8 rounded-full"
                        style={{ backgroundColor: cat.accent }}
                      />
                      <span className="text-xs font-bold text-white group-hover:text-amber-300">
                        {cat.name}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-sky-100/65">
                        {cat.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Traffic Items (grouped: Đường xá / Cầu / Cống / Đê / Xe buýt & Ga tàu) */}
            {selectedCategory === 'traffic' && (
              <div className="flex max-h-[42vh] flex-wrap gap-2 overflow-y-auto p-3">
                {trafficGroup === null && (() => {
                  const newRoadCount = ROAD_DEFINITIONS.filter(
                    (r) => r.unlockTier <= cityTier && newUnlockSet.has(r.id),
                  ).length;
                  const newTransitCount = getStructuresByCategory('traffic').filter(
                    (s) => s.unlockTier <= cityTier && newUnlockSet.has(s.id),
                  ).length;
                  const bridgeRoadType = cityTier >= 2 ? 'asphalt' : 'concrete';
                  const bridgeDef = getRoadDefinition(bridgeRoadType);
                  const bridgeCost = Math.round(bridgeDef.cost * bridgeDef.bridgeCostMultiplier);
                  const isRoadsTut = tutorialHighlight?.itemId === 'dirt';
                  return (
                    <>
                      {/* Folder: All 6 Vietnamese Roads */}
                      <button
                        type="button"
                        onClick={() => setTrafficGroup('roads')}
                        className={`relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          isRoadsTut
                            ? 'border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                            : newRoadCount > 0
                              ? 'border-amber-300/80 bg-amber-500/15 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                              : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                        }`}
                      >
                        {isRoadsTut ? (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                            CHỌN ▼
                          </span>
                        ) : newRoadCount > 0 && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                            MỚI ({newRoadCount})
                          </span>
                        )}
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-white/10 bg-slate-950/40 text-lg">
                          🛣️
                        </div>
                        <span className="truncate text-xs font-bold text-white">Đường xá</span>
                        <span className="mt-0.5 text-[10px] text-sky-100/70">
                          6 loại: đất đỏ, bê tông, nhựa, đại lộ, quốc lộ, cao tốc ›
                        </span>
                      </button>

                      {/* Direct tool: River Bridge */}
                      <button
                        type="button"
                        onClick={() =>
                          chooseTool({ kind: 'bridge', roadType: bridgeRoadType })
                        }
                        title="Kéo qua sông/kênh để xây cầu nối hai bờ (chỉ đặt trên ô nước độ cao 0)"
                        className={`relative flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          activeTool.kind === 'bridge'
                            ? 'border-emerald-400 bg-emerald-500/20'
                            : 'border-white/10 bg-white/5 hover:border-teal-300/60 hover:bg-white/10'
                        }`}
                      >
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-teal-400/25 bg-teal-950/50 text-lg">
                          🌉
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          Cầu qua sông
                        </span>
                        <span
                          className={`mt-0.5 text-[11px] font-semibold ${
                            budget >= bridgeCost ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {bridgeCost.toLocaleString('vi-VN')} VNĐ · trên nước
                        </span>
                      </button>

                      {/* Direct tool: Dig Canal / Create River */}
                      <button
                        type="button"
                        onClick={() => chooseTool({ kind: 'canal' })}
                        title="Kéo thẳng hoặc bấm 2 điểm trên đất trống để tự đào kênh / tạo sông mới"
                        className={`relative flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          activeTool.kind === 'canal'
                            ? 'border-sky-400 bg-sky-500/25'
                            : 'border-white/10 bg-white/5 hover:border-sky-300/60 hover:bg-white/10'
                        }`}
                      >
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-950/60 text-lg">
                          🌊
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          Đường sông / Đào kênh
                        </span>
                        <span
                          className={`mt-0.5 text-[11px] font-semibold ${
                            budget >= 50 ? 'text-sky-300' : 'text-red-400'
                          }`}
                        >
                          50 VNĐ/ô · tạo sông
                        </span>
                      </button>

                      {/* Direct tool: Inline Drain Upgrade */}
                      <button
                        type="button"
                        onClick={() => chooseTool({ kind: 'drain' })}
                        className={`flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          activeTool.kind === 'drain'
                            ? 'border-sky-400 bg-sky-500/25'
                            : 'border-white/10 bg-white/5 hover:border-sky-300/50 hover:bg-white/10'
                        }`}
                      >
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-950/50 text-lg">
                          🚰
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          {DRAIN_UPGRADE.name}
                        </span>
                        <span className="mt-0.5 text-[11px] font-semibold text-sky-300">
                          {DRAIN_UPGRADE.costPerLevel} VNĐ/cấp · trên Đường
                        </span>
                      </button>

                      {/* Direct tool: Waterfront Embankment */}
                      <button
                        type="button"
                        onClick={() => chooseTool({ kind: 'embankment' })}
                        className={`flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          activeTool.kind === 'embankment'
                            ? 'border-cyan-400 bg-cyan-500/25'
                            : 'border-white/10 bg-white/5 hover:border-cyan-300/50 hover:bg-white/10'
                        }`}
                      >
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-slate-400/30 bg-slate-800/70 text-lg">
                          🧱
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          {EMBANKMENT_DEF.name}
                        </span>
                        <span className="mt-0.5 text-[11px] font-semibold text-amber-300">
                          {EMBANKMENT_DEF.cost} VNĐ · ven nước
                        </span>
                      </button>

                      {/* Folder: Public Transit & Aviation */}
                      <button
                        type="button"
                        onClick={() => setTrafficGroup('transit')}
                        className={`relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          newTransitCount > 0
                            ? 'border-amber-300/80 bg-amber-500/15 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                        }`}
                      >
                        {newTransitCount > 0 && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                            MỚI ({newTransitCount})
                          </span>
                        )}
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-950/40 text-lg">
                          🚌
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          Xe buýt, Đèn & Ga tàu
                        </span>
                        <span className="mt-0.5 text-[10px] text-sky-100/70">
                          7 công trình: đèn tín hiệu, vòng xoay, xe buýt, bến xe, ga tàu, Metro, sân bay ›
                        </span>
                      </button>
                    </>
                  );
                })()}

                {/* Expanded: 6 Road Types */}
                {trafficGroup === 'roads' && ROAD_DEFINITIONS.map((road) => {
                  const locked = road.unlockTier > cityTier;
                  const isNew = !locked && newUnlockSet.has(road.id);
                  const isTutTarget = !locked && tutorialHighlight?.itemId === road.id;
                  const reqText = locked
                    ? getUnlockRequirementText(road.unlockTier)
                    : '';
                  const selected =
                    !locked &&
                    activeTool.kind === 'road' &&
                    activeTool.roadType === road.id;
                  const affordable = budget >= road.cost;
                  return (
                    <button
                      key={road.id}
                      type="button"
                      aria-disabled={locked}
                      title={
                        locked
                          ? `🔒 Mở khóa ở ${reqText}`
                          : `${road.name} — ${road.description}`
                      }
                      onClick={() => {
                        if (locked) return;
                        if (isNew) onAcknowledgeUnlock(road.id);
                        chooseTool({ kind: 'road', roadType: road.id });
                      }}
                      className={`relative flex w-36 shrink-0 flex-col rounded-xl border p-2.5 text-left transition ${
                        locked
                          ? 'cursor-not-allowed border-white/10 bg-slate-950/60 opacity-65'
                          : isTutTarget
                            ? 'cursor-pointer border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                            : selected
                              ? 'cursor-pointer border-emerald-400 bg-emerald-500/20'
                              : isNew
                                ? 'cursor-pointer border-amber-300 bg-amber-500/15 shadow-lg shadow-amber-500/15 ring-1 ring-amber-300/50 hover:bg-amber-500/25'
                                : 'cursor-pointer border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10'
                      }`}
                    >
                      {locked && (
                        <span
                          className="absolute right-1.5 top-1.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
                          title={`Mở khóa ở ${reqText}`}
                        >
                          🔒 C{road.unlockTier}
                        </span>
                      )}
                      {isTutTarget ? (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                          CHỌN ▼
                        </span>
                      ) : isNew && (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                          MỚI
                        </span>
                      )}
                      <div className="mb-1.5 flex h-9 items-center justify-center rounded-lg border border-white/10 bg-slate-950/40">
                        <div
                          className="h-3.5 w-20 rounded-sm border-y-2"
                          style={{
                            backgroundColor: road.asphaltColor,
                            borderColor: road.shoulderColor,
                          }}
                        />
                      </div>
                      <span className="truncate text-xs font-bold text-white">{road.name}</span>
                      {locked ? (
                        <span className="mt-0.5 truncate text-[10px] font-semibold text-amber-200/90">
                          {reqText}
                        </span>
                      ) : (
                        <span
                          className={`mt-0.5 text-[11px] font-semibold ${
                            affordable ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {road.cost.toLocaleString('vi-VN')} VNĐ
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Expanded: Vietnamese Public Transit & Aviation Structures */}
                {trafficGroup === 'transit' && getStructuresByCategory('traffic').map((st) => {
                  const locked = st.unlockTier > cityTier;
                  const isNew = !locked && newUnlockSet.has(st.id);
                  const reqText = locked ? getUnlockRequirementText(st.unlockTier) : '';
                  const selected =
                    !locked &&
                    activeTool.kind === 'structure' &&
                    activeTool.defId === st.id;
                  const affordable = budget >= st.cost;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-disabled={locked}
                      title={
                        locked
                          ? `🔒 Mở khóa ở ${reqText}`
                          : `${st.name} (${st.width}×${st.height}) — ${st.description}`
                      }
                      onClick={() => {
                        if (locked) return;
                        if (isNew) onAcknowledgeUnlock(st.id);
                        chooseTool({ kind: 'structure', defId: st.id });
                      }}
                      className={`relative flex w-40 shrink-0 flex-col items-start rounded-xl border p-2 text-left transition ${
                        locked
                          ? 'cursor-not-allowed border-white/10 bg-slate-950/60 opacity-65'
                          : selected
                            ? 'cursor-pointer border-emerald-400 bg-emerald-500/20'
                            : isNew
                              ? 'cursor-pointer border-amber-300 bg-amber-500/15 shadow-lg shadow-amber-500/15 ring-1 ring-amber-300/50 hover:bg-amber-500/25'
                              : 'cursor-pointer border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                      }`}
                    >
                      {locked && (
                        <span
                          className="absolute right-1.5 top-1.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
                          title={`Mở khóa ở ${reqText}`}
                        >
                          🔒 C{st.unlockTier}
                        </span>
                      )}
                      {isNew && (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                          MỚI
                        </span>
                      )}
                      <div className="flex w-full items-center justify-between gap-1">
                        <StructureThumb defId={st.id} />
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                          {st.width}×{st.height}
                        </span>
                      </div>
                      <span className="mt-1 w-full truncate text-xs font-bold text-white">
                        {st.name}
                      </span>
                      {locked ? (
                        <span className="w-full truncate text-[10px] font-semibold text-amber-200/90">
                          {reqText}
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold ${
                            affordable ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {st.cost.toLocaleString('vi-VN')} VNĐ
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Zone Items */}
            {selectedCategory === 'zone' && (
              <div className="flex max-h-[42vh] flex-wrap gap-2 overflow-y-auto p-3">
                {ZONE_DEFINITIONS.map((zone) => {
                  const selected =
                    activeTool.kind === 'zone' && activeTool.zoneType === zone.id;
                  const isTutTarget = tutorialHighlight?.itemId === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => chooseTool({ kind: 'zone', zoneType: zone.id })}
                      className={`relative flex w-48 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                        isTutTarget
                          ? 'border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                          : selected
                            ? 'border-emerald-400 bg-emerald-500/20'
                            : 'border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10'
                      }`}
                    >
                      {isTutTarget && (
                        <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                          CHỌN ▼
                        </span>
                      )}
                      <div className="mb-1.5 flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 rounded-sm border"
                          style={{
                            backgroundColor: zone.fillColor,
                            borderColor: zone.borderColor,
                          }}
                        />
                        <span className="text-xs font-bold text-white">{zone.name}</span>
                      </div>
                      <span className="line-clamp-2 text-[10px] text-sky-100/70">
                        {zone.description}
                      </span>
                      <span className="mt-1 text-[11px] font-semibold text-amber-300">
                        {zone.cost} VNĐ/ô
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Structure Categories (Utility, Service, Landmark) */}
            {(selectedCategory === 'utility' ||
              selectedCategory === 'service' ||
              selectedCategory === 'landmark') && (
              <div className="flex max-h-[42vh] flex-wrap gap-2 overflow-y-auto p-3">
                {selectedCategory === 'utility' && utilityGroup === null && (() => {
                  const utilityDefs = getStructuresByCategory('utility');
                  const groups: Array<{
                    id: 'power' | 'water' | 'waste';
                    icon: string;
                    label: string;
                    desc: string;
                    extraCount: number;
                    tutItemId?: string;
                    match: (id: string) => boolean;
                  }> = [
                    {
                      id: 'power',
                      icon: '⚡',
                      label: 'Điện',
                      desc: 'Dây điện, Trạm biến áp & Điện mặt trời',
                      extraCount: 1,
                      tutItemId: 'power_substation',
                      match: (id) => id.includes('power') || id.includes('solar'),
                    },
                    {
                      id: 'water',
                      icon: '💧',
                      label: 'Nước & Chống ngập',
                      desc: 'Ống nước ngầm, Tháp nước, Trạm bơm & Hồ điều hòa',
                      extraCount: 1,
                      tutItemId: 'water_tower',
                      match: (id) =>
                        id.includes('water') || id.includes('pump') || id.includes('lake'),
                    },
                    {
                      id: 'waste',
                      icon: '♻️',
                      label: 'Xử lý chất thải',
                      desc: 'Trạm xử lý rác thải đô thị',
                      extraCount: 0,
                      match: (id) => id.includes('waste'),
                    },
                  ];
                  return groups.map((grp) => {
                    const items = utilityDefs.filter((s) => grp.match(s.id));
                    const newCount = items.filter(
                      (s) => s.unlockTier <= cityTier && newUnlockSet.has(s.id),
                    ).length;
                    const isTutTarget =
                      grp.tutItemId !== undefined && tutorialHighlight?.itemId === grp.tutItemId;
                    const totalItems = items.length + grp.extraCount;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setUtilityGroup(grp.id)}
                        className={`relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          isTutTarget
                            ? 'border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                            : newCount > 0
                              ? 'border-amber-300/80 bg-amber-500/15 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                              : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                        }`}
                      >
                        {isTutTarget ? (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                            CHỌN ▼
                          </span>
                        ) : newCount > 0 && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                            MỚI ({newCount})
                          </span>
                        )}
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-white/10 bg-slate-950/40 text-xl">
                          {grp.icon}
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          {grp.label}
                        </span>
                        <span className="mt-0.5 text-[10px] text-sky-100/70">
                          {totalItems} mục · {grp.desc}
                        </span>
                      </button>
                    );
                  });
                })()}
                {selectedCategory === 'utility' && utilityGroup === 'power' && (
                  <button
                    type="button"
                    onClick={() => chooseTool({ kind: 'power_line' })}
                    title="Kéo dây điện trên không từ trạm điện ra khu dân cư xa (tự hiện vùng phủ điện)"
                    className={`relative flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                      activeTool.kind === 'power_line'
                        ? 'border-amber-300 bg-amber-400/25 shadow-lg shadow-amber-500/15'
                        : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                    }`}
                  >
                    <div className="mb-1.5 flex h-12 items-center justify-center rounded-lg border border-amber-400/25 bg-amber-950/40 text-xl">
                      ⚡
                    </div>
                    <span className="truncate text-xs font-bold text-white">Dây điện</span>
                    <span className="mt-0.5 text-[11px] font-semibold text-amber-300">
                      15 VNĐ/ô · kéo thẳng
                    </span>
                  </button>
                )}
                {selectedCategory === 'utility' && utilityGroup === 'water' && (
                  <button
                    type="button"
                    onClick={() => chooseTool({ kind: 'water_pipe' })}
                    title="Đặt ống nước ngầm dưới đất/đường để dẫn nước từ Tháp nước ra xa (ẩn nhà & hiện vùng phủ nước)"
                    className={`relative flex w-40 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                      activeTool.kind === 'water_pipe'
                        ? 'border-sky-300 bg-sky-400/25 shadow-lg shadow-sky-500/15'
                        : 'border-white/10 bg-white/5 hover:border-sky-300/60 hover:bg-white/10'
                    }`}
                  >
                    <div className="mb-1.5 flex h-12 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-950/40 text-xl">
                      🚰
                    </div>
                    <span className="truncate text-xs font-bold text-white">Ống nước ngầm</span>
                    <span className="mt-0.5 text-[11px] font-semibold text-sky-300">
                      15 VNĐ/ô · kéo thẳng
                    </span>
                  </button>
                )}
                {selectedCategory === 'service' && serviceGroup === null && (() => {
                  const serviceDefs = getStructuresByCategory('service');
                  const groups: Array<{
                    id: 'fire' | 'education' | 'health' | 'police' | 'park';
                    icon: string;
                    label: string;
                    desc: string;
                    match: (id: string) => boolean;
                  }> = [
                    {
                      id: 'fire',
                      icon: '🚒',
                      label: 'Cứu hỏa (PCCC)',
                      desc: 'Phòng cháy chữa cháy & bảo vệ khu dân cư',
                      match: (id) => id.includes('fire'),
                    },
                    {
                      id: 'education',
                      icon: '🎓',
                      label: 'Giáo dục',
                      desc: 'Trường tiểu học, Đại học nâng cao hạnh phúc',
                      match: (id) => id.includes('school') || id.includes('university'),
                    },
                    {
                      id: 'health',
                      icon: '🏥',
                      label: 'Y tế',
                      desc: 'Trạm y tế & Bệnh viện đa khoa',
                      match: (id) => id.includes('clinic') || id.includes('hospital'),
                    },
                    {
                      id: 'police',
                      icon: '👮',
                      label: 'Công an',
                      desc: 'Đồn công an giữ gìn an ninh trật tự',
                      match: (id) => id.includes('police'),
                    },
                    {
                      id: 'park',
                      icon: '🌳',
                      label: 'Công viên & Chợ',
                      desc: 'Cây xanh chống ngập, hồ sen & chợ quê',
                      match: (id) =>
                        id.includes('park') ||
                        id.includes('lotus') ||
                        id.includes('market'),
                    },
                  ];
                  return groups.map((grp) => {
                    const items = serviceDefs.filter((s) => grp.match(s.id));
                    const newCount = items.filter(
                      (s) => s.unlockTier <= cityTier && newUnlockSet.has(s.id),
                    ).length;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setServiceGroup(grp.id)}
                        className={`relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          newCount > 0
                            ? 'border-amber-300/80 bg-amber-500/15 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                        }`}
                      >
                        {newCount > 0 && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                            MỚI ({newCount})
                          </span>
                        )}
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-white/10 bg-slate-950/40 text-xl">
                          {grp.icon}
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          {grp.label}
                        </span>
                        <span className="mt-0.5 text-[10px] text-sky-100/70">
                          {items.length} công trình · {grp.desc}
                        </span>
                      </button>
                    );
                  });
                })()}
                {selectedCategory === 'landmark' && publicGroup === null && (() => {
                  const publicDefs = getStructuresByCategory('landmark');
                  const groups: Array<{
                    id: 'park' | 'sport' | 'civic' | 'reward' | 'religion' | 'decor';
                    icon: string;
                    label: string;
                    desc: string;
                    match: (id: string) => boolean;
                  }> = [
                    {
                      id: 'park',
                      icon: '🌳',
                      label: 'Công viên',
                      desc: 'Cây đa giếng nước & Quảng trường đài phun nước',
                      match: (id) => id === 'banyan_square' || id === 'fountain_plaza',
                    },
                    {
                      id: 'sport',
                      icon: '⚽',
                      label: 'Thể thao',
                      desc: 'Sân bóng đá mini & Sân vận động Mỹ Đình',
                      match: (id) => id === 'mini_football' || id === 'stadium_vn',
                    },
                    {
                      id: 'civic',
                      icon: '🏛️',
                      label: 'Quản lý',
                      desc: 'UBND Phường & Tòa thị chính Thành phố',
                      match: (id) => id === 'ubnd_ward' || id === 'city_hall_vn',
                    },
                    {
                      id: 'reward',
                      icon: '🏆',
                      label: 'Địa danh & Phần thưởng',
                      desc: 'Chợ Bến Thành, Cầu Rồng & Tháp Landmark 81',
                      match: (id) =>
                        id === 'ben_thanh_market' ||
                        id === 'dragon_bridge' ||
                        id === 'landmark_81',
                    },
                    {
                      id: 'religion',
                      icon: '🛕',
                      label: 'Tôn giáo',
                      desc: 'Chùa Một Cột & Đình làng cổ truyền',
                      match: (id) =>
                        id === 'one_pillar_pagoda' || id === 'village_communal_house',
                    },
                    {
                      id: 'decor',
                      icon: '🌲',
                      label: 'Trang trí & Hàng rào',
                      desc: 'Lũy tre xanh & hàng rào cảnh quan',
                      match: (id) => id === 'bamboo_hedge',
                    },
                  ];
                  return groups.map((grp) => {
                    const items = publicDefs.filter((s) => grp.match(s.id));
                    const newCount = items.filter(
                      (s) => s.unlockTier <= cityTier && newUnlockSet.has(s.id),
                    ).length;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setPublicGroup(grp.id)}
                        className={`relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 text-left transition ${
                          newCount > 0
                            ? 'border-amber-300/80 bg-amber-500/15 ring-1 ring-amber-300/40 hover:bg-amber-500/20'
                            : 'border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                        }`}
                      >
                        {newCount > 0 && (
                          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                            MỚI ({newCount})
                          </span>
                        )}
                        <div className="mb-1.5 flex h-10 items-center justify-center rounded-lg border border-white/10 bg-slate-950/40 text-xl">
                          {grp.icon}
                        </div>
                        <span className="truncate text-xs font-bold text-white">
                          {grp.label}
                        </span>
                        <span className="mt-0.5 text-[10px] text-sky-100/70">
                          {items.length} công trình · {grp.desc}
                        </span>
                      </button>
                    );
                  });
                })()}
                {(selectedCategory !== 'service' || serviceGroup !== null) &&
                  (selectedCategory !== 'utility' || utilityGroup !== null) &&
                  (selectedCategory !== 'landmark' || publicGroup !== null) &&
                  getStructuresByCategory(selectedCategory)
                    .filter((st) => {
                      if (selectedCategory === 'utility' && utilityGroup) {
                        if (utilityGroup === 'power')
                          return st.id.includes('power') || st.id.includes('solar');
                        if (utilityGroup === 'water')
                          return (
                            st.id.includes('water') ||
                            st.id.includes('pump') ||
                            st.id.includes('lake')
                          );
                        return st.id.includes('waste');
                      }
                      if (selectedCategory === 'landmark' && publicGroup) {
                        if (publicGroup === 'park')
                          return st.id === 'banyan_square' || st.id === 'fountain_plaza';
                        if (publicGroup === 'sport')
                          return st.id === 'mini_football' || st.id === 'stadium_vn';
                        if (publicGroup === 'civic')
                          return st.id === 'ubnd_ward' || st.id === 'city_hall_vn';
                        if (publicGroup === 'reward')
                          return (
                            st.id === 'ben_thanh_market' ||
                            st.id === 'dragon_bridge' ||
                            st.id === 'landmark_81'
                          );
                        if (publicGroup === 'religion')
                          return (
                            st.id === 'one_pillar_pagoda' ||
                            st.id === 'village_communal_house'
                          );
                        return st.id === 'bamboo_hedge';
                      }
                      if (selectedCategory !== 'service' || !serviceGroup) return true;
                      if (serviceGroup === 'fire') return st.id.includes('fire');
                      if (serviceGroup === 'education')
                        return st.id.includes('school') || st.id.includes('university');
                      if (serviceGroup === 'health')
                        return st.id.includes('clinic') || st.id.includes('hospital');
                      if (serviceGroup === 'police') return st.id.includes('police');
                      return (
                        st.id.includes('park') ||
                        st.id.includes('lotus') ||
                        st.id.includes('market')
                      );
                    })
                    .map((st) => {
                  const locked = st.unlockTier > cityTier;
                  const isNew = !locked && newUnlockSet.has(st.id);
                  const isTutTarget = !locked && tutorialHighlight?.itemId === st.id;
                  const reqText = locked
                    ? getUnlockRequirementText(st.unlockTier)
                    : '';
                  const selected =
                    !locked &&
                    activeTool.kind === 'structure' &&
                    activeTool.defId === st.id;
                  const affordable = budget >= st.cost;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-disabled={locked}
                      title={
                        locked
                          ? `🔒 Mở khóa ở ${reqText}`
                          : `${st.name} (${st.width}×${st.height}) — ${st.description}`
                      }
                      onClick={() => {
                        if (locked) return;
                        if (isNew) onAcknowledgeUnlock(st.id);
                        chooseTool({ kind: 'structure', defId: st.id });
                      }}
                      className={`relative flex w-40 shrink-0 flex-col items-start rounded-xl border p-2 text-left transition ${
                        locked
                          ? 'cursor-not-allowed border-white/10 bg-slate-950/60 opacity-65'
                          : isTutTarget
                            ? 'cursor-pointer border-amber-300 bg-amber-400/25 shadow-xl shadow-amber-500/25 ring-4 ring-amber-300/75'
                            : selected
                              ? 'cursor-pointer border-emerald-400 bg-emerald-500/20'
                              : isNew
                                ? 'cursor-pointer border-amber-300 bg-amber-500/15 shadow-lg shadow-amber-500/15 ring-1 ring-amber-300/50 hover:bg-amber-500/25'
                                : 'cursor-pointer border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10'
                      }`}
                    >
                      {locked && (
                        <span
                          className="absolute right-1.5 top-1.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
                          title={`Mở khóa ở ${reqText}`}
                        >
                          🔒 C{st.unlockTier}
                        </span>
                      )}
                      {isTutTarget ? (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-300 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-bounce">
                          CHỌN ▼
                        </span>
                      ) : isNew && (
                        <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow animate-pulse">
                          MỚI
                        </span>
                      )}
                      <div className="flex w-full items-center justify-between gap-1">
                        <StructureThumb defId={st.id} />
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                          {st.width}×{st.height}
                        </span>
                      </div>
                      <span className="mt-1 w-full truncate text-xs font-bold text-white">
                        {st.name}
                      </span>
                      {locked ? (
                        <span className="w-full truncate text-[10px] font-semibold text-amber-200/90">
                          {reqText}
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-semibold ${
                            affordable ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {st.cost.toLocaleString('vi-VN')} VNĐ
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Tool Floating Hint Chip */}
      {activeToolLabel && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 -translate-x-1/2">
          <div className="rounded-full border border-white/25 bg-slate-900/85 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
            {activeToolLabel}
            <span className="ml-2 text-white/45">· Esc để hủy</span>
          </div>
        </div>
      )}
    </>
  );
};
