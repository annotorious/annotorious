import type OpenSeadragon from 'openseadragon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { buildClientBoundsObserver, type ImageRegistry } from '../../src/state';

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

const createAnnotation = (id: string, x: number): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: {
    annotationId: id,
    source: 'image',
    selector: {
      type: 'RECTANGLE',
      geometry: { x, y: 20, w: 30, h: 40, bounds: { minX: x, minY: 20, maxX: x + 30, maxY: 60 } }
    }
  }
});

const setup = () => {
  const handlers = new Set<() => void>();

  let pan = 0;

  const viewer = {
    addHandler: (_: string, handler: () => void) => handlers.add(handler),
    removeHandler: (_: string, handler: () => void) => handlers.delete(handler),
    container: { getBoundingClientRect: () => ({ left: 100, top: 200 }) },
    viewport: {
      getFlip: () => false,
      pixelFromPoint: ({ x, y }: OpenSeadragon.Point) => ({ x: x + pan, y })
    }
  } as unknown as OpenSeadragon.Viewer;

  const image = {
    viewer,
    getRotation: () => 0,
    getContentSize: () => ({ x: 100, y: 100 }),
    imageToViewportCoordinates: (point: OpenSeadragon.Point) => point
  } as OpenSeadragon.TiledImage;

  const images = new Map([['image', image]]);

  const registry = {
    get: (source: string) => images.get(source),
    resolveSource: (source: string) => source
  } as unknown as ImageRegistry;

  const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
  store.addAnnotation(createAnnotation('a', 10));

  const panTo = (x: number) => {
    pan = x;
    handlers.forEach(handler => handler());
  }

  return { handlers, image, images, observer: buildClientBoundsObserver(viewer, store, registry), panTo, store };
}

describe('client bounds observer', () => {

  beforeEach(() => {
    // Not available in Node
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('DOMRect', class {
      constructor(public x: number, public y: number, public width: number, public height: number) {}
    });
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('reports the current bounds right away, then whenever they change', () => {
    const { observer, panTo, store } = setup();

    const onChange = vi.fn();
    observer.observe('a', onChange);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ x: 110, y: 220, width: 30, height: 40 });

    // Redraw without change
    panTo(0);
    window.dispatchEvent(new Event('scroll'));
    expect(onChange).toHaveBeenCalledTimes(1);

    panTo(50);
    expect(onChange).toHaveBeenLastCalledWith({ x: 160, y: 220, width: 30, height: 40 });

    store.updateAnnotation(createAnnotation('a', 20));
    expect(onChange).toHaveBeenLastCalledWith({ x: 170, y: 220, width: 30, height: 40 });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('reports undefined while the annotation or its image is not in the viewer', () => {
    const { image, images, observer, store } = setup();

    const onChange = vi.fn();
    observer.observe('a', onChange);

    images.delete('image');
    observer.refresh();
    expect(onChange).toHaveBeenLastCalledWith(undefined);

    images.set('image', image);
    observer.refresh();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 110 }));

    store.deleteAnnotation('a');
    expect(onChange).toHaveBeenLastCalledWith(undefined);

    const onMissing = vi.fn();
    observer.observe('missing', onMissing);
    expect(onMissing).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('stops reporting, and removes its listeners with the last observer', () => {
    const { handlers, observer, panTo } = setup();
    expect(handlers.size).toBe(0);

    const [first, second] = [vi.fn(), vi.fn()];
    const stopFirst = observer.observe('a', first);
    observer.observe('a', second);
    expect(handlers.size).toBe(1);

    stopFirst();
    stopFirst();
    panTo(50);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);

    observer.destroy();
    expect(handlers.size).toBe(0);
  });

  it('reports the image transform in viewer coordinates', () => {
    const { images, observer, panTo } = setup();

    const onChange = vi.fn();
    observer.observeTransform('image', onChange);
    expect(onChange).toHaveBeenCalledExactlyOnceWith([1, 0, 0, 1, 0, 0]);

    window.dispatchEvent(new Event('scroll'));
    expect(onChange).toHaveBeenCalledTimes(1);

    panTo(50);
    expect(onChange).toHaveBeenLastCalledWith([1, 0, 0, 1, 50, 0]);

    images.delete('image');
    observer.refresh();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

});
