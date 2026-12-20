import type {
  BuildCategoryId,
  RoadDefinition,
  RoadType,
  StructureDefinition,
  ZoneType,
} from '../types/city';

export interface BuildCategoryDefinition {
  id: BuildCategoryId;
  name: string;
  shortName: string;
  accent: string;
  description: string;
}

export interface ZoneDefinition {
  id: ZoneType;
  name: string;
  cost: number;
  description: string;
  fillColor: string;
  borderColor: string;
  badgeColor: string;
}

export const BUILD_CATEGORIES: BuildCategoryDefinition[] = [
  {
    id: 'traffic',
    name: 'Giao thông',
    shortName: 'Giao thông',
    accent: '#94a3b8',
    description: '6 loại đường tự động nối ngã ba/ngã tư/cầu, cống thoát nước và đê bao',
  },
  {
    id: 'zone',
    name: 'Khu quy hoạch',
    shortName: 'Quy hoạch',
    accent: '#4ade80',
    description: 'Dân cư, Thương mại và Sản xuất tự phát triển khi nối đường',
  },
  {
    id: 'utility',
    name: 'Tiện ích & Chống ngập',
    shortName: 'Tiện ích',
    accent: '#38bdf8',
    description: 'Điện, nước, trạm bơm chống ngập, hồ điều hòa và xử lý rác',
  },
  {
    id: 'service',
    name: 'Dịch vụ & Công viên',
    shortName: 'Dịch vụ',
    accent: '#f472b6',
    description: 'Công viên cây xanh, chợ quê, trường học, bệnh viện và cứu hỏa',
  },
  {
    id: 'landmark',
    name: 'Công cộng & Địa danh',
    shortName: 'Công cộng',
    accent: '#fbbf24',
    description: 'Công viên, thể thao, quản lý, tôn giáo, trang trí và địa danh Việt Nam',
  },
];

export const ROAD_DEFINITIONS: RoadDefinition[] = [
  {
    id: 'dirt',
    name: 'Đường đất đỏ',
    cost: 30,
    bridgeCostMultiplier: 1.5,
    description: 'Đường làng mộc mạc chi phí thấp, phù hợp xóm nhỏ ban đầu.',
    unlockTier: 1,
    lanes: 1,
    asphaltColor: '#a67b56',
    shoulderColor: '#7f5e3f',
    markingColor: 'rgba(245, 222, 179, 0.35)',
  },
  {
    id: 'concrete',
    name: 'Đường bê tông nông thôn',
    cost: 60,
    bridgeCostMultiplier: 1.5,
    description: 'Mặt bê tông sạch sẽ, bền hơn khi mưa rào.',
    unlockTier: 1,
    lanes: 1,
    asphaltColor: '#9ca3af',
    shoulderColor: '#6b7280',
    markingColor: '#e5e7eb',
  },
  {
    id: 'asphalt',
    name: 'Đường nhựa 2 làn',
    cost: 120,
    bridgeCostMultiplier: 1.6,
    description: 'Đường phố tiêu chuẩn có vạch kẻ và vỉa hè gọn gàng.',
    unlockTier: 1,
    lanes: 2,
    asphaltColor: '#475569',
    shoulderColor: '#cbd5e1',
    markingColor: '#f8fafc',
  },
  {
    id: 'boulevard',
    name: 'Đại lộ cây xanh',
    cost: 240,
    bridgeCostMultiplier: 1.6,
    description: 'Đại lộ rộng thoáng trồng cây xanh hai bên, giảm ngập nhẹ.',
    unlockTier: 2,
    lanes: 4,
    hasTrees: true,
    hasMedian: true,
    asphaltColor: '#334155',
    shoulderColor: '#e2e8f0',
    markingColor: '#fde047',
  },
  {
    id: 'highway',
    name: 'Quốc lộ',
    cost: 360,
    bridgeCostMultiplier: 1.7,
    description: 'Trục giao thông huyết mạch nối khu công nghiệp và liên vùng.',
    unlockTier: 3,
    lanes: 4,
    hasMedian: true,
    asphaltColor: '#1e293b',
    shoulderColor: '#94a3b8',
    markingColor: '#fbbf24',
  },
  {
    id: 'expressway',
    name: 'Cao tốc',
    cost: 500,
    bridgeCostMultiplier: 1.8,
    description: 'Tuyến cao tốc tốc độ cao, dải phân cách chuẩn hiện đại.',
    unlockTier: 4,
    lanes: 6,
    hasMedian: true,
    asphaltColor: '#0f172a',
    shoulderColor: '#64748b',
    markingColor: '#facc15',
  },
];

export const DRAIN_UPGRADE = {
  id: 'drain',
  name: 'Cống thoát nước',
  costPerLevel: 80,
  maxLevel: 3 as const,
  description: 'Nâng cấp trực tiếp trên ô Đường (tối đa cấp 3), không tốn đất riêng.',
};

export const EMBANKMENT_DEF = {
  id: 'embankment',
  name: 'Đê bao / Kè chắn sóng',
  cost: 90,
  description: 'Đặt dọc bờ nước để chắn triều cường và nước sông dâng.',
};

export const ZONE_DEFINITIONS: ZoneDefinition[] = [
  {
    id: 'residential',
    name: 'Khu Dân cư',
    cost: 40,
    description: 'Mọc nhà cấp 4, nhà ống, chung cư khi nối đường.',
    fillColor: 'rgba(34, 197, 94, 0.32)',
    borderColor: '#4ade80',
    badgeColor: '#16a34a',
  },
  {
    id: 'commercial',
    name: 'Khu Thương mại',
    cost: 60,
    description: 'Mọc tạp hóa, quán cà phê, shophouse, trung tâm thương mại.',
    fillColor: 'rgba(59, 130, 246, 0.32)',
    borderColor: '#60a5fa',
    badgeColor: '#2563eb',
  },
  {
    id: 'industrial',
    name: 'Khu Sản xuất',
    cost: 50,
    description: 'Mọc xưởng thủ công, kho bãi và nhà máy công nghiệp.',
    fillColor: 'rgba(245, 158, 11, 0.32)',
    borderColor: '#fbbf24',
    badgeColor: '#d97706',
  },
];

export const STRUCTURE_DEFINITIONS: StructureDefinition[] = [
  // Tiện ích & Chống ngập
  {
    id: 'power_substation',
    name: 'Trạm biến áp',
    category: 'utility',
    width: 1,
    height: 1,
    cost: 450,
    description: 'Cung cấp điện cho khu dân cư và nhà máy lân cận.',
    unlockTier: 1,
    serviceRadius: 6,
  },
  {
    id: 'solar_plant',
    name: 'Nhà máy điện mặt trời',
    category: 'utility',
    width: 2,
    height: 2,
    cost: 1400,
    description: 'Nguồn điện sạch công suất lớn, không gây ô nhiễm.',
    unlockTier: 2,
    serviceRadius: 12,
  },
  {
    id: 'water_tower',
    name: 'Tháp nước',
    category: 'utility',
    width: 1,
    height: 1,
    cost: 400,
    description: 'Cấp nước sạch ổn định theo mạng lưới đường.',
    unlockTier: 1,
    serviceRadius: 6,
  },
  {
    id: 'pump_station',
    name: 'Trạm bơm chống ngập',
    category: 'utility',
    width: 1,
    height: 1,
    cost: 650,
    description: 'Rút nước nhanh chóng cho vùng thấp lân cận khi mưa lớn.',
    unlockTier: 1,
    serviceRadius: 5,
  },
  {
    id: 'retention_lake',
    name: 'Hồ điều hòa',
    category: 'utility',
    width: 2,
    height: 2,
    cost: 950,
    description: 'Hồ sinh thái trữ nước mưa, giảm ngập và tăng hạnh phúc.',
    unlockTier: 2,
    serviceRadius: 7,
  },
  {
    id: 'waste_plant',
    name: 'Trạm xử lý rác',
    category: 'utility',
    width: 2,
    height: 2,
    cost: 1100,
    description: 'Thu gom và xử lý chất thải giúp đô thị sạch sẽ.',
    unlockTier: 2,
    serviceRadius: 8,
  },

  // Dịch vụ & Công viên
  {
    id: 'park_small',
    name: 'Công viên cây xanh',
    category: 'service',
    width: 1,
    height: 1,
    cost: 200,
    description: 'Tăng thấm nước tự nhiên và mang lại bóng mát cho phố phường.',
    unlockTier: 1,
    serviceRadius: 4,
  },
  {
    id: 'lotus_park',
    name: 'Vườn hoa & Hồ sen',
    category: 'service',
    width: 2,
    height: 2,
    cost: 550,
    description: 'Không gian xanh đậm chất Việt Nam, hút nước và tăng giá đất.',
    unlockTier: 1,
    serviceRadius: 6,
  },
  {
    id: 'traditional_market',
    name: 'Chợ truyền thống',
    category: 'service',
    width: 2,
    height: 2,
    cost: 850,
    description: 'Chợ quê nhộn nhịp mái ngói đỏ, tăng thương mại khu vực.',
    unlockTier: 1,
    serviceRadius: 6,
  },
  {
    id: 'clinic',
    name: 'Trạm y tế',
    category: 'service',
    width: 1,
    height: 1,
    cost: 550,
    description: 'Chăm sóc sức khỏe cơ bản cho cư dân khu phố.',
    unlockTier: 1,
    serviceRadius: 6,
  },
  {
    id: 'police_station',
    name: 'Đồn công an',
    category: 'service',
    width: 1,
    height: 1,
    cost: 550,
    description: 'Giữ gìn an ninh trật tự, nâng cao hạnh phúc khu phố.',
    unlockTier: 1,
    serviceRadius: 7,
  },
  {
    id: 'fire_station',
    name: 'Trạm cứu hỏa',
    category: 'service',
    width: 1,
    height: 1,
    cost: 600,
    description: 'Bảo vệ an toàn phòng cháy cho khu dân cư và nhà xưởng.',
    unlockTier: 2,
    serviceRadius: 7,
  },
  {
    id: 'school',
    name: 'Trường tiểu học',
    category: 'service',
    width: 2,
    height: 2,
    cost: 1000,
    description: 'Trường học mái ngói vàng tươi nâng cao hạnh phúc cư dân.',
    unlockTier: 2,
    serviceRadius: 8,
  },
  {
    id: 'hospital',
    name: 'Bệnh viện đa khoa',
    category: 'service',
    width: 2,
    height: 2,
    cost: 1800,
    description: 'Cơ sở y tế hiện đại phục vụ rộng khắp đô thị.',
    unlockTier: 3,
    serviceRadius: 10,
  },
  {
    id: 'university',
    name: 'Đại học',
    category: 'service',
    width: 3,
    height: 3,
    cost: 2800,
    description: 'Khuôn viên đại học rộng lớn thúc đẩy phát triển đô thị cao cấp.',
    unlockTier: 4,
    serviceRadius: 13,
  },

  // Địa danh Việt Nam
  {
    id: 'one_pillar_pagoda',
    name: 'Chùa Một Cột',
    category: 'landmark',
    width: 1,
    height: 1,
    cost: 1500,
    description: 'Biểu tượng kiến trúc cổ kính (đặt được cả trên mặt nước).',
    unlockTier: 2,
    allowWater: true,
    serviceRadius: 8,
  },
  {
    id: 'ben_thanh_market',
    name: 'Chợ Bến Thành',
    category: 'landmark',
    width: 3,
    height: 3,
    cost: 3200,
    description: 'Tháp đồng hồ và bốn cổng chợ đặc trưng giữa trung tâm.',
    unlockTier: 3,
    serviceRadius: 12,
  },
  {
    id: 'dragon_bridge',
    name: 'Cầu Rồng (Quảng trường)',
    category: 'landmark',
    width: 3,
    height: 3,
    cost: 3600,
    description: 'Tổ hợp biểu tượng vòm rồng vàng rực rỡ bên bờ sông.',
    unlockTier: 4,
    allowWater: true,
    serviceRadius: 12,
  },
  {
    id: 'landmark_81',
    name: 'Tháp Landmark 81',
    category: 'landmark',
    width: 3,
    height: 3,
    cost: 5500,
    description: 'Tòa tháp kính vút cao lấy cảm hứng từ bó tre Việt Nam.',
    unlockTier: 5,
    serviceRadius: 16,
  },

  // Công cộng Việt Nam (Công viên, Thể thao, Quản lý, Tôn giáo, Trang trí)
  {
    id: 'banyan_square',
    name: 'Cây đa giếng nước',
    category: 'landmark',
    width: 1,
    height: 1,
    cost: 300,
    description: 'Không gian sinh hoạt làng quê cổ truyền, tăng hạnh phúc và thấm nước.',
    unlockTier: 1,
    serviceRadius: 4,
  },
  {
    id: 'fountain_plaza',
    name: 'Quảng trường đài phun nước',
    category: 'landmark',
    width: 2,
    height: 2,
    cost: 900,
    description: 'Quảng trường lát đá trung tâm với đài phun nước xanh mát.',
    unlockTier: 2,
    serviceRadius: 6,
  },
  {
    id: 'mini_football',
    name: 'Sân bóng đá mini',
    category: 'landmark',
    width: 2,
    height: 2,
    cost: 1200,
    description: 'Sân cỏ nhân tạo có khung thành và lưới bao, nâng cao sức khỏe cư dân.',
    unlockTier: 2,
    serviceRadius: 7,
  },
  {
    id: 'stadium_vn',
    name: 'Sân vận động Mỹ Đình',
    category: 'landmark',
    width: 3,
    height: 3,
    cost: 4200,
    description: 'Sân vận động quốc gia cỡ lớn, tăng mạnh hạnh phúc toàn thành phố.',
    unlockTier: 4,
    serviceRadius: 14,
  },
  {
    id: 'ubnd_ward',
    name: 'UBND Phường / Thị trấn',
    category: 'landmark',
    width: 2,
    height: 2,
    cost: 1800,
    description: 'Trụ sở hành chính mái ngói đỏ treo cờ Tổ quốc phục vụ quản lý địa phương.',
    unlockTier: 2,
    serviceRadius: 9,
  },
  {
    id: 'city_hall_vn',
    name: 'Tòa thị chính Thành phố',
    category: 'landmark',
    width: 3,
    height: 3,
    cost: 4500,
    description: 'Kiến trúc Pháp cổ vàng kem, biểu tượng hành chính của đô thị hiện đại.',
    unlockTier: 4,
    serviceRadius: 15,
  },
  {
    id: 'village_communal_house',
    name: 'Đình làng cổ',
    category: 'landmark',
    width: 2,
    height: 2,
    cost: 1300,
    description: 'Đình làng mái đao cong đặc trưng văn hóa truyền thống Bắc Bộ.',
    unlockTier: 1,
    serviceRadius: 7,
  },
  {
    id: 'bamboo_hedge',
    name: 'Lũy tre / Hàng rào xanh',
    category: 'landmark',
    width: 1,
    height: 1,
    cost: 120,
    description: 'Dải tre xanh làng quê giúp trang trí cảnh quan và chắn gió giữ đất.',
    unlockTier: 1,
    serviceRadius: 2,
  },

  // Hạ tầng giao thông công cộng & điều tiết Việt Nam
  {
    id: 'traffic_light',
    name: 'Trụ đèn tín hiệu',
    category: 'traffic',
    width: 1,
    height: 1,
    cost: 250,
    description: 'Đèn xanh/vàng/đỏ điều tiết xe qua nút giao, giảm kẹt xe bán kính 3 ô.',
    unlockTier: 1,
    serviceRadius: 3,
  },
  {
    id: 'roundabout_vn',
    name: 'Vòng xoay bùng binh',
    category: 'traffic',
    width: 2,
    height: 2,
    cost: 1200,
    description: 'Vòng xoay tiểu cảnh hoa giữa ngã tư, giải tỏa ùn tắc bán kính 6 ô.',
    unlockTier: 2,
    serviceRadius: 6,
  },
  {
    id: 'bus_stop',
    name: 'Trạm xe buýt',
    category: 'traffic',
    width: 1,
    height: 1,
    cost: 350,
    description: 'Nhà chờ xe buýt mái xanh đặc trưng, giảm kẹt xe bán kính 4 ô.',
    unlockTier: 2,
    serviceRadius: 4,
  },
  {
    id: 'bus_station',
    name: 'Bến xe khách',
    category: 'traffic',
    width: 2,
    height: 2,
    cost: 1600,
    description: 'Bến xe liên tỉnh kiểu Miền Đông / Mỹ Đình, giảm kẹt xe bán kính 7 ô.',
    unlockTier: 3,
    serviceRadius: 7,
  },
  {
    id: 'train_station',
    name: 'Ga tàu hỏa Bắc-Nam',
    category: 'traffic',
    width: 2,
    height: 2,
    cost: 2200,
    description: 'Ga đường sắt kiến trúc vàng cổ điển kiểu Ga Hà Nội / Sài Gòn.',
    unlockTier: 3,
    serviceRadius: 8,
  },
  {
    id: 'metro_station',
    name: 'Ga Metro trên cao',
    category: 'traffic',
    width: 2,
    height: 2,
    cost: 3500,
    description: 'Tuyến Metro kiểu Cát Linh / Bến Thành, giải tỏa kẹt xe mạnh bán kính 10 ô.',
    unlockTier: 4,
    serviceRadius: 10,
  },
  {
    id: 'airport_vn',
    name: 'Sân bay quốc tế',
    category: 'traffic',
    width: 3,
    height: 3,
    cost: 12000,
    description: 'Sân bay hiện đại kiểu Nội Bài / Tân Sơn Nhất, tăng mạnh thương mại & du lịch.',
    unlockTier: 5,
    serviceRadius: 16,
  },
];

export const ZONE_BUILDING_DEFINITIONS: StructureDefinition[] = [
  // Dân cư (Residential)
  {
    id: 'zone_res_1',
    name: 'Nhà cấp 4 mái ngói',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Nhà ở cấp 1 thoáng mát kiểu Việt Nam.',
    unlockTier: 1,
  },
  {
    id: 'zone_res_2',
    name: 'Nhà ống phố thị',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Nhà ống 3 tầng ban công xanh, bồn nước inox.',
    unlockTier: 1,
  },
  {
    id: 'zone_res_3',
    name: 'Chung cư cao tầng',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Khu căn hộ hiện đại mật độ dân số cao.',
    unlockTier: 1,
  },
  // Thương mại (Commercial)
  {
    id: 'zone_com_1',
    name: 'Tạp hóa & Cà phê phố',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Cửa hàng nhỏ mái hiên sọc phục vụ cư dân địa phương.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_2',
    name: 'Shophouse thương mại',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Nhà phố kinh doanh nhộn nhịp với biển hiệu sáng.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_2_1x2',
    name: 'Cửa hàng 1×2 (Highlands / KFC)',
    category: 'service',
    width: 1,
    height: 2,
    cost: 0,
    description: 'Highlands Coffee, KFC trải trọn mảnh đất 1×2.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_2_2x1',
    name: 'Cửa hàng 2×1 (Highlands / KFC)',
    category: 'service',
    width: 2,
    height: 1,
    cost: 0,
    description: 'Highlands Coffee, KFC trải trọn mảnh đất 2×1.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_3',
    name: 'Trung tâm thương mại',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Cửa hàng tiện lợi & siêu thị WinMart, GS25, Circle K.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_3_1x3',
    name: 'Siêu thị mini 1×3 (WinMart / GS25 / Circle K)',
    category: 'service',
    width: 1,
    height: 3,
    cost: 0,
    description: 'WinMart, GS25, Circle K trải trọn mảnh đất 1×3.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_3_3x1',
    name: 'Siêu thị mini 3×1 (WinMart / GS25 / Circle K)',
    category: 'service',
    width: 3,
    height: 1,
    cost: 0,
    description: 'WinMart, GS25, Circle K trải trọn mảnh đất 3×1.',
    unlockTier: 1,
  },
  {
    id: 'zone_com_4',
    name: 'Đại siêu thị / TTTM 2×2',
    category: 'service',
    width: 2,
    height: 2,
    cost: 0,
    description: 'Lotte Mart, Vincom, GO!, Sense City, AEON Mall trải trọn mảnh đất 2×2.',
    unlockTier: 1,
  },
  // Sản xuất (Industrial)
  {
    id: 'zone_ind_1',
    name: 'Xưởng thủ công',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Cơ sở sản xuất nhỏ mái tôn tạo việc làm ban đầu.',
    unlockTier: 1,
  },
  {
    id: 'zone_ind_2',
    name: 'Kho bãi sản xuất',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Xưởng quy mô vừa đáp ứng nhu cầu hàng hóa.',
    unlockTier: 1,
  },
  {
    id: 'zone_ind_3',
    name: 'Nhà máy công nghiệp',
    category: 'service',
    width: 1,
    height: 1,
    cost: 0,
    description: 'Nhà máy lớn đóng góp thuế cao nhưng gây ô nhiễm.',
    unlockTier: 1,
  },
];

export function getZoneBuildingDefId(zone: ZoneType, level: 1 | 2 | 3): string {
  const prefix =
    zone === 'residential' ? 'res' : zone === 'commercial' ? 'com' : 'ind';
  return `zone_${prefix}_${level}`;
}

const ROAD_MAP = new Map<RoadType, RoadDefinition>(
  ROAD_DEFINITIONS.map((def) => [def.id, def]),
);

const STRUCTURE_MAP = new Map<string, StructureDefinition>([
  ...STRUCTURE_DEFINITIONS.map((def) => [def.id, def] as const),
  ...ZONE_BUILDING_DEFINITIONS.map((def) => [def.id, def] as const),
]);

const ZONE_MAP = new Map<ZoneType, ZoneDefinition>(
  ZONE_DEFINITIONS.map((def) => [def.id, def]),
);

export function getRoadDefinition(roadType: RoadType): RoadDefinition {
  const def = ROAD_MAP.get(roadType);
  if (!def) throw new Error(`Unknown road type: ${roadType}`);
  return def;
}

export function getStructureDefinition(defId: string): StructureDefinition {
  const def = STRUCTURE_MAP.get(defId);
  if (!def) throw new Error(`Unknown structure definition: ${defId}`);
  return def;
}

export function getZoneDefinition(zoneType: ZoneType): ZoneDefinition {
  const def = ZONE_MAP.get(zoneType);
  if (!def) throw new Error(`Unknown zone type: ${zoneType}`);
  return def;
}

export function getStructuresByCategory(
  category: Exclude<BuildCategoryId, 'zone'>,
): StructureDefinition[] {
  return STRUCTURE_DEFINITIONS.filter((s) => s.category === category);
}
