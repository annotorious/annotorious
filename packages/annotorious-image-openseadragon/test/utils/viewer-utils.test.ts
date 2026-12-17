import type OpenSeadragon from 'openseadragon';
import { describe, expect, it, vi } from 'vitest';
import type { Shape } from '@annotorious/core-image';
import {
  convertShapeToImage,
  fitAnnotationBounds,
  getImageScreenLayout,
  getImageToViewportTransform,
  getViewerElementPoint,
  imageToScreenPoint,
  screenToImagePoint
} from '../../src/utils/viewer-utils';

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

const point = (x: number, y: number) => ({ x, y } as OpenSeadragon.Point);

describe('OpenSeadragon coordinate transforms', () => {
  it('converts pointer coordinates relative to the viewer container', () => {
    const viewer = {
      container: { getBoundingClientRect: () => ({ left: 30, top: 50 }) }
    } as OpenSeadragon.Viewer;
    const event = { clientX: 100, clientY: 120 } as PointerEvent;

    expect(getViewerElementPoint(viewer, event)).toEqual(point(70, 70));
  });

  it('maps base-image pixels to viewer-element pixels using current OSD transforms', () => {
    const tiledImage = {
      getContentSize: () => point(100, 50),
      getRotation: () => 0,
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
        expect(current).toBe(true);
        return point(0.2 + x * 0.02, 0.3 + y * 0.04);
      },
      viewportToImageCoordinates: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
        expect(current).toBe(true);
        return point((x - 0.2) / 0.02, (y - 0.3) / 0.04);
      },
      viewer: {
        viewport: {
          pixelFromPoint: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
            expect(current).toBe(true);
            return point(10 + x * 100, 20 + y * 100);
          },
          pointFromPixel: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
            expect(current).toBe(true);
            return point((x - 10) / 100, (y - 20) / 100);
          }
        }
      }
    };

    const layout = getImageScreenLayout(tiledImage);

    expect(layout).toEqual({ left: 30, top: 50, width: 200, height: 200, scale: 2 });
    expect(imageToScreenPoint(tiledImage, 10, 5)).toEqual(point(50, 70));
    expect(screenToImagePoint(tiledImage, 50, 70)).toEqual(point(10, 5));
  });

  it('builds a per-image model matrix in OSD viewport coordinates for Deck rendering', () => {
    const tiledImage = {
      getRotation: () => 0,
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
        expect(current).toBe(true);
        return point(1.2 + x * 0.01, 0.5 + y * 0.02);
      }
    };

    const modelMatrix = getImageToViewportTransform(tiledImage);

    expect(modelMatrix[0]).toBeCloseTo(0.01);
    expect(modelMatrix[5]).toBeCloseTo(0.02);
    expect(modelMatrix[12]).toBe(1.2);
    expect(modelMatrix[13]).toBe(0.5);
  });

  it('rejects rotated tiled images', () => {
    const tiledImage = {
      getContentSize: () => point(100, 50),
      getRotation: () => 90,
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point) => point(x, y)
    };

    expect(() => getImageToViewportTransform(tiledImage)).toThrow('Rotated TiledImages are not supported');
  });

  it('fits padded image bounds using the image transform and requested constraint mode', () => {
    const rect = { x: 1, y: 2, width: 3, height: 4 };
    const image = {
      imageToViewportRectangle: vi.fn(() => rect)
    } as unknown as OpenSeadragon.TiledImage;
    const viewport = { fitBounds: vi.fn(), fitBoundsWithConstraints: vi.fn() };
    const viewer = {
      container: { getBoundingClientRect: () => ({ width: 200, height: 100 }) },
      viewport
    } as unknown as OpenSeadragon.Viewer;
    const bounds = { minX: 10, minY: 20, maxX: 110, maxY: 70 };

    fitAnnotationBounds(viewer, image, bounds, { padding: [10, 20, 30, 40], immediately: true });
    expect(image.imageToViewportRectangle).toHaveBeenLastCalledWith(-10, 15, 130, 70);
    expect(viewport.fitBounds).toHaveBeenCalledWith(rect, true);

    fitAnnotationBounds(viewer, image, bounds, { padding: 10 }, true);
    expect(image.imageToViewportRectangle).toHaveBeenLastCalledWith(5, 15, expect.closeTo(110), 60);
    expect(viewport.fitBoundsWithConstraints).toHaveBeenCalledWith(rect, undefined);
  });

  it('centers point annotations at maximum zoom and applies constraints when requested', () => {
    const center = point(2, 3);
    const image = {
      imageToViewportRectangle: vi.fn(() => ({ getCenter: () => center }))
    } as unknown as OpenSeadragon.TiledImage;
    const viewport = {
      getMaxZoom: () => 8,
      panTo: vi.fn(),
      zoomTo: vi.fn(),
      applyConstraints: vi.fn()
    };
    const viewer = {
      container: { getBoundingClientRect: () => ({ width: 200, height: 100 }) },
      viewport
    } as unknown as OpenSeadragon.Viewer;

    fitAnnotationBounds(viewer, image, { minX: 10, minY: 20, maxX: 10, maxY: 20 },
      { immediately: true }, true);
    expect(viewport.panTo).toHaveBeenCalledWith(center, true);
    expect(viewport.zoomTo).toHaveBeenCalledWith(8, undefined, true);
    expect(viewport.applyConstraints).toHaveBeenCalledWith(true);
  });
});

describe('convertShapeToImage', () => {
  it('converts source pixels to destination pixels while preserving the visible shape', () => {
    const from = {
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point, current: boolean) => {
        expect(current).toBe(true);
        return { x: 2 + x / 100, y: 3 + y / 100 };
      }
    } as OpenSeadragon.TiledImage;
    const to = {
      viewportToImageCoordinates: ({ x, y }: OpenSeadragon.Point, current: boolean) => {
        expect(current).toBe(true);
        return { x: (x - 1) * 200, y: (y - 2) * 200 };
      }
    } as OpenSeadragon.TiledImage;
    const shape: Shape = {
      type: 'RECTANGLE',
      geometry: {
        x: 10, y: 20, w: 30, h: 40, rot: 0.5,
        bounds: { minX: 5, minY: 15, maxX: 45, maxY: 65 }
      }
    };
    const result = convertShapeToImage(shape, from, to);
    expect(result.type).toBe('RECTANGLE');
    if (result.type !== 'RECTANGLE') throw new Error('Expected rectangle');
    expect(result.geometry.x).toBeCloseTo(220);
    expect(result.geometry.y).toBeCloseTo(240);
    expect(result.geometry.w).toBeCloseTo(60);
    expect(result.geometry.h).toBeCloseTo(80);
    expect(result.geometry.rot).toBe(0.5);
    expect(result.geometry.bounds.maxX).toBeCloseTo(290);
  });
});
