import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { BIOMES, getBiomeDefinition } from '../engine/biomes';
import { generateTerrain } from '../engine/terrainGenerator';
import { renderBiomePreview } from '../renderer/terrainRenderer';
import { useGameStore } from '../store/useGameStore';
import type { BiomeId } from '../types/city';

const PREVIEW_SEEDS: Record<BiomeId, number> = {
  bac_bo: 202601,
  mien_tay: 202602,
  ven_song: 202603,
  mien_trung: 202604,
};

function BiomePreviewCanvas({ biomeId }: { biomeId: BiomeId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tiles = useMemo(() => generateTerrain(biomeId, PREVIEW_SEEDS[biomeId]), [biomeId]);

  useEffect(() => {
    if (canvasRef.current) {
      renderBiomePreview(canvasRef.current, tiles, biomeId);
    }
  }, [tiles, biomeId]);

  return (
    <canvas
      ref={canvasRef}
      width={192}
      height={120}
      className="h-32 w-full rounded-lg border border-white/20 object-cover shadow-inner"
    />
  );
}

export const RegionSelector: React.FC = () => {
  const { regions, createAndOpenRegion, openRegion, deleteRegion } = useGameStore();
  const [selectedBiome, setSelectedBiome] = useState<BiomeId>('bac_bo');
  const [regionName, setRegionName] = useState('');

  const activeBiome = getBiomeDefinition(selectedBiome);

  const handleCreate = (biomeOverride?: BiomeId) => {
    const targetBiome = biomeOverride ?? selectedBiome;
    const def = getBiomeDefinition(targetBiome);
    const trimmed = regionName.trim();
    const finalName = trimmed.length > 0 ? trimmed : `${def.name} #${regions.length + 1}`;
    createAndOpenRegion(finalName, targetBiome);
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto bg-gradient-to-br from-sky-950 via-teal-950 to-slate-900 text-white">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl" />
      </div>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
        {/* Header */}
        <header className="flex flex-col items-start justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-400/15 px-3 py-1 text-xs font-semibold tracking-wide text-amber-200">
              <span>Bản đồ 48×48</span>
              <span className="h-1 w-1 rounded-full bg-amber-300" />
              <span>Isometric 2D</span>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              {GAME_CONFIG.appName}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-sky-100/80 sm:text-base">
              Chọn một mẫu địa hình Việt Nam để khởi tạo vùng đất mới với ngân sách{' '}
              <span className="font-semibold text-amber-300">
                {GAME_CONFIG.initialBudget.toLocaleString('vi-VN')} VNĐ
              </span>
              .
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-72">
            <label htmlFor="region-name-input" className="text-xs font-medium text-sky-200/80">
              Tên vùng đất mới (tùy chọn)
            </label>
            <div className="flex gap-2">
              <input
                id="region-name-input"
                type="text"
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate();
                }}
                placeholder={`VD: ${activeBiome.name}`}
                className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm text-white placeholder-white/40 outline-none backdrop-blur focus:border-amber-300/70 focus:ring-2 focus:ring-amber-300/30"
              />
              <button
                type="button"
                onClick={() => handleCreate()}
                className="shrink-0 cursor-pointer rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 active:scale-[0.98]"
              >
                Tạo &amp; Chơi
              </button>
            </div>
          </div>
        </header>

        {/* 4 Biome Cards */}
        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-sky-200/70">
            4 Địa Hình Vùng (Biome) Việt Nam
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {BIOMES.map((biome) => {
              const isSelected = biome.id === selectedBiome;
              return (
                <article
                  key={biome.id}
                  onClick={() => setSelectedBiome(biome.id)}
                  onDoubleClick={() => handleCreate(biome.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedBiome(biome.id);
                    }
                  }}
                  className={`group flex cursor-pointer flex-col gap-3 rounded-2xl border p-3.5 transition-all duration-150 ${
                    isSelected
                      ? 'border-amber-300 bg-white/15 shadow-xl shadow-black/30 ring-2 ring-amber-300/40'
                      : 'border-white/15 bg-white/5 hover:border-white/30 hover:bg-white/10'
                  }`}
                >
                  <BiomePreviewCanvas biomeId={biome.id} />

                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-white">{biome.name}</h3>
                        <p className="text-xs font-medium text-sky-200/70">{biome.subtitle}</p>
                      </div>
                      <span
                        className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: biome.accentColor }}
                      />
                    </div>

                    <p className="mt-2 flex-1 text-xs leading-relaxed text-sky-100/80">
                      {biome.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {biome.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-black/25 px-2 py-0.5 text-[11px] font-medium text-sky-100/90"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                      <span className="text-[11px] font-medium text-amber-200/90">
                        {biome.weatherRiskLabel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCreate(biome.id);
                        }}
                        className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-white/15 text-white hover:bg-amber-400 hover:text-slate-950'
                        }`}
                      >
                        Mở bản đồ
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Saved Regions in session */}
        {regions.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-black/20 p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-sky-200/70">
              Vùng Đất Đã Tạo ({regions.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {regions.map((region) => {
                const def = getBiomeDefinition(region.biome);
                return (
                  <div
                    key={region.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{region.name}</p>
                      <p className="text-xs text-sky-200/70">
                        {def.name} · {region.budget.toLocaleString('vi-VN')} VNĐ
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openRegion(region.id)}
                        className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-400"
                      >
                        Vào
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRegion(region.id)}
                        className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/30"
                        title="Xóa vùng đất"
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
