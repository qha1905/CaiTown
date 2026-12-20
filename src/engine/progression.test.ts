import { describe, expect, it } from 'vitest';
import {
  TIER_DEFINITIONS,
  checkTierUp,
  computeTierProgress,
  evaluateEligibleTier,
  formatBudgetShort,
  getUnlockedItemsForTier,
  getUnlockRequirementText,
  isRoadUnlocked,
  isStructureUnlocked,
} from './progression';
import { createRegion } from './terrainGenerator';

describe('progression system (5 tiers dual condition)', () => {
  it('defines exact 5 Vietnamese city tiers with dual thresholds', () => {
    expect(TIER_DEFINITIONS.map((t) => [t.tier, t.title, t.minPopulation, t.minBudget])).toEqual([
      [1, 'Xóm Nhỏ', 0, 0],
      [2, 'Làng Quê', 150, 15_000],
      [3, 'Thị Trấn', 500, 50_000],
      [4, 'Thị Xã', 1_500, 150_000],
      [5, 'Thành Phố', 4_000, 400_000],
    ]);
  });

  it('requires BOTH population AND budget to advance to the next tier', () => {
    // Only population met
    expect(evaluateEligibleTier(150, 14_999)).toBe(1);
    expect(evaluateEligibleTier(600, 49_999)).toBe(2);
    expect(evaluateEligibleTier(4_000, 399_999)).toBe(4);

    // Only budget met
    expect(evaluateEligibleTier(149, 20_000)).toBe(1);
    expect(evaluateEligibleTier(499, 100_000)).toBe(2);
    expect(evaluateEligibleTier(1_499, 500_000)).toBe(3);

    // Both met
    expect(evaluateEligibleTier(0, 0)).toBe(1);
    expect(evaluateEligibleTier(150, 15_000)).toBe(2);
    expect(evaluateEligibleTier(500, 50_000)).toBe(3);
    expect(evaluateEligibleTier(1_500, 150_000)).toBe(4);
    expect(evaluateEligibleTier(4_000, 400_000)).toBe(5);
  });

  it('returns the exact unlocked roads and structures for each tier', () => {
    const tier2Ids = getUnlockedItemsForTier(2).map((i) => i.id);
    expect(tier2Ids).toContain('boulevard');
    expect(tier2Ids).toContain('solar_plant');
    expect(tier2Ids).toContain('retention_lake');
    expect(tier2Ids).toContain('waste_plant');
    expect(tier2Ids).toContain('fire_station');
    expect(tier2Ids).toContain('school');
    expect(tier2Ids).toContain('one_pillar_pagoda');
    expect(tier2Ids).toContain('bus_stop');
    expect(tier2Ids).not.toContain('ben_thanh_market');

    const tier3Ids = getUnlockedItemsForTier(3).map((i) => i.id);
    expect(tier3Ids).toEqual([
      'highway',
      'hospital',
      'ben_thanh_market',
      'bus_station',
      'train_station',
    ]);

    const tier4Ids = getUnlockedItemsForTier(4).map((i) => i.id);
    expect(tier4Ids).toEqual([
      'expressway',
      'university',
      'dragon_bridge',
      'stadium_vn',
      'city_hall_vn',
      'metro_station',
    ]);

    const tier5Ids = getUnlockedItemsForTier(5).map((i) => i.id);
    expect(tier5Ids).toEqual(['landmark_81', 'airport_vn']);
  });

  it('checks unlock status for roads and structures accurately', () => {
    expect(isRoadUnlocked('asphalt', 1)).toBe(true);
    expect(isRoadUnlocked('boulevard', 1)).toBe(false);
    expect(isRoadUnlocked('boulevard', 2)).toBe(true);
    expect(isRoadUnlocked('expressway', 3)).toBe(false);
    expect(isRoadUnlocked('expressway', 4)).toBe(true);

    expect(isStructureUnlocked('power_substation', 1)).toBe(true);
    expect(isStructureUnlocked('school', 1)).toBe(false);
    expect(isStructureUnlocked('school', 2)).toBe(true);
    expect(isStructureUnlocked('landmark_81', 4)).toBe(false);
    expect(isStructureUnlocked('landmark_81', 5)).toBe(true);
  });

  it('computes dual progress percentages and max-tier state correctly', () => {
    const progress = computeTierProgress(1, 75, 15_000);
    expect(progress.isMaxTier).toBe(false);
    expect(progress.popProgress).toBe(50);
    expect(progress.budgetProgress).toBe(100);
    expect(progress.overallProgress).toBe(75);
    expect(progress.popMet).toBe(false);
    expect(progress.budgetMet).toBe(true);

    const maxProgress = computeTierProgress(5, 5_000, 600_000);
    expect(maxProgress.isMaxTier).toBe(true);
    expect(maxProgress.overallProgress).toBe(100);
    expect(maxProgress.nextTier).toBeNull();
  });

  it('advances region.tier permanently and aggregates unlocked items when jumping tiers', () => {
    const region = createRegion('Thử nghiệm', 'bac_bo', 123);
    expect(region.tier).toBe(1);

    region.population = 150;
    region.budget = 14_000;
    expect(checkTierUp(region).leveledUp).toBe(false);
    expect(region.tier).toBe(1);

    region.budget = 50_000;
    region.population = 500;
    const result = checkTierUp(region);
    expect(result.leveledUp).toBe(true);
    expect(result.previousTier).toBe(1);
    expect(result.newTier).toBe(3);
    expect(region.tier).toBe(3);
    expect(result.unlockedItems.map((i) => i.id)).toContain('boulevard');
    expect(result.unlockedItems.map((i) => i.id)).toContain('ben_thanh_market');

    // Spending money below threshold does not downgrade tier or re-trigger popup
    region.budget = 100;
    const afterSpend = checkTierUp(region);
    expect(afterSpend.leveledUp).toBe(false);
    expect(region.tier).toBe(3);
  });

  it('formats unlock requirements clearly in Vietnamese', () => {
    expect(formatBudgetShort(15_000)).toBe('15K VNĐ');
    expect(formatBudgetShort(400_000)).toBe('400K VNĐ');
    expect(getUnlockRequirementText(2)).toBe('Cấp 2 (Làng Quê): 150 dân + 15K VNĐ');
    expect(getUnlockRequirementText(5)).toBe('Cấp 5 (Thành Phố): 4.000 dân + 400K VNĐ');
  });
});
