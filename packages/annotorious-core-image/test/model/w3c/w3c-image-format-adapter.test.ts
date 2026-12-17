// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import type { W3CAnnotation } from '@annotorious/core';
import { 
  parseW3CImageAnnotation, 
  serializeW3CImageAnnotation, 
  type ImageAnnotation,
  type W3CImageAnnotation, 
  type W3CImageAnnotationTarget, 
  type W3CImageSelector 
} from '../../../src/model';

import { ANNOTATIONS, MULTI_FORMAT_ANNOTATION } from './fixtures';

describe('parseW3CImageAnnotation', () => {
  it('should parse the sample annotations correctly', () => {
    const parsed = (ANNOTATIONS as W3CAnnotation[]).map(a => parseW3CImageAnnotation(a));
    expect(parsed.some(r => r.error)).toBeFalsy();
    
    const [
      polygon, 
      ellipse, 
      closedPath,
      multiPolygon, 
      rectangle, 
      rectangleFragment,
      line,
      openCurve,
      closedCurve
    ] = parsed;

    expect(polygon?.parsed?.target.selector.type).toBe('POLYGON');
    expect(ellipse?.parsed?.target.selector.type).toBe('ELLIPSE');
    expect(closedPath?.parsed?.target.selector.type).toBe('POLYGON');
    expect(multiPolygon?.parsed?.target.selector.type).toBe('MULTIPOLYGON');
    expect(rectangle?.parsed?.target.selector.type).toBe('RECTANGLE');
    expect(rectangleFragment?.parsed?.target.selector.type).toBe('RECTANGLE');
    expect(line?.parsed?.target.selector.type).toBe('POLYLINE');

    const parsedOpenCurve = openCurve?.parsed?.target.selector;
    expect(parsedOpenCurve?.type).toBe('POLYLINE');
    if (parsedOpenCurve?.type !== 'POLYLINE') throw new Error('Expected open polyline');
    expect(parsedOpenCurve.geometry.closed).toBeFalsy();

    // Expect all curve points have locked handles
    const openCurveCorners = parsedOpenCurve.geometry.points.filter(pt => pt.locked).length;
    expect(openCurveCorners).toBe(3);

    const parsedClosedCurve = closedCurve?.parsed?.target.selector;
    expect(parsedClosedCurve?.type).toBe('POLYLINE');
    if (parsedClosedCurve?.type !== 'POLYLINE') throw new Error('Expected closed polyline');
    expect(parsedClosedCurve.geometry.closed).toBeTruthy();

    const closedCurveCorners = parsedClosedCurve.geometry.points.filter(pt => pt.locked).length;
    expect(closedCurveCorners).toBe(3);
  });

  it('should reject parsing a canvas-level annotation', () => {
    const annotation: W3CImageAnnotation = {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      id: 'http://www.example.com/annotation/cf5c808a-3c36-4dc4-a8bf-b4acbc4b1ec2',
      type: 'Annotation',
      body: {
        type: 'TextualBody',
        value: 'A comment'
      },
      target: 'https://www.example.com/iiif/image1/canvas/p1'
    };

    const { parsed, error } = parseW3CImageAnnotation(annotation);
    expect(parsed).toBeUndefined();
    expect(error).toBeDefined();
    expect(error?.message.startsWith('Invalid selector:')).toBeTruthy();
  });

  it('preserves metadata from the target whose selector was parsed', () => {
    const annotation: W3CAnnotation = {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      id: 'annotation-1',
      type: 'Annotation',
      body: [],
      created: '2025-01-02T03:04:05Z',
      modified: '2025-01-03T03:04:05Z',
      creator: { id: 'user-1' },
      target: [
        { id: 'text-target', source: 'text', selector: { type: 'TextQuoteSelector' } },
        { id: 'image-target', source: 'image', selector: {
          type: 'FragmentSelector',
          conformsTo: 'http://www.w3.org/TR/media-frags/',
          value: 'xywh=pixel:1,2,3,4'
        } }
      ]
    };

    const result = parseW3CImageAnnotation(annotation);
    expect(result.error).toBeUndefined();
    expect(result.parsed?.target).toMatchObject({
      id: 'image-target',
      source: 'image',
      created: annotation.created,
      modified: annotation.modified,
      creator: annotation.creator,
      selector: { type: 'RECTANGLE', geometry: { x: 1, y: 2, w: 3, h: 4 } }
    });
  });

  it('finds a supported selector in a mixed selector array', () => {
    const annotation: W3CAnnotation = {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      id: 'annotation-2',
      type: 'Annotation',
      body: [],
      target: {
        source: 'image',
        selector: [
          { type: 'TextQuoteSelector', exact: 'text' },
          { type: 'FragmentSelector', conformsTo: 'http://www.w3.org/TR/media-frags/', value: 'xywh=pixel:1,2,3,4' }
        ]
      }
    };

    const result = parseW3CImageAnnotation(annotation);
    expect(result.error).toBeUndefined();
    expect(result.parsed?.target).toMatchObject({
      source: 'image',
      selector: { type: 'RECTANGLE', geometry: { x: 1, y: 2, w: 3, h: 4 } }
    });
    expect(result.parsed?.target).not.toHaveProperty('created');
    expect(result.parsed?.target).not.toHaveProperty('creator');
    expect(result.parsed?.target).not.toHaveProperty('modified');
  });

  it('preserves an unsupported selector array entry in non-strict mode', () => {
    const unsupported = { type: 'TextQuoteSelector', exact: 'text' };
    const annotation: W3CAnnotation = {
      '@context': 'http://www.w3.org/ns/anno.jsonld',
      id: 'annotation-3',
      type: 'Annotation',
      body: [],
      target: { source: 'image', selector: [unsupported] }
    };

    expect(parseW3CImageAnnotation(annotation, { strict: false }).parsed?.target.selector).toEqual(unsupported);
  });
});


describe('serializeW3CImageAnnotation', () => {
  it('should serialize the sample annotations correctly', () => {
    const parsed = (ANNOTATIONS as W3CAnnotation[]).map(a => parseW3CImageAnnotation(a));

    const core = parsed.flatMap(result => result.parsed ? [result.parsed] : []);
    expect(core.length).toBe(parsed.length);

    const serialized = core.map(annotation => serializeW3CImageAnnotation(annotation, 'http://www.example.com/source/1'));

    serialized.forEach((a, idx) => {
      const e = ANNOTATIONS[idx];
      expect(a.id).toBe(e?.id);
      expect('bodies' in a).toBeFalsy();
    })
  });

  it('should serialize axis-aligned rectangles as FragmentSelector', () => {
    const annotation: ImageAnnotation = {
      id: 'test-rect',
      bodies: [],
      target: {
        selector: {
          type: 'RECTANGLE',
          geometry: {
            x: 10,
            y: 20,
            w: 100,
            h: 50,
            rot: 0,
            bounds: { minX: 10, minY: 20, maxX: 110, maxY: 70 }
          }
        }
      }
    };

    const serialized = serializeW3CImageAnnotation(annotation, 'http://example.com/image');
    const selector = (serialized.target as W3CImageAnnotationTarget).selector as W3CImageSelector;

    expect(selector.type).toBe('FragmentSelector');
    expect(selector.value).toBe('xywh=pixel:10,20,100,50');
  });

  it('should serialize rotated rectangles as SvgSelector', () => {
    const annotation: ImageAnnotation = {
      id: 'test-rotated-rect',
      bodies: [],
      target: {
        selector: {
          type: 'RECTANGLE',
          geometry: {
            x: 10,
            y: 20,
            w: 100,
            h: 50,
            rot: Math.PI / 4, // 45 degrees
            bounds: { minX: 10, minY: 20, maxX: 110, maxY: 70 }
          }
        }
      }
    };

    const serialized = serializeW3CImageAnnotation(annotation, 'http://example.com/image');
    const selector = (serialized.target as W3CImageAnnotationTarget).selector as W3CImageSelector;

    expect(selector.type).toBe('SvgSelector');
    expect(selector.value).toContain('<rect x="10" y="20" width="100" height="50" transform="rotate(45 60 45)"');
  });

  it('should handle the multi-format annotation correctly', () => {
    const result = parseW3CImageAnnotation(MULTI_FORMAT_ANNOTATION as unknown as W3CAnnotation);
    expect(result.error).toBeFalsy();
    expect(result.parsed).toBeDefined();

    const { parsed } = result;
    const selector = parsed?.target.selector;
    expect(selector).toBeDefined();

    expect(selector?.type).toBe('POLYLINE');

    if (selector?.type !== 'POLYLINE') throw new Error('Expected polyline');
    const geom = selector.geometry;
    expect(geom.closed).toBeTruthy();
    expect(geom.points.length).toBe(10);

    expect(geom.bounds.minX).toBe(2114);
    expect(geom.bounds.minY).toBe(1203);
    expect(geom.bounds.maxX).toBe(2276);
    expect(geom.bounds.maxY).toBe(1256);
  });
});