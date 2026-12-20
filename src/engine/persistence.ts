import { GAME_CONFIG } from '../config/gameConfig';
import type {
  BiomeId,
  CityTier,
  Elevation,
  EmbankmentData,
  RciDemand,
  RegionState,
  RoadData,
  RoadType,
  ServiceCoverageType,
  StructureData,
  TerrainSurface,
  Tile,
  WeatherState,
  WeatherType,
  ZoneType,
} from '../types/city';

export const STORAGE_KEY_INDEX = 'caitown_regions';
export const STORAGE_KEY_REGION_PREFIX = 'caitown_region_';
export const EXPORT_SCHEMA_VERSION = 1;

export interface RegionMetadata {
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
  stormDamageEnabled: boolean;
}

export interface SerializedRegionEnvelope {
  version: number;
  app: 'CaiTown';
  exportedAt: number;
  region: RegionState;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export type DeserializeResult =
  | { ok: true; region: RegionState }
  | { ok: false; error: string };

const VALID_BIOMES: ReadonlySet<string> = new Set<BiomeId>([
  'bac_bo',
  'mien_tay',
  'ven_song',
  'mien_trung',
  'dong_bang_lon',
]);

const VALID_SURFACES: ReadonlySet<string> = new Set<TerrainSurface>([
  'deep_water',
  'river',
  'sand',
  'alluvial',
  'grass',
  'meadow',
  'highland',
]);

const VALID_ROADS: ReadonlySet<string> = new Set<RoadType>([
  'dirt',
  'concrete',
  'asphalt',
  'boulevard',
  'highway',
  'expressway',
]);

const VALID_ZONES: ReadonlySet<string> = new Set<ZoneType>([
  'residential',
  'commercial',
  'industrial',
]);

const VALID_WEATHER: ReadonlySet<string> = new Set<WeatherType>([
  'sunny',
  'rain',
  'storm',
]);

const VALID_SERVICES: ReadonlySet<string> = new Set<ServiceCoverageType>([
  'power',
  'water',
  'police',
  'fire',
  'health',
  'education',
  'park',
  'landmark',
  'market',
  'waste',
  'flood',
]);

export function getRegionStorageKey(id: string): string {
  return `${STORAGE_KEY_REGION_PREFIX}${id}`;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampTier(value: unknown): CityTier {
  if (!isFiniteNumber(value)) return 1;
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as CityTier;
}

function sanitizeRci(value: unknown): RciDemand {
  if (!isRecord(value)) {
    return { residential: 0, commercial: 0, industrial: 0 };
  }
  return {
    residential: isFiniteNumber(value.residential) ? value.residential : 0,
    commercial: isFiniteNumber(value.commercial) ? value.commercial : 0,
    industrial: isFiniteNumber(value.industrial) ? value.industrial : 0,
  };
}

function validateWeather(value: unknown): { ok: true; weather: WeatherState } | { ok: false; error: string } {
  if (!isRecord(value)) {
    return { ok: false, error: 'Dữ liệu thời tiết không hợp lệ.' };
  }
  if (typeof value.current !== 'string' || !VALID_WEATHER.has(value.current)) {
    return { ok: false, error: 'Trạng thái thời tiết hiện tại không hợp lệ.' };
  }
  const forecastRaw = Array.isArray(value.forecast) ? value.forecast : [];
  const forecast: WeatherType[] = [];
  for (const item of forecastRaw) {
    if (typeof item === 'string' && VALID_WEATHER.has(item)) {
      forecast.push(item as WeatherType);
    }
  }
  const daysRemaining = isFiniteNumber(value.daysRemaining)
    ? Math.max(0, Math.round(value.daysRemaining))
    : 3;
  const highTide = typeof value.highTide === 'boolean' ? value.highTide : false;
  const intensity = isFiniteNumber(value.intensity)
    ? Math.min(1, Math.max(0, value.intensity))
    : 0;

  return {
    ok: true,
    weather: {
      current: value.current as WeatherType,
      forecast,
      daysRemaining,
      highTide,
      intensity,
    },
  };
}

function validateRoad(value: unknown): { ok: true; road: RoadData } | { ok: false; error: string } {
  if (!isRecord(value)) {
    return { ok: false, error: 'Dữ liệu đường giao thông bị lỗi.' };
  }
  if (typeof value.type !== 'string' || !VALID_ROADS.has(value.type)) {
    return { ok: false, error: 'Loại đường không hợp lệ trong bản đồ.' };
  }
  const rawLevel = isFiniteNumber(value.drainageLevel) ? Math.round(value.drainageLevel) : 0;
  const drainageLevel = Math.min(3, Math.max(0, rawLevel)) as 0 | 1 | 2 | 3;
  return {
    ok: true,
    road: {
      type: value.type as RoadType,
      drainageLevel,
    },
  };
}

function validateEmbankment(
  value: unknown,
): { ok: true; embankment: EmbankmentData } | { ok: false; error: string } {
  if (!isRecord(value)) {
    return { ok: false, error: 'Dữ liệu đê kè bị lỗi.' };
  }
  const rawLevel = isFiniteNumber(value.level) ? Math.round(value.level) : 1;
  const level: 1 | 2 = rawLevel >= 2 ? 2 : 1;
  return {
    ok: true,
    embankment: { level },
  };
}

function validateTile(
  value: unknown,
  expectedX: number,
  expectedY: number,
  gridSize: number,
): { ok: true; tile: Tile } | { ok: false; error: string } {
  if (!isRecord(value)) {
    return { ok: false, error: `Ô đất (${expectedX}, ${expectedY}) không hợp lệ.` };
  }
  if (
    !isFiniteNumber(value.elevation) ||
    !Number.isInteger(value.elevation) ||
    value.elevation < 0 ||
    value.elevation > 3
  ) {
    return { ok: false, error: `Cao độ ô đất (${expectedX}, ${expectedY}) không hợp lệ.` };
  }
  if (typeof value.surface !== 'string' || !VALID_SURFACES.has(value.surface)) {
    return { ok: false, error: `Địa chất ô đất (${expectedX}, ${expectedY}) không hợp lệ.` };
  }

  const tile: Tile = {
    x: isFiniteNumber(value.x) ? Math.round(value.x) : expectedX,
    y: isFiniteNumber(value.y) ? Math.round(value.y) : expectedY,
    elevation: value.elevation as Elevation,
    surface: value.surface as TerrainSurface,
    waterAccumulation: isFiniteNumber(value.waterAccumulation)
      ? Math.max(0, value.waterAccumulation)
      : 0,
    variant: isFiniteNumber(value.variant) ? value.variant : 0,
  };

  if (value.road !== undefined) {
    const roadRes = validateRoad(value.road);
    if (!roadRes.ok) return roadRes;
    tile.road = roadRes.road;
  }

  if (value.embankment !== undefined) {
    const embRes = validateEmbankment(value.embankment);
    if (!embRes.ok) return embRes;
    tile.embankment = embRes.embankment;
  }

  if (value.zone !== undefined) {
    if (typeof value.zone !== 'string' || !VALID_ZONES.has(value.zone)) {
      return { ok: false, error: `Phân khu ô đất (${expectedX}, ${expectedY}) không hợp lệ.` };
    }
    tile.zone = value.zone as ZoneType;
  }

  if (value.structureAnchor !== undefined) {
    if (
      !isRecord(value.structureAnchor) ||
      !isFiniteNumber(value.structureAnchor.x) ||
      !isFiniteNumber(value.structureAnchor.y) ||
      value.structureAnchor.x < 0 ||
      value.structureAnchor.y < 0 ||
      value.structureAnchor.x >= gridSize ||
      value.structureAnchor.y >= gridSize
    ) {
      return { ok: false, error: `Neo công trình tại (${expectedX}, ${expectedY}) không hợp lệ.` };
    }
    tile.structureAnchor = {
      x: Math.round(value.structureAnchor.x),
      y: Math.round(value.structureAnchor.y),
    };
  }

  if (typeof value.hasPower === 'boolean') tile.hasPower = value.hasPower;
  if (typeof value.hasWater === 'boolean') tile.hasWater = value.hasWater;
  if (isFiniteNumber(value.pollution)) tile.pollution = value.pollution;
  if (isFiniteNumber(value.trafficLoad)) tile.trafficLoad = value.trafficLoad;
  if (Array.isArray(value.services)) {
    tile.services = value.services.filter(
      (s): s is ServiceCoverageType => typeof s === 'string' && VALID_SERVICES.has(s),
    );
  }

  return { ok: true, tile };
}

function validateStructure(
  key: string,
  value: unknown,
  gridSize: number,
): { ok: true; structure: StructureData } | { ok: false; error: string } {
  if (!isRecord(value)) {
    return { ok: false, error: `Công trình tại "${key}" bị hỏng dữ liệu.` };
  }
  if (typeof value.id !== 'string' || value.id.trim().length === 0) {
    return { ok: false, error: `Thiếu mã định danh công trình tại "${key}".` };
  }
  if (typeof value.defId !== 'string' || value.defId.trim().length === 0) {
    return { ok: false, error: `Thiếu loại công trình tại "${key}".` };
  }
  if (
    !isFiniteNumber(value.originX) ||
    !isFiniteNumber(value.originY) ||
    !isFiniteNumber(value.width) ||
    !isFiniteNumber(value.height) ||
    value.width < 1 ||
    value.height < 1 ||
    value.originX < 0 ||
    value.originY < 0 ||
    value.originX + value.width > gridSize ||
    value.originY + value.height > gridSize
  ) {
    return { ok: false, error: `Tọa độ hoặc kích thước công trình "${value.defId}" không hợp lệ.` };
  }
  if (!isFiniteNumber(value.paidCost) || value.paidCost < 0) {
    return { ok: false, error: `Chi phí công trình "${value.defId}" không hợp lệ.` };
  }

  const structure: StructureData = {
    id: value.id,
    defId: value.defId,
    originX: Math.round(value.originX),
    originY: Math.round(value.originY),
    width: Math.round(value.width),
    height: Math.round(value.height),
    paidCost: value.paidCost,
    isManual: typeof value.isManual === 'boolean' ? value.isManual : true,
  };

  if (isFiniteNumber(value.level)) structure.level = Math.max(1, Math.round(value.level));
  if (typeof value.damaged === 'boolean') structure.damaged = value.damaged;

  return { ok: true, structure };
}

export function extractRegionMetadata(region: RegionState): RegionMetadata {
  return {
    id: region.id,
    name: region.name,
    biome: region.biome,
    seed: region.seed,
    createdAt: region.createdAt,
    updatedAt: region.updatedAt,
    budget: region.budget,
    population: region.population,
    tier: clampTier(region.tier),
    day: region.day,
    month: region.month,
    year: region.year,
    happiness: region.happiness,
    stormDamageEnabled: region.stormDamageEnabled ?? true,
  };
}

export function serializeRegion(region: RegionState, stormDamageEnabled?: boolean): string {
  const normalizedRegion: RegionState = {
    ...region,
    stormDamageEnabled: stormDamageEnabled ?? region.stormDamageEnabled ?? true,
  };
  const envelope: SerializedRegionEnvelope = {
    version: EXPORT_SCHEMA_VERSION,
    app: 'CaiTown',
    exportedAt: Date.now(),
    region: normalizedRegion,
  };
  return JSON.stringify(envelope);
}

export function deserializeRegion(rawJson: string): DeserializeResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'Nội dung file JSON trống.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'File JSON không hợp lệ hoặc bị hỏng cú pháp.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Cấu trúc file lưu trữ phải là đối tượng JSON.' };
  }

  const candidate: unknown = isRecord(parsed.region) ? parsed.region : parsed;
  if (!isRecord(candidate)) {
    return { ok: false, error: 'Không tìm thấy dữ liệu vùng đất trong file JSON.' };
  }

  if (typeof candidate.id !== 'string' || candidate.id.trim().length === 0) {
    return { ok: false, error: 'Thiếu mã định danh (id) của vùng đất.' };
  }
  if (typeof candidate.name !== 'string' || candidate.name.trim().length === 0) {
    return { ok: false, error: 'Thiếu tên vùng đất.' };
  }
  if (typeof candidate.biome !== 'string' || !VALID_BIOMES.has(candidate.biome)) {
    return { ok: false, error: 'Loại địa hình (biome) không được hỗ trợ.' };
  }

  const gridSize = GAME_CONFIG.gridSize;
  if (!Array.isArray(candidate.tiles) || candidate.tiles.length !== gridSize) {
    return {
      ok: false,
      error: `Lưới bản đồ phải có kích thước đúng ${gridSize}×${gridSize}.`,
    };
  }

  const tiles: Tile[][] = [];
  for (let y = 0; y < gridSize; y++) {
    const rowRaw = candidate.tiles[y];
    if (!Array.isArray(rowRaw) || rowRaw.length !== gridSize) {
      return {
        ok: false,
        error: `Dòng ${y} của lưới bản đồ không đủ ${gridSize} ô.`,
      };
    }
    const row: Tile[] = [];
    for (let x = 0; x < gridSize; x++) {
      const tileRes = validateTile(rowRaw[x], x, y, gridSize);
      if (!tileRes.ok) return tileRes;
      row.push(tileRes.tile);
    }
    tiles.push(row);
  }

  if (!isRecord(candidate.structures)) {
    return { ok: false, error: 'Danh sách công trình không hợp lệ.' };
  }
  const structures: Record<string, StructureData> = {};
  for (const [key, rawStruct] of Object.entries(candidate.structures)) {
    const structRes = validateStructure(key, rawStruct, gridSize);
    if (!structRes.ok) return structRes;
    structures[key] = structRes.structure;
  }

  if (!isFiniteNumber(candidate.budget)) {
    return { ok: false, error: 'Ngân sách của vùng đất không hợp lệ.' };
  }

  let weather: WeatherState | undefined;
  if (candidate.weather !== undefined) {
    const weatherRes = validateWeather(candidate.weather);
    if (!weatherRes.ok) return weatherRes;
    weather = weatherRes.weather;
  }

  const now = Date.now();
  const region: RegionState = {
    id: candidate.id.trim(),
    name: candidate.name.trim(),
    biome: candidate.biome as BiomeId,
    seed: isFiniteNumber(candidate.seed) ? Math.round(candidate.seed) : 1,
    createdAt: isFiniteNumber(candidate.createdAt) ? candidate.createdAt : now,
    updatedAt: isFiniteNumber(candidate.updatedAt) ? candidate.updatedAt : now,
    budget: candidate.budget,
    population: isFiniteNumber(candidate.population) ? Math.max(0, Math.round(candidate.population)) : 0,
    tier: clampTier(candidate.tier),
    day: isFiniteNumber(candidate.day) ? Math.min(30, Math.max(1, Math.round(candidate.day))) : 1,
    month: isFiniteNumber(candidate.month) ? Math.min(12, Math.max(1, Math.round(candidate.month))) : 1,
    year: isFiniteNumber(candidate.year) ? Math.max(1, Math.round(candidate.year)) : 2026,
    happiness: isFiniteNumber(candidate.happiness)
      ? Math.min(100, Math.max(0, Math.round(candidate.happiness)))
      : 70,
    rci: sanitizeRci(candidate.rci),
    lastTaxIncome: isFiniteNumber(candidate.lastTaxIncome) ? candidate.lastTaxIncome : 0,
    lastUpkeepCost: isFiniteNumber(candidate.lastUpkeepCost) ? candidate.lastUpkeepCost : 0,
    lastNetIncome: isFiniteNumber(candidate.lastNetIncome) ? candidate.lastNetIncome : 0,
    weather,
    stormDamageEnabled:
      typeof candidate.stormDamageEnabled === 'boolean' ? candidate.stormDamageEnabled : true,
    tiles,
    structures,
  };

  return { ok: true, region };
}

export function loadRegionIndex(storage: StorageLike | null = getDefaultStorage()): RegionMetadata[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY_INDEX);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RegionMetadata =>
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.biome === 'string' &&
        VALID_BIOMES.has(item.biome),
    );
  } catch {
    return [];
  }
}

function saveRegionIndex(index: RegionMetadata[], storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY_INDEX, JSON.stringify(index));
    return true;
  } catch {
    return false;
  }
}

export function saveRegionToStorage(
  region: RegionState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const serialized = serializeRegion(region, region.stormDamageEnabled);
    storage.setItem(getRegionStorageKey(region.id), serialized);

    const index = loadRegionIndex(storage).filter((item) => item.id !== region.id);
    const updatedIndex = [extractRegionMetadata(region), ...index].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
    return saveRegionIndex(updatedIndex, storage);
  } catch {
    return false;
  }
}

export function loadRegionFromStorage(
  id: string,
  storage: StorageLike | null = getDefaultStorage(),
): RegionState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(getRegionStorageKey(id));
    if (!raw) return null;
    const res = deserializeRegion(raw);
    return res.ok ? res.region : null;
  } catch {
    return null;
  }
}

export function loadAllRegionsFromStorage(
  storage: StorageLike | null = getDefaultStorage(),
): RegionState[] {
  if (!storage) return [];
  const index = loadRegionIndex(storage);
  const loaded: RegionState[] = [];
  for (const meta of index) {
    const region = loadRegionFromStorage(meta.id, storage);
    if (region) {
      loaded.push(region);
    }
  }
  return loaded.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function deleteRegionFromStorage(
  id: string,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(getRegionStorageKey(id));
    const index = loadRegionIndex(storage).filter((item) => item.id !== id);
    return saveRegionIndex(index, storage);
  } catch {
    return false;
  }
}

export function renameRegionInStorage(
  id: string,
  newName: string,
  storage: StorageLike | null = getDefaultStorage(),
): RegionState | null {
  const trimmed = newName.trim();
  if (!storage || trimmed.length === 0) return null;
  const region = loadRegionFromStorage(id, storage);
  if (!region) return null;
  const updated: RegionState = {
    ...region,
    name: trimmed,
    updatedAt: Date.now(),
  };
  saveRegionToStorage(updated, storage);
  return updated;
}

export function buildExportFileName(region: RegionState): string {
  const slug = region.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const dateStr = new Date().toISOString().slice(0, 10);
  return `caitown-${slug || 'region'}-${dateStr}.json`;
}

export function triggerRegionJsonDownload(
  region: RegionState,
  stormDamageEnabled?: boolean,
): void {
  const json = serializeRegion(region, stormDamageEnabled);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = buildExportFileName(region);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
