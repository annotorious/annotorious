import type { Shape } from '@annotorious/core-image';
import type { DrawingStyle } from '@annotorious/core';
import { getShapeParts } from '../../utils/shape-utils';

export interface RenderStyle {

  fillColor: [number, number, number, number];

  lineColor: [number, number, number, number];

  lineWidth: number;

}

export interface RenderRow {

  id: string;

  annotationId: string;

  selector: Shape;

  style: RenderStyle;

  polygon?: [number, number][][];

  path?: [number, number][];

}

export interface AnnotationRows {

  points: RenderRow[];

  polygons: RenderRow[];

  paths: RenderRow[];

}

const DEFAULT_COLOR: ParsedColor = { rgb: [255, 255, 255] };
const DEFAULT_FILL_OPACITY = 0.25;
const DEFAULT_STROKE_OPACITY = 1;
const DEFAULT_STROKE_WIDTH = 1.5;

interface ParsedColor {

  rgb: [number, number, number];

  /** Only set if the color value includes an alpha channel (0 - 1) **/
  alpha?: number;

}

const parseColor = (value: string | undefined): ParsedColor => {
  if (!value) return DEFAULT_COLOR;

  const hex = /^#([\da-f]{3,8})$/i.exec(value)?.[1];
  if (hex) {
    const expanded = hex.length <= 4
      ? [...hex].map(char => char + char).join('')
      : hex;
    if (expanded.length === 6 || expanded.length === 8) {
      return {
        rgb: [
          parseInt(expanded.slice(0, 2), 16),
          parseInt(expanded.slice(2, 4), 16),
          parseInt(expanded.slice(4, 6), 16)
        ],
        ...(expanded.length === 8 ? { alpha: parseInt(expanded.slice(6, 8), 16) / 255 } : {})
      };
    }
  }

  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value);
  if (rgb) {
    const alphaText = rgb[4];
    return {
      rgb: [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])],
      ...(alphaText ? {
        alpha: alphaText.endsWith('%')
          ? Number(alphaText.slice(0, -1)) / 100
          : Number(alphaText)
      } : {})
    };
  }

  throw new Error(`Unsupported annotation color: ${value}`);
}

// An explicit opacity replaces the alpha channel of the color. The
// default opacity only applies if the style specifies neither.
const resolveColor = (
  value: string | undefined,
  opacity: number | undefined,
  defaultOpacity: number
): [number, number, number, number] => {
  const { rgb, alpha } = parseColor(value);
  const resolved = opacity ?? alpha ?? defaultOpacity;
  return [...rgb, Math.round(Math.max(0, Math.min(1, resolved)) * 255)];
}

export const resolveRenderStyle = (style?: DrawingStyle): RenderStyle => ({
  fillColor: resolveColor(style?.fill, style?.fillOpacity, DEFAULT_FILL_OPACITY),
  lineColor: resolveColor(style?.stroke, style?.strokeOpacity, DEFAULT_STROKE_OPACITY),
  lineWidth: style?.strokeWidth ?? DEFAULT_STROKE_WIDTH
});

export const createAnnotationRows = (
  annotationId: string,
  selector: Shape,
  style: RenderStyle
): AnnotationRows => {
  const base = { annotationId, selector, style };

  if (selector.type === 'POINT')
    return { points: [{ ...base, id: annotationId }], polygons: [], paths: [] };

  const parts = getShapeParts(selector);

  if (selector.type === 'MULTIPOLYGON') {
    const polygons = parts.map((part, i) => ({
      ...base,
      id: `${annotationId}:polygon:${i}`,
      polygon: part.polygon!
    }));

    const paths = parts.flatMap((part, polygonIndex) =>
      part.paths.map((path, ringIndex) => ({
        ...base,
        id: `${annotationId}:path:${polygonIndex}:${ringIndex}`,
        path
      })));

    return { points: [], polygons, paths };
  }

  const [part] = parts;

  return {
    points: [],
    polygons: part?.polygon ? [{ ...base, id: annotationId, polygon: part.polygon }] : [],
    paths: part ? [{ ...base, id: annotationId, path: part.paths[0]! }] : []
  };
}
