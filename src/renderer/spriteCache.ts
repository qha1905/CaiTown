import { GAME_CONFIG } from '../config/gameConfig';
import { getStructureDefinition } from '../data/catalog';

export interface CachedSprite {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  /** Logical CSS width at zoom = 1. */
  logicalWidth: number;
  /** Logical CSS height at zoom = 1. */
  logicalHeight: number;
  /** X offset from sprite left edge to the footprint center. */
  anchorX: number;
  /** Y offset from sprite top edge to the bottom-most diamond vertex of the footprint. */
  anchorY: number;
}

type DrawCtx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const SUPERSAMPLE = 2;
const HW = GAME_CONFIG.tileWidth / 2;
const HH = GAME_CONFIG.tileHeight / 2;

const spriteCache = new Map<string, CachedSprite>();
const thumbnailCache = new Map<string, string>();

function createCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el;
}

function get2d(canvas: OffscreenCanvas | HTMLCanvasElement): DrawCtx | null {
  return canvas.getContext('2d') as DrawCtx | null;
}

/**
 * Helper: maps local footprint grid coordinates (gx, gy, zPx) into sprite canvas space.
 * (0,0) is the top-most corner of the structure's isometric footprint.
 */
function createIsoProjector(originX: number, originY: number) {
  return (gx: number, gy: number, z = 0) => ({
    x: originX + (gx - gy) * HW,
    y: originY + (gx + gy) * HH - z,
  });
}

function drawIsoBox(
  ctx: DrawCtx,
  p: (gx: number, gy: number, z?: number) => { x: number; y: number },
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  z0: number,
  z1: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor?: string,
): void {
  const tN = p(gx, gy, z1);
  const tE = p(gx + gw, gy, z1);
  const tS = p(gx + gw, gy + gh, z1);
  const tW = p(gx, gy + gh, z1);

  const bE = p(gx + gw, gy, z0);
  const bS = p(gx + gw, gy + gh, z0);
  const bW = p(gx, gy + gh, z0);

  // Left face (SW)
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(tW.x, tW.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.lineTo(bW.x, bW.y);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Right face (SE)
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(tS.x, tS.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(bE.x, bE.y);
  ctx.lineTo(bS.x, bS.y);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Top face
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(tN.x, tN.y);
  ctx.lineTo(tE.x, tE.y);
  ctx.lineTo(tS.x, tS.y);
  ctx.lineTo(tW.x, tW.y);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}

function drawPitchedRoof(
  ctx: DrawCtx,
  p: (gx: number, gy: number, z?: number) => { x: number; y: number },
  gx: number,
  gy: number,
  gw: number,
  gh: number,
  zBase: number,
  ridgeH: number,
  frontColor: string,
  sideColor: string,
  ridgeColor: string,
): void {
  const n = p(gx, gy, zBase);
  const e = p(gx + gw, gy, zBase);
  const s = p(gx + gw, gy + gh, zBase);
  const w = p(gx, gy + gh, zBase);
  const rA = p(gx + gw * 0.5, gy, zBase + ridgeH);
  const rB = p(gx + gw * 0.5, gy + gh, zBase + ridgeH);

  // Back-left slope
  ctx.fillStyle = sideColor;
  ctx.beginPath();
  ctx.moveTo(w.x, w.y);
  ctx.lineTo(n.x, n.y);
  ctx.lineTo(rA.x, rA.y);
  ctx.lineTo(rB.x, rB.y);
  ctx.closePath();
  ctx.fill();

  // Front-right slope (lit)
  ctx.fillStyle = frontColor;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(e.x, e.y);
  ctx.lineTo(rA.x, rA.y);
  ctx.lineTo(rB.x, rB.y);
  ctx.closePath();
  ctx.fill();

  // Gable face (SW)
  ctx.fillStyle = '#e8dcc8';
  ctx.beginPath();
  ctx.moveTo(w.x, w.y);
  ctx.lineTo(s.x, s.y);
  ctx.lineTo(rB.x, rB.y);
  ctx.closePath();
  ctx.fill();

  // Roof ridge
  ctx.strokeStyle = ridgeColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rA.x, rA.y);
  ctx.lineTo(rB.x, rB.y);
  ctx.stroke();

  // Tile line accents
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 0.6;
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    const a = p(gx + gw * (0.5 + 0.5 * t), gy, zBase + ridgeH * (1 - t));
    const b = p(gx + gw * (0.5 + 0.5 * t), gy + gh, zBase + ridgeH * (1 - t));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawGroundBase(
  ctx: DrawCtx,
  p: (gx: number, gy: number, z?: number) => { x: number; y: number },
  w: number,
  h: number,
  fill: string,
  border?: string,
): void {
  const n = p(0, 0, 0);
  const e = p(w, 0, 0);
  const s = p(w, h, 0);
  const west = p(0, h, 0);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(n.x, n.y);
  ctx.lineTo(e.x, e.y);
  ctx.lineTo(s.x, s.y);
  ctx.lineTo(west.x, west.y);
  ctx.closePath();
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawTree(
  ctx: DrawCtx,
  x: number,
  y: number,
  scale = 1,
  color = '#2f855a',
  highlight = '#48bb78',
): void {
  // Soft shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 2 * scale, y + 1 * scale, 6 * scale, 3 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#6b4c32';
  ctx.fillRect(x - 1.3 * scale, y - 6 * scale, 2.6 * scale, 6 * scale);

  // Canopy
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - 9 * scale, 6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = highlight;
  ctx.beginPath();
  ctx.arc(x - 1.6 * scale, y - 10.6 * scale, 3.6 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawWindowGrid(
  ctx: DrawCtx,
  p: (gx: number, gy: number, z?: number) => { x: number; y: number },
  face: 'left' | 'right',
  gx: number,
  gy: number,
  span: number,
  zBottom: number,
  zTop: number,
  cols: number,
  rows: number,
  color = '#93c5fd',
): void {
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++) {
    const z = zBottom + ((r + 0.5) / rows) * (zTop - zBottom);
    for (let c = 0; c < cols; c++) {
      const t = (c + 0.5) / cols;
      const pos =
        face === 'left'
          ? p(gx + t * span, gy, z)
          : p(gx, gy + t * span, z);
      ctx.beginPath();
      ctx.moveTo(pos.x - 1.6, pos.y - 2.2);
      ctx.lineTo(pos.x + 1.6, pos.y - 1.4);
      ctx.lineTo(pos.x + 1.6, pos.y + 1.8);
      ctx.lineTo(pos.x - 1.6, pos.y + 1.0);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawSignPlaque(
  ctx: DrawCtx,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor: string,
  stripeColor: string,
): void {
  ctx.fillStyle = bgColor;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(x - w / 2 + 1.5, y - h / 2 + 1.5, w - 3, Math.max(1.5, h * 0.35));
}

function drawBrandSign(
  ctx: DrawCtx,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor: string,
  textColor: string,
  label: string,
  borderColor?: string,
): void {
  ctx.fillStyle = bgColor;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  }
  ctx.fillStyle = textColor;
  ctx.font = `900 ${Math.max(4.8, h * 0.62)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.3, w - 2);
}

function getZoneVariantCount(defId: string): number {
  switch (defId) {
    case 'zone_res_1':
      return 4;
    case 'zone_res_2':
    case 'zone_res_3':
      return 4;
    case 'zone_com_1':
      return 2;
    case 'zone_com_2':
    case 'zone_com_2_1x2':
    case 'zone_com_2_2x1':
      return 2;
    case 'zone_com_3':
    case 'zone_com_3_1x3':
    case 'zone_com_3_3x1':
      return 3;
    case 'zone_com_4':
      return 5;
    case 'zone_ind_1':
    case 'zone_ind_2':
      return 3;
    case 'zone_ind_3':
      return 4;
    default:
      return 1;
  }
}

function drawSpriteContent(
  ctx: DrawCtx,
  defId: string,
  w: number,
  h: number,
  p: (gx: number, gy: number, z?: number) => { x: number; y: number },
  variant = 0,
  biome = 'ven_song',
): void {
  // Soft ambient ground shadow slightly offset right
  const sh = p(w * 0.52, h * 0.52, 0);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(sh.x + 3, sh.y + 2, (w + h) * HW * 0.28, (w + h) * HH * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (defId) {
    case 'power_substation': {
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      drawIsoBox(ctx, p, 0.16, 0.18, 0.42, 0.42, 0, 18, '#e2e8f0', '#94a3b8', '#64748b');
      drawIsoBox(ctx, p, 0.58, 0.25, 0.25, 0.45, 0, 12, '#64748b', '#475569', '#334155');
      // High-voltage ceramic insulators
      const ins1 = p(0.68, 0.36, 12);
      const ins2 = p(0.72, 0.56, 12);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ins1.x, ins1.y);
      ctx.lineTo(ins1.x, ins1.y - 11);
      ctx.moveTo(ins2.x, ins2.y);
      ctx.lineTo(ins2.x, ins2.y - 11);
      ctx.stroke();
      // Yellow bolt sign
      const s = p(0.35, 0.6, 9);
      drawSignPlaque(ctx, s.x, s.y, 10, 6, '#facc15', '#b45309');
      break;
    }

    case 'solar_plant': {
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      for (let gx = 0.2; gx < 1.6; gx += 0.6) {
        for (let gy = 0.22; gy < 1.6; gy += 0.55) {
          drawIsoBox(ctx, p, gx, gy, 0.45, 0.36, 2, 8, '#1d4ed8', '#1e3a8a', '#0f172a', '#60a5fa');
        }
      }
      drawIsoBox(ctx, p, 1.48, 0.2, 0.35, 0.4, 0, 14, '#f8fafc', '#cbd5e1', '#94a3b8');
      const bolt = p(1.65, 0.6, 7);
      drawSignPlaque(ctx, bolt.x, bolt.y, 9, 5, '#22c55e', '#facc15');
      break;
    }

    case 'water_tower': {
      drawGroundBase(ctx, p, w, h, '#bbf7d0', '#4ade80');
      const base = p(0.5, 0.5, 0);
      // Four steel legs
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      for (const ox of [-9, -3, 3, 9]) {
        ctx.beginPath();
        ctx.moveTo(base.x + ox, base.y + Math.abs(ox) * 0.2);
        ctx.lineTo(base.x + ox * 0.65, base.y - 26);
        ctx.stroke();
      }
      // Tank cylinder
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(base.x - 11, base.y - 40, 22, 16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(base.x - 11, base.y - 40, 11, 16);
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y - 40, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.ellipse(base.x, base.y - 24, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // White stripe
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(base.x - 11, base.y - 33, 22, 3);
      break;
    }

    case 'pump_station': {
      drawGroundBase(ctx, p, w, h, '#94a3b8', '#475569');
      drawIsoBox(ctx, p, 0.16, 0.18, 0.66, 0.55, 0, 16, '#0ea5e9', '#e2e8f0', '#cbd5e1', '#334155');
      // Blue water intake pipes
      const pipe = p(0.5, 0.85, 6);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(pipe.x - 8, pipe.y - 4, 16, 6);
      const roof = p(0.45, 0.45, 22);
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.arc(roof.x, roof.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(roof.x - 2, roof.y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'retention_lake': {
      drawGroundBase(ctx, p, w, h, '#4ade80', '#16a34a');
      // Deep blue basin
      const n = p(0.2, 0.2, 0);
      const e = p(1.8, 0.2, 0);
      const s = p(1.8, 1.8, 0);
      const west = p(0.2, 1.8, 0);
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(s.x, s.y);
      ctx.lineTo(west.x, west.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Shimmer ripples
      const c = p(1, 1, 0);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 20, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      const t1 = p(0.15, 1.75, 0);
      const t2 = p(1.85, 0.2, 0);
      drawTree(ctx, t1.x, t1.y, 0.9);
      drawTree(ctx, t2.x, t2.y, 0.85);
      break;
    }

    case 'waste_plant': {
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      drawIsoBox(ctx, p, 0.18, 0.22, 0.95, 1.0, 0, 22, '#94a3b8', '#e2e8f0', '#94a3b8');
      drawPitchedRoof(ctx, p, 0.18, 0.22, 0.95, 1.0, 22, 10, '#65a30d', '#4d7c0f', '#365314');
      drawIsoBox(ctx, p, 1.25, 0.35, 0.5, 0.5, 0, 34, '#e2e8f0', '#cbd5e1', '#94a3b8');
      const stack = p(1.5, 0.6, 36);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.ellipse(stack.x, stack.y, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'park_small': {
      drawGroundBase(ctx, p, w, h, '#4ade80', '#16a34a');
      // Curved stone walkway
      const c = p(0.5, 0.5, 0);
      ctx.fillStyle = '#e7e5e4';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fountain center
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const t1 = p(0.24, 0.28, 0);
      const t2 = p(0.76, 0.3, 0);
      const t3 = p(0.28, 0.78, 0);
      drawTree(ctx, t1.x, t1.y, 0.85, '#15803d', '#4ade80');
      drawTree(ctx, t2.x, t2.y, 0.8, '#166534', '#86efac');
      drawTree(ctx, t3.x, t3.y, 0.72, '#15803d', '#4ade80');
      break;
    }

    case 'lotus_park': {
      drawGroundBase(ctx, p, w, h, '#86efac', '#16a34a');
      const c = p(1, 1, 0);
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lotus pads & pink blooms
      for (const [ox, oy] of [[-14, -3], [12, 4], [2, -6], [-4, 6], [18, -3]]) {
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.ellipse(c.x + ox, c.y + oy, 5, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(c.x + ox, c.y + oy - 1.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Small wooden pavilion
      drawIsoBox(ctx, p, 0.72, 0.72, 0.56, 0.56, 0, 12, '#fef08a', '#92400e', '#78350f');
      drawPitchedRoof(ctx, p, 0.64, 0.64, 0.72, 0.72, 12, 12, '#dc2626', '#991b1b', '#fbbf24');
      const t1 = p(0.25, 1.7, 0);
      const t2 = p(1.75, 0.25, 0);
      drawTree(ctx, t1.x, t1.y, 1.0, '#166534', '#4ade80');
      drawTree(ctx, t2.x, t2.y, 0.95, '#15803d', '#86efac');
      break;
    }

    case 'traditional_market': {
      drawGroundBase(ctx, p, w, h, '#e7e5e4', '#a8a29e');
      drawIsoBox(ctx, p, 0.2, 0.25, 1.6, 1.4, 0, 18, '#fef3c7', '#fde68a', '#eab308');
      drawPitchedRoof(ctx, p, 0.14, 0.18, 1.72, 1.54, 18, 16, '#c2410c', '#9a3412', '#fbbf24');
      // Colorful Vietnamese market awnings
      const a1 = p(0.5, 1.72, 8);
      const a2 = p(1.1, 1.72, 8);
      drawSignPlaque(ctx, a1.x, a1.y, 16, 6, '#ef4444', '#fef08a');
      drawSignPlaque(ctx, a2.x, a2.y, 16, 6, '#0ea5e9', '#ffffff');
      const sign = p(1.0, 1.74, 17);
      drawSignPlaque(ctx, sign.x, sign.y, 24, 7, '#b91c1c', '#facc15');
      break;
    }

    case 'clinic': {
      drawGroundBase(ctx, p, w, h, '#f1f5f9', '#cbd5e1');
      drawIsoBox(ctx, p, 0.15, 0.15, 0.7, 0.7, 0, 24, '#f8fafc', '#ffffff', '#e2e8f0', '#94a3b8');
      drawWindowGrid(ctx, p, 'left', 0.15, 0.85, 0.7, 5, 20, 2, 2, '#60a5fa');
      // Red cross sign
      const cross = p(0.5, 0.86, 18);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cross.x - 4, cross.y - 1.5, 8, 3);
      ctx.fillRect(cross.x - 1.5, cross.y - 4, 3, 8);
      break;
    }

    case 'fire_station': {
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      drawIsoBox(ctx, p, 0.12, 0.16, 0.76, 0.68, 0, 22, '#ef4444', '#f8fafc', '#e2e8f0');
      drawIsoBox(ctx, p, 0.12, 0.16, 0.76, 0.68, 22, 26, '#dc2626', '#b91c1c', '#991b1b');
      // Garage bay doors
      const bay = p(0.5, 0.85, 6);
      drawSignPlaque(ctx, bay.x, bay.y, 16, 10, '#334155', '#ef4444');
      break;
    }

    case 'school': {
      drawGroundBase(ctx, p, w, h, '#bbf7d0', '#4ade80');
      // Main classic yellow Vietnamese school block
      drawIsoBox(ctx, p, 0.18, 0.25, 1.64, 0.7, 0, 26, '#fef08a', '#fde047', '#eab308', '#ca8a04');
      drawPitchedRoof(ctx, p, 0.14, 0.22, 1.72, 0.76, 26, 13, '#dc2626', '#991b1b', '#facc15');
      drawWindowGrid(ctx, p, 'left', 0.2, 0.96, 1.55, 6, 22, 5, 2, '#0284c7');
      // Courtyard flagpole
      const fp = p(1.0, 1.48, 0);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fp.x, fp.y);
      ctx.lineTo(fp.x, fp.y - 26);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(fp.x, fp.y - 26, 10, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(fp.x + 3.5, fp.y - 24, 3, 2);
      const t = p(0.25, 1.68, 0);
      drawTree(ctx, t.x, t.y, 0.9);
      break;
    }

    case 'hospital': {
      drawGroundBase(ctx, p, w, h, '#f1f5f9', '#94a3b8');
      drawIsoBox(ctx, p, 0.22, 0.22, 1.56, 1.32, 0, 42, '#f8fafc', '#ffffff', '#dbeafe', '#94a3b8');
      drawIsoBox(ctx, p, 0.55, 0.45, 0.9, 0.8, 42, 56, '#e2e8f0', '#f8fafc', '#cbd5e1');
      drawWindowGrid(ctx, p, 'left', 0.25, 1.54, 1.45, 8, 38, 5, 4, '#38bdf8');
      drawWindowGrid(ctx, p, 'right', 1.78, 0.25, 1.25, 8, 38, 4, 4, '#60a5fa');
      const cross = p(1.0, 1.55, 48);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cross.x - 6, cross.y - 2, 12, 4);
      ctx.fillRect(cross.x - 2, cross.y - 6, 4, 12);
      break;
    }

    case 'university': {
      drawGroundBase(ctx, p, w, h, '#86efac', '#16a34a');
      // Grand U-shaped Vietnamese university complex
      drawIsoBox(ctx, p, 0.25, 0.25, 2.5, 0.9, 0, 34, '#fef3c7', '#fde68a', '#eab308');
      drawPitchedRoof(ctx, p, 0.2, 0.2, 2.6, 1.0, 34, 16, '#b91c1c', '#7f1d1d', '#fbbf24');
      drawIsoBox(ctx, p, 0.25, 1.15, 0.8, 1.35, 0, 26, '#fef3c7', '#fde68a', '#eab308');
      drawPitchedRoof(ctx, p, 0.2, 1.15, 0.9, 1.4, 26, 12, '#b91c1c', '#7f1d1d', '#fbbf24');
      drawIsoBox(ctx, p, 1.95, 1.15, 0.8, 1.35, 0, 26, '#fef3c7', '#fde68a', '#eab308');
      drawPitchedRoof(ctx, p, 1.9, 1.15, 0.9, 1.4, 26, 12, '#b91c1c', '#7f1d1d', '#fbbf24');
      drawWindowGrid(ctx, p, 'left', 0.3, 1.16, 2.3, 8, 30, 7, 2, '#0284c7');
      const t1 = p(1.5, 2.2, 0);
      const t2 = p(1.2, 1.8, 0);
      drawTree(ctx, t1.x, t1.y, 1.05);
      drawTree(ctx, t2.x, t2.y, 0.9);
      break;
    }

    case 'one_pillar_pagoda': {
      drawGroundBase(ctx, p, w, h, '#0ea5e9', '#bae6fd');
      // Stone lotus pillar
      const center = p(0.5, 0.5, 0);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(center.x - 4, center.y - 18, 8, 18);
      // Pagoda wooden body
      drawIsoBox(ctx, p, 0.26, 0.26, 0.48, 0.48, 16, 28, '#fef08a', '#991b1b', '#7f1d1d');
      // Curved multi-tier roof
      drawPitchedRoof(ctx, p, 0.14, 0.14, 0.72, 0.72, 28, 14, '#c2410c', '#9a3412', '#facc15');
      // Golden spire
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - 42);
      ctx.lineTo(center.x, center.y - 52);
      ctx.stroke();
      break;
    }

    case 'ben_thanh_market': {
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      // Market hall body
      drawIsoBox(ctx, p, 0.22, 0.25, 2.56, 2.3, 0, 26, '#fef3c7', '#fde68a', '#eab308', '#ca8a04');
      drawPitchedRoof(ctx, p, 0.18, 0.2, 2.64, 2.4, 26, 18, '#b45309', '#92400e', '#facc15');
      // Iconic clock tower at front gate
      drawIsoBox(ctx, p, 1.08, 2.15, 0.84, 0.65, 0, 56, '#fef9c3', '#fde047', '#eab308');
      drawPitchedRoof(ctx, p, 1.02, 2.1, 0.96, 0.75, 56, 14, '#dc2626', '#991b1b', '#facc15');
      // Clock face
      const clk = p(1.5, 2.8, 42);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(clk.x, clk.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(clk.x, clk.y);
      ctx.lineTo(clk.x, clk.y - 4.5);
      ctx.moveTo(clk.x, clk.y);
      ctx.lineTo(clk.x + 3.2, clk.y + 1.5);
      ctx.stroke();
      // Main arch sign
      const arch = p(1.5, 2.82, 16);
      drawSignPlaque(ctx, arch.x, arch.y, 26, 8, '#7f1d1d', '#facc15');
      break;
    }

    case 'dragon_bridge': {
      drawGroundBase(ctx, p, w, h, '#0284c7', '#38bdf8');
      // Bridge deck diagonally across plaza
      drawIsoBox(ctx, p, 0.15, 0.95, 2.7, 1.05, 8, 15, '#e2e8f0', '#94a3b8', '#64748b');
      // Golden dragon wave arches
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const d0 = p(0.3, 1.48, 16);
      const d1 = p(0.95, 1.48, 52);
      const d2 = p(1.55, 1.48, 22);
      const d3 = p(2.15, 1.48, 58);
      const d4 = p(2.75, 1.48, 28);
      ctx.moveTo(d0.x, d0.y);
      ctx.quadraticCurveTo(d1.x, d1.y, d2.x, d2.y);
      ctx.quadraticCurveTo(d3.x, d3.y, d4.x, d4.y);
      ctx.stroke();
      // Highlight spine
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Dragon head accent
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(d4.x, d4.y - 3, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(d4.x + 2, d4.y - 4, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'landmark_81': {
      drawGroundBase(ctx, p, w, h, '#86efac', '#16a34a');
      drawIsoBox(ctx, p, 0.35, 0.35, 2.3, 2.3, 0, 22, '#cbd5e1', '#e2e8f0', '#94a3b8');
      // Bundled-bamboo staggered glass towers
      const modules: Array<[number, number, number, number, number]> = [
        [0.65, 0.65, 0.55, 0.55, 72],
        [1.2, 0.65, 0.55, 0.55, 96],
        [1.75, 0.65, 0.55, 0.55, 62],
        [0.65, 1.2, 0.55, 0.55, 114],
        [1.2, 1.2, 0.55, 0.55, 168], // central crown
        [1.75, 1.2, 0.55, 0.55, 108],
        [0.65, 1.75, 0.55, 0.55, 66],
        [1.2, 1.75, 0.55, 0.55, 92],
        [1.75, 1.75, 0.55, 0.55, 78],
      ];
      for (const [mx, my, mw, mh, mz] of modules) {
        drawIsoBox(ctx, p, mx, my, mw, mh, 22, mz, '#bae6fd', '#38bdf8', '#0284c7', '#e0f2fe');
      }
      // Glowing spire
      const tip = p(1.47, 1.47, 168);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x, tip.y - 34);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y - 35, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bus_stop': {
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      // Small sidewalk pad & blue Vietnamese bus shelter
      drawIsoBox(ctx, p, 0.22, 0.28, 0.56, 0.3, 0, 14, '#e2e8f0', '#94a3b8', '#64748b');
      drawIsoBox(ctx, p, 0.18, 0.24, 0.64, 0.38, 14, 18, '#0284c7', '#0369a1', '#075985');
      // Yellow bus sign pole
      const sp = p(0.8, 0.72, 0);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x, sp.y - 18);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 19, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bus_station': {
      drawGroundBase(ctx, p, w, h, '#94a3b8', '#475569');
      // Terminal building with blue arched roof
      drawIsoBox(ctx, p, 0.2, 0.2, 1.55, 0.85, 0, 22, '#f8fafc', '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, p, 0.15, 0.15, 1.65, 0.95, 22, 28, '#2563eb', '#1d4ed8', '#1e40af');
      // Parking bay markings + parked buses
      drawIsoBox(ctx, p, 0.28, 1.25, 0.55, 0.24, 0, 9, '#4ade80', '#16a34a', '#15803d');
      drawIsoBox(ctx, p, 1.05, 1.25, 0.55, 0.24, 0, 9, '#60a5fa', '#2563eb', '#1d4ed8');
      break;
    }

    case 'train_station': {
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      // Track strip along the back
      drawIsoBox(ctx, p, 0.05, 0.15, 1.9, 0.35, 0, 3, '#475569', '#334155', '#1e293b');
      // Classic yellow Vietnamese colonial station facade (Ga Hà Nội / Ga Sài Gòn)
      drawIsoBox(ctx, p, 0.2, 0.55, 1.6, 0.9, 0, 26, '#fef08a', '#facc15', '#ca8a04');
      // Terracotta pitched roof band
      drawIsoBox(ctx, p, 0.14, 0.5, 1.72, 1.0, 26, 33, '#dc2626', '#b91c1c', '#991b1b');
      // Central clock pediment
      drawIsoBox(ctx, p, 0.72, 0.55, 0.56, 0.9, 33, 44, '#fef08a', '#eab308', '#a16207');
      // Train carriage
      drawIsoBox(ctx, p, 0.35, 0.2, 0.9, 0.26, 3, 12, '#f8fafc', '#0284c7', '#0369a1');
      break;
    }

    case 'metro_station': {
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      // Elevated concrete viaduct piers
      drawIsoBox(ctx, p, 0.3, 0.75, 0.22, 0.5, 0, 18, '#cbd5e1', '#94a3b8', '#64748b');
      drawIsoBox(ctx, p, 1.48, 0.75, 0.22, 0.5, 0, 18, '#cbd5e1', '#94a3b8', '#64748b');
      // Elevated deck
      drawIsoBox(ctx, p, 0.02, 0.55, 1.96, 0.9, 18, 24, '#f1f5f9', '#cbd5e1', '#94a3b8');
      // Modern glass canopy (Cát Linh / Bến Thành style)
      drawIsoBox(ctx, p, 0.22, 0.48, 1.56, 1.04, 24, 38, '#7dd3fc', '#0ea5e9', '#0284c7', '#e0f2fe');
      // Sleek green/white Metro train visible inside
      drawIsoBox(ctx, p, 0.38, 0.72, 1.1, 0.36, 24, 32, '#f8fafc', '#22c55e', '#16a34a');
      break;
    }

    case 'airport_vn': {
      drawGroundBase(ctx, p, w, h, '#64748b', '#334155');
      // Runway strip with white centerline
      drawIsoBox(ctx, p, 0.1, 2.0, 2.8, 0.75, 0, 2, '#334155', '#1e293b', '#0f172a');
      // Sweeping modern terminal building (Nội Bài / Tân Sơn Nhất)
      drawIsoBox(ctx, p, 0.35, 0.35, 2.2, 1.15, 0, 20, '#f8fafc', '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, p, 0.28, 0.28, 2.34, 1.29, 20, 28, '#38bdf8', '#0284c7', '#0369a1', '#e0f2fe');
      // Air Traffic Control Tower
      drawIsoBox(ctx, p, 2.15, 0.5, 0.45, 0.45, 0, 56, '#f8fafc', '#cbd5e1', '#94a3b8');
      drawIsoBox(ctx, p, 2.02, 0.37, 0.71, 0.71, 56, 68, '#bae6fd', '#0ea5e9', '#0369a1');
      // Stylized parked jet airplane
      drawIsoBox(ctx, p, 0.75, 2.2, 0.95, 0.24, 2, 10, '#f8fafc', '#cbd5e1', '#0284c7');
      drawIsoBox(ctx, p, 1.05, 1.85, 0.28, 0.95, 5, 7, '#f8fafc', '#cbd5e1', '#94a3b8');
      break;
    }

    case 'police_station': {
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      // Main police building (cream walls + blue badge trim)
      drawIsoBox(ctx, p, 0.14, 0.14, 0.72, 0.72, 0, 22, '#f8fafc', '#e2e8f0', '#cbd5e1', '#475569');
      // Roof overhang
      drawIsoBox(ctx, p, 0.1, 0.1, 0.8, 0.8, 22, 26, '#1d4ed8', '#1e40af', '#1e3a8a');
      // Red/blue police beacon sign on top
      drawIsoBox(ctx, p, 0.34, 0.34, 0.32, 0.18, 26, 30, '#ef4444', '#dc2626', '#2563eb');
      // Windows
      const wp1 = p(0.3, 0.86, 12);
      const wp2 = p(0.62, 0.86, 12);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(wp1.x - 3, wp1.y - 3, 5, 5);
      ctx.fillRect(wp2.x - 3, wp2.y - 3, 5, 5);
      // Entrance door
      const dp = p(0.5, 0.86, 4);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(dp.x - 3, dp.y - 4, 6, 8);
      break;
    }

    case 'zone_res_1': {
      // Nhà dân cư đặc trưng theo vùng miền Việt Nam:
      // - bac_bo: Nhà 3 gian, Nhà 5 gian, Nhà sàn vùng núi phía Bắc, Nhà trình tường
      // - mien_trung: Nhà rường, Nhà chống bão, Nhà rông Tây Nguyên, Nhà dài Tây Nguyên
      // - mien_tay: Nhà lá dừa nước, Nhà 3 gian miền Tây, Nhà bè nổi, Nhà lá ven rạch
      // - ven_song: Đan xen nhà 3 gian Bắc Bộ, nhà chống bão miền Trung, nhà 3 gian miền Tây, nhà cấp 4 ngói đỏ
      const v = variant % 4;

      if (biome === 'bac_bo') {
        if (v === 0) {
          // Nhà 3 gian Bắc Bộ (sân gạch đỏ, hiên gỗ, mái ngói đỏ thẫm)
          drawGroundBase(ctx, p, w, h, '#fca5a5', '#b91c1c');
          drawIsoBox(ctx, p, 0.14, 0.2, 0.72, 0.52, 0, 12, '#fef3c7', '#fde68a', '#f59e0b', '#78350f');
          drawPitchedRoof(ctx, p, 0.1, 0.16, 0.8, 0.6, 12, 12, '#b91c1c', '#991b1b', '#7f1d1d');
          for (const dx of [0.28, 0.5, 0.72]) {
            const d = p(dx, 0.72, 4);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(d.x - 2, d.y - 3, 4, 6);
          }
        } else if (v === 1) {
          // Nhà 5 gian Bắc Bộ (dài rộng, tường vôi vàng kem, 3 cửa chính + 2 cửa phụ)
          drawGroundBase(ctx, p, w, h, '#fed7aa', '#c2410c');
          drawIsoBox(ctx, p, 0.08, 0.24, 0.84, 0.44, 0, 11, '#fef9c3', '#fef08a', '#fde047', '#92400e');
          drawPitchedRoof(ctx, p, 0.05, 0.2, 0.9, 0.52, 11, 11, '#dc2626', '#b91c1c', '#7f1d1d');
          for (const dx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
            const d = p(dx, 0.68, 3.5);
            ctx.fillStyle = '#713f12';
            ctx.fillRect(d.x - 1.5, d.y - 2.5, 3, 5);
          }
        } else if (v === 2) {
          // Nhà sàn vùng núi phía Bắc (cột gỗ nâng sàn cao, mái xám nâu)
          drawGroundBase(ctx, p, w, h, '#bbf7d0', '#16a34a');
          for (const [cx, cy] of [
            [0.24, 0.24],
            [0.72, 0.24],
            [0.24, 0.72],
            [0.72, 0.72],
          ] as const) {
            const leg = p(cx, cy, 0);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(leg.x - 1.3, leg.y - 11, 2.6, 11);
          }
          drawIsoBox(ctx, p, 0.16, 0.18, 0.68, 0.58, 10, 21, '#a16207', '#92400e', '#713f12', '#451a03');
          drawPitchedRoof(ctx, p, 0.12, 0.14, 0.76, 0.66, 21, 13, '#78716c', '#57534e', '#44403c');
        } else {
          // Nhà trình tường vùng cao (tường đất vàng dày, mái ngói âm dương đen xám)
          drawGroundBase(ctx, p, w, h, '#d9f99d', '#65a30d');
          drawIsoBox(ctx, p, 0.16, 0.2, 0.68, 0.56, 0, 14, '#d97706', '#f59e0b', '#b45309', '#78350f');
          drawPitchedRoof(ctx, p, 0.12, 0.16, 0.76, 0.64, 14, 10, '#374151', '#1f2937', '#111827');
          const d = p(0.5, 0.76, 4);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(d.x - 2.5, d.y - 4, 5, 8);
        }
        break;
      }

      if (biome === 'mien_trung') {
        if (v === 0) {
          // Nhà rường cổ miền Trung (khung gỗ trầm, mái ngói âm dương xám đỏ)
          drawGroundBase(ctx, p, w, h, '#dcfce7', '#22c55e');
          drawIsoBox(ctx, p, 0.15, 0.2, 0.7, 0.54, 0, 12, '#78350f', '#92400e', '#713f12', '#451a03');
          drawPitchedRoof(ctx, p, 0.11, 0.16, 0.78, 0.62, 12, 12, '#9a3412', '#7c2d12', '#431407');
          const d = p(0.5, 0.74, 3);
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(d.x - 3, d.y - 3, 6, 6);
        } else if (v === 1) {
          // Nhà chống bão miền Trung (tường dày vôi trắng xanh, mái thấp neo chắc)
          drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
          drawIsoBox(ctx, p, 0.16, 0.18, 0.68, 0.6, 0, 13, '#f8fafc', '#e2e8f0', '#cbd5e1', '#475569');
          drawPitchedRoof(ctx, p, 0.13, 0.15, 0.74, 0.66, 13, 6.5, '#0f766e', '#115e59', '#134e4a');
          const d = p(0.5, 0.78, 4);
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(d.x - 2.5, d.y - 4, 5, 8);
        } else if (v === 2) {
          // Nhà rông Tây Nguyên (mái tranh cao vút hình lưỡi rìu)
          drawGroundBase(ctx, p, w, h, '#fde68a', '#ca8a04');
          for (const [cx, cy] of [
            [0.26, 0.28],
            [0.7, 0.28],
            [0.26, 0.68],
            [0.7, 0.68],
          ] as const) {
            const leg = p(cx, cy, 0);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(leg.x - 1.2, leg.y - 10, 2.4, 10);
          }
          drawIsoBox(ctx, p, 0.2, 0.22, 0.6, 0.52, 9, 17, '#92400e', '#78350f', '#451a03');
          drawPitchedRoof(ctx, p, 0.16, 0.18, 0.68, 0.6, 17, 29, '#b45309', '#92400e', '#78350f');
        } else {
          // Nhà dài Tây Nguyên (gỗ dài, mái tranh dài dốc đều)
          drawGroundBase(ctx, p, w, h, '#d9f99d', '#65a30d');
          drawIsoBox(ctx, p, 0.08, 0.28, 0.84, 0.42, 6, 15, '#78350f', '#92400e', '#451a03');
          drawPitchedRoof(ctx, p, 0.05, 0.24, 0.9, 0.5, 15, 12, '#a16207', '#854d0e', '#713f12');
          const legL = p(0.18, 0.7, 0);
          const legR = p(0.82, 0.7, 0);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(legL.x - 1.2, legL.y - 7, 2.4, 7);
          ctx.fillRect(legR.x - 1.2, legR.y - 7, 2.4, 7);
        }
        break;
      }

      if (biome === 'mien_tay') {
        if (v === 0 || v === 3) {
          // Nhà lá dừa nước miền Tây (mái lá vàng nâu mộc mạc, vách tre)
          drawGroundBase(ctx, p, w, h, '#bbf7d0', '#22c55e');
          drawIsoBox(ctx, p, 0.18, 0.2, 0.64, 0.54, 0, 11, '#d6b37d', '#c29b61', '#a37b45', '#713f12');
          drawPitchedRoof(ctx, p, 0.13, 0.15, 0.74, 0.64, 11, 13, '#a16207', '#854d0e', '#713f12');
          const tp = p(0.16, 0.82, 0);
          drawTree(ctx, tp.x, tp.y, 0.55, '#15803d', '#4ade80');
        } else if (v === 1) {
          // Nhà 3 gian miền Tây (tường xanh bạc hà / vàng nhạt, mái ngói đỏ tươi)
          drawGroundBase(ctx, p, w, h, '#dcfce7', '#4ade80');
          drawIsoBox(ctx, p, 0.14, 0.2, 0.72, 0.54, 0, 12, '#ecfeff', '#a7f3d0', '#6ee7b7', '#0f766e');
          drawPitchedRoof(ctx, p, 0.1, 0.16, 0.8, 0.62, 12, 11, '#ef4444', '#dc2626', '#b91c1c');
          for (const dx of [0.3, 0.5, 0.7]) {
            const d = p(dx, 0.74, 4);
            ctx.fillStyle = '#0f766e';
            ctx.fillRect(d.x - 2, d.y - 3, 4, 6);
          }
        } else {
          // Nhà bè nổi miền Tây (phao xanh trên nền nước, mái tôn xanh dương)
          drawGroundBase(ctx, p, w, h, '#38bdf8', '#0284c7');
          // Wooden floating deck + blue barrels
          drawIsoBox(ctx, p, 0.14, 0.14, 0.72, 0.72, 0, 4, '#92400e', '#0369a1', '#075985');
          drawIsoBox(ctx, p, 0.22, 0.22, 0.56, 0.56, 4, 15, '#e0f2fe', '#fef3c7', '#fde68a', '#78350f');
          drawPitchedRoof(ctx, p, 0.18, 0.18, 0.64, 0.64, 15, 9, '#0284c7', '#0369a1', '#1e3a8a');
        }
        break;
      }

      // ven_song (default): pha trộn đặc trưng 3 miền Bắc - Trung - Nam
      drawGroundBase(ctx, p, w, h, '#bbf7d0', '#4ade80');
      const palettes = [
        { wallTop: '#fef3c7', wallL: '#fde68a', wallR: '#f5d0a9', roofT: '#ef4444', roofL: '#dc2626', roofR: '#b91c1c' }, // 3 gian Bắc Bộ
        { wallTop: '#f8fafc', wallL: '#e2e8f0', wallR: '#cbd5e1', roofT: '#0f766e', roofL: '#115e59', roofR: '#134e4a' }, // chống bão Miền Trung
        { wallTop: '#ecfeff', wallL: '#a7f3d0', wallR: '#6ee7b7', roofT: '#ea580c', roofL: '#c2410c', roofR: '#9a3412' }, // 3 gian Miền Tây
        { wallTop: '#e0f2fe', wallL: '#bae6fd', wallR: '#7dd3fc', roofT: '#b91c1c', roofL: '#991b1b', roofR: '#7f1d1d' }, // nhà cấp 4 ngói đỏ
      ];
      const pal = palettes[v]!;
      drawIsoBox(ctx, p, 0.16, 0.18, 0.68, 0.56, 0, 12, pal.wallTop, pal.wallL, pal.wallR, '#78350f');
      drawPitchedRoof(ctx, p, 0.12, 0.14, 0.76, 0.64, 12, 11, pal.roofT, pal.roofL, pal.roofR);
      const d = p(0.5, 0.74, 3);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(d.x - 2.5, d.y - 3.5, 5, 7);
      if (v === 2) {
        const tp = p(0.18, 0.84, 0);
        drawTree(ctx, tp.x, tp.y, 0.52, '#166534', '#4ade80');
      }
      break;
    }

    case 'zone_res_2': {
      // Nhà ống phố thị 3-4 tầng (4 biến thể màu sắc + mái/bồn nước)
      drawGroundBase(ctx, p, w, h, '#d1fae5', '#34d399');
      const palettes = [
        { wallT: '#f1f5f9', wallL: '#fef9c3', wallR: '#e2e8f0', trim: '#16a34a', h: 32 },
        { wallT: '#ecfeff', wallL: '#a7f3d0', wallR: '#6ee7b7', trim: '#0284c7', h: 36 },
        { wallT: '#fff1f2', wallL: '#fecdd3', wallR: '#fda4af', trim: '#e11d48', h: 30 },
        { wallT: '#eff6ff', wallL: '#bfdbfe', wallR: '#93c5fd', trim: '#f59e0b', h: 38 },
      ];
      const pal = palettes[variant % palettes.length]!;
      drawIsoBox(ctx, p, 0.22, 0.16, 0.56, 0.66, 0, pal.h, pal.wallT, pal.wallL, pal.wallR, '#64748b');
      // Accent facade trim & balconies
      drawIsoBox(ctx, p, 0.2, 0.76, 0.6, 0.08, 12, 14, pal.trim, pal.trim, '#334155');
      drawIsoBox(ctx, p, 0.2, 0.76, 0.6, 0.08, 22, 24, pal.trim, pal.trim, '#334155');
      if (variant % 2 === 0) {
        // Bồn nước inox
        drawIsoBox(ctx, p, 0.28, 0.22, 0.2, 0.2, pal.h, pal.h + 7, '#e2e8f0', '#cbd5e1', '#94a3b8');
      } else {
        // Mái tôn xéo / tum sân thượng
        drawIsoBox(ctx, p, 0.22, 0.2, 0.34, 0.32, pal.h, pal.h + 8, '#f8fafc', '#cbd5e1', '#94a3b8');
      }
      break;
    }

    case 'zone_res_3': {
      // Chung cư cao tầng hiện đại Việt Nam (4 mẫu kiến trúc khác biệt)
      drawGroundBase(ctx, p, w, h, '#dcfce7', '#22c55e');
      if (variant % 4 === 0) {
        // Mẫu A: Chung cư kem-xanh cổ điển có tum máy
        drawIsoBox(ctx, p, 0.15, 0.15, 0.7, 0.7, 0, 10, '#e2e8f0', '#cbd5e1', '#94a3b8');
        drawIsoBox(ctx, p, 0.2, 0.2, 0.6, 0.6, 10, 62, '#f8fafc', '#e2e8f0', '#cbd5e1', '#64748b');
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        for (let z = 18; z <= 56; z += 8) {
          const a = p(0.22, 0.8, z);
          const b = p(0.78, 0.8, z);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          const c = p(0.8, 0.22, z);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.stroke();
        }
        drawIsoBox(ctx, p, 0.34, 0.34, 0.32, 0.32, 62, 69, '#334155', '#475569', '#1e293b');
      } else if (variant % 4 === 1) {
        // Mẫu B: Tháp đôi căn hộ xanh xám (kiểu khu đô thị mới)
        drawIsoBox(ctx, p, 0.12, 0.12, 0.76, 0.76, 0, 10, '#bbf7d0', '#94a3b8', '#64748b');
        drawIsoBox(ctx, p, 0.14, 0.16, 0.32, 0.56, 10, 66, '#f1f5f9', '#cbd5e1', '#64748b', '#334155');
        drawIsoBox(ctx, p, 0.54, 0.24, 0.32, 0.56, 10, 56, '#f1f5f9', '#cbd5e1', '#64748b', '#334155');
        drawWindowGrid(ctx, p, 'left', 0.16, 0.72, 0.28, 16, 62, 2, 6, '#38bdf8');
        drawWindowGrid(ctx, p, 'left', 0.56, 0.8, 0.28, 16, 52, 2, 5, '#0ea5e9');
      } else if (variant % 4 === 2) {
        // Mẫu C: Chung cư trắng - cam đất có ban công ngang
        drawIsoBox(ctx, p, 0.14, 0.14, 0.72, 0.72, 0, 8, '#fed7aa', '#fdba74', '#fb923c');
        drawIsoBox(ctx, p, 0.18, 0.2, 0.64, 0.58, 8, 54, '#fff7ed', '#ffedd5', '#fed7aa', '#c2410c');
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 2;
        for (let z = 16; z <= 48; z += 8) {
          const a = p(0.18, 0.78, z);
          const b = p(0.82, 0.78, z);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        // Sân thượng xanh
        drawIsoBox(ctx, p, 0.24, 0.26, 0.52, 0.46, 54, 57, '#22c55e', '#16a34a', '#15803d');
      } else {
        // Mẫu D: Cao ốc căn hộ kính xanh ngọc lam
        drawIsoBox(ctx, p, 0.14, 0.14, 0.72, 0.72, 0, 12, '#e2e8f0', '#94a3b8', '#64748b');
        drawIsoBox(ctx, p, 0.22, 0.22, 0.56, 0.56, 12, 70, '#ccfbf1', '#14b8a6', '#0f766e', '#115e59');
        drawWindowGrid(ctx, p, 'left', 0.25, 0.78, 0.5, 18, 66, 3, 6, '#e0f2fe');
        drawWindowGrid(ctx, p, 'right', 0.78, 0.25, 0.5, 18, 66, 3, 6, '#99f6e4');
      }
      break;
    }

    case 'zone_com_1': {
      // Khu thương mại 1×1: Hồng Trà Ngô Gia (xanh dương nhạt + navy) & Jollibee (xám than + đỏ + ong đỏ trắng)
      if (variant % 2 === 0) {
        // Hồng Trà Ngô Gia (Wujia Tea) — xanh trời #38bdf8 + xanh navy #1e3a8a
        drawGroundBase(ctx, p, w, h, '#e0f2fe', '#0284c7');
        drawIsoBox(ctx, p, 0.16, 0.2, 0.68, 0.58, 0, 14, '#f8fafc', '#1e3a8a', '#172554', '#0f172a');
        // Sky blue serving awning & upper fascia
        drawIsoBox(ctx, p, 0.13, 0.18, 0.74, 0.64, 14, 21, '#38bdf8', '#7dd3fc', '#0ea5e9', '#0369a1');
        // Small red calligraphy accent bar
        const cp = p(0.5, 0.82, 17);
        drawBrandSign(ctx, cp.x, cp.y - 1, 32, 9, '#38bdf8', '#0f172a', 'NGÔ GIA', '#1e3a8a');
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cp.x - 10, cp.y + 4, 20, 1.8);
      } else {
        // Jollibee — mặt tiền xám than #374151 + dải đỏ #dc2626 + chữ trắng + logo ong tròn
        drawGroundBase(ctx, p, w, h, '#fee2e2', '#dc2626');
        drawIsoBox(ctx, p, 0.14, 0.18, 0.72, 0.62, 0, 16, '#e5e7eb', '#374151', '#1f2937', '#111827');
        // Bright red lower ribbon band
        drawIsoBox(ctx, p, 0.12, 0.72, 0.76, 0.12, 6, 9.5, '#ef4444', '#dc2626', '#991b1b');
        const sp = p(0.54, 0.78, 17);
        drawBrandSign(ctx, sp.x, sp.y - 4, 28, 8.5, '#374151', '#ffffff', 'Jollibee', '#dc2626');
        // Little red/white Jollibee bee medallion
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(sp.x - 16, sp.y - 4, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sp.x - 16, sp.y - 3.6, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'zone_com_2':
    case 'zone_com_2_1x2':
    case 'zone_com_2_2x1': {
      // Khu thương mại 1×2 / 2×1: Highlands Coffee & KFC đúng màu & đặc trưng kiến trúc
      const bx = 0.12;
      const by = 0.12;
      const bw = w - 0.24;
      const bh = h - 0.24;

      if (variant % 2 === 0) {
        // Highlands Coffee — trắng kem + kính tầng 2 + dải cong đỏ rượu #8b1d1d + logo tròn đỏ + mái hiên đỏ
        drawGroundBase(ctx, p, w, h, '#fef2f2', '#991b1b');
        drawIsoBox(ctx, p, bx, by, bw, bh, 0, 32, '#f8fafc', '#fef9c3', '#e7e5e4', '#57534e');
        drawWindowGrid(ctx, p, 'left', bx + 0.08, by + bh, bw - 0.16, 17, 29, Math.max(3, Math.round(bw * 3)), 2, '#94a3b8');
        // Signature wine-red curved fascia band
        drawIsoBox(ctx, p, bx - 0.03, by + bh - 0.08, bw + 0.06, 0.11, 11, 17, '#991b1b', '#8b1d1d', '#7f1d1d');
        // Red awning overhang
        drawIsoBox(ctx, p, bx - 0.04, by + bh, bw + 0.08, 0.12, 8, 9.5, '#dc2626', '#b91c1c', '#7f1d1d');
        const sp = p(w * 0.54, h - 0.08, 22);
        drawBrandSign(ctx, sp.x, sp.y - 2, w > 1 || h > 1 ? 44 : 32, 10, '#8b1d1d', '#ffffff', 'HIGHLANDS', '#fecaca');
        // Circular red Highlands badge on left
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(sp.x - (w > 1 || h > 1 ? 25 : 19), sp.y - 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        // KFC — tường trắng sạch + tháp sọc dọc ĐỎ - TRẮNG biểu tượng + mái hiên đỏ
        drawGroundBase(ctx, p, w, h, '#f8fafc', '#dc2626');
        drawIsoBox(ctx, p, bx, by, bw, bh, 0, 26, '#f8fafc', '#f1f5f9', '#e2e8f0', '#64748b');
        drawWindowGrid(ctx, p, 'left', bx + 0.08, by + bh, bw - 0.16, 4, 14, Math.max(2, Math.round(bw * 2)), 1, '#334155');
        // Signature tall KFC vertical red-white stripe tower
        const tx = bx + bw * 0.25;
        const tw = Math.min(0.5, bw * 0.5);
        drawIsoBox(ctx, p, tx, by + bh - 0.1, tw, 0.14, 0, 34, '#dc2626', '#dc2626', '#b91c1c', '#991b1b');
        // White center vertical stripe
        drawIsoBox(ctx, p, tx + tw * 0.3, by + bh - 0.11, tw * 0.4, 0.16, 0, 34, '#ffffff', '#f8fafc', '#e2e8f0');
        // Red awning
        drawIsoBox(ctx, p, bx - 0.02, by + bh, bw + 0.04, 0.1, 12, 14, '#dc2626', '#b91c1c', '#991b1b');
        const sp = p(w * 0.5, h - 0.08, 28);
        drawBrandSign(ctx, sp.x, sp.y - 2, 28, 9.5, '#dc2626', '#ffffff', 'KFC', '#ffffff');
      }
      break;
    }

    case 'zone_com_3':
    case 'zone_com_3_1x3':
    case 'zone_com_3_3x1': {
      // Khu thương mại 1×3 / 3×1: WinMart+ (vàng chanh + hộp đỏ), GS25 (xanh dương đậm + dải cyan + trần gỗ), Circle K (kem + đỏ + cam)
      const px = 0.1;
      const py = 0.1;
      const pw = w - 0.2;
      const ph = h - 0.2;

      if (variant % 3 === 0) {
        // WinMart+ — khung vàng chanh sáng #fde047 + biển đỏ bo tròn #dc2626 + chữ trắng + trụ đỏ
        drawGroundBase(ctx, p, w, h, '#fef9c3', '#dc2626');
        drawIsoBox(ctx, p, px, py, pw, ph, 0, 26, '#f8fafc', '#e2e8f0', '#cbd5e1', '#64748b');
        // Red side entrance pillars
        drawIsoBox(ctx, p, px, py + ph - 0.08, 0.14, 0.1, 0, 18, '#dc2626', '#dc2626', '#991b1b');
        drawIsoBox(ctx, p, px + pw - 0.14, py + ph - 0.08, 0.14, 0.1, 0, 18, '#dc2626', '#dc2626', '#991b1b');
        // Bright yellow outer sign frame
        drawIsoBox(ctx, p, px - 0.02, py + ph - 0.12, pw + 0.04, 0.14, 18, 29, '#facc15', '#fde047', '#eab308', '#ca8a04');
        const sp = p(w * 0.5, h - 0.06, 25);
        drawBrandSign(ctx, sp.x, sp.y - 2, w > 1 || h > 1 ? 52 : 34, 11, '#dc2626', '#ffffff', 'WinMart+', '#fde047');
      } else if (variant % 3 === 1) {
        // GS25 — xanh dương đậm #004ea2 + trần gỗ ấm #b45309 + chữ trắng/cyan
        drawGroundBase(ctx, p, w, h, '#e0f2fe', '#004ea2');
        drawIsoBox(ctx, p, px, py, pw, ph, 0, 24, '#e2e8f0', '#f8fafc', '#cbd5e1', '#475569');
        drawWindowGrid(ctx, p, 'left', px + 0.1, py + ph, pw - 0.2, 4, 16, Math.max(3, Math.round(pw * 3)), 1, '#334155');
        // Warm wooden soffit band
        drawIsoBox(ctx, p, px - 0.02, py + ph - 0.08, pw + 0.04, 0.14, 16, 19, '#b45309', '#92400e', '#78350f');
        // Deep royal blue roof fascia
        drawIsoBox(ctx, p, px - 0.03, py + ph - 0.12, pw + 0.06, 0.16, 19, 31, '#004ea2', '#003e85', '#002c61', '#00d2ff');
        const sp = p(w * 0.5, h - 0.06, 27);
        drawBrandSign(ctx, sp.x, sp.y - 2, w > 1 || h > 1 ? 52 : 34, 11, '#004ea2', '#00e5ff', 'GS25', '#ffffff');
        // Twin cyan pill bars flanking GS25
        if (w > 1 || h > 1) {
          ctx.fillStyle = '#00d2ff';
          ctx.fillRect(sp.x - 42, sp.y - 4.5, 13, 3);
          ctx.fillRect(sp.x + 29, sp.y - 4.5, 13, 3);
        }
      } else {
        // Circle K — tường kem trắng + băng đỏ lớn + sọc cam vàng bên dưới
        drawGroundBase(ctx, p, w, h, '#ffedd5', '#dc2626');
        drawIsoBox(ctx, p, px, py, pw, ph, 0, 26, '#f5f5f4', '#e7e5e4', '#d6d3d1', '#57534e');
        drawWindowGrid(ctx, p, 'left', px + 0.1, py + ph, pw - 0.2, 4, 16, Math.max(3, Math.round(pw * 3)), 1, '#334155');
        // Orange-yellow stripe under red band
        drawIsoBox(ctx, p, px - 0.02, py + ph - 0.09, pw + 0.04, 0.12, 16, 18.5, '#f97316', '#f59e0b', '#ea580c');
        // Raised red Circle K fascia box
        drawIsoBox(ctx, p, px + 0.04, py + ph - 0.12, pw - 0.08, 0.14, 18.5, 30, '#dc2626', '#b91c1c', '#991b1b');
        const sp = p(w * 0.5, h - 0.06, 26);
        drawBrandSign(ctx, sp.x, sp.y - 2, w > 1 || h > 1 ? 52 : 34, 11, '#dc2626', '#ffffff', 'CIRCLE K', '#f97316');
      }
      break;
    }

    case 'zone_com_4': {
      // Khu thương mại 2×2: Đại siêu thị / TTTM thiết kế đúng đặc trưng kiến trúc từng thương hiệu
      const v = variant % 5;
      const ax = 0.18;
      const ay = 0.18;
      const aw = w - 0.36;
      const ah = h - 0.36;

      if (v === 0) {
        // LOTTE Mart — nền trắng sáng + hình thoi đỏ hồng "l" + chữ đỏ san hô #f43f5e
        drawGroundBase(ctx, p, w, h, '#ffe4e6', '#e11d48');
        drawIsoBox(ctx, p, 0.08, 0.08, w - 0.16, h - 0.16, 0, 18, '#f8fafc', '#f1f5f9', '#e2e8f0', '#94a3b8');
        drawIsoBox(ctx, p, ax, ay, aw, ah, 18, 52, '#ffffff', '#f8fafc', '#e2e8f0', '#64748b');
        drawWindowGrid(ctx, p, 'left', ax + 0.1, ay + ah, aw - 0.2, 22, 46, 5, 3, '#38bdf8');
        drawIsoBox(ctx, p, ax - 0.04, ay - 0.04, aw + 0.08, ah + 0.08, 52, 57, '#f43f5e', '#e11d48', '#be123c');
        const sp = p(w * 0.5, h * 0.5, 59);
        drawBrandSign(ctx, sp.x, sp.y - 4, 60, 14, '#ffffff', '#e11d48', 'LOTTE MART', '#f43f5e');
      } else if (v === 1) {
        // VINCOM Plaza — tân cổ điển trắng tinh khiết + cửa vòm kính xanh rêu + chữ đỏ đậm trên đỉnh
        drawGroundBase(ctx, p, w, h, '#f8fafc', '#b91c1c');
        drawIsoBox(ctx, p, 0.08, 0.08, w - 0.16, h - 0.16, 0, 20, '#f8fafc', '#ffffff', '#e2e8f0', '#94a3b8');
        drawIsoBox(ctx, p, ax, ay, aw, ah, 20, 56, '#ffffff', '#f8fafc', '#e5e7eb', '#9ca3af');
        // Arched green-tinted neoclassical windows
        drawWindowGrid(ctx, p, 'left', ax + 0.12, ay + ah, aw - 0.24, 24, 48, 4, 2, '#4ade80');
        drawWindowGrid(ctx, p, 'right', ax + aw, ay + 0.12, ah - 0.24, 24, 48, 4, 2, '#4ade80');
        // Classic white pediment + deep crimson VINCOM PLAZA letters
        drawIsoBox(ctx, p, ax - 0.04, ay - 0.04, aw + 0.08, ah + 0.08, 56, 62, '#ffffff', '#f1f5f9', '#cbd5e1', '#94a3b8');
        const sp = p(w * 0.5, h * 0.5, 64);
        drawBrandSign(ctx, sp.x, sp.y - 4, 62, 14, '#ffffff', '#b91c1c', 'VINCOM', '#b91c1c');
      } else if (v === 2) {
        // GO! — đại siêu thị khối rộng trắng + mái vòm cam đỏ rực rỡ
        drawGroundBase(ctx, p, w, h, '#ffedd5', '#ea580c');
        drawIsoBox(ctx, p, 0.06, 0.06, w - 0.12, h - 0.12, 0, 16, '#f8fafc', '#e2e8f0', '#cbd5e1', '#64748b');
        drawIsoBox(ctx, p, 0.14, 0.14, w - 0.28, h - 0.28, 16, 40, '#fff7ed', '#fed7aa', '#fdba74', '#c2410c');
        drawIsoBox(ctx, p, 0.12, 0.12, w - 0.24, h - 0.24, 40, 46, '#ea580c', '#dc2626', '#9a3412');
        const sp = p(w * 0.5, h * 0.5, 48);
        drawBrandSign(ctx, sp.x, sp.y - 4, 48, 14, '#ea580c', '#ffffff', 'GO!', '#ffffff');
      } else if (v === 3) {
        // Sense City — trung tâm thương mại hiện đại kính xanh + dải hồng magenta nổi bật
        drawGroundBase(ctx, p, w, h, '#fce7f3', '#db2777');
        drawIsoBox(ctx, p, 0.08, 0.08, w - 0.16, h - 0.16, 0, 18, '#f8fafc', '#e2e8f0', '#cbd5e1', '#475569');
        drawIsoBox(ctx, p, ax, ay, aw, ah, 18, 50, '#fdf2f8', '#fbcfe8', '#f9a8d4', '#be185d');
        drawWindowGrid(ctx, p, 'left', ax + 0.1, ay + ah, aw - 0.2, 22, 46, 5, 3, '#38bdf8');
        drawIsoBox(ctx, p, ax - 0.04, ay - 0.04, aw + 0.08, ah + 0.08, 50, 56, '#db2777', '#be185d', '#831843');
        const sp = p(w * 0.5, h * 0.5, 58);
        drawBrandSign(ctx, sp.x, sp.y - 4, 58, 14, '#db2777', '#ffffff', 'SENSE CITY', '#fbcfe8');
      } else {
        // AEON Mall — mặt trắng cong + vách kính tối #1e293b + mái nan đồng vàng #a8875a + chữ hồng tím AEON #d9017a
        drawGroundBase(ctx, p, w, h, '#f8fafc', '#d9017a');
        // Dark glass curtain wall base
        drawIsoBox(ctx, p, 0.08, 0.08, w - 0.16, h - 0.16, 0, 26, '#1e293b', '#0f172a', '#1e293b', '#334155');
        drawWindowGrid(ctx, p, 'left', 0.16, h - 0.08, w - 0.32, 4, 22, 6, 2, '#0ea5e9');
        // Pure white mid-band for AEON MALL signage
        drawIsoBox(ctx, p, 0.1, 0.1, w - 0.2, h - 0.2, 26, 38, '#f8fafc', '#ffffff', '#e2e8f0', '#64748b');
        // Warm bronze louvered upper drum crown
        drawIsoBox(ctx, p, 0.24, 0.24, w - 0.48, h - 0.48, 38, 56, '#a8875a', '#927248', '#6b5334', '#453521');
        // Corner greenery
        const t1 = p(0.16, h - 0.16, 0);
        const t2 = p(w - 0.16, 0.16, 0);
        drawTree(ctx, t1.x, t1.y, 0.68, '#15803d', '#4ade80');
        drawTree(ctx, t2.x, t2.y, 0.68, '#15803d', '#4ade80');
        const sp = p(w * 0.5, h * 0.5, 42);
        drawBrandSign(ctx, sp.x, sp.y - 2, 62, 13, '#ffffff', '#d9017a', 'ÆON MALL', '#1e293b');
      }
      break;
    }

    case 'zone_ind_1': {
      // Xưởng thủ công mái tôn (3 màu mái)
      drawGroundBase(ctx, p, w, h, '#fef3c7', '#f59e0b');
      const roofs = [
        ['#64748b', '#475569', '#334155'],
        ['#2563eb', '#1d4ed8', '#1e3a8a'],
        ['#dc2626', '#b91c1c', '#7f1d1d'],
      ] as const;
      const [rt, rl, rr] = roofs[variant % roofs.length]!;
      drawIsoBox(ctx, p, 0.14, 0.18, 0.72, 0.64, 0, 14, '#94a3b8', '#cbd5e1', '#94a3b8', '#475569');
      drawPitchedRoof(ctx, p, 0.12, 0.16, 0.76, 0.68, 14, 7, rt, rl, rr);
      break;
    }

    case 'zone_ind_2': {
      // Kho bãi sản xuất (3 biến thể màu & bồn chứa)
      drawGroundBase(ctx, p, w, h, '#fde68a', '#d97706');
      const colors = [
        { wallL: '#e2e8f0', wallR: '#94a3b8', door: '#f59e0b' },
        { wallL: '#dbeafe', wallR: '#60a5fa', door: '#ef4444' },
        { wallL: '#fef3c7', wallR: '#fcd34d', door: '#16a34a' },
      ];
      const c = colors[variant % colors.length]!;
      drawIsoBox(ctx, p, 0.12, 0.12, 0.76, 0.76, 0, 22, '#94a3b8', c.wallL, c.wallR, '#475569');
      drawIsoBox(ctx, p, 0.16, 0.16, 0.34, 0.34, 22, 28, '#475569', '#334155', '#1e293b');
      const gd = p(0.55, 0.88, 6);
      ctx.fillStyle = c.door;
      ctx.fillRect(gd.x - 5, gd.y - 6, 10, 10);
      break;
    }

    case 'zone_ind_3': {
      // Nhà máy sản xuất công nghiệp (4 mẫu đa dạng)
      drawGroundBase(ctx, p, w, h, '#fcd34d', '#b45309');
      if (variant % 4 === 0) {
        // Mẫu A: Nhà máy ống khói đỏ-trắng
        drawIsoBox(ctx, p, 0.12, 0.12, 0.76, 0.68, 0, 26, '#64748b', '#94a3b8', '#475569', '#1e293b');
        drawIsoBox(ctx, p, 0.64, 0.18, 0.18, 0.18, 26, 56, '#e2e8f0', '#94a3b8', '#64748b');
        drawIsoBox(ctx, p, 0.64, 0.18, 0.18, 0.18, 46, 50, '#ef4444', '#dc2626', '#b91c1c');
        const sp = p(0.73, 0.27, 62);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
        ctx.arc(sp.x + 6, sp.y - 4, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (variant % 4 === 1) {
        // Mẫu B: Nhà xưởng mái răng cưa xanh dương (không khói đen)
        drawIsoBox(ctx, p, 0.1, 0.14, 0.8, 0.72, 0, 22, '#cbd5e1', '#e2e8f0', '#94a3b8', '#334155');
        drawPitchedRoof(ctx, p, 0.1, 0.14, 0.8, 0.34, 22, 10, '#3b82f6', '#2563eb', '#1e40af');
        drawPitchedRoof(ctx, p, 0.1, 0.52, 0.8, 0.34, 22, 10, '#3b82f6', '#2563eb', '#1e40af');
      } else if (variant % 4 === 2) {
        // Mẫu C: Tổ hợp bồn chứa / Silo xi măng xám bạc
        drawIsoBox(ctx, p, 0.12, 0.42, 0.76, 0.44, 0, 20, '#94a3b8', '#cbd5e1', '#64748b', '#334155');
        drawIsoBox(ctx, p, 0.18, 0.16, 0.26, 0.26, 0, 44, '#f8fafc', '#cbd5e1', '#94a3b8', '#475569');
        drawIsoBox(ctx, p, 0.52, 0.16, 0.26, 0.26, 0, 38, '#f8fafc', '#cbd5e1', '#94a3b8', '#475569');
      } else {
        // Mẫu D: Nhà máy công nghệ cao mái trắng lắp pin mặt trời
        drawIsoBox(ctx, p, 0.1, 0.12, 0.8, 0.76, 0, 24, '#f8fafc', '#e2e8f0', '#cbd5e1', '#475569');
        drawIsoBox(ctx, p, 0.16, 0.18, 0.32, 0.58, 24, 27, '#1d4ed8', '#1e40af', '#0f172a');
        drawIsoBox(ctx, p, 0.54, 0.18, 0.3, 0.58, 24, 27, '#0284c7', '#0369a1', '#0f172a');
      }
      break;
    }

    case 'banyan_square': {
      // Cây đa giếng nước
      drawGroundBase(ctx, p, w, h, '#e7e5e4', '#a8a29e');
      // Well ring
      const well = p(0.68, 0.65, 2);
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.ellipse(well.x, well.y, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(well.x, well.y - 1.5, 6.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Large banyan tree
      const bt1 = p(0.36, 0.42, 0);
      const bt2 = p(0.56, 0.34, 0);
      drawTree(ctx, bt1.x, bt1.y, 1.35, '#15803d', '#22c55e');
      drawTree(ctx, bt2.x, bt2.y, 0.9, '#166534', '#16a34a');
      break;
    }

    case 'fountain_plaza': {
      // Quảng trường đài phun nước
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      drawGroundBase(ctx, p, 1.6, 1.6, '#cbd5e1', '#64748b');
      const center = p(1.0, 1.0, 4);
      // Outer basin
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y + 3, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Fountain pillar & water jet
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(center.x - 4, center.y - 16, 8, 16);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - 16);
      ctx.quadraticCurveTo(center.x - 10, center.y - 24, center.x - 12, center.y - 2);
      ctx.moveTo(center.x, center.y - 16);
      ctx.quadraticCurveTo(center.x + 10, center.y - 24, center.x + 12, center.y - 2);
      ctx.stroke();
      for (const [tx, ty] of [
        [0.25, 0.25],
        [1.75, 0.25],
        [0.25, 1.75],
        [1.75, 1.75],
      ] as const) {
        const tp = p(tx, ty, 0);
        drawTree(ctx, tp.x, tp.y, 0.8, '#166534', '#4ade80');
      }
      break;
    }

    case 'mini_football': {
      // Sân bóng đá mini
      drawGroundBase(ctx, p, w, h, '#16a34a', '#15803d');
      // Field markings
      const a = p(0.18, 0.18, 1);
      const b = p(1.82, 0.18, 1);
      const c = p(1.82, 1.82, 1);
      const d = p(0.18, 1.82, 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.stroke();
      const m1 = p(1.0, 0.18, 1);
      const m2 = p(1.0, 1.82, 1);
      ctx.beginPath();
      ctx.moveTo(m1.x, m1.y);
      ctx.lineTo(m2.x, m2.y);
      ctx.stroke();
      const mid = p(1.0, 1.0, 1);
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y, 12, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Goal frames
      drawIsoBox(ctx, p, 0.12, 0.78, 0.08, 0.44, 0, 8, '#f8fafc', '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, p, 1.8, 0.78, 0.08, 0.44, 0, 8, '#f8fafc', '#e2e8f0', '#cbd5e1');
      break;
    }

    case 'stadium_vn': {
      // Sân vận động Mỹ Đình
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      // Outer bowl walls
      drawIsoBox(ctx, p, 0.18, 0.18, 2.64, 2.64, 0, 26, '#e2e8f0', '#cbd5e1', '#94a3b8', '#475569');
      // Inner pitch
      const p1 = p(0.55, 0.55, 26);
      const p2 = p(2.45, 0.55, 26);
      const p3 = p(2.45, 2.45, 26);
      const p4 = p(0.55, 2.45, 26);
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Signature white canopy strips
      drawIsoBox(ctx, p, 0.18, 0.18, 2.64, 0.36, 26, 36, '#f8fafc', '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, p, 0.18, 2.46, 2.64, 0.36, 26, 36, '#f8fafc', '#e2e8f0', '#cbd5e1');
      // Floodlight arch accent
      const archL = p(0.22, 1.5, 36);
      const archR = p(2.78, 1.5, 36);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(archL.x, archL.y);
      ctx.quadraticCurveTo((archL.x + archR.x) / 2, archL.y - 38, archR.x, archR.y);
      ctx.stroke();
      break;
    }

    case 'ubnd_ward': {
      // UBND Phường / Thị trấn
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      drawIsoBox(ctx, p, 0.2, 0.28, 1.6, 1.24, 0, 22, '#fef08a', '#fde68a', '#fcd34d', '#b45309');
      drawPitchedRoof(ctx, p, 0.16, 0.24, 1.68, 1.32, 22, 12, '#dc2626', '#b91c1c', '#991b1b');
      drawWindowGrid(ctx, p, 'left', 0.28, 1.52, 1.44, 4, 18, 4, 1, '#1e3a8a');
      const signP = p(1.0, 1.54, 16);
      drawSignPlaque(ctx, signP.x, signP.y, 18, 6, '#b91c1c', '#fef08a');
      // Flagpole with Vietnamese flag
      const poleBase = p(1.0, 1.8, 0);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(poleBase.x, poleBase.y);
      ctx.lineTo(poleBase.x, poleBase.y - 26);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(poleBase.x, poleBase.y - 26, 11, 7);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(poleBase.x + 4, poleBase.y - 24, 3, 3);
      break;
    }

    case 'city_hall_vn': {
      // Tòa thị chính Thành phố (kiến trúc Pháp cổ vàng kem)
      drawGroundBase(ctx, p, w, h, '#e5e7eb', '#9ca3af');
      // Main wings
      drawIsoBox(ctx, p, 0.22, 0.52, 2.56, 1.6, 0, 30, '#fef3c7', '#fde68a', '#f59e0b', '#92400e');
      drawPitchedRoof(ctx, p, 0.18, 0.48, 2.64, 1.68, 30, 14, '#b91c1c', '#991b1b', '#7f1d1d');
      // Central clock tower
      drawIsoBox(ctx, p, 1.12, 0.68, 0.76, 0.76, 30, 58, '#fef9c3', '#fde047', '#eab308', '#a16207');
      drawPitchedRoof(ctx, p, 1.08, 0.64, 0.84, 0.84, 58, 16, '#991b1b', '#7f1d1d', '#450a0a');
      drawWindowGrid(ctx, p, 'left', 0.34, 2.12, 2.32, 6, 26, 6, 2, '#78350f');
      // Clock face
      const clk = p(1.5, 1.44, 48);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(clk.x, clk.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // Front trees
      const ct1 = p(0.35, 2.55, 0);
      const ct2 = p(2.65, 2.55, 0);
      drawTree(ctx, ct1.x, ct1.y, 0.9, '#166534', '#22c55e');
      drawTree(ctx, ct2.x, ct2.y, 0.9, '#166534', '#22c55e');
      break;
    }

    case 'village_communal_house': {
      // Đình làng cổ mái đao cong
      drawGroundBase(ctx, p, w, h, '#e7e5e4', '#a8a29e');
      // Raised stone platform
      drawIsoBox(ctx, p, 0.22, 0.28, 1.56, 1.36, 0, 6, '#d6d3d1', '#a8a29e', '#78716c');
      // Timber hall
      drawIsoBox(ctx, p, 0.32, 0.42, 1.36, 1.04, 6, 18, '#78350f', '#92400e', '#713f12');
      // Deep curved-style red-brown tiled roof
      drawPitchedRoof(ctx, p, 0.14, 0.24, 1.72, 1.4, 18, 18, '#9a3412', '#7c2d12', '#431407');
      // Golden roof ridge ornament
      const r1 = p(0.28, 0.94, 36);
      const r2 = p(1.72, 0.94, 36);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.stroke();
      const vt = p(0.22, 1.72, 0);
      drawTree(ctx, vt.x, vt.y, 0.85, '#15803d', '#22c55e');
      break;
    }

    case 'bamboo_hedge': {
      // Lũy tre / Hàng rào xanh
      drawGroundBase(ctx, p, w, h, '#bbf7d0', '#4ade80');
      const bh1 = p(0.25, 0.3, 0);
      const bh2 = p(0.55, 0.42, 0);
      const bh3 = p(0.78, 0.62, 0);
      drawTree(ctx, bh1.x, bh1.y, 0.78, '#15803d', '#4ade80');
      drawTree(ctx, bh2.x, bh2.y, 0.92, '#166534', '#22c55e');
      drawTree(ctx, bh3.x, bh3.y, 0.74, '#15803d', '#4ade80');
      break;
    }

    case 'traffic_light': {
      // Trụ đèn tín hiệu giao thông
      drawGroundBase(ctx, p, w, h, '#cbd5e1', '#64748b');
      // Zebra stripe hints
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 3; i++) {
        const zp = p(0.22 + i * 0.22, 0.72, 1);
        ctx.fillRect(zp.x - 2.5, zp.y - 1.2, 5, 2.4);
      }
      // Pole & cantilever arm
      const base = p(0.5, 0.45, 0);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, base.y - 36);
      ctx.lineTo(base.x + 12, base.y - 34);
      ctx.stroke();
      // Signal housing
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(base.x - 3.8, base.y - 46, 7.6, 17);
      // Red / Yellow / Green lamps
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(base.x, base.y - 42, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(base.x, base.y - 37.5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(base.x, base.y - 33, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'roundabout_vn': {
      // Vòng xoay bùng binh tiểu cảnh hoa
      drawGroundBase(ctx, p, w, h, '#94a3b8', '#64748b');
      const mid = p(1.0, 1.0, 1);
      // Circular asphalt road loop
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y, 44, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle lane marking ring
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y, 33, 16.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Curb ring
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y, 21, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Green center island
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y - 1.5, 17, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Center flower monument
      drawIsoBox(ctx, p, 0.86, 0.86, 0.28, 0.28, 1, 10, '#f8fafc', '#cbd5e1', '#94a3b8');
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(mid.x, mid.y - 13, 3.8, 0, Math.PI * 2);
      ctx.fill();
      const rt = p(0.75, 0.9, 1);
      drawTree(ctx, rt.x, rt.y, 0.55, '#15803d', '#4ade80');
      break;
    }

    default: {
      drawGroundBase(ctx, p, w, h, '#e2e8f0', '#94a3b8');
      drawIsoBox(ctx, p, 0.2, 0.2, w - 0.4, h - 0.4, 0, 24, '#f8fafc', '#cbd5e1', '#94a3b8');
    }
  }
}

export function getStructureSprite(
  defId: string,
  variantKey = 0,
  biome?: string,
): CachedSprite {
  const variantCount = getZoneVariantCount(defId);
  const variant = variantCount > 1 ? Math.abs(Math.trunc(variantKey)) % variantCount : 0;
  const biomeKey = defId === 'zone_res_1' ? biome ?? 'ven_song' : '';
  const cacheKey =
    variantCount > 1
      ? biomeKey
        ? `${defId}#${variant}#${biomeKey}`
        : `${defId}#${variant}`
      : defId;
  const existing = spriteCache.get(cacheKey);
  if (existing) return existing;

  const def = getStructureDefinition(defId);
  const w = def.width;
  const h = def.height;
  const extraTop =
    defId === 'landmark_81'
      ? 220
      : defId === 'ben_thanh_market' ||
          defId === 'dragon_bridge' ||
          defId === 'university' ||
          defId === 'stadium_vn' ||
          defId === 'city_hall_vn'
        ? 95
        : defId === 'zone_res_3' ||
            defId === 'zone_com_3' ||
            defId === 'zone_com_4' ||
            defId === 'zone_ind_3'
          ? 96
          : Math.max(w, h) === 2
            ? 78
            : 62;

  const logicalWidth = (w + h) * HW + 28;
  const logicalHeight = (w + h) * HH + extraTop + 20;
  const anchorX = logicalWidth / 2;
  const anchorY = logicalHeight - 10;

  // Compute origin (top vertex of footprint) so bottom vertex lands at (anchorX, anchorY)
  const originX = anchorX;
  const originY = anchorY - (w + h) * HH;

  const canvas = createCanvas(
    Math.ceil(logicalWidth * SUPERSAMPLE),
    Math.ceil(logicalHeight * SUPERSAMPLE),
  );
  const ctx = get2d(canvas);
  if (ctx) {
    ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
    const projector = createIsoProjector(originX, originY);
    drawSpriteContent(ctx, defId, w, h, projector, variant, biomeKey || undefined);
  }

  const sprite: CachedSprite = {
    canvas,
    logicalWidth,
    logicalHeight,
    anchorX,
    anchorY,
  };
  spriteCache.set(cacheKey, sprite);
  return sprite;
}

/**
 * Draws a cached structure sprite scaled cleanly into an HTML thumbnail canvas
 * for the hierarchical Build Menu.
 */
export function renderStructureThumbnail(
  canvas: HTMLCanvasElement,
  defId: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const sprite = getStructureSprite(defId);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const scale = Math.min(
    (canvas.width - 4) / sprite.logicalWidth,
    (canvas.height - 4) / sprite.logicalHeight,
  );
  const dw = sprite.logicalWidth * scale;
  const dh = sprite.logicalHeight * scale;
  const dx = (canvas.width - dw) / 2;
  const dy = (canvas.height - dh) / 2;
  ctx.drawImage(sprite.canvas as CanvasImageSource, dx, dy, dw, dh);
}

export function getStructureThumbnailDataUrl(defId: string): string {
  const cached = thumbnailCache.get(defId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const el = document.createElement('canvas');
  el.width = 72;
  el.height = 72;
  renderStructureThumbnail(el, defId);
  const url = el.toDataURL('image/png');
  thumbnailCache.set(defId, url);
  return url;
}
