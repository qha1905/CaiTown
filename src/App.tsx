import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvisorBar } from './components/AdvisorBar';
import { BuildMenu } from './components/BuildMenu';
import { CityOverviewModal, type OverviewTabId } from './components/CityOverviewModal';
import { GameCanvas, type GameCanvasHandle } from './components/GameCanvas';
import { GameHud } from './components/GameHud';
import { HeatmapBar } from './components/HeatmapBar';
import {
  InteractiveTutorial,
  computeTutorialStatus,
} from './components/InteractiveTutorial';
import { LevelUpModal } from './components/LevelUpModal';
import { type CameraViewportSnapshot } from './components/Minimap';
import { ProgressionModal } from './components/ProgressionModal';
import { QuickEditMenu } from './components/QuickEditMenu';
import { RegionSelector } from './components/RegionSelector';
import { SettingsModal } from './components/SettingsModal';
import { TileInspector } from './components/TileInspector';
import { GAME_CONFIG } from './config/gameConfig';
import { soundEngine } from './engine/soundEngine';
import { useGameStore } from './store/useGameStore';
import type { BuildCategoryId, Tile } from './types/city';

const TUTORIAL_DONE_PREFIX = 'caitown_tutorial_done_';
const NEW_UNLOCKS_PREFIX = 'caitown_new_unlocks_';
const STARTER_HIGHLIGHT_IDS = ['dirt', 'concrete', 'power_substation', 'water_tower'];

function readNewUnlocks(regionId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${NEW_UNLOCKS_PREFIX}${regionId}`);
    if (raw === null) return STARTER_HIGHLIGHT_IDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeNewUnlocks(regionId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`${NEW_UNLOCKS_PREFIX}${regionId}`, JSON.stringify(ids));
  } catch {
    // ignore storage quota errors
  }
}

export const App: React.FC = () => {
  const {
    regions,
    activeRegionId,
    activeTool,
    activeHeatmap,
    lastFeedback,
    quickEditMenu,
    movingQuickEdit,
    simulationSpeed,
    inspectedTileCoord,
    levelUpEvent,
    stormDamageEnabled,
    soundEnabled,
    dayNightMode,
    settingsOpen,
    lastSavedAt,
    setActiveTool,
    setActiveHeatmap,
    toggleHeatmap,
    setSimulationSpeed,
    togglePause,
    advanceDay,
    setInspectedTile,
    setStormDamageEnabled,
    setSoundEnabled,
    cycleDayNightMode,
    setSettingsOpen,
    repairStructureAt,
    repairAllDamaged,
    applyToolAtTile,
    openQuickEditMenu,
    closeQuickEditMenu,
    startMoveQuickEdit,
    cancelQuickEdit,
    moveStructureAt,
    deleteSelectedQuickEdit,
    clearFeedback,
    dismissLevelUp,
    saveActiveRegion,
    exportRegionJson,
    importRegionJson,
    returnToRegionSelector,
  } = useGameStore();
  const canvasRef = useRef<GameCanvasHandle | null>(null);
  const viewportRef = useRef<CameraViewportSnapshot>({
    camera: { offsetX: 0, offsetY: 0, zoom: GAME_CONFIG.defaultZoom },
    width: 1280,
    height: 720,
  });
  const [zoom, setZoom] = useState<number>(GAME_CONFIG.defaultZoom);
  const [hoveredTile, setHoveredTile] = useState<Tile | null>(null);
  const [showProgressionModal, setShowProgressionModal] = useState(false);
  const [overviewTab, setOverviewTab] = useState<OverviewTabId | null>(null);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [buildMenuOpen, setBuildMenuOpen] = useState(true);
  const [buildMenuCategory, setBuildMenuCategory] = useState<BuildCategoryId | null>(null);
  const [buildMenuOpenSignal, setBuildMenuOpenSignal] = useState(0);
  const [newlyUnlockedIds, setNewlyUnlockedIds] = useState<string[]>([]);

  // Activate interactive tutorial automatically for any new region that hasn't completed/dismissed it
  useEffect(() => {
    if (!activeRegionId) return;
    try {
      const done = window.localStorage.getItem(`${TUTORIAL_DONE_PREFIX}${activeRegionId}`) === '1';
      setTutorialActive(!done);
    } catch {
      setTutorialActive(false);
    }
    const stored = readNewUnlocks(activeRegionId);
    setNewlyUnlockedIds(stored);
    writeNewUnlocks(activeRegionId, stored);
  }, [activeRegionId]);

  // Highlight all newly unlocked items whenever the player levels up
  useEffect(() => {
    if (!activeRegionId || !levelUpEvent) return;
    const added = levelUpEvent.unlockedItems.map((item) => item.id);
    if (added.length === 0) return;
    setNewlyUnlockedIds((prev) => {
      const merged = Array.from(new Set([...prev, ...added]));
      writeNewUnlocks(activeRegionId, merged);
      return merged;
    });
  }, [activeRegionId, levelUpEvent]);

  const handleAcknowledgeUnlock = (id: string) => {
    if (!activeRegionId) return;
    setNewlyUnlockedIds((prev) => {
      if (!prev.includes(id)) return prev;
      const next = prev.filter((item) => item !== id);
      writeNewUnlocks(activeRegionId, next);
      return next;
    });
  };

  const handleMenuStateChange = useCallback(
    (menuOpen: boolean, category: BuildCategoryId | null) => {
      setBuildMenuOpen(menuOpen);
      setBuildMenuCategory(category);
    },
    [],
  );

  const handleDismissTutorial = () => {
    setTutorialActive(false);
    if (!activeRegionId) return;
    try {
      window.localStorage.setItem(`${TUTORIAL_DONE_PREFIX}${activeRegionId}`, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleOpenTutorial = () => {
    setTutorialActive(true);
    setBuildMenuOpenSignal((n) => n + 1);
  };

  useEffect(() => {
    if (!lastFeedback) return;
    const timer = window.setTimeout(() => {
      clearFeedback();
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [lastFeedback, clearFeedback]);

  // Decoupled simulation timer: 1 game month = 30s at 1x (1 day = 1s at 1x)
  useEffect(() => {
    if (!activeRegionId || simulationSpeed === 0) return;
    const dayDurationMs =
      (GAME_CONFIG.monthDurationSecondsAt1x * 1000) /
      GAME_CONFIG.daysPerMonth /
      simulationSpeed;
    const id = window.setInterval(() => {
      advanceDay();
    }, dayDurationMs);
    return () => window.clearInterval(id);
  }, [activeRegionId, simulationSpeed, advanceDay]);

  // Global Space shortcut to toggle Pause / Resume
  useEffect(() => {
    if (!activeRegionId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      togglePause();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRegionId, togglePause]);

  // Auto-save active region every 30s and before closing/refreshing the tab
  useEffect(() => {
    if (!activeRegionId) return;
    const intervalId = window.setInterval(() => {
      saveActiveRegion(true);
    }, 30_000);
    const onBeforeUnload = () => {
      saveActiveRegion(true);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [activeRegionId, saveActiveRegion]);

  const activeRegion = regions.find((r) => r.id === activeRegionId) ?? null;

  // Sync procedural rain ambience with active weather & audio toggle
  const currentWeather = activeRegion?.weather?.current ?? 'sunny';
  const currentWeatherIntensity = activeRegion?.weather?.intensity ?? 0;
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
    if (!activeRegionId || !soundEnabled) {
      soundEngine.stopRainLoop();
      return;
    }
    soundEngine.updateAmbientRain(currentWeather, currentWeatherIntensity);
  }, [activeRegionId, soundEnabled, currentWeather, currentWeatherIntensity]);

  // Unlock Web Audio on first user interaction in the viewport
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      soundEngine.stopRainLoop();
    };
  }, []);

  const tutorialStatus = useMemo(
    () =>
      tutorialActive && activeRegion
        ? computeTutorialStatus(activeRegion, buildMenuOpen, buildMenuCategory, activeTool)
        : null,
    [tutorialActive, activeRegion, buildMenuOpen, buildMenuCategory, activeTool],
  );

  if (!activeRegion) {
    return <RegionSelector />;
  }

  const inspectedTile =
    inspectedTileCoord &&
    activeRegion.tiles[inspectedTileCoord.y]?.[inspectedTileCoord.x]
      ? activeRegion.tiles[inspectedTileCoord.y][inspectedTileCoord.x]
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <GameCanvas
        ref={canvasRef}
        region={activeRegion}
        activeTool={activeTool}
        activeHeatmap={activeHeatmap}
        simulationSpeed={simulationSpeed}
        dayNightMode={dayNightMode}
        viewportRef={viewportRef}
        selectedQuickEdit={quickEditMenu?.target ?? null}
        movingQuickEdit={movingQuickEdit}
        onZoomChange={setZoom}
        onHoverTileChange={setHoveredTile}
        onApplyTool={(x, y, isDrag) => {
          applyToolAtTile(x, y, isDrag);
        }}
        onOpenQuickEditMenu={openQuickEditMenu}
        onMoveStructure={moveStructureAt}
        onCancelQuickEdit={cancelQuickEdit}
        onLightningFlash={() => soundEngine.playThunder()}
      />
      <GameHud
        region={activeRegion}
        zoom={zoom}
        simulationSpeed={simulationSpeed}
        dayNightMode={dayNightMode}
        viewportRef={viewportRef}
        hoveredTile={hoveredTile}
        stormDamageEnabled={stormDamageEnabled}
        onChangeSpeed={setSimulationSpeed}
        onCycleDayNight={cycleDayNightMode}
        onNavigateMinimap={(gx, gy) => canvasRef.current?.centerOnGrid(gx, gy)}
        onZoomIn={() => canvasRef.current?.zoomIn()}
        onZoomOut={() => canvasRef.current?.zoomOut()}
        onResetView={() => canvasRef.current?.resetView()}
        onBackToSelector={returnToRegionSelector}
        onOpenProgression={() => setShowProgressionModal(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenGuide={handleOpenTutorial}
        onOpenOverview={(tab) => setOverviewTab(tab)}
        onRepairAll={repairAllDamaged}
      />
      <HeatmapBar
        activeHeatmap={activeHeatmap}
        onToggleHeatmap={toggleHeatmap}
      />
      {!tutorialStatus && (
        <AdvisorBar
          region={activeRegion}
          onFocusTile={(x, y, category) => {
            canvasRef.current?.focusOnTile(x, y);
            if (category === 'traffic_jam') {
              setActiveHeatmap('traffic');
            } else if (category === 'severe_flood' || category === 'local_flood') {
              setActiveHeatmap('drainage');
            } else if (category === 'no_power') {
              setActiveHeatmap('power');
            } else if (category === 'no_water') {
              setActiveHeatmap('water');
            }
          }}
          onRepairAll={repairAllDamaged}
        />
      )}
      <BuildMenu
        budget={activeRegion.budget}
        cityTier={activeRegion.tier ?? 1}
        activeTool={activeTool}
        newlyUnlockedIds={newlyUnlockedIds}
        openSignal={buildMenuOpenSignal}
        tutorialHighlight={
          tutorialStatus && !tutorialStatus.isComplete
            ? {
                button: tutorialStatus.highlightButton,
                category: tutorialStatus.highlightCategory,
                itemId: tutorialStatus.highlightItemId,
              }
            : null
        }
        onMenuStateChange={handleMenuStateChange}
        onAcknowledgeUnlock={handleAcknowledgeUnlock}
        onSelectTool={setActiveTool}
      />

      {tutorialStatus && (
        <InteractiveTutorial
          status={tutorialStatus}
          onDismiss={handleDismissTutorial}
        />
      )}

      {overviewTab && (
        <CityOverviewModal
          region={activeRegion}
          initialTab={overviewTab}
          onClose={() => setOverviewTab(null)}
        />
      )}

      {showProgressionModal && (
        <ProgressionModal
          region={activeRegion}
          onClose={() => setShowProgressionModal(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          region={activeRegion}
          stormDamageEnabled={stormDamageEnabled}
          soundEnabled={soundEnabled}
          lastSavedAt={lastSavedAt}
          onToggleStormDamage={setStormDamageEnabled}
          onToggleSound={setSoundEnabled}
          onRepairAll={repairAllDamaged}
          onSaveNow={() => saveActiveRegion(false)}
          onExportJson={() => exportRegionJson(activeRegion.id)}
          onImportJson={(raw) => importRegionJson(raw, true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {levelUpEvent && (
        <LevelUpModal event={levelUpEvent} onClose={dismissLevelUp} />
      )}

      {inspectedTile && (
        <TileInspector
          region={activeRegion}
          tile={inspectedTile}
          onRepair={repairStructureAt}
          onClose={() => setInspectedTile(null)}
        />
      )}

      {quickEditMenu && (
        <QuickEditMenu
          menu={quickEditMenu}
          budget={activeRegion.budget}
          onStartMove={startMoveQuickEdit}
          onDelete={deleteSelectedQuickEdit}
          onClose={closeQuickEditMenu}
        />
      )}

      {lastFeedback && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-30 -translate-x-1/2">
          <div
            className={`rounded-full border px-4 py-1.5 text-xs font-bold shadow-xl backdrop-blur-md ${
              lastFeedback.tone === 'error'
                ? 'border-red-400/70 bg-red-950/90 text-red-200'
                : lastFeedback.tone === 'refund'
                  ? 'border-amber-300/70 bg-amber-950/90 text-amber-200'
                  : 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200'
            }`}
          >
            {lastFeedback.text}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
