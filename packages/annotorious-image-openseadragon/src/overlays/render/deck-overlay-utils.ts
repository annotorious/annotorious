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

const DEFAULT_STYLE: RenderStyle = {
  fillColor: [255, 200, 0, 60],
  lineColor: [255, 200, 0, 220],
  lineWidth: 2
};

const parseColor = (
  value: string | undefined,
  fallback: [number, number, number, number]
): [number, number, number, number] => {
  if (!value) return fallback;

  const hex = /^#([\da-f]{3,8})$/i.exec(value)?.[1];
  if (hex) {
    const expanded = hex.length <= 4
      ? [...hex].map(char => char + char).join('')
      : hex;
    if (expanded.length === 6 || expanded.length === 8) {
      return [
        parseInt(expanded.slice(0, 2), 16),
        parseInt(expanded.slice(2, 4), 16),
        parseInt(expanded.slice(4, 6), 16),
        expanded.length === 8 ? parseInt(expanded.slice(6, 8), 16) : 255
      ];
    }
  }

  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value);
  if (rgb) {
    const alphaText = rgb[4];
    const alpha = alphaText
      ? alphaText.endsWith('%')
        ? Number(alphaText.slice(0, -1)) * 2.55
        : Number(alphaText) * 255
      : 255;
    return [
      Number(rgb[1]),
      Number(rgb[2]),
      Number(rgb[3]),
      Math.round(Math.max(0, Math.min(255, alpha)))
    ];
  }

  throw new Error(`Unsupported annotation color: ${value}`);
}

export const resolveRenderStyle = (style?: DrawingStyle): RenderStyle => ({
  fillColor: parseColor(style?.fill, DEFAULT_STYLE.fillColor).map((channel, i) =>
    i === 3 ? Math.round(channel * (style?.fillOpacity ?? 1)) : channel) as RenderStyle['fillColor'],

  lineColor: parseColor(style?.stroke, DEFAULT_STYLE.lineColor).map((channel, i) =>
    i === 3 ? Math.round(channel * (style?.strokeOpacity ?? 1)) : channel) as RenderStyle['lineColor'],

  lineWidth: style?.strokeWidth ?? DEFAULT_STYLE.lineWidth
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

export const createDraftRows = (
  draftId: string,
  selector: Shape,
  style: RenderStyle
): AnnotationRows => {
  if (selector.type === 'POLYGON') {
    const distinct: [number, number][] = [];
    for (const point of selector.geometry.points) {
      if (!distinct.some(([x, y]) => x === point[0] && y === point[1]))
        distinct.push(point);
      if (distinct.length === 3) break;
    }

    if (distinct.length === 1) {
      const [x, y] = distinct[0]!;
      return createAnnotationRows(draftId, {
        type: 'POINT',
        geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
      }, style);
    }

    if (distinct.length === 2)
      return {
        points: [],
        polygons: [],
        paths: [{ id: draftId, annotationId: draftId, selector, style, path: distinct }]
      };
  }

  return createAnnotationRows(draftId, selector, style);
}
