import type { Ellipse } from './ellipse';
import { registerShapeUtil, type ShapeUtil } from '../shape-utils';

const EllipseUtil: ShapeUtil<Ellipse> = {
  area: (e: Ellipse): number => Math.PI * e.geometry.rx * e.geometry.ry,

  intersects: (e: Ellipse, x: number, y: number): boolean => {
    const { cx, cy, rx, ry } = e.geometry;

    // For future use
    const rot = 0;

    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
  
    const dx  = x - cx;
    const dy  = y - cy;
  
    const tdx = cos * dx + sin * dy;
    const tdy = sin * dx - cos * dy;
  
    return (tdx * tdx) / (rx * rx) + (tdy * tdy) / (ry * ry) <= 1;
  },

  // Center and axis endpoints
  vertices: (e: Ellipse): [number, number][] => {
    const { cx, cy, rx, ry } = e.geometry;
    return [[cx, cy], [cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
  }
}

registerShapeUtil('ELLIPSE', EllipseUtil);