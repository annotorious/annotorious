import { describe, expect, it } from 'vitest';
import {
  isImageAnnotation,
  isImageAnnotationTarget
} from '../../../src/model';

const rectangleTarget = (annotationId = 'a') => ({
  annotationId,
  selector: {
    type: 'RECTANGLE',
    geometry: {
      x: 0, y: 0, w: 10, h: 10,
      bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 }
    }
  }
});

describe('image annotation guards', () => {
  it('recognizes image targets and image annotations', () => {
    const target = rectangleTarget();

    expect(isImageAnnotationTarget(target)).toBe(true);
    expect(isImageAnnotation({ id: 'a', bodies: [], target })).toBe(true);
  });

  it('rejects targets with scalar or incomplete selectors', () => {
    expect(isImageAnnotationTarget({
      annotationId: 'a',
      selector: { x: 5, y: 5 }
    })).toBe(false);

    expect(isImageAnnotationTarget({
      annotationId: 'a',
      selector: {
        type: 'RECTANGLE',
        geometry: { x: 0, y: 0, w: 10, h: 10 }
      }
    } as never)).toBe(false);
  });

  it('rejects annotations with non-image targets', () => {
    expect(isImageAnnotation({
      id: 'a',
      bodies: [],
      target: { selector: { x: 5, y: 5 } }
    })).toBe(false);
  });
});
