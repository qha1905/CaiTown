import type { BiomeDefinition, BiomeId } from '../types/city';

export const BIOMES: BiomeDefinition[] = [
  {
    id: 'bac_bo',
    name: 'Làng Quê Bắc Bộ',
    subtitle: 'Đồng bằng sông Hồng',
    description:
      'Đồng bằng trù phú rộng lớn, xen kẽ đồi đất cao thoáng mát và một nhánh sông quanh co hiền hòa.',
    weatherRiskLabel: 'Mưa giông vừa',
    tags: ['Đồng bằng rộng', 'Đồi đất cao', 'Dễ quy hoạch'],
    accentColor: '#4d7c0f',
    palette: {
      waterDeep: '#2b6cb0',
      waterShallow: '#4299e1',
      waterFoam: '#bee3f8',
      lowLandTop: '#8ab858',
      lowLandAlt: '#7fae4f',
      plainsTop: '#76b04b',
      plainsAlt: '#6ba342',
      hillTop: '#5e9640',
      hillAlt: '#548739',
      cliffLeft: '#9c7a54',
      cliffRight: '#7d5f3e',
      cliffDarkLeft: '#7a5d3d',
      cliffDarkRight: '#61482e',
      treeColor: '#2f6f3e',
      treeHighlight: '#479455',
    },
  },
  {
    id: 'mien_tay',
    name: 'Miền Tây Sông Nước',
    subtitle: 'Đồng bằng sông Cửu Long',
    description:
      'Mạng lưới sông rạch chằng chịt, cù lao xanh tươi và nhiều đất thấp ven sông giàu phù sa nhưng dễ ngập triều cường.',
    weatherRiskLabel: 'Triều cường cao',
    tags: ['Nhiều sông rạch', 'Đất phù sa', 'Thử thách thoát nước'],
    accentColor: '#0284c7',
    palette: {
      waterDeep: '#1d6f8a',
      waterShallow: '#2f95ad',
      waterFoam: '#b8e8f0',
      lowLandTop: '#96b96b',
      lowLandAlt: '#88ad5c',
      plainsTop: '#6eab56',
      plainsAlt: '#639e4c',
      hillTop: '#5b8f4c',
      hillAlt: '#508043',
      cliffLeft: '#8f6d4f',
      cliffRight: '#70543b',
      cliffDarkLeft: '#6e523a',
      cliffDarkRight: '#57402d',
      treeColor: '#2b6b45',
      treeHighlight: '#48915f',
    },
  },
  {
    id: 'ven_song',
    name: 'Đô Thị Ven Sông',
    subtitle: 'Sông lớn chia đôi đôi bờ',
    description:
      'Một dòng sông lớn uốn lượn chia cắt hai bờ đồng bằng bằng phẳng — lý tưởng cho các cây cầu biểu tượng và trục đại lộ.',
    weatherRiskLabel: 'Ngập ven sông',
    tags: ['Sông lớn giữa map', 'Hai bờ đối xứng', 'Phát triển cầu đường'],
    accentColor: '#0f766e',
    palette: {
      waterDeep: '#1e5f8c',
      waterShallow: '#3887b8',
      waterFoam: '#c7e5f7',
      lowLandTop: '#a3be73',
      lowLandAlt: '#95b265',
      plainsTop: '#7eb25c',
      plainsAlt: '#72a551',
      hillTop: '#65944d',
      hillAlt: '#598543',
      cliffLeft: '#9e8468',
      cliffRight: '#7d664f',
      cliffDarkLeft: '#7a654f',
      cliffDarkRight: '#61503e',
      treeColor: '#2f7348',
      treeHighlight: '#4b9663',
    },
  },
  {
    id: 'mien_trung',
    name: 'Thành Phố Biển Miền Trung',
    subtitle: 'Bờ biển cát trắng & dãy đồi',
    description:
      'Một phía là vịnh biển xanh mở rộng với dải cát vàng, phía sau là đồng bằng hẹp tựa lưng vào dãy đồi cao chắn gió.',
    weatherRiskLabel: 'Bão biển mạnh',
    tags: ['Vịnh biển xanh', 'Bãi cát vàng', 'Chống bão & kè biển'],
    accentColor: '#0369a1',
    palette: {
      waterDeep: '#0d5e8a',
      waterShallow: '#2196b8',
      waterFoam: '#dcf4fc',
      lowLandTop: '#e6d2a2',
      lowLandAlt: '#dcc590',
      plainsTop: '#88b55d',
      plainsAlt: '#7ba752',
      hillTop: '#648f48',
      hillAlt: '#59803f',
      cliffLeft: '#a68c72',
      cliffRight: '#856e58',
      cliffDarkLeft: '#806954',
      cliffDarkRight: '#665341',
      treeColor: '#2d6e4e',
      treeHighlight: '#45946b',
    },
  },
];

export const BIOME_MAP: Record<BiomeId, BiomeDefinition> = BIOMES.reduce(
  (acc, biome) => {
    acc[biome.id] = biome;
    return acc;
  },
  {} as Record<BiomeId, BiomeDefinition>,
);

export function getBiomeDefinition(id: BiomeId): BiomeDefinition {
  return BIOME_MAP[id];
}
