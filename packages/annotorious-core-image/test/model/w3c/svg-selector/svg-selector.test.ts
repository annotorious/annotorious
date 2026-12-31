// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseSVGSelector, serializeSVGSelector } from '../../../../src/model/w3c/svg-selector';
import { parseSVGXML, sanitize } from '../../../../src/model/w3c/svg-selector/svg-utils';
import type { Ellipse, Polygon, Polyline, PolylinePoint, Rectangle, Shape } from '../../../../src/model/core';

describe('SVG selector', () => {
  it.each(['document', 'element'] as const)('sanitizes the root and descendants of an SVG %s', input => {
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="bad()"><rect onclick="bad()" /><script>bad()</script></svg>',
      'image/svg+xml'
    );
    const root = input === 'document' ? sanitize(doc).documentElement : sanitize(doc.documentElement);
    expect(root.hasAttribute('onload')).toBe(false);
    expect(root.querySelector('rect')?.hasAttribute('onclick')).toBe(false);
    expect(root.querySelector('script')).toBeNull();
  });

  it.each([
    '<svg xmlns="http://www.w3.org/2000/svg" onload="bad()"><rect onclick="bad()"/><script>bad()</script></svg>',
    '<svg onload="bad()"><rect onclick="bad()"/><script>bad()</script></svg>'
  ])('sanitizes the SVG root when parsing', value => {
    const root = parseSVGXML(value);
    expect(root.hasAttribute('onload')).toBe(false);
    expect(root.querySelector('rect')?.hasAttribute('onclick')).toBe(false);
    expect(root.querySelector('script')).toBeNull();
  });

  it('round-trips a rotated rectangle', () => {
    const rectangle: Rectangle = {
      type: 'RECTANGLE',
      geometry: {
        x: 10, y: 20, w: 40, h: 20, rot: Math.PI / 2,
        bounds: { minX: 20, minY: 10, maxX: 40, maxY: 50 }
      }
    };

    const parsed = parseSVGSelector(serializeSVGSelector(rectangle));
    expect(parsed.type).toBe('RECTANGLE');
    if (parsed.type !== 'RECTANGLE') throw new Error('Expected rectangle');
    expect(parsed.geometry.rot).toBeCloseTo(Math.PI / 2);
    expect(parsed.geometry.bounds.minX).toBeCloseTo(20);
    expect(parsed.geometry.bounds.maxY).toBeCloseTo(50);
  });

  it('round-trips polygons, including Mirador-safe paths', () => {
    const polygon: Polygon = {
      type: 'POLYGON',
      geometry: {
        points: [[10, 20], [30, 20], [30, 40]],
        bounds: { minX: 10, minY: 20, maxX: 30, maxY: 40 }
      }
    };

    expect(parseSVGSelector(serializeSVGSelector(polygon))).toEqual(polygon);
    expect(parseSVGSelector(serializeSVGSelector(polygon, true))).toEqual(polygon);
  });

  it('parses wrapped and standalone ellipses and lines', () => {
    const ellipse: Ellipse = {
      type: 'ELLIPSE',
      geometry: {
        cx: 20, cy: 30, rx: 10, ry: 5,
        bounds: { minX: 10, minY: 25, maxX: 30, maxY: 35 }
      }
    };
    expect(parseSVGSelector(serializeSVGSelector(ellipse))).toEqual(ellipse);
    const miradorEllipse = parseSVGSelector(serializeSVGSelector(ellipse, true));
    expect(miradorEllipse.type).toBe('POLYLINE');
    if (miradorEllipse.type !== 'POLYLINE') throw new Error('Expected polyline');
    expect(miradorEllipse.geometry.closed).toBe(true);
    expect(miradorEllipse.geometry.bounds.minX).toBeCloseTo(10);
    expect(miradorEllipse.geometry.bounds.maxX).toBeCloseTo(30);
    expect(parseSVGSelector('<ellipse cx="20" cy="30" rx="10" ry="5"/>')).toEqual(ellipse);
    expect(parseSVGSelector('<svg xmlns="http://www.w3.org/2000/svg">\n<ellipse cx="20" cy="30" rx="10" ry="5"/>\n</svg>')).toEqual(ellipse);
    expect(parseSVGSelector('<svg><line x1="10" y1="20" x2="30" y2="40"/></svg>')).toEqual({
      type: 'POLYLINE',
      editAs: 'line',
      geometry: {
        points: [{ type: 'CORNER', point: [10, 20] }, { type: 'CORNER', point: [30, 40] }],
        bounds: { minX: 10, minY: 20, maxX: 30, maxY: 40 }
      }
    });
  });

  it('round-trips a curved polyline', () => {
    const polyline: Polyline = {
      type: 'POLYLINE',
      geometry: {
        points: [
          { type: 'CURVE', point: [0, 0], outHandle: [10, 0] },
          { type: 'CURVE', point: [20, 20], inHandle: [10, 20] }
        ],
        closed: false,
        bounds: { minX: 0, minY: 0, maxX: 20, maxY: 20 }
      }
    };
    expect(parseSVGSelector(serializeSVGSelector(polyline))).toEqual(polyline);
  });

  describe('lines', () => {
    const start: PolylinePoint = { type: 'CORNER', point: [10, 20] };
    const end: PolylinePoint = { type: 'CORNER', point: [30, 40] };
    const bounds = { minX: 10, minY: 20, maxX: 30, maxY: 40 };

    const line: Polyline = { type: 'POLYLINE', editAs: 'line', geometry: { points: [start, end], bounds } };

    it('round-trips a line', () => {
      const selector = serializeSVGSelector(line);
      expect(selector.value).toBe('<svg><line x1="10" y1="20" x2="30" y2="40" /></svg>');
      expect(parseSVGSelector(selector)).toEqual(line);
    });

    it('keeps a path with two points a path', () => {
      const { editAs: _, ...path } = line;
      const selector = serializeSVGSelector(path);
      expect(selector.value).toBe('<svg><path d="M 10 20 L 30 40" /></svg>');
      expect(parseSVGSelector(selector)).not.toHaveProperty('editAs');
    });

    it.each<[string, Partial<Polyline['geometry']>]>([
      ['more points', { points: [start, end, { type: 'CORNER', point: [10, 40] }] }],
      ['a curve', { points: [start, { type: 'CURVE', point: [30, 40], inHandle: [30, 20] }] }],
      ['a closed shape', { closed: true }]
    ])('does not lose %s, even if the shape is marked as a line', (_, geometry) => {
      const shape: Polyline = { ...line, geometry: { ...line.geometry, ...geometry } };
      const { editAs: __, ...unmarked } = shape;

      const { value } = serializeSVGSelector(shape);
      expect(value).toContain('<path ');
      expect(value.replace(' data-edit-as="line"', '')).toBe(serializeSVGSelector(unmarked).value);
    });

    it('serializes lines as paths for Mirador', () => {
      expect(serializeSVGSelector(line, true).value).toBe('<svg><path d="M 10 20 L 30 40" /></svg>');
    });
  });

  describe('editAs', () => {
    const triangle: [number, number][] = [[0, 0], [10, 0], [10, 10]];
    const bounds = { minX: 0, minY: 0, maxX: 10, maxY: 10 };

    const openPath: Polyline = {
      type: 'POLYLINE',
      geometry: { points: triangle.map(point => ({ type: 'CORNER', point })), closed: false, bounds }
    };

    const ring = { points: triangle };

    it.each<Shape>([
      openPath,
      { type: 'POLYGON', geometry: { points: triangle, bounds } },
      { type: 'ELLIPSE', geometry: { cx: 5, cy: 5, rx: 5, ry: 5, bounds } },
      { type: 'MULTIPOLYGON', geometry: { polygons: [{ rings: [ring], bounds }, { rings: [ring], bounds }], bounds } },
      { type: 'RECTANGLE', geometry: { x: 0, y: 0, w: 10, h: 10, rot: 0, bounds } }
    ])('round-trips the field for a $type', shape => {
      const selector = serializeSVGSelector({ ...shape, editAs: 'freehand' });
      expect(selector.value).toContain(' data-edit-as="freehand"');
      expect(parseSVGSelector(selector)).toEqual({ ...shape, editAs: 'freehand' });
      expect(parseSVGSelector(serializeSVGSelector(shape))).toEqual(shape);
    });

    // The parser looks for some of these in the SVG to find out the shape type
    it.each(['Zigzag', ' C ', '<line x="1">', '"&\'', '<polygon points='])('supports %s as value', editAs => {
      const shape = { ...openPath, editAs };
      expect(parseSVGSelector(serializeSVGSelector(shape))).toEqual(shape);
    });

    it('parses the field at any position, and with single quotes', () => {
      const parsed = parseSVGSelector(`<svg><polygon data-edit-as='box' points="0,0 10,0 10,10" /></svg>`);
      expect(parsed).toEqual({ type: 'POLYGON', editAs: 'box', geometry: { points: triangle, bounds } });
    });

    it('is not included for Mirador', () => {
      const shape = { ...openPath, editAs: 'freehand' };
      expect(serializeSVGSelector(shape, true)).toEqual(serializeSVGSelector(openPath, true));
    });
  });

  it('parses a path with a hole as a multipolygon', () => {
    const parsed = parseSVGSelector('<svg><path d="M 0 0 L 10 0 L 10 10 Z M 2 2 L 3 2 L 3 3 Z" /></svg>');
    expect(parsed.type).toBe('MULTIPOLYGON');
    if (parsed.type !== 'MULTIPOLYGON') throw new Error('Expected multipolygon');
    expect(parsed.geometry.polygons[0]?.rings).toHaveLength(2);
    expect(parsed.geometry.bounds).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
    expect(parseSVGSelector(serializeSVGSelector(parsed))).toEqual(parsed);
  });

  it('rejects malformed or unsupported selectors', () => {
    expect(() => parseSVGSelector('<svg><polygon points="1,2 3" /></svg>')).toThrow();
    expect(() => parseSVGSelector('<svg><path d="M 1" /></svg>')).toThrow();
    expect(() => parseSVGSelector('<svg><path d="M 1 2 L 3 4 5" /></svg>')).toThrow();
    expect(() => parseSVGSelector('<svg><ellipse cx="1" cy="2" rx="3" /></svg>')).toThrow();
    expect(() => parseSVGSelector('<svg><rect x="1" y="2" width="3" height="4"></svg>')).toThrow();
    expect(() => parseSVGSelector('<svg><circle cx="1" cy="2" r="3" /></svg>')).toThrow();
  });
});
