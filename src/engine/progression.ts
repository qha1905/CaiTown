import {
  ROAD_DEFINITIONS,
  STRUCTURE_DEFINITIONS,
  getRoadDefinition,
  getStructureDefinition,
} from '../data/catalog';
import type { CityTier, RegionState, RoadType } from '../types/city';

export interface TierDefinition {
  tier: CityTier;
  title: string;
  minPopulation: number;
  minBudget: number;
  accentColor: string;
  description: string;
}

export interface UnlockableItem {
  kind: 'road' | 'structure';
  id: string;
  name: string;
  description: string;
  cost: number;
  unlockTier: CityTier;
  categoryLabel: string;
  sizeLabel?: string;
}

export interface TierProgress {
  currentTier: CityTier;
  currentDef: TierDefinition;
  nextTier: TierDefinition | null;
  population: number;
  budget: number;
  popProgress: number;
  budgetProgress: number;
  overallProgress: number;
  popMet: boolean;
  budgetMet: boolean;
  isMaxTier: boolean;
}

export interface TierUpResult {
  leveledUp: boolean;
  previousTier: CityTier;
  newTier: CityTier;
  unlockedItems: UnlockableItem[];
}

export const TIER_DEFINITIONS: TierDefinition[] = [
  {
    tier: 1,
    title: 'Xóm Nhỏ',
    minPopulation: 0,
    minBudget: 0,
    accentColor: '#94a3b8',
    description: 'Khởi đầu khiêm tốn với đường làng, nhà cấp 4 và tiện ích cơ bản.',
  },
  {
    tier: 2,
    title: 'Làng Quê',
    minPopulation: 150,
    minBudget: 15_000,
    accentColor: '#4ade80',
    description: 'Mở rộng hạ tầng xanh, trường học, cứu hỏa và Chùa Một Cột.',
  },
  {
    tier: 3,
    title: 'Thị Trấn',
    minPopulation: 500,
    minBudget: 50_000,
    accentColor: '#38bdf8',
    description: 'Đô thị nhộn nhịp với Quốc lộ, Bệnh viện đa khoa và Chợ Bến Thành.',
  },
  {
    tier: 4,
    title: 'Thị Xã',
    minPopulation: 1_500,
    minBudget: 150_000,
    accentColor: '#a78bfa',
    description: 'Vươn tầm hiện đại với Cao tốc, Đại học và Cầu Rồng biểu tượng.',
  },
  {
    tier: 5,
    title: 'Thành Phố',
    minPopulation: 4_000,
    minBudget: 400_000,
    accentColor: '#fbbf24',
    description: 'Đô thị hiện đại bậc nhất, mở khóa tuyệt tác Tháp Landmark 81.',
  },
];

const CATEGORY_LABELS: Record<'traffic' | 'utility' | 'service' | 'landmark', string> = {
  traffic: 'Giao thông',
  utility: 'Tiện ích',
  service: 'Dịch vụ',
  landmark: 'Địa danh',
};

export function getTierDefinition(tier: CityTier): TierDefinition {
  const found = TIER_DEFINITIONS.find((t) => t.tier === tier);
  if (!found) {
    throw new Error(`Unknown city tier: ${tier}`);
  }
  return found;
}

export function formatBudgetShort(amount: number): string {
  if (amount >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}M VNĐ`;
  }
  if (amount >= 1_000) {
    const val = amount / 1_000;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}K VNĐ`;
  }
  return `${amount.toLocaleString('vi-VN')} VNĐ`;
}

export function getUnlockRequirementText(tier: CityTier): string {
  const def = getTierDefinition(tier);
  if (tier === 1) {
    return `Cấp 1 (${def.title}): Mở sẵn`;
  }
  return `Cấp ${def.tier} (${def.title}): ${def.minPopulation.toLocaleString('vi-VN')} dân + ${formatBudgetShort(def.minBudget)}`;
}

/**
 * Returns the exact list of roads and structures newly unlocked at the given tier.
 */
export function getUnlockedItemsForTier(tier: CityTier): UnlockableItem[] {
  const roads: UnlockableItem[] = ROAD_DEFINITIONS.filter(
    (r) => r.unlockTier === tier,
  ).map((r) => ({
    kind: 'road' as const,
    id: r.id,
    name: r.name,
    description: r.description,
    cost: r.cost,
    unlockTier: r.unlockTier,
    categoryLabel: 'Giao thông',
  }));

  const structures: UnlockableItem[] = STRUCTURE_DEFINITIONS.filter(
    (s) => s.unlockTier === tier,
  ).map((s) => ({
    kind: 'structure' as const,
    id: s.id,
    name: s.name,
    description: s.description,
    cost: s.cost,
    unlockTier: s.unlockTier,
    categoryLabel: CATEGORY_LABELS[s.category],
    sizeLabel: `${s.width}×${s.height}`,
  }));

  return [...roads, ...structures];
}

export function getRequiredTierForRoad(roadType: RoadType): CityTier {
  return getRoadDefinition(roadType).unlockTier;
}

export function getRequiredTierForStructure(defId: string): CityTier {
  return getStructureDefinition(defId).unlockTier;
}

export function isRoadUnlocked(roadType: RoadType, currentTier: CityTier): boolean {
  return currentTier >= getRequiredTierForRoad(roadType);
}

export function isStructureUnlocked(defId: string, currentTier: CityTier): boolean {
  return currentTier >= getRequiredTierForStructure(defId);
}

/**
 * Evaluates the highest tier whose dual requirement (Population AND Budget) is met.
 */
export function evaluateEligibleTier(population: number, budget: number): CityTier {
  let eligible: CityTier = 1;
  for (const def of TIER_DEFINITIONS) {
    if (population >= def.minPopulation && budget >= def.minBudget) {
      eligible = def.tier;
    }
  }
  return eligible;
}

/**
 * Computes progress percentages toward the next tier from currentTier.
 */
export function computeTierProgress(
  currentTier: CityTier,
  population: number,
  budget: number,
): TierProgress {
  const currentDef = getTierDefinition(currentTier);
  const nextTier =
    currentTier < 5 ? getTierDefinition((currentTier + 1) as CityTier) : null;

  if (!nextTier) {
    return {
      currentTier,
      currentDef,
      nextTier: null,
      population,
      budget,
      popProgress: 100,
      budgetProgress: 100,
      overallProgress: 100,
      popMet: true,
      budgetMet: true,
      isMaxTier: true,
    };
  }

  const popProgress = Math.min(
    100,
    Math.max(0, Math.round((population / nextTier.minPopulation) * 100)),
  );
  const budgetProgress = Math.min(
    100,
    Math.max(0, Math.round((budget / nextTier.minBudget) * 100)),
  );
  const overallProgress = Math.min(100, Math.round((popProgress + budgetProgress) / 2));

  return {
    currentTier,
    currentDef,
    nextTier,
    population,
    budget,
    popProgress,
    budgetProgress,
    overallProgress,
    popMet: population >= nextTier.minPopulation,
    budgetMet: budget >= nextTier.minBudget,
    isMaxTier: false,
  };
}

/**
 * Checks whether the region qualifies for a tier upgrade (never downgrades)
 * and mutates region.tier if it advances.
 */
export function checkTierUp(region: RegionState): TierUpResult {
  const previousTier: CityTier = region.tier ?? 1;
  const eligibleTier = evaluateEligibleTier(region.population, region.budget);

  if (eligibleTier <= previousTier) {
    return {
      leveledUp: false,
      previousTier,
      newTier: previousTier,
      unlockedItems: [],
    };
  }

  const unlockedItems: UnlockableItem[] = [];
  for (let t = previousTier + 1; t <= eligibleTier; t++) {
    unlockedItems.push(...getUnlockedItemsForTier(t as CityTier));
  }

  region.tier = eligibleTier;

  return {
    leveledUp: true,
    previousTier,
    newTier: eligibleTier,
    unlockedItems,
  };
}
