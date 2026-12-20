export type BiomeId = 'bac_bo' | 'mien_tay' | 'ven_song' | 'mien_trung';

export type Elevation = 0 | 1 | 2 | 3;

export type TerrainSurface =
  | 'deep_water'
  | 'river'
  | 'sand'
  | 'alluvial'
  | 'grass'
  | 'meadow'
  | 'highland';

export type ZoneType = 'residential' | 'commercial' | 'industrial';

export interface Tile {
  x: number;
  y: number;
  elevation: Elevation;
  surface: TerrainSurface;
  waterAccumulation: number;
  /** Deterministic variation value in [0, 1) for rendering foliage, ripples, and texture. */
  variant: number;
  /** Optional flags reserved for subsequent gameplay systems. */
  road?: boolean;
  zone?: ZoneType;
  structureAnchor?: { x: number; y: number };
}

export interface CameraState {
  offsetX: number;
  offsetY: number;
  zoom: number;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  subtitle: string;
  description: string;
  weatherRiskLabel: string;
  tags: string[];
  accentColor: string;
  palette: {
    waterDeep: string;
    waterShallow: string;
    waterFoam: string;
    lowLandTop: string;
    lowLandAlt: string;
    plainsTop: string;
    plainsAlt: string;
    hillTop: string;
    hillAlt: string;
    cliffLeft: string;
    cliffRight: string;
    cliffDarkLeft: string;
    cliffDarkRight: string;
    treeColor: string;
    treeHighlight: string;
  };
}

export interface RegionState {
  id: string;
  name: string;
  biome: BiomeId;
  seed: number;
  createdAt: number;
  updatedAt: number;
  budget: number;
  population: number;
  month: number;
  tiles: Tile[][];
}
