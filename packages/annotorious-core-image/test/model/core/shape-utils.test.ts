import { describe, expect, it, vi } from 'vitest';
import type { Shape, ShapeType } from '../../../src/model/core/shape';
import {
  boundsFromPoints,
  boundsToXYWH,
  computeArea,
  computePolygonArea,
  distance,
  intersects,
  isPointInPolygon,
  pointsToSVGPath,
  registerShapeUtil,
  simplifyPoints,
  unionBounds
} from '../../../src/model/core/shape-utils';

const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];

describe('shape utils', () => {
  it('delegates to the registered ShapeUtil, with fallbacks if there is none', () => {
    // Fake type, so the global registry can't clash with real shape utils
    const type = 'test-shape' as string as ShapeType;
    const shape = { type } as unknown as Shape;

    expect(computeArea(shape)).toBe(0);
    expect(intersects(shape, 1, 2)).toBe(false);

    const util = {
      area: vi.fn(() => 42),
      intersects: vi.fn(() => true)
    };
    registerShapeUtil(type, util);

    expect(computeArea(shape)).toBe(42);
    expect(intersects(shape, 1, 2)).toBe(true);
    expect(util.intersects).toHaveBeenCalledWith(shape, 1, 2, 0);
  });

  it('computes bounds and converts them to XYWH', () => {
    const bounds = boundsFromPoints([[5, 8], [-1, 2], [3, 10]]);

    expect(bounds).toEqual({ minX: -1, minY: 2, maxX: 5, maxY: 10 });
    expect(boundsToXYWH(bounds)).toEqual({ x: -1, y: 2, w: 6, h: 8 });
    expect(boundsToXYWH(bounds, 2)).toEqual({ x: -3, y: 0, w: 10, h: 12 });
  });

  it('computes the union of bounds', () => {
    expect(() => unionBounds([])).toThrow();
    expect(unionBounds([{ minX: 1, minY: 2, maxX: 3, maxY: 4 }]))
      .toEqual({ minX: 1, minY: 2, maxX: 3, maxY: 4 });
    expect(unionBounds([
      { minX: 0, minY: 5, maxX: 10, maxY: 6 },
      { minX: -2, minY: 1, maxX: 4, maxY: 20 }
    ])).toEqual({ minX: -2, minY: 1, maxX: 10, maxY: 20 });
  });

  it('computes distances and polygon areas', () => {
    expect(distance([0, 0], [3, 4])).toBe(5);
    expect(computePolygonArea(square)).toBe(100);
    expect(computePolygonArea([...square].reverse())).toBe(100);
    expect(computePolygonArea([])).toBe(0);
  });

  it('tests whether a point is inside a polygon', () => {
    expect(isPointInPolygon(square, 5, 5)).toBe(true);
    expect(isPointInPolygon(square, 15, 5)).toBe(false);
    expect(isPointInPolygon([], 0, 0)).toBe(false);
  });

  it('simplifies points', () => {
    expect(simplifyPoints([[0, 0], [5, 0.1], [10, 0]])).toEqual([[0, 0], [10, 0]]);
  });

  it('builds open and closed SVG paths', () => {
    const points: [number, number][] = [[0, 0], [10, 0], [10, 10]];

    expect(pointsToSVGPath(points)).toBe('M 0,0 L 10,0 L 10,10 Z');
    expect(pointsToSVGPath(points, false)).toBe('M 0,0 L 10,0 L 10,10');
  });
});