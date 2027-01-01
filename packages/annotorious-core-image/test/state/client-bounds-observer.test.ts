import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import type { RuntimeImageAnnotation } from '../../src/model';
import { createClientBoundsObserver, createImageAnnotationStore } from '../../src/state';

const annotation = (id: string, x: number): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: {
    annotationId: id,
    selector: {
      type: 'RECTANGLE',
      geometry: { x, y: 0, w: 10, h: 10, bounds: { minX: x, minY: 0, maxX: x + 10, maxY: 10 } }
    }
  }
});

const setup = () => {
  const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
  store.addAnnotation(annotation('a', 10));

  let offset = 0;

  const listeners = new Set<() => void>();

  const observer = createClientBoundsObserver(store, {
    getClientBounds: ({ target }) => {
      const { minX, minY, maxX, maxY } = target.selector.geometry.bounds;
      return { x: minX + offset, y: minY, width: maxX - minX, height: maxY - minY } as DOMRect;
    },
    getImageTransform: source => source === 'image' ? [2, 0, 0, 2, offset, 0] : undefined,
    listen: onChange => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    }
  });

  return {
    listeners,
    moveTo: (x: number) => { offset = x; },
    notify: () => listeners.forEach(listener => listener()),
    observer,
    store
  };
}

describe('createClientBoundsObserver', () => {

  // Not available in Node
  beforeEach(() => { vi.stubGlobal('window', new EventTarget()); });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('reports the current bounds, then changes from the page, the source and the store', () => {
    const { moveTo, notify, observer, store } = setup();

    const onChange = vi.fn();
    observer.observe('a', onChange);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 10 }));

    moveTo(1);
    window.dispatchEvent(new Event('scroll'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 11 }));

    moveTo(2);
    window.dispatchEvent(new Event('resize'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 12 }));

    moveTo(3);
    notify();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 13 }));

    store.updateAnnotation(annotation('a', 20));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: 23 }));

    store.deleteAnnotation('a');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(onChange).toHaveBeenCalledTimes(6);
  });

  it('does not report if nothing has changed', () => {
    const { notify, observer } = setup();

    const onChange = vi.fn();
    observer.observe('a', onChange);

    notify();
    observer.refresh();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('only listens while there are observers', () => {
    const { listeners, moveTo, observer } = setup();
    expect(listeners.size).toBe(0);

    const [first, second] = [vi.fn(), vi.fn()];
    const stopFirst = observer.observe('a', first);
    const stopSecond = observer.observe('a', second);
    expect(listeners.size).toBe(1);

    stopFirst();
    expect(listeners.size).toBe(1);

    stopSecond();
    expect(listeners.size).toBe(0);

    moveTo(1);
    window.dispatchEvent(new Event('scroll'));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    // Starts again with the next observer
    observer.observe('a', first);
    expect(listeners.size).toBe(1);

    observer.destroy();
    expect(listeners.size).toBe(0);
    expect(() => observer.destroy()).not.toThrow();
  });

  it('supports removing other observers from a callback', () => {
    const { moveTo, notify, observer } = setup();

    const second = vi.fn();
    let stopSecond = () => {};

    observer.observe('a', ({ x } = {} as DOMRect) => { if (x > 10) stopSecond(); });
    stopSecond = observer.observe('a', second);

    moveTo(1);
    notify();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('reports the image transform, then whenever it changes', () => {
    const { listeners, moveTo, notify, observer } = setup();

    const onChange = vi.fn();
    const stop = observer.observeTransform('image', onChange);
    expect(onChange).toHaveBeenLastCalledWith([2, 0, 0, 2, 0, 0]);

    notify();
    expect(onChange).toHaveBeenCalledTimes(1);

    moveTo(5);
    notify();
    expect(onChange).toHaveBeenLastCalledWith([2, 0, 0, 2, 5, 0]);

    stop();
    expect(listeners.size).toBe(0);

    const onMissing = vi.fn();
    observer.observeTransform('missing', onMissing);
    expect(onMissing).toHaveBeenCalledExactlyOnceWith(undefined);
  });

});
