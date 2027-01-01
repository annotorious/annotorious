import { describe, expect, expectTypeOf, it } from 'vitest';
import type { Annotation } from '@annotorious/core';
import {
  isImageAnnotation,
  isImageAnnotationTarget,
  type ImageAnnotation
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

  it('filters lists with different types of annotations', () => {
    interface Note extends Annotation<{ text: string }> { motivation: 'commenting' }

    const image = { id: 'a', bodies: [], target: rectangleTarget() } as ImageAnnotation;
    const note: Note = { id: 'b', bodies: [], motivation: 'commenting', target: { selector: { text: 'Hello' } } };

    const annotations: (ImageAnnotation | Note)[] = [image, note];
    const filtered = annotations.filter(isImageAnnotation);

    expect(filtered).toEqual([image]);
    expectTypeOf(filtered).toExtend<ImageAnnotation[]>();
  });
});
