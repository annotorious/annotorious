import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import { createImageAnnotationStore, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { buildClientBoundsObserver } from '../../src/state';
import { rect } from '../fixtures';

const createAnnotation = (id: string, x: number): RuntimeImageAnnotation => ({
  id,
  bodies: [],
  target: { annotationId: id, selector: rect(x, 20, 30, 40) }
});

/** A 100 x 100 pixel image, stretched to twice its width **/
const setup = () => {
  const image = document.createElement('img');

  const setNaturalSize = (width: number, height: number) => {
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: width });
    Object.defineProperty(image, 'naturalHeight', { configurable: true, value: height });
  }

  setNaturalSize(100, 100);

  const getRect = vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 200, 200, 100));

  const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
  store.addAnnotation(createAnnotation('a', 10));

  return {
    image,
    layout: (rect: DOMRect) => getRect.mockReturnValue(rect),
    observer: buildClientBoundsObserver(image, store),
    setNaturalSize,
    store
  };
}

describe('client bounds observer', () => {

  const resizeObservers = new Set<() => void>();

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private callback: () => void) {}
      observe() { resizeObservers.add(this.callback); }
      disconnect() { resizeObservers.delete(this.callback); }
    });
  });

  afterEach(() => {
    resizeObservers.clear();
    vi.unstubAllGlobals();
  });

  it('reports the current bounds right away, then whenever they change', () => {
    const { layout, observer, store } = setup();

    const onChange = vi.fn();
    observer.observe('a', onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall![0]).toMatchObject({ x: 120, y: 220, width: 60, height: 40 });

    // Scrolled, but the image didn't move
    window.dispatchEvent(new Event('scroll'));
    expect(onChange).toHaveBeenCalledTimes(1);

    layout(new DOMRect(100, 150, 200, 100));
    window.dispatchEvent(new Event('scroll'));
    expect(onChange.mock.lastCall![0]).toMatchObject({ x: 120, y: 170 });

    layout(new DOMRect(100, 150, 100, 100));
    resizeObservers.forEach(callback => callback());
    expect(onChange.mock.lastCall![0]).toMatchObject({ x: 110, y: 170, width: 30, height: 40 });

    store.updateAnnotation(createAnnotation('a', 20));
    expect(onChange.mock.lastCall![0]).toMatchObject({ x: 120, y: 170, width: 30, height: 40 });
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it('reports undefined if there is no such annotation, or the image is not displayed', () => {
    const { image, layout, observer, setNaturalSize, store } = setup();
    setNaturalSize(0, 0);

    const onChange = vi.fn();
    observer.observe('a', onChange);
    expect(onChange).toHaveBeenLastCalledWith(undefined);

    setNaturalSize(100, 100);
    image.dispatchEvent(new Event('load'));
    expect(onChange.mock.lastCall![0]).toMatchObject({ x: 120 });

    layout(new DOMRect(0, 0, 0, 0));
    resizeObservers.forEach(callback => callback());
    expect(onChange).toHaveBeenLastCalledWith(undefined);

    layout(new DOMRect(100, 200, 200, 100));
    resizeObservers.forEach(callback => callback());
    store.deleteAnnotation('a');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(onChange).toHaveBeenCalledTimes(5);
  });

  it('stops reporting, and removes its listeners with the last observer', () => {
    const { layout, observer } = setup();
    expect(resizeObservers.size).toBe(0);

    const [first, second] = [vi.fn(), vi.fn()];
    const stopFirst = observer.observe('a', first);
    observer.observe('a', second);
    expect(resizeObservers.size).toBe(1);

    stopFirst();
    stopFirst();
    layout(new DOMRect(0, 0, 200, 100));
    window.dispatchEvent(new Event('resize'));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);

    observer.destroy();
    expect(resizeObservers.size).toBe(0);
  });

  it('reports the image transform', () => {
    const { image, observer, setNaturalSize } = setup();
    const getWidth = vi.spyOn(image, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(image, 'offsetHeight', 'get').mockReturnValue(100);

    const onChange = vi.fn();
    observer.observeTransform(undefined, onChange);
    expect(onChange).toHaveBeenLastCalledWith([2, 0, 0, 1, 0, 0]);

    window.dispatchEvent(new Event('scroll'));
    expect(onChange).toHaveBeenCalledTimes(1);

    getWidth.mockReturnValue(300);
    window.dispatchEvent(new Event('resize'));
    expect(onChange).toHaveBeenLastCalledWith([3, 0, 0, 1, 0, 0]);

    setNaturalSize(0, 0);
    window.dispatchEvent(new Event('resize'));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

});
