import type OpenSeadragon from 'openseadragon';
import { createRoot, createSignal, flush } from 'solid-js';
import { createAnnotationStateStore, type RuntimeAnnotation, type RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { describe, expect, it, vi } from 'vitest';
import { createSelectionGeometry } from '../../../src/overlays/selection/create-selection-geometry';
import type { ImageRegistry } from '../../../src/state';

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

describe('multi-selection geometry', () => {
  it('tracks selection, annotation and image changes in viewer coordinates', () => {
    const handlers = new Set<() => void>();
    let pan = 0;
    const viewer = {
      addHandler: (_name: string, handler: () => void) => handlers.add(handler),
      removeHandler: (_name: string, handler: () => void) => handlers.delete(handler),
      viewport: {
        getFlip: () => false,
        pixelFromPoint: ({ x, y }: OpenSeadragon.Point) => ({ x: x + pan, y })
      }
    } as unknown as OpenSeadragon.Viewer;
    let imageOffset = 200;
    const image = (offset: () => number, scale: number) => ({
      viewer,
      getRotation: () => 0,
      getContentSize: () => ({ x: 100, y: 100 }),
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point) =>
        ({ x: offset() + x * scale, y: y * scale })
    }) as OpenSeadragon.TiledImage;
    const images = new Map([
      ['first', image(() => 0, 1)],
      ['second', image(() => imageOffset, 2)]
    ]);
    const [version, setVersion] = createSignal(0);
    const registry = {
      all: () => { version(); return [...images].map(([source, tiledImage]) => ({ source, tiledImage })); },
      get: (source: string) => images.get(source),
      resolveSource: (source: string) => source
    } as unknown as ImageRegistry;
    const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);
    const rectangle: RuntimeImageAnnotation = {
      id: 'a', bodies: [], target: {
        annotationId: 'a', source: 'first', selector: {
          type: 'RECTANGLE',
          geometry: { x: 10, y: 20, w: 20, h: 20, bounds: { minX: 10, minY: 20, maxX: 30, maxY: 40 } }
        }
      }
    };
    const point: RuntimeImageAnnotation = {
      id: 'b', bodies: [], target: {
        annotationId: 'b', source: 'second', selector: {
          type: 'POINT', geometry: { x: 10, y: 30, bounds: { minX: 10, minY: 30, maxX: 10, maxY: 30 } }
        }
      }
    };
    store.addAnnotation(rectangle);
    store.addAnnotation(point);
    // Not an image annotation, e.g. added by a plugin
    store.addAnnotation({ id: 'custom', bodies: [], target: { annotationId: 'custom', selector: { from: 'a' } } });
    const geometry = createRoot(dispose => ({
      ...createSelectionGeometry({ viewer, images: registry, store, state }), dispose
    }));

    state.selection.setSelected(['a', 'b', 'custom'], false);
    flush();
    expect(geometry.union()).toEqual({ minX: 10, minY: 20, maxX: 220, maxY: 60 });
    expect(geometry.shapes().map(item => item.annotation.id)).toEqual(['a', 'b']);
    expect(geometry.shapes()[0]?.parts).toHaveLength(1);
    expect(geometry.shapes()[1]?.parts).toHaveLength(0);

    store.updateTarget({
      ...point.target,
      selector: { type: 'POINT', geometry: {
        x: 20, y: 40, bounds: { minX: 20, minY: 40, maxX: 20, maxY: 40 }
      } }
    });
    pan = 5;
    handlers.forEach(handler => handler());
    flush();
    expect(geometry.union()).toEqual({ minX: 15, minY: 20, maxX: 245, maxY: 80 });

    imageOffset = 300;
    setVersion(value => value + 1);
    flush();
    expect(geometry.union()?.maxX).toBe(345);

    images.delete('second');
    setVersion(value => value + 1);
    flush();
    expect(geometry.shapes().map(item => item.annotation.id)).toEqual(['a']);
    expect(geometry.union()).toEqual({ minX: 15, minY: 20, maxX: 35, maxY: 40 });

    state.selection.setSelected('a', true);
    flush();
    expect(geometry.union()).toBeUndefined();
    geometry.dispose();
    expect(handlers.size).toBe(0);
    state.destroy();
  });
});
