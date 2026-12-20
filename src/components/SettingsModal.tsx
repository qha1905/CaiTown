import React, { useEffect, useRef, useState } from 'react';
import { getTotalRepairCost, getWeatherIcon, getWeatherLabel } from '../engine/weather';
import type { RegionState } from '../types/city';

interface SettingsModalProps {
  region: RegionState;
  stormDamageEnabled: boolean;
  soundEnabled: boolean;
  lastSavedAt: number | null;
  onToggleStormDamage: (enabled: boolean) => void;
  onToggleSound: (enabled: boolean) => void;
  onRepairAll: () => void;
  onSaveNow: () => void;
  onExportJson: () => void;
  onImportJson: (rawJson: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  region,
  stormDamageEnabled,
  soundEnabled,
  lastSavedAt,
  onToggleStormDamage,
  onToggleSound,
  onRepairAll,
  onSaveNow,
  onExportJson,
  onImportJson,
  onClose,
}) => {
  const weather = region.weather;
  const repairSummary = getTotalRepairCost(region);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const res = onImportJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'Không thể nhập file JSON này.');
      } else {
        onClose();
      }
    } catch {
      setImportError('Không thể đọc nội dung file.');
    }
  };

  const formattedSavedAt = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Chưa lưu';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-slate-900/95 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="text-lg">⚙️</span>
            <div>
              <h2 className="text-sm font-bold text-amber-300">Cài đặt đô thị</h2>
              <p className="text-[11px] text-sky-100/70">Thời tiết nhiệt đới, thiên tai & âm thanh</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm text-white/60 transition hover:bg-white/15 hover:text-white"
            title="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5 text-xs">
          {/* Audio Toggle */}
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div>
              <div className="font-bold text-white">Âm thanh hiệu ứng & thời tiết</div>
              <p className="mt-1 leading-relaxed text-[11px] text-sky-100/70">
                Bật/tắt âm thanh Web Audio API (tiếng đặt công trình, phá dỡ, mưa rơi nhẹ,
                sấm chớp và lên cấp đô thị).
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={() => onToggleSound(!soundEnabled)}
              className={`relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full transition ${
                soundEnabled ? 'bg-sky-500' : 'bg-slate-600'
              }`}
              title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  soundEnabled ? 'left-5.5' : 'left-0.5'
                }`}
              />
            </button>
          </div>

          {/* Storm Damage Toggle */}
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div>
              <div className="font-bold text-white">Hư hại do bão lớn</div>
              <p className="mt-1 leading-relaxed text-[11px] text-sky-100/70">
                Khi bật, bão nhiệt đới có thể gây hư hại nhẹ (50% hiệu suất, không mất công trình)
                cho một tỷ lệ nhỏ công trình thiếu bảo vệ. Tắt để vô hiệu hóa hoàn toàn.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={stormDamageEnabled}
              onClick={() => onToggleStormDamage(!stormDamageEnabled)}
              className={`relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full transition ${
                stormDamageEnabled ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
              title={stormDamageEnabled ? 'Tắt hư hại bão lớn' : 'Bật hư hại bão lớn'}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  stormDamageEnabled ? 'left-5.5' : 'left-0.5'
                }`}
              />
            </button>
          </div>

          {/* Current Weather Info */}
          {weather && (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <div className="mb-2 font-semibold text-sky-200">Thời tiết hiện tại</div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{getWeatherIcon(weather.current)}</span>
                  <div>
                    <div className="font-bold text-white">
                      {getWeatherLabel(weather.current)}
                    </div>
                    <div className="text-[11px] text-sky-100/65">
                      Còn khoảng {weather.daysRemaining} ngày
                      {weather.highTide ? ' · Có triều cường' : ''}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                    stormDamageEnabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  Bão: {stormDamageEnabled ? 'BẬT' : 'TẮT'}
                </span>
              </div>
            </div>
          )}

          {/* Repair All Shortcut */}
          {repairSummary.count > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3.5">
              <div>
                <div className="font-bold text-amber-200">
                  {repairSummary.count} công trình hư hại nhẹ
                </div>
                <div className="text-[11px] text-amber-100/75">
                  Chi phí sửa tất cả: {repairSummary.totalCost.toLocaleString('vi-VN')} VNĐ
                </div>
              </div>
              <button
                type="button"
                onClick={onRepairAll}
                className="cursor-pointer rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300"
              >
                🔧 Sửa tất cả
              </button>
            </div>
          )}

          {/* Storage & Backup JSON */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="font-bold text-white">Lưu trữ &amp; Sao lưu bản đồ</div>
              <span className="text-[10px] text-emerald-300/90">
                Tự lưu mỗi 30 giây · {formattedSavedAt}
              </span>
            </div>
            <p className="mb-3 text-[11px] leading-relaxed text-sky-100/70">
              Dữ liệu vùng đất được lưu độc lập trên trình duyệt. Bạn có thể xuất file{' '}
              <code className="rounded bg-black/30 px-1 text-amber-200">.json</code> để sao lưu
              hoặc chuyển sang thiết bị khác.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSaveNow}
                className="cursor-pointer rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-400"
              >
                💾 Lưu ngay
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="cursor-pointer rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-100 transition hover:bg-sky-500/35"
              >
                ⬇️ Xuất JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/25"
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
            {importError && (
              <p className="mt-2 rounded-lg border border-red-400/40 bg-red-950/60 px-2.5 py-1.5 text-[11px] text-red-200">
                {importError}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-white/10 bg-white/5 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-sky-400"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
};
