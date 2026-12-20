import { getStructureDefinition } from '../data/catalog';
import type {
  AdvisorAlert,
  RegionState,
  StructureData,
  StructureIssueType,
  Tile,
} from '../types/city';
import { isInBounds } from './autoTiling';
import { TRAFFIC_JAM_THRESHOLD } from './traffic';
import { FLOOD_THRESHOLD, SEVERE_FLOOD_THRESHOLD } from './weather';

const ORTHO_DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

const POWER_SOURCE_IDS = new Set(['power_substation', 'solar_plant']);
const WATER_SOURCE_IDS = new Set(['water_tower']);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function footprintTouchesRoad(tiles: Tile[][], st: StructureData): boolean {
  for (let dy = 0; dy < st.height; dy++) {
    for (let dx = 0; dx < st.width; dx++) {
      const tx = st.originX + dx;
      const ty = st.originY + dy;
      for (const [ox, oy] of ORTHO_DIRS) {
        const nx = tx + ox;
        const ny = ty + oy;
        if (isInBounds(tiles, nx, ny) && tiles[ny][nx].road) {
          return true;
        }
      }
    }
  }
  return false;
}

function footprintHasTrafficJam(tiles: Tile[][], st: StructureData): boolean {
  for (let dy = 0; dy < st.height; dy++) {
    for (let dx = 0; dx < st.width; dx++) {
      const tx = st.originX + dx;
      const ty = st.originY + dy;
      for (const [ox, oy] of ORTHO_DIRS) {
        const nx = tx + ox;
        const ny = ty + oy;
        if (
          isInBounds(tiles, nx, ny) &&
          tiles[ny][nx].road &&
          (tiles[ny][nx].trafficLoad ?? 0) >= TRAFFIC_JAM_THRESHOLD
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function footprintHasSevereFlood(tiles: Tile[][], st: StructureData): boolean {
  for (let dy = 0; dy < st.height; dy++) {
    for (let dx = 0; dx < st.width; dx++) {
      const tile = tiles[st.originY + dy]?.[st.originX + dx];
      if (tile && tile.elevation > 0 && tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Evaluates active operational issues for a placed Structure.
 * Used to render floating `!` badges on Canvas and power the Advisor Bar.
 */
export function getStructureIssues(
  region: RegionState,
  structure: StructureData,
): StructureIssueType[] {
  const issues: StructureIssueType[] = [];
  const tiles = region.tiles;
  const anchorTile = tiles[structure.originY]?.[structure.originX];
  if (!anchorTile) return issues;

  if (structure.damaged) {
    issues.push('storm_damage');
  }

  const def = getStructureDefinition(structure.defId);
  const isPowerSource = POWER_SOURCE_IDS.has(structure.defId);
  const isWaterSource = WATER_SOURCE_IDS.has(structure.defId);
  const isWaterAllowed = Boolean(def.allowWater);

  if (!isPowerSource && !anchorTile.hasPower) {
    issues.push('no_power');
  }
  if (!isWaterSource && !anchorTile.hasWater) {
    issues.push('no_water');
  }
  if (!isWaterAllowed && !footprintTouchesRoad(tiles, structure)) {
    issues.push('no_road');
  }
  if (footprintHasSevereFlood(tiles, structure)) {
    issues.push('severe_flood');
  }
  if (footprintHasTrafficJam(tiles, structure)) {
    issues.push('traffic_jam');
  }

  return issues;
}

/** Computes a per-tile happiness score in [0, 100] for the Happiness heatmap. */
export function getTileHappiness(region: RegionState, tile: Tile): number {
  if (tile.elevation === 0) return 50;

  const services = tile.services ?? [];
  let happy = 52;
  if (tile.hasPower) happy += 6;
  else if (tile.zone || tile.structureAnchor) happy -= 18;
  if (tile.hasWater) happy += 6;
  else if (tile.zone || tile.structureAnchor) happy -= 18;

  if (services.includes('police')) happy += 8;
  if (services.includes('fire')) happy += 6;
  if (services.includes('health')) happy += 8;
  if (services.includes('education')) happy += 8;
  if (services.includes('park')) happy += 7;
  if (services.includes('landmark')) happy += 12;
  if (services.includes('market')) happy += 5;

  if (tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD) happy -= 18;
  else if (tile.waterAccumulation >= FLOOD_THRESHOLD) happy -= 10;

  if (tile.structureAnchor) {
    const st = region.structures[`${tile.structureAnchor.x},${tile.structureAnchor.y}`];
    if (st?.damaged) happy -= 12;
  }

  const pollution = tile.pollution ?? 0;
  happy -= Math.round(pollution * (tile.zone === 'commercial' ? 0.2 : 0.4));

  return clamp(happy, 0, 100);
}

/**
 * Computes flood/drainage risk score in [0, 100] (higher = higher risk / wetter).
 */
export function getDrainageRiskScore(tile: Tile): number {
  if (tile.elevation === 0) return 0;

  // Base risk from current water accumulation
  let risk = tile.waterAccumulation * 100;
  // Inherent elevation vulnerability
  if (tile.elevation === 1) risk += 28;
  else if (tile.elevation === 2) risk += 10;

  // Active protections reduce risk
  if (tile.road && tile.road.drainageLevel > 0) {
    risk -= tile.road.drainageLevel * 18;
  }
  if (tile.embankment) {
    risk -= tile.embankment.level * 15;
  }
  if (tile.services?.includes('flood')) {
    risk -= 26;
  }
  if (tile.services?.includes('park')) {
    risk -= 8;
  }

  return clamp(Math.round(risk), 0, 100);
}

/**
 * Builds contextual Vietnamese Advisor alerts sorted by urgency.
 */
export function generateAdvisorAlerts(region: RegionState): AdvisorAlert[] {
  const alerts: AdvisorAlert[] = [];
  const tiles = region.tiles;
  const weather = region.weather;

  // 1. Tropical storm / low pressure alert
  if (weather?.current === 'storm') {
    alerts.push({
      id: 'weather_storm_now',
      severity: 'critical',
      category: 'weather_storm',
      title: 'Cảnh báo bão nhiệt đới',
      message:
        'Bão nhiệt đới đang đổ bộ kèm mưa rất lớn! Hãy bật heatmap Thoát nước, kiểm tra cống/đê bao và chuẩn bị sửa chữa công trình hư hại nhẹ.',
    });
  } else if (weather?.forecast?.[0] === 'storm') {
    alerts.push({
      id: 'weather_storm_soon',
      severity: 'warning',
      category: 'weather_storm',
      title: 'Cảnh báo áp thấp nhiệt đới',
      message:
        'Dự báo áp thấp nhiệt đới sắp mạnh lên thành bão. Nên nâng cấp cống thoát nước (C1–C3) và gia cố đê bao ở khu đất thấp ven sông/biển.',
    });
  }

  // Scan structures for operational issues
  const damaged: StructureData[] = [];
  const noPower: StructureData[] = [];
  const noWater: StructureData[] = [];
  const noRoad: StructureData[] = [];
  const floodedSt: StructureData[] = [];
  const jammedSt: StructureData[] = [];

  for (const st of Object.values(region.structures)) {
    const issues = getStructureIssues(region, st);
    if (issues.includes('storm_damage')) damaged.push(st);
    if (issues.includes('no_power')) noPower.push(st);
    if (issues.includes('no_water')) noWater.push(st);
    if (issues.includes('no_road')) noRoad.push(st);
    if (issues.includes('severe_flood')) floodedSt.push(st);
    if (issues.includes('traffic_jam')) jammedSt.push(st);
  }

  // 2. Storm damage
  if (damaged.length > 0) {
    const first = damaged[0];
    alerts.push({
      id: 'issue_storm_damage',
      severity: 'critical',
      category: 'storm_damage',
      title: `${damaged.length} công trình hư hại bão`,
      message:
        'Hư hại nhẹ làm giảm 50% hiệu suất hoạt động. Bấm "Sửa tất cả" để khôi phục nhanh toàn bộ công trình.',
      targetCoord: { x: first.originX, y: first.originY },
      count: damaged.length,
    });
  }

  // 3. Local flooding (severe or general flood tile scan)
  let severeFloodCoord: { x: number; y: number } | undefined;
  let severeFloodCount = 0;
  let lightFloodCoord: { x: number; y: number } | undefined;
  let lightFloodCount = 0;
  let jammedRoadCoord: { x: number; y: number } | undefined;
  let jammedRoadCount = 0;

  for (const row of tiles) {
    for (const tile of row) {
      if (tile.elevation > 0) {
        if (tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD) {
          severeFloodCount += 1;
          if (!severeFloodCoord) severeFloodCoord = { x: tile.x, y: tile.y };
        } else if (tile.waterAccumulation >= FLOOD_THRESHOLD) {
          lightFloodCount += 1;
          if (!lightFloodCoord) lightFloodCoord = { x: tile.x, y: tile.y };
        }
      }
      if (tile.road && (tile.trafficLoad ?? 0) >= TRAFFIC_JAM_THRESHOLD) {
        jammedRoadCount += 1;
        if (!jammedRoadCoord) jammedRoadCoord = { x: tile.x, y: tile.y };
      }
    }
  }

  if (severeFloodCount > 0 || floodedSt.length > 0) {
    const coord = floodedSt[0]
      ? { x: floodedSt[0].originX, y: floodedSt[0].originY }
      : severeFloodCoord;
    alerts.push({
      id: 'issue_severe_flood',
      severity: 'critical',
      category: 'severe_flood',
      title: `Ngập nặng cục bộ (${severeFloodCount} ô)`,
      message:
        'Nước dâng cao làm xe cộ chậm lại và giảm thuế/hạnh phúc. Hãy gắn Cống thoát nước lên đường, đắp Đê bao hoặc đặt Trạm bơm.',
      targetCoord: coord,
      count: severeFloodCount,
    });
  } else if (lightFloodCount > 0) {
    alerts.push({
      id: 'issue_local_flood',
      severity: 'warning',
      category: 'local_flood',
      title: `Cảnh báo ngập cục bộ (${lightFloodCount} ô)`,
      message:
        'Một số ô đất thấp bắt đầu đọng nước. Mở heatmap Thoát nước để kiểm tra và nâng cấp cống kịp thời.',
      targetCoord: lightFloodCoord,
      count: lightFloodCount,
    });
  }

  // 4. Missing power / water
  if (noPower.length > 0) {
    const first = noPower[0];
    alerts.push({
      id: 'issue_no_power',
      severity: 'warning',
      category: 'no_power',
      title: `${noPower.length} công trình thiếu điện`,
      message:
        'Xây Trạm Biến Áp hoặc Nhà Máy Điện Mặt Trời gần khu vực và nối liền bằng đường xá để truyền tải điện.',
      targetCoord: { x: first.originX, y: first.originY },
      count: noPower.length,
    });
  }

  if (noWater.length > 0) {
    const first = noWater[0];
    alerts.push({
      id: 'issue_no_water',
      severity: 'warning',
      category: 'no_water',
      title: `${noWater.length} công trình thiếu nước`,
      message:
        'Đặt Tháp Nước Sạch nối liền với mạng lưới đường hoặc khu quy hoạch để cấp nước cho người dân.',
      targetCoord: { x: first.originX, y: first.originY },
      count: noWater.length,
    });
  }

  // 5. Disconnected from road
  if (noRoad.length > 0) {
    const first = noRoad[0];
    alerts.push({
      id: 'issue_no_road',
      severity: 'warning',
      category: 'no_road',
      title: `${noRoad.length} công trình chưa nối đường`,
      message:
        'Hãy kéo đường tiếp giáp ít nhất một cạnh của công trình để người dân đi lại và nhận tiện ích.',
      targetCoord: { x: first.originX, y: first.originY },
      count: noRoad.length,
    });
  }

  // 6. Traffic jam
  if (jammedRoadCount > 0 || jammedSt.length > 0) {
    const coord = jammedSt[0]
      ? { x: jammedSt[0].originX, y: jammedSt[0].originY }
      : jammedRoadCoord;
    alerts.push({
      id: 'issue_traffic_jam',
      severity: 'warning',
      category: 'traffic_jam',
      title: `Kẹt xe cục bộ (${jammedRoadCount} đoạn)`,
      message:
        'Mật độ phương tiện tăng cao tại các tuyến đường hẹp. Cân nhắc nâng cấp lên Đường Nhựa, Đại Lộ hoặc mở thêm nhánh rẽ.',
      targetCoord: coord,
      count: jammedRoadCount,
    });
  }

  return alerts;
}
