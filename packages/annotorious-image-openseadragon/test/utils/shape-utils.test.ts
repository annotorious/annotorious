import type { Shape } from '@annotorious/core-image';
import { describe, expect, it } from 'vitest';
import { shapeIntersectsRect, transformShape } from '../../src/utils/shape-utils';

describe('annotation placement', () => {
  it('accepts partial overlap but rejects a polygon whose bounds alone overlap', () => {
    const polygon: Shape = {
      type: 'POLYGON',
      geometry: {
        points: [[-10, 2], [2, -10], [-10, -10]],
        bounds: { minX: -10, minY: -10, maxX: 2, maxY: 2 }
      }
    };
    expect(shapeIntersectsRect(polygon, 100, 100)).toBe(false);
    expect(shapeIntersectsRect({
      type: 'RECTANGLE',
      geometry: {
        x: -10, y: 20, w: 20, h: 20,
        bounds: { minX: -10, minY: 20, maxX: 10, maxY: 40 }
      }
    }, 100, 100)).toBe(true);
  });

  it('detects an image enclosed by a polygon but not by a hole', () => {
    const outer: [number, number][] = [[-10, -10], [110, -10], [110, 110], [-10, 110]];
    const hole: [number, number][] = [[-5, -5], [105, -5], [105, 105], [-5, 105]];
    const bounds = { minX: -10, minY: -10, maxX: 110, maxY: 110 };
    expect(shapeIntersectsRect({
      type: 'POLYGON', geometry: { points: outer, bounds }
    }, 100, 100)).toBe(true);
    expect(shapeIntersectsRect({
      type: 'MULTIPOLYGON',
      geometry: { bounds, polygons: [{ bounds, rings: [{ points: outer }, { points: hole }] }] }
    }, 100, 100)).toBe(false);
  });

  it('uses the geometry rather than bounding boxes for points and ellipses', () => {
    expect(shapeIntersectsRect({
      type: 'POINT',
      geometry: { x: 101, y: 50, bounds: { minX: 101, minY: 50, maxX: 101, maxY: 50 } }
    }, 100, 100)).toBe(false);
    expect(shapeIntersectsRect({
      type: 'ELLIPSE',
      geometry: {
        cx: -5, cy: -5, rx: 6, ry: 6,
        bounds: { minX: -11, minY: -11, maxX: 1, maxY: 1 }
      }
    }, 100, 100)).toBe(false);
  });

  it('converts polygon vertices and curved polyline handles', () => {
    const polygon: Shape = {
      type: 'POLYGON',
      geometry: {
        points: [[0, 0], [10, 0], [0, 10]],
        bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 }
      }
    };
    expect(transformShape(polygon, [5, 7], 2)).toEqual({
      type: 'POLYGON',
      geometry: {
        points: [[5, 7], [25, 7], [5, 27]],
        bounds: { minX: 5, minY: 7, maxX: 25, maxY: 27 }
      }
    });

    const line: Shape = {
      type: 'POLYLINE',
      geometry: {
        points: [{ type: 'CURVE', point: [1, 2], inHandle: [0, 2], outHandle: [3, 4] }],
        bounds: { minX: 0, minY: 2, maxX: 3, maxY: 4 }
      }
    };
    const result = transformShape(line, [5, 7], 2);
    expect(result.type).toBe('POLYLINE');
    if (result.type !== 'POLYLINE') throw new Error('Expected polyline');
    expect(result.geometry.points[0]).toEqual({
      type: 'CURVE', point: [7, 11], inHandle: [5, 11], outHandle: [11, 15]
    });
  });
});
