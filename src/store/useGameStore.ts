import { create } from 'zustand';
import {
  applyTool,
  deleteQuickEditTarget,
  moveStructure,
  type ActionResult,
  type QuickEditTarget,
} from '../engine/cityActions';
import { cycleDayNightMode as nextDayNightMode } from '../engine/dayNight';
import {
  checkTierUp,
  getTierDefinition,
  type TierDefinition,
  type TierUpResult,
  type UnlockableItem,
} from '../engine/progression';
import {
  advanceSimulationDay,
  computeMonthlyEconomy,
  computeRciDemand,
  recomputeUtilitiesAndServices,
} from '../engine/simulation';
import { soundEngine } from '../engine/soundEngine';
import {
  deleteRegionFromStorage,
  deserializeRegion,
  loadAllRegionsFromStorage,
  saveRegionToStorage,
  triggerRegionJsonDownload,
} from '../engine/persistence';
import { createRegion } from '../engine/terrainGenerator';
import { repairAllStructures, repairStructure } from '../engine/weather';
import type {
  BiomeId,
  CityTier,
  DayNightMode,
  HeatmapMode,
  RegionState,
  SimulationSpeed,
  ToolSelection,
} from '../types/city';

export interface ActionFeedback {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'refund';
}

export interface QuickEditMenuState {
  target: QuickEditTarget;
  screenX: number;
  screenY: number;
}

export interface LevelUpEvent {
  previousTier: CityTier;
  newTier: CityTier;
  tierDef: TierDefinition;
  unlockedItems: UnlockableItem[];
}

interface GameStoreState {
  regions: RegionState[];
  activeRegionId: string | null;
  activeTool: ToolSelection;
  activeHeatmap: HeatmapMode;
  lastFeedback: ActionFeedback | null;
  quickEditMenu: QuickEditMenuState | null;
  movingQuickEdit: QuickEditTarget | null;
  simulationSpeed: SimulationSpeed;
  lastNonZeroSpeed: 1 | 2 | 3;
  inspectedTileCoord: { x: number; y: number } | null;
  levelUpEvent: LevelUpEvent | null;
  stormDamageEnabled: boolean;
  soundEnabled: boolean;
  dayNightMode: DayNightMode;
  settingsOpen: boolean;
  lastSavedAt: number | null;
  createAndOpenRegion: (name: string, biome: BiomeId, seed?: number) => RegionState;
  createLinkedCity: (
    name: string,
    biome: BiomeId,
    parentRegionId: string,
    side: 'N' | 'E' | 'S' | 'W',
  ) => RegionState;
  openRegion: (id: string) => void;
  renameRegion: (id: string, newName: string) => boolean;
  deleteRegion: (id: string) => void;
  saveActiveRegion: (silent?: boolean) => boolean;
  exportRegionJson: (id?: string) => boolean;
  importRegionJson: (rawJson: string, openAfterImport?: boolean) => {
    ok: boolean;
    region?: RegionState;
    error?: string;
  };
  returnToRegionSelector: () => void;
  setActiveTool: (tool: ToolSelection) => void;
  setActiveHeatmap: (mode: HeatmapMode) => void;
  toggleHeatmap: (mode: Exclude<HeatmapMode, 'none'>) => void;
  setSimulationSpeed: (speed: SimulationSpeed) => void;
  togglePause: () => void;
  advanceDay: () => void;
  setInspectedTile: (coord: { x: number; y: number } | null) => void;
  setStormDamageEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setDayNightMode: (mode: DayNightMode) => void;
  cycleDayNightMode: () => void;
  setSettingsOpen: (open: boolean) => void;
  repairStructureAt: (x: number, y: number) => ActionResult;
  repairAllDamaged: () => { ok: boolean; repairedCount: number; cost: number; reason?: string };
  applyToolAtTile: (x: number, y: number, isDrag?: boolean) => ActionResult;
  openQuickEditMenu: (target: QuickEditTarget, screenX: number, screenY: number) => void;
  closeQuickEditMenu: () => void;
  startMoveQuickEdit: () => void;
  cancelQuickEdit: () => void;
  moveStructureAt: (fromX: number, fromY: number, toX: number, toY: number) => ActionResult;
  deleteSelectedQuickEdit: () => ActionResult;
  clearFeedback: () => void;
  dismissLevelUp: () => void;
}

let feedbackSeq = 1;

function toLevelUpEvent(tierUp: TierUpResult): LevelUpEvent | null {
  if (!tierUp.leveledUp) return null;
  return {
    previousTier: tierUp.previousTier,
    newTier: tierUp.newTier,
    tierDef: getTierDefinition(tierUp.newTier),
    unlockedItems: tierUp.unlockedItems,
  };
}

function syncRegionDerivedStats(region: RegionState): TierUpResult {
  recomputeUtilitiesAndServices(region);
  const econ = computeMonthlyEconomy(region);
  region.lastTaxIncome = econ.taxIncome;
  region.lastUpkeepCost = econ.upkeepCost;
  region.lastNetIncome = econ.netIncome;
  region.population = econ.population;
  region.rci = computeRciDemand(region);
  return checkTierUp(region);
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  regions: loadAllRegionsFromStorage(),
  activeRegionId: null,
  activeTool: { kind: 'none' },
  activeHeatmap: 'none',
  lastFeedback: null,
  quickEditMenu: null,
  movingQuickEdit: null,
  simulationSpeed: 1,
  lastNonZeroSpeed: 1,
  inspectedTileCoord: null,
  levelUpEvent: null,
  stormDamageEnabled: true,
  soundEnabled: true,
  dayNightMode: 'auto',
  settingsOpen: false,
  lastSavedAt: null,

  createAndOpenRegion: (name, biome, seed) => {
    const region = createRegion(name, biome, seed);
    region.stormDamageEnabled = true;
    syncRegionDerivedStats(region);
    region.updatedAt = Date.now();
    saveRegionToStorage(region);
    set((state) => ({
      regions: [region, ...state.regions],
      activeRegionId: region.id,
      activeTool: { kind: 'none' },
      activeHeatmap: 'none',
      lastFeedback: null,
      quickEditMenu: null,
      movingQuickEdit: null,
      inspectedTileCoord: null,
      levelUpEvent: null,
      simulationSpeed: 1,
      lastNonZeroSpeed: 1,
      stormDamageEnabled: true,
      lastSavedAt: region.updatedAt,
    }));
    return region;
  },

  createLinkedCity: (name, biome, parentRegionId, side) => {
    const opposite: Record<'N' | 'E' | 'S' | 'W', 'N' | 'E' | 'S' | 'W'> = {
      N: 'S',
      S: 'N',
      E: 'W',
      W: 'E',
    };
    const stampBorderRoadStub = (region: RegionState, edge: 'N' | 'E' | 'S' | 'W') => {
      const size = region.tiles.length;
      const mid = Math.floor(size / 2);
      const stubLen = Math.min(4, size);
      for (let i = 0; i < stubLen; i++) {
        const x = edge === 'W' ? i : edge === 'E' ? size - 1 - i : mid;
        const y = edge === 'N' ? i : edge === 'S' ? size - 1 - i : mid;
        const tile = region.tiles[y]?.[x];
        if (!tile || tile.structureAnchor || tile.elevation === 0) continue;
        tile.road = { type: 'asphalt', drainageLevel: 0 };
      }
    };

    const newCity = createRegion(name, biome);
    newCity.stormDamageEnabled = true;
    const parent = get().regions.find((r) => r.id === parentRegionId);
    const revSide = opposite[side];

    if (parent) {
      stampBorderRoadStub(parent, side);
      stampBorderRoadStub(newCity, revSide);
      parent.neighborLinks = [
        ...(parent.neighborLinks ?? []).filter((l) => l.side !== side),
        { side, targetRegionId: newCity.id, targetRegionName: newCity.name },
      ];
      newCity.neighborLinks = [
        { side: revSide, targetRegionId: parent.id, targetRegionName: parent.name },
      ];
      parent.updatedAt = Date.now();
      saveRegionToStorage(parent);
    }

    syncRegionDerivedStats(newCity);
    newCity.updatedAt = Date.now();
    saveRegionToStorage(newCity);

    set((state) => ({
      regions: [
        newCity,
        ...state.regions.map((r) => (parent && r.id === parent.id ? { ...parent } : r)),
      ],
      activeRegionId: newCity.id,
      activeTool: { kind: 'none' },
      activeHeatmap: 'none',
      lastFeedback: {
        id: Date.now(),
        text: parent
          ? `Đã lập thành phố mới "${newCity.name}" và nối đường liên tỉnh với "${parent.name}"!`
          : `Đã lập thành phố mới "${newCity.name}"!`,
        tone: 'success',
      },
      quickEditMenu: null,
      movingQuickEdit: null,
      inspectedTileCoord: null,
      levelUpEvent: null,
      simulationSpeed: 1,
      lastNonZeroSpeed: 1,
      stormDamageEnabled: true,
      lastSavedAt: newCity.updatedAt,
    }));
    return newCity;
  },

  openRegion: (id) => {
    const target = get().regions.find((r) => r.id === id);
    if (!target) return;
    set({
      activeRegionId: id,
      activeTool: { kind: 'none' },
      activeHeatmap: 'none',
      lastFeedback: null,
      quickEditMenu: null,
      movingQuickEdit: null,
      inspectedTileCoord: null,
      levelUpEvent: null,
      stormDamageEnabled: target.stormDamageEnabled ?? true,
      lastSavedAt: target.updatedAt,
    });
  },

  renameRegion: (id, newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return false;
    const { regions } = get();
    const idx = regions.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    const updated: RegionState = {
      ...regions[idx],
      name: trimmed,
      updatedAt: Date.now(),
    };
    saveRegionToStorage(updated);
    const nextRegions = regions.slice();
    nextRegions[idx] = updated;
    set({
      regions: nextRegions,
      lastSavedAt: updated.updatedAt,
      lastFeedback: {
        id: feedbackSeq++,
        text: `Đã đổi tên thành "${trimmed}"`,
        tone: 'success',
      },
    });
    return true;
  },

  deleteRegion: (id) => {
    deleteRegionFromStorage(id);
    set((state) => ({
      regions: state.regions.filter((r) => r.id !== id),
      activeRegionId: state.activeRegionId === id ? null : state.activeRegionId,
      inspectedTileCoord:
        state.activeRegionId === id ? null : state.inspectedTileCoord,
      levelUpEvent: state.activeRegionId === id ? null : state.levelUpEvent,
    }));
  },

  saveActiveRegion: (silent = true) => {
    const { activeRegionId, regions, stormDamageEnabled } = get();
    if (!activeRegionId) return false;
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return false;

    const now = Date.now();
    const updated: RegionState = {
      ...regions[idx],
      stormDamageEnabled,
      updatedAt: now,
    };
    const ok = saveRegionToStorage(updated);
    if (!ok) {
      if (!silent) {
        set({
          lastFeedback: {
            id: feedbackSeq++,
            text: 'Không thể lưu bản đồ (có thể bộ nhớ trình duyệt đã đầy).',
            tone: 'error',
          },
        });
      }
      return false;
    }

    const nextRegions = regions.slice();
    nextRegions[idx] = updated;
    set({
      regions: nextRegions,
      lastSavedAt: now,
      lastFeedback: silent
        ? get().lastFeedback
        : {
            id: feedbackSeq++,
            text: 'Đã lưu vùng đất vào trình duyệt',
            tone: 'success',
          },
    });
    return true;
  },

  exportRegionJson: (id) => {
    const { activeRegionId, regions, stormDamageEnabled } = get();
    const targetId = id ?? activeRegionId;
    if (!targetId) return false;
    const region = regions.find((r) => r.id === targetId);
    if (!region) return false;

    const isActive = targetId === activeRegionId;
    const effectiveStorm = isActive
      ? stormDamageEnabled
      : (region.stormDamageEnabled ?? true);
    try {
      triggerRegionJsonDownload(region, effectiveStorm);
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: `Đã xuất file JSON cho "${region.name}"`,
          tone: 'success',
        },
      });
      return true;
    } catch {
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: 'Xuất file JSON thất bại.',
          tone: 'error',
        },
      });
      return false;
    }
  },

  importRegionJson: (rawJson, openAfterImport = false) => {
    const result = deserializeRegion(rawJson);
    if (!result.ok) {
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: result.error,
          tone: 'error',
        },
      });
      return { ok: false, error: result.error };
    }

    const imported = result.region;
    const existingIds = new Set(get().regions.map((r) => r.id));
    if (existingIds.has(imported.id)) {
      imported.id = `reg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    imported.updatedAt = Date.now();
    saveRegionToStorage(imported);

    set((state) => ({
      regions: [imported, ...state.regions],
      activeRegionId: openAfterImport ? imported.id : state.activeRegionId,
      stormDamageEnabled: openAfterImport
        ? (imported.stormDamageEnabled ?? true)
        : state.stormDamageEnabled,
      lastSavedAt: imported.updatedAt,
      lastFeedback: {
        id: feedbackSeq++,
        text: `Đã nhập thành công "${imported.name}"`,
        tone: 'success',
      },
    }));
    return { ok: true, region: imported };
  },

  returnToRegionSelector: () => {
    get().saveActiveRegion(true);
    set({
      activeRegionId: null,
      activeTool: { kind: 'none' },
      activeHeatmap: 'none',
      lastFeedback: null,
      quickEditMenu: null,
      movingQuickEdit: null,
      inspectedTileCoord: null,
      levelUpEvent: null,
      settingsOpen: false,
    });
  },

  setActiveTool: (tool) => {
    set((state) => ({
      activeTool: tool,
      quickEditMenu: null,
      movingQuickEdit: null,
      inspectedTileCoord:
        tool.kind === 'inspect' ? state.inspectedTileCoord : null,
    }));
  },

  setActiveHeatmap: (mode) => set({ activeHeatmap: mode }),

  toggleHeatmap: (mode) =>
    set((state) => ({
      activeHeatmap: state.activeHeatmap === mode ? 'none' : mode,
    })),

  setSimulationSpeed: (speed) => {
    set((state) => ({
      simulationSpeed: speed,
      lastNonZeroSpeed: speed === 0 ? state.lastNonZeroSpeed : speed,
    }));
  },

  togglePause: () => {
    set((state) => ({
      simulationSpeed: state.simulationSpeed === 0 ? state.lastNonZeroSpeed : 0,
    }));
  },

  advanceDay: () => {
    const { activeRegionId, regions, stormDamageEnabled } = get();
    if (!activeRegionId) return;
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return;

    const target = regions[idx];
    const res = advanceSimulationDay(target, undefined, {
      stormsEnabled: stormDamageEnabled,
    });
    const tierUp = checkTierUp(target);

    const updatedRegions = regions.slice();
    updatedRegions[idx] = { ...target };

    let feedback = get().lastFeedback;
    if (res.damagedCount > 0) {
      feedback = {
        id: feedbackSeq++,
        text: `⛈️ Bão nhiệt đới làm hư hại nhẹ ${res.damagedCount} công trình (50% hiệu suất)`,
        tone: 'error',
      };
    } else if (res.monthEnded && res.summary) {
      const sign = res.summary.netIncome >= 0 ? '+' : '';
      feedback = {
        id: feedbackSeq++,
        text: `Tổng kết T${target.month}/${target.year}: ${sign}${res.summary.netIncome.toLocaleString('vi-VN')} VNĐ · Hạnh phúc ${res.summary.happiness}%`,
        tone: res.summary.netIncome >= 0 ? 'success' : 'error',
      };
    }

    const newLevelUp = toLevelUpEvent(tierUp);
    if (newLevelUp) {
      soundEngine.playLevelUp();
    }
    const levelUpEvent = newLevelUp ?? get().levelUpEvent;
    set({ regions: updatedRegions, lastFeedback: feedback, levelUpEvent });
  },

  setInspectedTile: (coord) => set({ inspectedTileCoord: coord }),

  setStormDamageEnabled: (enabled) => {
    const { activeRegionId, regions } = get();
    if (!activeRegionId) {
      set({ stormDamageEnabled: enabled });
      return;
    }
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) {
      set({ stormDamageEnabled: enabled });
      return;
    }
    const updated: RegionState = {
      ...regions[idx],
      stormDamageEnabled: enabled,
      updatedAt: Date.now(),
    };
    saveRegionToStorage(updated);
    const nextRegions = regions.slice();
    nextRegions[idx] = updated;
    set({
      regions: nextRegions,
      stormDamageEnabled: enabled,
      lastSavedAt: updated.updatedAt,
    });
  },

  setSoundEnabled: (enabled) => {
    soundEngine.setEnabled(enabled);
    set({ soundEnabled: enabled });
  },

  setDayNightMode: (mode) => set({ dayNightMode: mode }),

  cycleDayNightMode: () =>
    set((state) => ({ dayNightMode: nextDayNightMode(state.dayNightMode) })),

  setSettingsOpen: (open) => set({ settingsOpen: open }),

  repairStructureAt: (x, y) => {
    const { activeRegionId, regions } = get();
    if (!activeRegionId) return { ok: false };
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return { ok: false };

    const target = regions[idx];
    const result = repairStructure(target, x, y);
    if (result.ok) {
      syncRegionDerivedStats(target);
      const updatedRegions = regions.slice();
      updatedRegions[idx] = { ...target };
      set({
        regions: updatedRegions,
        lastFeedback: {
          id: feedbackSeq++,
          text: `🔧 Đã sửa chữa · -${(result.cost ?? 0).toLocaleString('vi-VN')} VNĐ`,
          tone: 'success',
        },
      });
    } else if (result.reason) {
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: result.reason,
          tone: 'error',
        },
      });
    }
    return result;
  },

  repairAllDamaged: () => {
    const { activeRegionId, regions } = get();
    if (!activeRegionId) return { ok: false, repairedCount: 0, cost: 0 };
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return { ok: false, repairedCount: 0, cost: 0 };

    const target = regions[idx];
    const result = repairAllStructures(target);
    if (result.ok) {
      syncRegionDerivedStats(target);
      const updatedRegions = regions.slice();
      updatedRegions[idx] = { ...target };
      set({
        regions: updatedRegions,
        lastFeedback: {
          id: feedbackSeq++,
          text: `🔧 Đã sửa ${result.repairedCount} công trình · -${result.cost.toLocaleString('vi-VN')} VNĐ`,
          tone: 'success',
        },
      });
    } else if (result.reason) {
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: result.reason,
          tone: 'error',
        },
      });
    }
    return result;
  },

  applyToolAtTile: (x, y, isDrag = false) => {
    const { activeRegionId, regions, activeTool } = get();
    if (!activeRegionId || activeTool.kind === 'none') {
      return { ok: false };
    }

    if (activeTool.kind === 'inspect') {
      if (!isDrag) {
        set({ inspectedTileCoord: { x, y } });
      }
      return { ok: true };
    }

    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return { ok: false };

    const target = regions[idx];
    const result = applyTool(target, activeTool, x, y);

    if (result.ok) {
      const tierUp = syncRegionDerivedStats(target);
      const updatedRegions = regions.slice();
      updatedRegions[idx] = { ...target };

      let feedback: ActionFeedback | null = null;
      if (result.refund && result.refund > 0) {
        soundEngine.playBulldoze();
        feedback = {
          id: feedbackSeq++,
          text: `Đã phá dỡ · Hoàn ${result.refund.toLocaleString('vi-VN')} VNĐ (50%)`,
          tone: 'refund',
        };
      } else {
        soundEngine.playPlace(isDrag);
        if (!isDrag && result.cost && result.cost > 0) {
          feedback = {
            id: feedbackSeq++,
            text: `-${result.cost.toLocaleString('vi-VN')} VNĐ`,
            tone: 'success',
          };
        }
      }

      const newLevelUp = toLevelUpEvent(tierUp);
      if (newLevelUp) {
        soundEngine.playLevelUp();
      }

      set({
        regions: updatedRegions,
        lastFeedback: feedback ?? get().lastFeedback,
        levelUpEvent: newLevelUp ?? get().levelUpEvent,
      });
    } else if (!isDrag && result.reason) {
      soundEngine.playError();
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: result.reason,
          tone: 'error',
        },
      });
    }

    return result;
  },

  openQuickEditMenu: (target, screenX, screenY) => {
    set({
      quickEditMenu: { target, screenX, screenY },
      movingQuickEdit: null,
    });
  },

  closeQuickEditMenu: () => set({ quickEditMenu: null }),

  startMoveQuickEdit: () => {
    const menu = get().quickEditMenu;
    if (!menu || !menu.target.canMove) return;
    set({
      quickEditMenu: null,
      movingQuickEdit: menu.target,
    });
  },

  cancelQuickEdit: () => {
    set({ quickEditMenu: null, movingQuickEdit: null });
  },

  moveStructureAt: (fromX, fromY, toX, toY) => {
    const { activeRegionId, regions } = get();
    if (!activeRegionId) return { ok: false };
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return { ok: false };

    const target = regions[idx];
    const result = moveStructure(target, fromX, fromY, toX, toY);

    if (result.ok) {
      soundEngine.playPlace(false);
      syncRegionDerivedStats(target);
      const updatedRegions = regions.slice();
      updatedRegions[idx] = { ...target };
      set({
        regions: updatedRegions,
        quickEditMenu: null,
        movingQuickEdit: null,
        lastFeedback: {
          id: feedbackSeq++,
          text: `Đã di chuyển · -${(result.cost ?? 0).toLocaleString('vi-VN')} VNĐ (10%)`,
          tone: 'success',
        },
      });
    } else if (result.reason) {
      soundEngine.playError();
      set({
        lastFeedback: {
          id: feedbackSeq++,
          text: result.reason,
          tone: 'error',
        },
      });
    }
    return result;
  },

  deleteSelectedQuickEdit: () => {
    const { activeRegionId, regions, quickEditMenu } = get();
    if (!activeRegionId || !quickEditMenu) return { ok: false };
    const idx = regions.findIndex((r) => r.id === activeRegionId);
    if (idx === -1) return { ok: false };

    const target = regions[idx];
    const result = deleteQuickEditTarget(
      target,
      quickEditMenu.target.x,
      quickEditMenu.target.y,
    );
    if (result.ok) {
      soundEngine.playBulldoze();
      const tierUp = syncRegionDerivedStats(target);
      const newLevelUp = toLevelUpEvent(tierUp);
      if (newLevelUp) {
        soundEngine.playLevelUp();
      }
      const updatedRegions = regions.slice();
      updatedRegions[idx] = { ...target };
      set({
        regions: updatedRegions,
        quickEditMenu: null,
        movingQuickEdit: null,
        levelUpEvent: newLevelUp ?? get().levelUpEvent,
        lastFeedback: {
          id: feedbackSeq++,
          text: `Đã phá dỡ · Hoàn ${(result.refund ?? 0).toLocaleString('vi-VN')} VNĐ (50%)`,
          tone: 'refund',
        },
      });
    }
    return result;
  },

  clearFeedback: () => set({ lastFeedback: null }),

  dismissLevelUp: () => set({ levelUpEvent: null }),
}));
