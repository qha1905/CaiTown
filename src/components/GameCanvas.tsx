import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import {
  getDragSelectionTiles,
  getMoveStructurePreview,
  getMultiTilePlacementPreview,
  getPlacementPreview,
  getQuickEditTarget,
  type QuickEditTarget,
} from '../engine/cityActions';
import {
  DAY_NIGHT_CYCLE_SECONDS,
  computeLightingState,
  getTargetTimeForMode,
  stepTimeOfDayToward,
} from '../engine/dayNight';
import {
  centerCameraOnGrid,
  pickTileAtScreen,
  zoomAtPoint,
} from '../engine/isoProjection';
import { stepVehicles } from '../engine/traffic';
import { renderTerrain } from '../renderer/terrainRenderer';
import type { CameraViewportSnapshot } from './Minimap';
import type {
  CameraState,
  DayNightMode,
  HeatmapMode,
  RegionState,
  SimulationSpeed,
  Tile,
  ToolSelection,
  Vehicle,
} from '../types/city';

const LONG_PRESS_MS = 450;
const LONG_PRESS_CANCEL_PX = 10;

export interface GameCanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusOnTile: (x: number, y: number) => void;
  centerOnGrid: (gx: number, gy: number) => void;
}

interface GameCanvasProps {
  region: RegionState;
  activeTool: ToolSelection;
  activeHeatmap: HeatmapMode;
  simulationSpeed: SimulationSpeed;
  dayNightMode: DayNightMode;
  viewportRef?: React.MutableRefObject<CameraViewportSnapshot>;
  selectedQuickEdit: QuickEditTarget | null;
  movingQuickEdit: QuickEditTarget | null;
  onZoomChange: (zoom: number) => void;
  onHoverTileChange: (tile: Tile | null) => void;
  onApplyTool: (x: number, y: number, isDrag: boolean) => void;
  onOpenQuickEditMenu: (target: QuickEditTarget, screenX: number, screenY: number) => void;
  onMoveStructure: (fromX: number, fromY: number, toX: number, toY: number) => void;
  onCancelQuickEdit: () => void;
  onLightningFlash?: () => void;
}

interface LongPressState {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  startedAt: number;
  target: QuickEditTarget;
  activated: boolean;
  draggedToNewTile: boolean;
}

export const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(
  (
    {
      region,
      activeTool,
      activeHeatmap,
      simulationSpeed,
      dayNightMode,
      viewportRef,
      selectedQuickEdit,
      movingQuickEdit,
      onZoomChange,
      onHoverTileChange,
      onApplyTool,
      onOpenQuickEditMenu,
      onMoveStructure,
      onCancelQuickEdit,
      onLightningFlash,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const cameraRef = useRef<CameraState>({ offsetX: 0, offsetY: 0, zoom: GAME_CONFIG.defaultZoom });
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1280, height: 720 });
    const hoveredRef = useRef<Tile | null>(null);
    const vehiclesRef = useRef<Vehicle[]>([]);
    const autoTimeOfDayRef = useRef<number>(0.46); // Start in pleasant sunlit morning/day
    const displayTimeOfDayRef = useRef<number>(0.46);
    const lastLightningCycleRef = useRef<number>(-1);
    const keysRef = useRef<Set<string>>(new Set());
    const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
      active: false,
      lastX: 0,
      lastY: 0,
    });
    const paintDragRef = useRef<{
      active: boolean;
      start: { x: number; y: number } | null;
      end: { x: number; y: number } | null;
    }>({
      active: false,
      start: null,
      end: null,
    });
    /** Pending first corner for 2-click line (road/bridge) or rectangle (zone/bulldoze) selection. */
    const anchorRef = useRef<{ x: number; y: number } | null>(null);
    const longPressRef = useRef<LongPressState | null>(null);
    const longPressTimerRef = useRef<number | null>(null);

    const regionRef = useRef<RegionState>(region);
    regionRef.current = region;
    const toolRef = useRef<ToolSelection>(activeTool);
    toolRef.current = activeTool;
    const heatmapRef = useRef<HeatmapMode>(activeHeatmap);
    heatmapRef.current = activeHeatmap;
    const speedRef = useRef<SimulationSpeed>(simulationSpeed);
    speedRef.current = simulationSpeed;
    const dayNightModeRef = useRef<DayNightMode>(dayNightMode);
    dayNightModeRef.current = dayNightMode;
    const viewportOutRef = useRef(viewportRef);
    viewportOutRef.current = viewportRef;
    const onLightningFlashRef = useRef(onLightningFlash);
    onLightningFlashRef.current = onLightningFlash;
    const selectedQuickEditRef = useRef<QuickEditTarget | null>(selectedQuickEdit);
    selectedQuickEditRef.current = selectedQuickEdit;
    const movingQuickEditRef = useRef<QuickEditTarget | null>(movingQuickEdit);
    movingQuickEditRef.current = movingQuickEdit;
    const onApplyToolRef = useRef(onApplyTool);
    onApplyToolRef.current = onApplyTool;
    const onOpenQuickEditMenuRef = useRef(onOpenQuickEditMenu);
    onOpenQuickEditMenuRef.current = onOpenQuickEditMenu;
    const onMoveStructureRef = useRef(onMoveStructure);
    onMoveStructureRef.current = onMoveStructure;
    const onCancelQuickEditRef = useRef(onCancelQuickEdit);
    onCancelQuickEditRef.current = onCancelQuickEdit;

    const clearLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressRef.current = null;
    };

    const applyZoomChange = (nextCamera: CameraState) => {
      const prevZoom = cameraRef.current.zoom;
      cameraRef.current = nextCamera;
      if (Math.abs(nextCamera.zoom - prevZoom) > 0.001) {
        onZoomChange(nextCamera.zoom);
      }
    };

    const centerOnMap = () => {
      const { width, height } = sizeRef.current;
      const mid = (regionRef.current.tiles.length - 1) / 2;
      const centered = centerCameraOnGrid(
        mid,
        mid,
        width,
        height,
        GAME_CONFIG.defaultZoom,
        1.5,
      );
      cameraRef.current = centered;
      onZoomChange(centered.zoom);
    };

    const focusOnTile = (x: number, y: number) => {
      const { width, height } = sizeRef.current;
      const tile = regionRef.current.tiles[y]?.[x];
      const elev = tile ? (tile.elevation === 0 ? 0 : tile.elevation) : 1;
      const targetZoom = Math.max(cameraRef.current.zoom, 1.15);
      const centered = centerCameraOnGrid(x, y, width, height, targetZoom, elev);
      cameraRef.current = centered;
      onZoomChange(centered.zoom);
    };

    const centerOnGridKeepZoom = (gx: number, gy: number) => {
      const { width, height } = sizeRef.current;
      const centered = centerCameraOnGrid(gx, gy, width, height, cameraRef.current.zoom, 1.2);
      cameraRef.current = centered;
    };

    useImperativeHandle(ref, () => ({
      zoomIn: () => {
        const { width, height } = sizeRef.current;
        applyZoomChange(zoomAtPoint(cameraRef.current, width / 2, height / 2, cameraRef.current.zoom * 1.2));
      },
      zoomOut: () => {
        const { width, height } = sizeRef.current;
        applyZoomChange(zoomAtPoint(cameraRef.current, width / 2, height / 2, cameraRef.current.zoom / 1.2));
      },
      resetView: centerOnMap,
      focusOnTile,
      centerOnGrid: centerOnGridKeepZoom,
    }));

    // Re-center and reset traffic whenever the active region changes.
    useEffect(() => {
      centerOnMap();
      vehiclesRef.current = [];
      hoveredRef.current = null;
      anchorRef.current = null;
      onHoverTileChange(null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [region.id]);

    // Clear pending 2-click anchor when switching tools.
    useEffect(() => {
      anchorRef.current = null;
    }, [activeTool.kind]);

    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resize = () => {
        const rect = container.getBoundingClientRect();
        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const prevW = sizeRef.current.width;
        const prevH = sizeRef.current.height;
        sizeRef.current = { width, height };

        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (cameraRef.current.offsetX === 0 && cameraRef.current.offsetY === 0) {
          centerOnMap();
        } else {
          // Keep current center anchored on window resize.
          cameraRef.current = {
            ...cameraRef.current,
            offsetX: cameraRef.current.offsetX + (width - prevW) / 2,
            offsetY: cameraRef.current.offsetY + (height - prevH) / 2,
          };
        }
      };

      const observer = new ResizeObserver(resize);
      observer.observe(container);
      resize();

      // Keyboard WASD / Arrow panning + Escape to cancel Quick Edit
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          if (anchorRef.current) {
            anchorRef.current = null;
          }
          if (longPressRef.current || selectedQuickEditRef.current || movingQuickEditRef.current) {
            clearLongPress();
            onCancelQuickEditRef.current();
          }
          return;
        }
        const key = e.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
          keysRef.current.add(key);
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysRef.current.delete(e.key.toLowerCase());
      };
      const onBlur = () => {
        keysRef.current.clear();
        dragRef.current.active = false;
        clearLongPress();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);

      let rafId = 0;
      let lastTime = performance.now();

      const frame = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const keys = keysRef.current;
        if (keys.size > 0) {
          let dx = 0;
          let dy = 0;
          if (keys.has('w') || keys.has('arrowup')) dy += 1;
          if (keys.has('s') || keys.has('arrowdown')) dy -= 1;
          if (keys.has('a') || keys.has('arrowleft')) dx += 1;
          if (keys.has('d') || keys.has('arrowright')) dx -= 1;
          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            const speed = GAME_CONFIG.panSpeedPx * dt;
            cameraRef.current = {
              ...cameraRef.current,
              offsetX: cameraRef.current.offsetX + (dx / len) * speed,
              offsetY: cameraRef.current.offsetY + (dy / len) * speed,
            };
          }
        }

        const { width, height } = sizeRef.current;
        const hovered = hoveredRef.current
          ? { x: hoveredRef.current.x, y: hoveredRef.current.y }
          : null;
        const lp = longPressRef.current;
        const menuTarget = selectedQuickEditRef.current;
        const activeMove =
          movingQuickEditRef.current ??
          (lp && lp.activated && lp.target.canMove ? lp.target : null);

        const paintDrag = paintDragRef.current;
        const anchor = anchorRef.current;
        let preview =
          paintDrag.active && paintDrag.start && paintDrag.end
            ? getMultiTilePlacementPreview(
                regionRef.current,
                toolRef.current,
                getDragSelectionTiles(toolRef.current, paintDrag.start, paintDrag.end),
              )
            : anchor && hovered && canDragTool(toolRef.current)
              ? getMultiTilePlacementPreview(
                  regionRef.current,
                  toolRef.current,
                  getDragSelectionTiles(toolRef.current, anchor, hovered),
                )
              : getPlacementPreview(regionRef.current, toolRef.current, hovered);
        let liftedStructureAnchor: { x: number; y: number } | null = null;
        let ghostStructure: {
          defId: string;
          originX: number;
          originY: number;
          width: number;
          height: number;
          valid: boolean;
        } | null = null;
        let selectedHighlight: { x: number; y: number; width: number; height: number } | null =
          null;
        let longPressIndicator: {
          x: number;
          y: number;
          progress: number;
          canMove: boolean;
        } | null = null;

        if (activeMove && activeMove.structureAnchor && activeMove.structureDefId) {
          liftedStructureAnchor = activeMove.structureAnchor;
          if (hovered) {
            const movePreview = getMoveStructurePreview(
              regionRef.current,
              activeMove.structureAnchor,
              hovered,
            );
            if (movePreview) {
              preview = movePreview;
              if (
                hovered.x !== activeMove.structureAnchor.x ||
                hovered.y !== activeMove.structureAnchor.y
              ) {
                ghostStructure = {
                  defId: activeMove.structureDefId,
                  originX: hovered.x,
                  originY: hovered.y,
                  width: activeMove.width,
                  height: activeMove.height,
                  valid: movePreview.valid,
                };
              }
            }
          }
        } else if (menuTarget) {
          selectedHighlight = {
            x: menuTarget.x,
            y: menuTarget.y,
            width: menuTarget.width,
            height: menuTarget.height,
          };
          if (menuTarget.canMove && menuTarget.structureAnchor) {
            liftedStructureAnchor = menuTarget.structureAnchor;
          }
        } else if (lp && lp.activated && !lp.target.canMove) {
          selectedHighlight = {
            x: lp.target.x,
            y: lp.target.y,
            width: lp.target.width,
            height: lp.target.height,
          };
        }

        if (lp && !lp.activated) {
          const rect = canvas.getBoundingClientRect();
          const progress = (now - lp.startedAt) / LONG_PRESS_MS;
          longPressIndicator = {
            x: lp.clientX - rect.left,
            y: lp.clientY - rect.top,
            progress,
            canMove: lp.target.canMove,
          };
        }

        if (speedRef.current > 0) {
          vehiclesRef.current = stepVehicles(
            vehiclesRef.current,
            regionRef.current,
            dt * speedRef.current,
          );
          autoTimeOfDayRef.current =
            (autoTimeOfDayRef.current + (dt / DAY_NIGHT_CYCLE_SECONDS)) % 1;
        }

        // Smooth transition toward active Day/Night mode target
        const targetTime = getTargetTimeForMode(
          dayNightModeRef.current,
          autoTimeOfDayRef.current,
        );
        displayTimeOfDayRef.current = stepTimeOfDayToward(
          displayTimeOfDayRef.current,
          targetTime,
          dt,
          dayNightModeRef.current === 'auto' ? 0.5 : 0.75,
        );
        const lighting = computeLightingState(displayTimeOfDayRef.current);

        // Sync viewport snapshot for real-time Minimap without React re-renders
        const outRef = viewportOutRef.current;
        if (outRef) {
          outRef.current = {
            camera: cameraRef.current,
            width,
            height,
          };
        }

        // Fire thunder audio once per visual storm lightning flash cycle (matches terrainRenderer)
        const timeSec = now / 1000;
        if (regionRef.current.weather?.current === 'storm') {
          const cycleIndex = Math.floor(timeSec / 6.8);
          const cycleOffset = timeSec % 6.8;
          if (cycleOffset < 0.16 && cycleIndex !== lastLightningCycleRef.current) {
            lastLightningCycleRef.current = cycleIndex;
            onLightningFlashRef.current?.();
          }
        } else {
          lastLightningCycleRef.current = -1;
        }

        const tool = toolRef.current;
        const isRoadTool =
          tool.kind === 'road' || tool.kind === 'bridge' || tool.kind === 'drain';
        const isPowerTool =
          tool.kind === 'power_line' ||
          (tool.kind === 'structure' &&
            (tool.defId === 'power_substation' || tool.defId === 'solar_plant'));
        const isWaterTool =
          tool.kind === 'water_pipe' ||
          (tool.kind === 'structure' && tool.defId === 'water_tower');

        const effectiveHeatmap: HeatmapMode =
          heatmapRef.current !== 'none'
            ? heatmapRef.current
            : isPowerTool
              ? 'power'
              : isWaterTool
                ? 'water'
                : isRoadTool
                  ? 'traffic'
                  : 'none';
        const hideBuildings =
          isRoadTool ||
          isWaterTool ||
          isPowerTool ||
          effectiveHeatmap === 'traffic' ||
          effectiveHeatmap === 'power' ||
          effectiveHeatmap === 'water' ||
          effectiveHeatmap === 'drainage';
        const showWaterPipes = isWaterTool || effectiveHeatmap === 'water';

        renderTerrain(ctx, width, height, regionRef.current, cameraRef.current, {
          timeSec,
          hoveredTile: hovered,
          heatmapMode: effectiveHeatmap,
          hideBuildings,
          showWaterPipes,
          vehicles: vehiclesRef.current,
          preview,
          isBulldozePreview: !activeMove && toolRef.current.kind === 'bulldoze',
          liftedStructureAnchor,
          ghostStructure,
          selectedHighlight,
          longPressIndicator,
          lighting,
        });

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(rafId);
        clearLongPress();
        observer.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getTileFromClientPoint = (clientX: number, clientY: number): Tile | null => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return pickTileAtScreen(sx, sy, regionRef.current.tiles, cameraRef.current);
    };

    const updateHoverFromPointer = (clientX: number, clientY: number): Tile | null => {
      const tile = getTileFromClientPoint(clientX, clientY);
      const prev = hoveredRef.current;
      if (tile?.x !== prev?.x || tile?.y !== prev?.y) {
        hoveredRef.current = tile;
        onHoverTileChange(tile);
      }
      return tile;
    };

    const canDragTool = (tool: ToolSelection): boolean =>
      tool.kind === 'bulldoze' ||
      tool.kind === 'road' ||
      tool.kind === 'bridge' ||
      tool.kind === 'zone' ||
      tool.kind === 'embankment' ||
      tool.kind === 'drain' ||
      tool.kind === 'power_line' ||
      tool.kind === 'water_pipe' ||
      tool.kind === 'canal';

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      // Right-click (2) or middle-click (1) pans the camera (and cancels menu-move on right click).
      if (e.button === 1 || e.button === 2) {
        if (e.button === 2 && (movingQuickEditRef.current || selectedQuickEditRef.current)) {
          onCancelQuickEditRef.current();
          return;
        }
        e.preventDefault();
        clearLongPress();
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // If in menu-triggered Move mode, left-click / tap places the structure at the destination.
      if (e.button === 0 && movingQuickEditRef.current) {
        e.preventDefault();
        const tile = updateHoverFromPointer(e.clientX, e.clientY);
        const moving = movingQuickEditRef.current;
        if (tile && moving.structureAnchor) {
          if (tile.x === moving.structureAnchor.x && tile.y === moving.structureAnchor.y) {
            onCancelQuickEditRef.current();
          } else {
            onMoveStructureRef.current(
              moving.structureAnchor.x,
              moving.structureAnchor.y,
              tile.x,
              tile.y,
            );
          }
        } else {
          onCancelQuickEditRef.current();
        }
        return;
      }

      // When no build tool is active, left-click/touch on a built tile starts 450ms long-press Quick Edit.
      if (e.button === 0 && toolRef.current.kind === 'none') {
        const tile = updateHoverFromPointer(e.clientX, e.clientY);
        const target = tile ? getQuickEditTarget(regionRef.current, tile.x, tile.y) : null;
        if (target) {
          e.preventDefault();
          clearLongPress();
          const state: LongPressState = {
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            startX: e.clientX,
            startY: e.clientY,
            clientX: e.clientX,
            clientY: e.clientY,
            startedAt: performance.now(),
            target,
            activated: false,
            draggedToNewTile: false,
          };
          longPressRef.current = state;
          e.currentTarget.setPointerCapture(e.pointerId);
          longPressTimerRef.current = window.setTimeout(() => {
            if (longPressRef.current === state) {
              state.activated = true;
              longPressTimerRef.current = null;
            }
          }, LONG_PRESS_MS);
          return;
        }

        // Empty tile with touch pans immediately.
        if (e.pointerType === 'touch') {
          e.preventDefault();
          dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }

      if (e.button === 0 && toolRef.current.kind !== 'none') {
        e.preventDefault();
        const tile = updateHoverFromPointer(e.clientX, e.clientY);
        if (tile) {
          if (canDragTool(toolRef.current)) {
            if (anchorRef.current) {
              const tiles = getDragSelectionTiles(toolRef.current, anchorRef.current, tile);
              anchorRef.current = null;
              tiles.forEach((coord, idx) => {
                onApplyToolRef.current(coord.x, coord.y, idx > 0);
              });
            } else {
              paintDragRef.current = {
                active: true,
                start: { x: tile.x, y: tile.y },
                end: { x: tile.x, y: tile.y },
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          } else {
            onApplyToolRef.current(tile.x, tile.y, false);
          }
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const lp = longPressRef.current;
      if (lp && lp.pointerId === e.pointerId) {
        lp.clientX = e.clientX;
        lp.clientY = e.clientY;
        const tile = updateHoverFromPointer(e.clientX, e.clientY);
        if (!lp.activated) {
          const dist = Math.hypot(e.clientX - lp.startX, e.clientY - lp.startY);
          if (dist > LONG_PRESS_CANCEL_PX) {
            const wasTouch = lp.pointerType === 'touch';
            clearLongPress();
            if (wasTouch) {
              // Seamless fallback to touch pan if finger drags before 450ms.
              dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
            }
          }
          return;
        }
        // Long-press activated: track whether user dragged a movable structure onto a different tile.
        if (
          lp.target.canMove &&
          tile &&
          lp.target.structureAnchor &&
          (tile.x !== lp.target.structureAnchor.x || tile.y !== lp.target.structureAnchor.y)
        ) {
          lp.draggedToNewTile = true;
        }
        return;
      }

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        cameraRef.current = {
          ...cameraRef.current,
          offsetX: cameraRef.current.offsetX + dx,
          offsetY: cameraRef.current.offsetY + dy,
        };
      }
      const tile = updateHoverFromPointer(e.clientX, e.clientY);
      if (paintDragRef.current.active && tile && canDragTool(toolRef.current)) {
        paintDragRef.current.end = { x: tile.x, y: tile.y };
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const lp = longPressRef.current;
      if (lp && lp.pointerId === e.pointerId) {
        const wasActivated = lp.activated;
        const dragged = lp.draggedToNewTile;
        const target = lp.target;
        const releaseX = e.clientX;
        const releaseY = e.clientY;
        const releaseTile = getTileFromClientPoint(releaseX, releaseY);
        clearLongPress();
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (wasActivated) {
          if (
            target.canMove &&
            dragged &&
            target.structureAnchor &&
            releaseTile &&
            (releaseTile.x !== target.structureAnchor.x ||
              releaseTile.y !== target.structureAnchor.y)
          ) {
            onMoveStructureRef.current(
              target.structureAnchor.x,
              target.structureAnchor.y,
              releaseTile.x,
              releaseTile.y,
            );
          } else {
            onOpenQuickEditMenuRef.current(target, releaseX, releaseY);
          }
        }
      }

      if (dragRef.current.active) {
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }
      if (paintDragRef.current.active) {
        const { start, end } = paintDragRef.current;
        paintDragRef.current = { active: false, start: null, end: null };
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (start && end && canDragTool(toolRef.current)) {
          if (start.x === end.x && start.y === end.y) {
            // First click: set anchor so moving to a 2nd tile previews & clicking commits the full line/rectangle.
            anchorRef.current = { x: start.x, y: start.y };
          } else {
            anchorRef.current = null;
            const tiles = getDragSelectionTiles(toolRef.current, start, end);
            tiles.forEach((coord, idx) => {
              onApplyToolRef.current(coord.x, coord.y, idx > 0);
            });
          }
        }
      }
    };

    const handlePointerLeave = () => {
      if (hoveredRef.current !== null) {
        hoveredRef.current = null;
        onHoverTileChange(null);
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      applyZoomChange(zoomAtPoint(cameraRef.current, sx, sy, cameraRef.current.zoom * factor));
    };

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onWheel={handleWheel}
          className="block h-full w-full cursor-crosshair touch-none"
        />
      </div>
    );
  },
);

GameCanvas.displayName = 'GameCanvas';
