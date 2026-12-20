import React, { useEffect } from 'react';

interface OnboardingGuideProps {
  regionName: string;
  onStartBuilding: () => void;
  onClose: () => void;
}

const GUIDE_STEPS: Array<{
  icon: string;
  title: string;
  body: string;
  accent: string;
}> = [
  {
    icon: '🛣️',
    title: '1. Kẻ đường giao thông trước',
    body: 'Mở danh mục Giao thông và kéo vẽ Đường đất đỏ hoặc Đường bê tông. Mọi khu nhà, điện và nước đều kết nối theo đường.',
    accent: 'border-amber-400/40 bg-amber-500/10',
  },
  {
    icon: '⚡',
    title: '2. Đặt nguồn Điện & Nước',
    body: 'Vào Tiện ích để đặt Trạm biến áp / Điện mặt trời và Giếng khoan / Tháp nước gần đường. Điện nước tự lan truyền, không cần kéo dây.',
    accent: 'border-sky-400/40 bg-sky-500/10',
  },
  {
    icon: '🏘️',
    title: '3. Quy hoạch Khu (Dân cư · Thương mại · Sản xuất)',
    body: 'Kẻ ô Khu dân cư, Thương mại và Sản xuất sát đường. Nhà cửa sẽ tự mọc và nâng cấp khi đủ điện, nước và hạnh phúc.',
    accent: 'border-emerald-400/40 bg-emerald-500/10',
  },
  {
    icon: '🌊',
    title: '4. Chống ngập theo mùa Việt Nam',
    body: 'Chú ý nhãn mùa góc trên phải (Mùa khô / Mùa mưa / Mùa nước nổi). Gắn Cống thoát nước trực tiếp lên đường và đắp Đê bao ven sông trước mùa mưa.',
    accent: 'border-cyan-400/40 bg-cyan-500/10',
  },
  {
    icon: '✋',
    title: '5. Điều khiển & Chỉnh sửa nhanh',
    body: 'Kéo chuột phải hoặc WASD để di chuyển, cuộn chuột để zoom, phím Space tạm dừng. Nhấn giữ ~0.5 giây lên công trình để Di chuyển hoặc Xóa.',
    accent: 'border-violet-400/40 bg-violet-500/10',
  },
];

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
  regionName,
  onStartBuilding,
  onClose,
}) => {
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

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-amber-300/40 bg-slate-900/95 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-emerald-500/10 to-sky-500/20 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/20 text-xl">
              🧭
            </span>
            <div>
              <h2 className="text-base font-extrabold text-amber-300">
                Chào mừng đến với {regionName}!
              </h2>
              <p className="text-xs text-sky-100/80">
                Hướng dẫn nhanh 5 bước để xây dựng đô thị Việt Nam đầu tiên của bạn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-sm text-white/60 transition hover:bg-white/15 hover:text-white"
            title="Đóng hướng dẫn (Esc)"
          >
            ✕
          </button>
        </div>

        {/* Steps */}
        <div className="flex max-h-[65vh] flex-col gap-2.5 overflow-y-auto p-5">
          {GUIDE_STEPS.map((step) => (
            <div
              key={step.title}
              className={`flex items-start gap-3 rounded-2xl border p-3 ${step.accent}`}
            >
              <span className="mt-0.5 text-xl leading-none">{step.icon}</span>
              <div>
                <div className="text-xs font-bold text-white">{step.title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-sky-100/80">
                  {step.body}
                </p>
              </div>
            </div>
          ))}

          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3.5 py-2.5 text-[11px] text-amber-100">
            ✨ <strong>Mẹo:</strong> Khi mới bắt đầu hoặc vừa lên cấp đô thị, các công trình
            mới mở khóa sẽ được gắn nhãn{' '}
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              MỚI
            </span>{' '}
            nổi bật trong Menu Xây dựng.
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-white/5 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={onStartBuilding}
            className="cursor-pointer rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
          >
            Bắt đầu xây dựng ›
          </button>
        </div>
      </div>
    </div>
  );
};
