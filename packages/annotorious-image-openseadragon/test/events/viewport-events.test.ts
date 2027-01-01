import type OpenSeadragon from 'openseadragon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createViewportState, type RuntimeAnnotation, type RuntimeDraftAnnotation, type ViewportState } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { buildAnnotationIndexes, type ImageRegistry } from '../../src/state';
import { attachViewportEvents } from '../../src/events/viewport-events';

vi.mock('openseadragon', () => ({ default: {} }));

const pointAnnotation = (id: string, source: string, x: number, y = 10): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: {
    annotationId: id,
    source,
    selector: {
      type: 'POINT',
      geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
    }
  }
});

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

// An image positioned at (left, 0) in the viewport, with 1 image pixel = 1 viewport unit
const image = (source: string, left = 0) => ({
  source,
  tiledImage: {
    viewportToImageRectangle: (r: OpenSeadragon.Rect) => rect(r.x - left, r.y, r.width, r.height)
  } as unknown as OpenSeadragon.TiledImage
});

describe('OpenSeadragon viewport state', () => {
  let bounds: ReturnType<typeof rect>;
  let handlers: Map<string, () => void>;
  let images: ReturnType<typeof image>[];
  let viewport: ViewportState;
  let store: ReturnType<typeof createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>>;
  let events: ReturnType<typeof attachViewportEvents>;

  beforeEach(() => {
    bounds = rect(0, 0, 100, 100);
    handlers = new Map();
    images = [image('a')];
    viewport = createViewportState();
    store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();

    const viewer = {
      addHandler: (name: string, handler: () => void) => handlers.set(name, handler),
      removeHandler: (name: string) => handlers.delete(name),
      viewport: { getBounds: () => ({ getBoundingBox: () => bounds }) }
    } as unknown as OpenSeadragon.Viewer;

    const registry = { all: () => images } as unknown as ImageRegistry;

    events = attachViewportEvents(viewer, store, { viewport }, registry, buildAnnotationIndexes(store));
  });

  it('updates when the viewport animation finishes', () => {
    store.replaceAnnotations([pointAnnotation('left', 'a', 10), pointAnnotation('right', 'a', 210)]);
    expect(viewport.get()).toEqual(['left']);

    bounds = rect(200, 0, 100, 100);
    expect(viewport.get()).toEqual(['left']);

    handlers.get('animation-finish')!();
    expect(viewport.get()).toEqual(['right']);
  });

  it('updates when annotations are created, moved and deleted', () => {
    store.addAnnotation(pointAnnotation('first', 'a', 10));
    expect(viewport.get()).toEqual(['first']);

    store.updateAnnotation(pointAnnotation('first', 'a', 210));
    expect(viewport.get()).toEqual([]);

    store.updateAnnotation(pointAnnotation('first', 'a', 20));
    expect(viewport.get()).toEqual(['first']);

    store.deleteAnnotation('first');
    expect(viewport.get()).toEqual([]);
  });

  it('only notifies if the set of visible annotations changes', () => {
    store.replaceAnnotations([pointAnnotation('first', 'a', 10), pointAnnotation('second', 'a', 20)]);

    const listener = vi.fn();
    viewport.listen(listener);

    // Edited, but still visible
    store.updateAnnotation(pointAnnotation('first', 'a', 30));
    store.addAnnotation(pointAnnotation('hidden', 'a', 210));
    handlers.get('animation-finish')!();
    expect(listener).not.toHaveBeenCalled();

    // Same number of annotations, but different ones
    bounds = rect(25, 0, 200, 100);
    handlers.get('animation-finish')!();
    expect(listener).toHaveBeenCalledTimes(1);
    expect([...viewport.get()].sort()).toEqual(['first', 'hidden']);
  });

  it('does not update on draft changes', () => {
    const listener = vi.fn();
    viewport.listen(listener);

    const { id: _id, target: { annotationId: _annotationId, ...target }, ...rest } = pointAnnotation('draft', 'a', 10);
    const draft = store.startDraft({ ...rest, target });
    store.cancelDraft(draft.draftId);
    expect(listener).not.toHaveBeenCalled();
  });

  it('intersects each registered image in its own coordinate space', () => {
    images = [image('a'), image('b', 200)];
    store.replaceAnnotations([
      pointAnnotation('a-visible', 'a', 90),
      pointAnnotation('a-hidden', 'a', 10),
      pointAnnotation('b-visible', 'b', 10),
      pointAnnotation('b-hidden', 'b', 90),
      pointAnnotation('unregistered', 'c', 90)
    ]);

    bounds = rect(80, 0, 150, 100);
    events.update();
    expect([...viewport.get()].sort()).toEqual(['a-visible', 'b-visible']);

    images = [image('a')];
    events.update();
    expect(viewport.get()).toEqual(['a-visible']);
  });

  it('stops updating when destroyed', () => {
    events.destroy();
    expect(handlers.size).toBe(0);

    store.addAnnotation(pointAnnotation('first', 'a', 10));
    expect(viewport.get()).toEqual([]);
  });
});
