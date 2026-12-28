import { get } from 'svelte/store';
import { describe, expect, it, vi } from 'vitest';
import { enableResponsive } from '../../../src/annotation/utils/responsive';

describe('enableResponsive', () => {
  it('recomputes scale after a lazy-loaded image updates the viewBox', () => {
    const container = document.createElement('div');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement;
    const image = document.createElement('img');
    container.appendChild(svg);
    container.appendChild(image);
    document.body.appendChild(container);

    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 0 });
    Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 0 });
    Object.defineProperty(svg, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ width: 200, height: 100, top: 0, left: 0, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} }),
    });

    let resizeCallback: ResizeObserverCallback | undefined;
    class ResizeObserverMock {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    try {
      const store = enableResponsive(image, svg);
      resizeCallback!([], {} as ResizeObserver);

      expect(get(store)).toBe(Infinity);

      Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 400 });
      Object.defineProperty(image, 'naturalHeight', { configurable: true, value: 200 });
      image.dispatchEvent(new Event('load'));

      expect(svg.getAttribute('viewBox')).toBe('0 0 400 200');
      expect(get(store)).toBe(0.5);
      store.destroy();
    } finally {
      vi.unstubAllGlobals();
      document.body.removeChild(container);
    }
  });
});