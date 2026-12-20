import React from 'react';
import type { BuildCategoryId, RegionState, ToolSelection } from '../types/city';

const POWER_DEF_IDS = new Set(['power_substation', 'solar_plant']);
const WATER_DEF_IDS = new Set(['water_tower']);

export type TutorialStepId =
  | 'open_menu'
  | 'select_zone_cat'
  | 'select_residential'
  | 'place_zone'
  | 'select_traffic_cat'
  | 'select_road'
  | 'place_road'
  | 'select_utility_power'
  | 'place_power'
  | 'select_utility_water'
  | 'place_water'
  | 'done';

export interface TutorialStatus {
  step: TutorialStepId;
  stepNumber: number;
  totalSteps: number;
  message: string;
  subHint?: string;
  highlightButton?: 'build_toggle' | null;
  highlightCategory?: BuildCategoryId | null;
  highlightItemId?: string | null;
  isComplete: boolean;
}

export function getRegionTutorialProgress(region: RegionState): {
  residentialZones: number;
  roadTiles: number;
  hasPowerSource: boolean;
  hasWaterSource: boolean;
} {
  let residentialZones = 0;
  let roadTiles = 0;
  for (const row of region.tiles) {
    for (const tile of row) {
      if (tile.zone === 'residential') residentialZones += 1;
      if (tile.road) roadTiles += 1;
    }
  }

  let hasPowerSource = false;
  let hasWaterSource = false;
  for (const st of Object.values(region.structures)) {
    if (POWER_DEF_IDS.has(st.defId)) hasPowerSource = true;
    if (WATER_DEF_IDS.has(st.defId)) hasWaterSource = true;
  }

  return { residentialZones, roadTiles, hasPowerSource, hasWaterSource };
}

export function computeTutorialStatus(
  region: RegionState,
  menuOpen: boolean,
  selectedCategory: BuildCategoryId | null,
  activeTool: ToolSelection,
): TutorialStatus {
  const { residentialZones, roadTiles, hasPowerSource, hasWaterSource } =
    getRegionTutorialProgress(region);
  const totalSteps = 4;

  // Step 1: Plan a residential zone
  if (residentialZones === 0) {
    if (activeTool.kind === 'zone' && activeTool.zoneType === 'residential') {
      return {
        step: 'place_zone',
        stepNumber: 1,
        totalSteps,
        message: 'Hãy kéo chuột trái lên vùng đất bằng phẳng để quy hoạch Khu dân cư!',
        subHint: 'Mỗi ô khu dân cư chỉ 100 VNĐ — nên kẻ cụm 3×3 hoặc 4×4 ô.',
        isComplete: false,
      };
    }
    if (!menuOpen) {
      return {
        step: 'open_menu',
        stepNumber: 1,
        totalSteps,
        message: `Chào mừng đến với ${region.name}! Muốn xây một thành phố thật lớn chứ? Hãy bấm nút Xây dựng (🏗️) để bắt đầu.`,
        highlightButton: 'build_toggle',
        isComplete: false,
      };
    }
    if (selectedCategory !== 'zone') {
      return {
        step: 'select_zone_cat',
        stepNumber: 1,
        totalSteps,
        message: 'Chào mừng đến với CaiTown! Trước tiên, hãy mở mục "Khu quy hoạch" để đón cư dân mới chuyển đến.',
        highlightCategory: 'zone',
        isComplete: false,
      };
    }
    return {
      step: 'select_residential',
      stepNumber: 1,
      totalSteps,
      message: 'Tuyệt! Giờ hãy chọn "Khu dân cư" rồi kẻ lên bản đồ.',
      highlightItemId: 'residential',
      isComplete: false,
    };
  }

  // Step 2: Build roads next to residential zone
  if (roadTiles === 0) {
    if (activeTool.kind === 'road') {
      return {
        step: 'place_road',
        stepNumber: 2,
        totalSteps,
        message: 'Tuyệt! Giờ hãy kéo vẽ đường sát khu dân cư để mọi người có thể đến nhà mới.',
        subHint: 'Đường tự nối ngã ba, ngã tư và bắc cầu khi đi qua sông.',
        isComplete: false,
      };
    }
    if (!menuOpen) {
      return {
        step: 'open_menu',
        stepNumber: 2,
        totalSteps,
        message: 'Tuyệt! Giờ hãy mở lại Menu Xây dựng (🏗️) để nối đường cho khu dân cư.',
        highlightButton: 'build_toggle',
        isComplete: false,
      };
    }
    if (selectedCategory !== 'traffic') {
      return {
        step: 'select_traffic_cat',
        stepNumber: 2,
        totalSteps,
        message: 'Tuyệt! Giờ hãy chọn mục "Giao thông" để xây đường bao quanh khu dân cư.',
        highlightCategory: 'traffic',
        isComplete: false,
      };
    }
    return {
      step: 'select_road',
      stepNumber: 2,
      totalSteps,
      message: 'Chọn "Đường đất đỏ" hoặc "Đường bê tông" để bắt đầu kẻ đường.',
      highlightItemId: 'dirt',
      isComplete: false,
    };
  }

  // Step 3: Place power source
  if (!hasPowerSource) {
    if (activeTool.kind === 'structure' && POWER_DEF_IDS.has(activeTool.defId)) {
      return {
        step: 'place_power',
        stepNumber: 3,
        totalSteps,
        message: 'Hãy đặt nguồn điện gần đường — điện sẽ tự lan truyền sang các khu nhà!',
        isComplete: false,
      };
    }
    if (!menuOpen) {
      return {
        step: 'open_menu',
        stepNumber: 3,
        totalSteps,
        message: 'Mở Menu Xây dựng (🏗️) → Tiện ích để cấp điện cho khu dân cư.',
        highlightButton: 'build_toggle',
        isComplete: false,
      };
    }
    if (selectedCategory !== 'utility') {
      return {
        step: 'select_utility_power',
        stepNumber: 3,
        totalSteps,
        message: 'Rất tốt! Giờ hãy vào mục "Tiện ích" để đặt nguồn Điện.',
        highlightCategory: 'utility',
        isComplete: false,
      };
    }
    return {
      step: 'place_power',
      stepNumber: 3,
      totalSteps,
      message: 'Chọn "Trạm biến áp" (hoặc Điện mặt trời) rồi đặt gần đường.',
      highlightItemId: 'power_substation',
      isComplete: false,
    };
  }

  // Step 4: Place water source
  if (!hasWaterSource) {
    if (activeTool.kind === 'structure' && WATER_DEF_IDS.has(activeTool.defId)) {
      return {
        step: 'place_water',
        stepNumber: 4,
        totalSteps,
        message: 'Đặt nguồn nước gần đường — nước sạch sẽ tự cấp cho cả khu phố!',
        isComplete: false,
      };
    }
    if (!menuOpen) {
      return {
        step: 'open_menu',
        stepNumber: 4,
        totalSteps,
        message: 'Bước cuối! Mở Menu Xây dựng (🏗️) → Tiện ích để đặt nguồn Nước sạch.',
        highlightButton: 'build_toggle',
        isComplete: false,
      };
    }
    if (selectedCategory !== 'utility') {
      return {
        step: 'select_utility_water',
        stepNumber: 4,
        totalSteps,
        message: 'Bước cuối! Vào mục "Tiện ích" để đặt "Tháp nước" cho cư dân.',
        highlightCategory: 'utility',
        isComplete: false,
      };
    }
    return {
      step: 'place_water',
      stepNumber: 4,
      totalSteps,
      message: 'Chọn "Tháp nước" rồi đặt gần đường để hoàn tất hạ tầng cơ bản!',
      highlightItemId: 'water_tower',
      isComplete: false,
    };
  }

  return {
    step: 'done',
    stepNumber: totalSteps,
    totalSteps,
    message: 'Xong rồi! Hãy chờ mọi người chuyển đến và xây tổ ấm mới nhé. Nhớ chú ý nhãn mùa để phòng ngập lụt!',
    subHint: 'Mẹo: nhấn giữ ~0.5 giây lên công trình để Di chuyển hoặc Xóa.',
    isComplete: true,
  };
}

interface InteractiveTutorialProps {
  status: TutorialStatus;
  onDismiss: () => void;
}

export const InteractiveTutorial: React.FC<InteractiveTutorialProps> = ({
  status,
  onDismiss,
}) => {
  return (
    <>
      {/* Subtle golden outer frame like TheoTown while tutorial is active */}
      {!status.isComplete && (
        <div className="pointer-events-none fixed inset-0 z-10 rounded-xl ring-4 ring-inset ring-amber-400/55" />
      )}

      {/* Bottom Interactive Guide Banner */}
      <div className="pointer-events-auto fixed bottom-4 left-1/2 z-30 w-[min(92vw,680px)] -translate-x-1/2">
        <div
          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-white shadow-2xl backdrop-blur-md transition ${
            status.isComplete
              ? 'border-emerald-300/70 bg-slate-900/92'
              : 'border-amber-300/80 bg-slate-900/92'
          }`}
        >
          {/* Guide Character Badge */}
          <div
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-2xl shadow-inner ${
              status.isComplete
                ? 'border-emerald-300/60 bg-emerald-500/20'
                : 'border-amber-300/60 bg-amber-400/20'
            }`}
          >
            <span>{status.isComplete ? '🎉' : '🧑‍💼'}</span>
            {!status.isComplete && (
              <span className="absolute -bottom-1 -right-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                {status.stepNumber}/{status.totalSteps}
              </span>
            )}
          </div>

          {/* Message Body */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider ${
                  status.isComplete ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {status.isComplete
                  ? 'Hoàn thành hướng dẫn'
                  : `Hướng dẫn bước ${status.stepNumber}/${status.totalSteps}`}
              </span>
              {!status.isComplete && (
                <div className="flex gap-1">
                  {Array.from({ length: status.totalSteps }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 w-4 rounded-full transition ${
                        idx < status.stepNumber - 1
                          ? 'bg-emerald-400'
                          : idx === status.stepNumber - 1
                            ? 'bg-amber-400'
                            : 'bg-white/20'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
            <p className="mt-0.5 text-xs font-semibold leading-snug text-white">
              {status.message}
            </p>
            {status.subHint && (
              <p className="mt-0.5 text-[10px] text-sky-200/80">{status.subHint}</p>
            )}
          </div>

          {/* Action button */}
          <button
            type="button"
            onClick={onDismiss}
            className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              status.isComplete
                ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                : 'border border-white/15 bg-white/10 text-white/75 hover:bg-white/20 hover:text-white'
            }`}
            title={status.isComplete ? 'Đóng hướng dẫn' : 'Bỏ qua hướng dẫn'}
          >
            {status.isComplete ? 'Hoàn tất ✓' : 'Bỏ qua'}
          </button>
        </div>
      </div>
    </>
  );
};
