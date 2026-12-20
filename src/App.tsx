import React, { useEffect, useRef, useState } from 'react';
import { AdvisorBar } from './components/AdvisorBar';
import { BuildMenu } from './components/BuildMenu';
import { GameCanvas, type GameCanvasHandle } from './components/GameCanvas';
import { GameHud } from './components/GameHud';
import { HeatmapBar } from './components/HeatmapBar';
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
import type { Tile } from './types/city';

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
        onRepairAll={repairAllDamaged}
      />
      <HeatmapBar
        activeHeatmap={activeHeatmap}
        onToggleHeatmap={toggleHeatmap}
      />
      <AdvisorBar
        region={activeRegion}
        onFocusTile={(x, y) => canvasRef.current?.focusOnTile(x, y)}
        onRepairAll={repairAllDamaged}
      />
      <BuildMenu
        budget={activeRegion.budget}
        cityTier={activeRegion.tier ?? 1}
        activeTool={activeTool}
        onSelectTool={setActiveTool}
      />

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
