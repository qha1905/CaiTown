import { create } from 'zustand';
import { createRegion } from '../engine/terrainGenerator';
import type { BiomeId, RegionState } from '../types/city';

interface GameStoreState {
  regions: RegionState[];
  activeRegionId: string | null;
  createAndOpenRegion: (name: string, biome: BiomeId, seed?: number) => RegionState;
  openRegion: (id: string) => void;
  deleteRegion: (id: string) => void;
  returnToRegionSelector: () => void;
}

export const useGameStore = create<GameStoreState>((set) => ({
  regions: [],
  activeRegionId: null,

  createAndOpenRegion: (name, biome, seed) => {
    const region = createRegion(name, biome, seed);
    set((state) => ({
      regions: [region, ...state.regions],
      activeRegionId: region.id,
    }));
    return region;
  },

  openRegion: (id) => {
    set((state) =>
      state.regions.some((r) => r.id === id) ? { activeRegionId: id } : state,
    );
  },

  deleteRegion: (id) => {
    set((state) => ({
      regions: state.regions.filter((r) => r.id !== id),
      activeRegionId: state.activeRegionId === id ? null : state.activeRegionId,
    }));
  },

  returnToRegionSelector: () => {
    set({ activeRegionId: null });
  },
}));
