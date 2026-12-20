export type BiomeId = 'bac_bo' | 'mien_tay' | 'ven_song' | 'mien_trung' | 'dong_bang_lon';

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

export type RoadType =
  | 'dirt'
  | 'concrete'
  | 'asphalt'
  | 'boulevard'
  | 'highway'
  | 'expressway';

export interface RoadData {
  type: RoadType;
  /** Inline drainage upgrade level (0 = none, 1..3 = upgraded drain). */
  drainageLevel: 0 | 1 | 2 | 3;
  /** Optional inline traffic signal regulating vehicles at this intersection. */
  hasTrafficLight?: boolean;
}

export interface EmbankmentData {
  level: 1 | 2;
}

export interface StructureData {
  id: string;
  defId: string;
  originX: number;
  originY: number;
  width: number;
  height: number;
  paidCost: number;
  isManual: boolean;
  level?: number;
  damaged?: boolean;
  /** Timestamp (ms) when construction finishes; undefined/past = completed. */
  buildEndsAt?: number;
  buildDurationMs?: number;
}

export type BuildCategoryId =
  | 'traffic'
  | 'zone'
  | 'utility'
  | 'service'
  | 'landmark';

export interface StructureDefinition {
  id: string;
  name: string;
  category: Exclude<BuildCategoryId, 'zone'>;
  width: number;
  height: number;
  cost: number;
  description: string;
  unlockTier: 1 | 2 | 3 | 4 | 5;
  allowWater?: boolean;
  serviceRadius?: number;
}

export interface RoadDefinition {
  id: RoadType;
  name: string;
  cost: number;
  bridgeCostMultiplier: number;
  description: string;
  unlockTier: 1 | 2 | 3 | 4 | 5;
  lanes: number;
  hasTrees?: boolean;
  hasMedian?: boolean;
  asphaltColor: string;
  shoulderColor: string;
  markingColor: string;
}

export type SimulationSpeed = 0 | 1 | 2 | 3;

export interface RciDemand {
  residential: number;
  commercial: number;
  industrial: number;
}

export type ServiceCoverageType =
  | 'power'
  | 'water'
  | 'police'
  | 'fire'
  | 'health'
  | 'education'
  | 'park'
  | 'landmark'
  | 'market'
  | 'waste'
  | 'flood';

export type ToolSelection =
  | { kind: 'none' }
  | { kind: 'inspect' }
  | { kind: 'bulldoze' }
  | { kind: 'road'; roadType: RoadType }
  | { kind: 'bridge'; roadType: RoadType }
  | { kind: 'drain' }
  | { kind: 'power_line' }
  | { kind: 'water_pipe' }
  | { kind: 'canal' }
  | { kind: 'embankment' }
  | { kind: 'zone'; zoneType: ZoneType }
  | { kind: 'structure'; defId: string };

export type HeatmapMode =
  | 'none'
  | 'power'
  | 'water'
  | 'drainage'
  | 'traffic'
  | 'pollution'
  | 'happiness';

export type VehicleType =
  | 'motorbike'
  | 'car'
  | 'bus'
  | 'truck'
  | 'fire_truck'
  | 'ambulance';

export interface Vehicle {
  id: string;
  type: VehicleType;
  tileX: number;
  tileY: number;
  nextX: number;
  nextY: number;
  prevX: number;
  prevY: number;
  /** Interpolation progress from (tileX, tileY) to (nextX, nextY) in [0, 1]. */
  progress: number;
  /** Base speed in tiles per second on a dry clear asphalt road. */
  baseSpeed: number;
  /** Effective speed after road type, weather, and flood modifiers. */
  currentSpeed: number;
  color: string;
  /** Right-hand lane offset multiplier. */
  laneOffset: number;
}

export type StructureIssueType =
  | 'no_power'
  | 'no_water'
  | 'no_road'
  | 'severe_flood'
  | 'traffic_jam'
  | 'storm_damage';

export interface AdvisorAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: StructureIssueType | 'weather_storm' | 'local_flood';
  title: string;
  message: string;
  targetCoord?: { x: number; y: number };
  count?: number;
}

export interface Tile {
  x: number;
  y: number;
  elevation: Elevation;
  surface: TerrainSurface;
  waterAccumulation: number;
  /** Deterministic variation value in [0, 1) for rendering foliage, ripples, and texture. */
  variant: number;
  road?: RoadData;
  embankment?: EmbankmentData;
  /** Overhead power line pole/wire running across this tile. */
  hasPowerLine?: boolean;
  /** Underground water pipe running beneath this tile. */
  hasWaterPipe?: boolean;
  zone?: ZoneType;
  /** Anchor tile coordinates owning the multi-tile Structure on this tile. */
  structureAnchor?: { x: number; y: number };
  /** Computed utility & service simulation state. */
  hasPower?: boolean;
  hasWater?: boolean;
  pollution?: number;
  /** Dynamic road traffic congestion load in [0, 100]. */
  trafficLoad?: number;
  services?: ServiceCoverageType[];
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

export type WeatherType = 'sunny' | 'rain' | 'storm';

export interface WeatherState {
  current: WeatherType;
  forecast: WeatherType[];
  daysRemaining: number;
  highTide: boolean;
  /** Visual & simulation intensity in [0, 1]. */
  intensity: number;
}

export type DayNightMode = 'auto' | 'day' | 'night';

export type DayNightPhase = 'dawn' | 'day' | 'dusk' | 'night';

export type CityTier = 1 | 2 | 3 | 4 | 5;

export type BorderSide = 'N' | 'E' | 'S' | 'W';

export interface CityLink {
  side: BorderSide;
  targetRegionId: string;
  targetRegionName: string;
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
  tier: CityTier;
  day: number;
  month: number;
  year: number;
  happiness: number;
  rci: RciDemand;
  lastTaxIncome: number;
  lastUpkeepCost: number;
  lastNetIncome: number;
  weather?: WeatherState;
  /** Whether tropical storms can cause minor damage in this region (defaults to true). */
  stormDamageEnabled?: boolean;
  /** Inter-city highway links connecting map borders to neighboring cities. */
  neighborLinks?: CityLink[];
  tiles: Tile[][];
  /** Structures keyed by anchor key `"${originX},${originY}"`. */
  structures: Record<string, StructureData>;
}
