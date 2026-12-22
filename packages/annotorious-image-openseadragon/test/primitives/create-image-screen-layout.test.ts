import type OpenSeadragon from 'openseadragon';
import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { createImageScreenLayout } from '../../src/primitives/create-image-screen-layout';

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

describe('image screen layout', () => {
  it('updates for viewport and image bounds changes and removes each layer listener on cleanup', () => {
    const viewportHandlers = new Set<() => void>();
    const imageHandlers = new Set<() => void>();
    let pan = 10;
    let scale = 2;
    let imageX = 0;
    const viewer = {
      addHandler: (_name: string, handler: () => void) => viewportHandlers.add(handler),
      removeHandler: (_name: string, handler: () => void) => viewportHandlers.delete(handler),
      viewport: {
        getFlip: () => false,
        pixelFromPoint: ({ x, y }: OpenSeadragon.Point) => ({ x: pan + x * scale, y: y * scale })
      }
    } as unknown as OpenSeadragon.Viewer;
    const tiledImage = {
      viewer,
      getRotation: () => 0,
      getContentSize: () => ({ x: 100, y: 50 }),
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point) => ({ x: imageX + x, y }),
      addHandler: (_name: string, handler: () => void) => imageHandlers.add(handler),
      removeHandler: (_name: string, handler: () => void) => imageHandlers.delete(handler)
    } as unknown as OpenSeadragon.TiledImage;

    const first = createRoot(dispose => ({ layout: createImageScreenLayout(viewer, tiledImage), dispose }));
    const second = createRoot(dispose => ({ layout: createImageScreenLayout(viewer, tiledImage), dispose }));
    flush();
    expect(first.layout()).toMatchObject({ left: 10, width: 200, height: 100, scale: 2 });
    expect(viewportHandlers.size).toBe(2);
    expect(imageHandlers.size).toBe(2);

    pan = 30;
    scale = 3;
    viewportHandlers.forEach(handler => handler());
    flush();
    expect(first.layout()).toMatchObject({ left: 30, width: 300, height: 150, scale: 3 });
    expect(second.layout().left).toBe(30);

    imageX = 5;
    imageHandlers.forEach(handler => handler());
    flush();
    expect(first.layout().left).toBe(45);
    expect(second.layout().left).toBe(45);

    first.dispose();
    expect(viewportHandlers.size).toBe(1);
    expect(imageHandlers.size).toBe(1);
    pan = 40;
    viewportHandlers.forEach(handler => handler());
    flush();
    expect(second.layout().left).toBe(55);

    second.dispose();
    expect(viewportHandlers.size).toBe(0);
    expect(imageHandlers.size).toBe(0);
  });
});
