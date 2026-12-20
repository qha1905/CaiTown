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
  dong_bang_lon: 202605,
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
  const {
    regions,
    createAndOpenRegion,
    createLinkedCity,
    openRegion,
    renameRegion,
    deleteRegion,
    exportRegionJson,
    importRegionJson,
  } = useGameStore();
  const [selectedBiome, setSelectedBiome] = useState<BiomeId>('bac_bo');
  const [regionName, setRegionName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState<{ id: string; name: string } | null>(null);
  const [linkCityName, setLinkCityName] = useState('');
  const [linkBiome, setLinkBiome] = useState<BiomeId>('dong_bang_lon');
  const [linkSide, setLinkSide] = useState<'N' | 'E' | 'S' | 'W'>('E');
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeBiome = getBiomeDefinition(selectedBiome);

  const showNotice = (text: string, tone: 'success' | 'error') => {
    setNotice({ text, tone });
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleCreate = (biomeOverride?: BiomeId) => {
    const targetBiome = biomeOverride ?? selectedBiome;
    const def = getBiomeDefinition(targetBiome);
    const trimmed = regionName.trim();
    const finalName = trimmed.length > 0 ? trimmed : `${def.name} #${regions.length + 1}`;
    createAndOpenRegion(finalName, targetBiome);
  };

  const handleStartRename = (id: string, currentName: string) => {
    setEditingId(id);
    setEditingName(currentName);
    setConfirmDeleteId(null);
  };

  const handleCommitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    const ok = renameRegion(id, trimmed);
    if (ok) {
      showNotice(`Đã đổi tên vùng đất thành "${trimmed}".`, 'success');
    }
    setEditingId(null);
  };

  const handleDelete = (id: string, name: string) => {
    deleteRegion(id);
    setConfirmDeleteId(null);
    showNotice(`Đã xóa vùng đất "${name}".`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importRegionJson(text, false);
      if (res.ok && res.region) {
        showNotice(`Đã nhập thành công "${res.region.name}".`, 'success');
      } else {
        showNotice(res.error ?? 'File JSON không hợp lệ.', 'error');
      }
    } catch {
      showNotice('Không thể đọc nội dung file JSON.', 'error');
    }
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
              <span>Bản đồ 64×64</span>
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
            5 Địa Hình Vùng (Biome) Việt Nam
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

        {/* Saved Regions in localStorage */}
        <section className="rounded-2xl border border-white/10 bg-black/20 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-sky-200/80">
                Vùng Đất Đã Lưu ({regions.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-sky-100/60">
                Tự động lưu trên trình duyệt mỗi 30 giây và khi rời bản đồ.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25"
              >
                ⬆️ Nhập JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </div>

          {notice && (
            <div
              className={`mb-3 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                notice.tone === 'error'
                  ? 'border-red-400/50 bg-red-950/70 text-red-200'
                  : 'border-emerald-400/50 bg-emerald-950/70 text-emerald-200'
              }`}
            >
              {notice.text}
            </div>
          )}

          {regions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-6 text-center text-xs text-sky-100/65">
              Chưa có vùng đất nào được lưu. Chọn một mẫu địa hình phía trên để tạo mới hoặc nhập
              từ file <code className="rounded bg-black/30 px-1 text-amber-200">.json</code>.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {regions.map((region) => {
                const def = getBiomeDefinition(region.biome);
                const isEditing = editingId === region.id;
                const isConfirmDelete = confirmDeleteId === region.id;
                const savedTime = new Date(region.updatedAt).toLocaleString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={region.id}
                    className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5"
                  >
                    <div className="min-w-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingName}
                            autoFocus
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRename(region.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="min-w-0 flex-1 rounded-lg border border-amber-300/60 bg-slate-900/80 px-2.5 py-1 text-xs font-bold text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitRename(region.id)}
                            className="cursor-pointer rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-400"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="cursor-pointer rounded-lg bg-white/10 px-2 py-1 text-[11px] text-white/80 hover:bg-white/20"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-bold text-white">{region.name}</p>
                          <span className="shrink-0 rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                            Cấp {region.tier ?? 1}
                          </span>
                        </div>
                      )}

                      <p className="mt-1 text-xs text-sky-200/75">
                        {def.name} · Dân số {(region.population ?? 0).toLocaleString('vi-VN')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-sky-100/60">
                        {region.budget.toLocaleString('vi-VN')} VNĐ · T{region.month}/{region.year} · Lưu {savedTime}
                      </p>
                      {(region.neighborLinks?.length ?? 0) > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {region.neighborLinks!.map((link) => {
                            const sideLabel =
                              link.side === 'N'
                                ? 'Bắc'
                                : link.side === 'S'
                                  ? 'Nam'
                                  : link.side === 'E'
                                    ? 'Đông'
                                    : 'Tây';
                            return (
                              <span
                                key={`${link.side}_${link.targetRegionId}`}
                                className="rounded-md border border-sky-400/35 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200"
                              >
                                ↔ {sideLabel}: {link.targetRegionName}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRegion(region.id)}
                          className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-400"
                        >
                          Vào bản đồ
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLinkTarget({ id: region.id, name: region.name });
                            setLinkCityName(`TP. mới gần ${region.name}`);
                            setLinkBiome('dong_bang_lon');
                            setLinkSide('E');
                          }}
                          className="cursor-pointer rounded-lg border border-amber-300/60 bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/35"
                          title="Lập thành phố mới liền kề và tự nối đường liên tỉnh"
                        >
                          + Lập TP mới
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartRename(region.id, region.name)}
                          className="cursor-pointer rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-sky-100 transition hover:bg-white/20"
                          title="Đổi tên vùng đất"
                        >
                          Đổi tên
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ok = exportRegionJson(region.id);
                            if (ok) {
                              showNotice(`Đã xuất JSON cho "${region.name}".`, 'success');
                            } else {
                              showNotice('Xuất JSON thất bại.', 'error');
                            }
                          }}
                          className="cursor-pointer rounded-lg bg-sky-500/20 px-2 py-1.5 text-[11px] font-medium text-sky-100 transition hover:bg-sky-500/35"
                          title="Xuất file JSON"
                        >
                          Xuất
                        </button>
                        {isConfirmDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDelete(region.id, region.name)}
                              className="cursor-pointer rounded-lg bg-rose-500 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-400"
                            >
                              Chắc chắn?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded-lg bg-white/10 px-2 py-1.5 text-[11px] text-white/80 hover:bg-white/20"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(region.id);
                              setEditingId(null);
                            }}
                            className="cursor-pointer rounded-lg bg-white/10 px-2 py-1.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/30"
                            title="Xóa vùng đất"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Modal: Create Linked Neighboring City */}
      {linkTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setLinkTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-amber-300/30 bg-slate-900 p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-amber-300">Lập thành phố mới</h3>
                <p className="text-xs text-sky-200/75">
                  Kết nối đường liên tỉnh trực tiếp với <strong>{linkTarget.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkTarget(null)}
                className="cursor-pointer rounded-lg bg-white/10 px-2 py-1 text-xs text-white/80 hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-sky-100">Tên thành phố mới</span>
                <input
                  type="text"
                  value={linkCityName}
                  onChange={(e) => setLinkCityName(e.target.value)}
                  placeholder="VD: TP. Hồ Chí Minh, Biên Hòa, Thủ Đức..."
                  className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold text-sky-100">Địa hình bản đồ</span>
                <select
                  value={linkBiome}
                  onChange={(e) => setLinkBiome(e.target.value as BiomeId)}
                  className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
                >
                  {BIOMES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — {b.subtitle}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-semibold text-sky-100">Hướng nối đường từ {linkTarget.name}</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['N', 'Bắc ↑'],
                      ['E', 'Đông →'],
                      ['S', 'Nam ↓'],
                      ['W', 'Tây ←'],
                    ] as const
                  ).map(([side, label]) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setLinkSide(side)}
                      className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                        linkSide === side
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/15 bg-white/5 text-white hover:bg-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkTarget(null)}
                className="cursor-pointer rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalName = linkCityName.trim() || `TP. mới ${regions.length + 1}`;
                  createLinkedCity(finalName, linkBiome, linkTarget.id, linkSide);
                  setLinkTarget(null);
                }}
                className="cursor-pointer rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
              >
                Lập & Nối đường
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
