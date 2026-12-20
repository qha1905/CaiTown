import React, { useEffect, useRef } from 'react';
import { getRoadDefinition } from '../data/catalog';
import { renderStructureThumbnail } from '../renderer/spriteCache';
import type { LevelUpEvent } from '../store/useGameStore';
import type { RoadType } from '../types/city';

interface LevelUpModalProps {
  event: LevelUpEvent;
  onClose: () => void;
}

const UnlockItemThumb: React.FC<{ kind: 'road' | 'structure'; id: string }> = ({
  kind,
  id,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (kind === 'structure' && ref.current) {
      renderStructureThumbnail(ref.current, id);
    }
  }, [kind, id]);

  if (kind === 'road') {
    const road = getRoadDefinition(id as RoadType);
    return (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60">
        <div
          className="h-3 w-8 rounded-sm border-y-2"
          style={{
            backgroundColor: road.asphaltColor,
            borderColor: road.shoulderColor,
          }}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={ref}
      width={56}
      height={56}
      className="h-11 w-11 shrink-0 rounded-xl bg-slate-950/40"
    />
  );
};

export const LevelUpModal: React.FC<LevelUpModalProps> = ({ event, onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-amber-300/50 bg-slate-900/95 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Banner */}
        <div
          className="relative px-6 py-5 text-center"
          style={{
            background: `linear-gradient(135deg, ${event.tierDef.accentColor}33, rgba(15,23,42,0.95))`,
          }}
        >
          <div className="text-3xl">🎉</div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-widest text-amber-300">
            Chúc mừng thăng cấp!
          </div>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-white">
            Cấp {event.newTier}: {event.tierDef.title}
          </h2>
          <p className="mt-1 text-xs text-sky-100/80">
            Đô thị đã vươn lên từ <strong>Cấp {event.previousTier}</strong> lên{' '}
            <strong>Cấp {event.newTier}</strong>. {event.tierDef.description}
          </p>
        </div>

        {/* Newly Unlocked Items */}
        <div className="px-6 py-4">
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            Công trình mới vừa mở khóa ({event.unlockedItems.length})
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {event.unlockedItems.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5"
              >
                <UnlockItemThumb kind={item.kind} id={item.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-bold text-white">
                      {item.name}
                    </span>
                    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                      {item.categoryLabel}
                    </span>
                    {item.sizeLabel && (
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                        {item.sizeLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-sky-100/70">
                    {item.description}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-amber-300">
                  {item.cost.toLocaleString('vi-VN')} VNĐ
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-center border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-amber-400 px-6 py-2 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300"
          >
            Tiếp tục xây dựng
          </button>
        </div>
      </div>
    </div>
  );
};
