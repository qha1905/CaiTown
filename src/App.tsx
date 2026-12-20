import React, { useRef, useState } from 'react';
import { GameCanvas, type GameCanvasHandle } from './components/GameCanvas';
import { GameHud } from './components/GameHud';
import { RegionSelector } from './components/RegionSelector';
import { GAME_CONFIG } from './config/gameConfig';
import { useGameStore } from './store/useGameStore';
import type { Tile } from './types/city';

export const App: React.FC = () => {
  const { regions, activeRegionId, returnToRegionSelector } = useGameStore();
  const canvasRef = useRef<GameCanvasHandle | null>(null);
  const [zoom, setZoom] = useState<number>(GAME_CONFIG.defaultZoom);
  const [hoveredTile, setHoveredTile] = useState<Tile | null>(null);

  const activeRegion = regions.find((r) => r.id === activeRegionId) ?? null;

  if (!activeRegion) {
    return <RegionSelector />;
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <GameCanvas
        ref={canvasRef}
        region={activeRegion}
        onZoomChange={setZoom}
        onHoverTileChange={setHoveredTile}
      />
      <GameHud
        region={activeRegion}
        zoom={zoom}
        hoveredTile={hoveredTile}
        onZoomIn={() => canvasRef.current?.zoomIn()}
        onZoomOut={() => canvasRef.current?.zoomOut()}
        onResetView={() => canvasRef.current?.resetView()}
        onBackToSelector={returnToRegionSelector}
      />
    </div>
  );
};

export default App;
