import type OpenSeadragon from 'openseadragon';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Shape } from '@annotorious/core-image';
import {
  convertShapeToImage,
  fitAnnotationBounds,
  canvasEventToScreenPoint,
  getImageScreenLayout,
  getImageToViewportTransform,
  clientToScreenPoint,
  getViewportOrientationMatrix,
  imageToScreenPoint,
  layoutToCSSTransform,
  layoutToScreenBounds,
  layoutToScreenPoint,
  screenToClientRect,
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
  afterEach(() => { vi.unstubAllGlobals(); });

  it('converts pointer coordinates relative to the viewer container', () => {
    const viewer = {
      container: { getBoundingClientRect: () => ({ left: 30, top: 50 }) }
    } as OpenSeadragon.Viewer;
    const event = { clientX: 100, clientY: 120 } as PointerEvent;

    expect(clientToScreenPoint(viewer, event)).toEqual(point(70, 70));
  });

  it('converts visual pointer coordinates to layout pixels under ancestor CSS transforms', () => {
    // Layout size 400 x 300, rendered at scale(1.5, 0.5) by an ancestor transform
    const viewer = {
      container: {
        offsetWidth: 400,
        offsetHeight: 300,
        getBoundingClientRect: () => ({ left: 30, top: 50, width: 600, height: 150 })
      }
    } as unknown as OpenSeadragon.Viewer;

    expect(clientToScreenPoint(viewer, { clientX: 330, clientY: 125 })).toEqual(point(200, 150));
    expect(clientToScreenPoint(viewer, { clientX: 30, clientY: 50 })).toEqual(point(0, 0));
    expect(clientToScreenPoint(viewer, { clientX: 630, clientY: 200 })).toEqual(point(400, 300));
  });

  it('converts screen bounds to client rects under ancestor CSS transforms', () => {
    // Not available in Node
    vi.stubGlobal('DOMRect', class {
      constructor(public x: number, public y: number, public width: number, public height: number) {}
    });

    const viewer = {
      container: {
        offsetWidth: 400,
        offsetHeight: 300,
        getBoundingClientRect: () => ({ left: 30, top: 50, width: 600, height: 150 })
      }
    } as unknown as OpenSeadragon.Viewer;

    expect(screenToClientRect(viewer, { minX: 200, minY: 150, maxX: 400, maxY: 300 }))
      .toEqual({ x: 330, y: 125, width: 300, height: 75 });
  });

  it('derives canvas event points from client coordinates, not OSD positions', () => {
    const viewer = {
      container: {
        offsetWidth: 400,
        offsetHeight: 300,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 150 })
      }
    } as unknown as OpenSeadragon.Viewer;

    // OSD's position is in visual pixels (100, 75): layout pixels are (200, 150)
    const event = { originalEvent: { clientX: 100, clientY: 75 } as MouseEvent, position: point(100, 75) };
    expect(canvasEventToScreenPoint(viewer, event)).toEqual(point(200, 150));

    // Falls back to OSD's position for events without client coordinates
    const touch = { originalEvent: {} as Event, position: point(10, 20) };
    expect(canvasEventToScreenPoint(viewer, touch)).toEqual(point(10, 20));
  });

  it('maps base-image pixels to viewer-element pixels using current OSD transforms', () => {
    const tiledImage = {
      getContentSize: () => point(100, 50),
      getRotation: () => 0,
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
        expect(current).toBe(true);
        return point(0.2 + x * 0.02, 0.3 + y * 0.02);
      },
      viewportToImageCoordinates: ({ x, y }: OpenSeadragon.Point, current?: boolean) => {
        expect(current).toBe(true);
        return point((x - 0.2) / 0.02, (y - 0.3) / 0.02);
      },
      viewer: {
        viewport: {
          getContainerSize: () => point(400, 300),
          getFlip: () => false,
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

    expect(layout).toEqual({ left: 30, top: 50, width: 200, height: 100, scale: 2, orientation: [1, 0, 0, 1] });
    expect(imageToScreenPoint(tiledImage, 10, 5)).toEqual(point(50, 60));
    expect(screenToImagePoint(tiledImage, 50, 60).x).toBeCloseTo(10);
    expect(screenToImagePoint(tiledImage, 50, 60).y).toBeCloseTo(5);
    expect(layoutToCSSTransform(layout)).toBeUndefined();
  });

  /** 
   * Mimics OSD: rotation around the viewport center is part of pixelFromPoint 
   * and pointFromPixel, flip is not (OSD mirrors the rendered output instead).
   */
  const createOrientedImage = (rotation: number, flipped: boolean) => {
    const center = point(0.5, 0.5);
    const rotate = (p: OpenSeadragon.Point, degrees: number) => {
      const rad = degrees * Math.PI / 180;
      const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      return point(center.x + cos * dx - sin * dy, center.y + sin * dx + cos * dy);
    }

    return {
      getContentSize: () => point(100, 50),
      getRotation: () => 0,
      imageToViewportCoordinates: ({ x, y }: OpenSeadragon.Point) => point(x / 100, y / 100),
      viewportToImageCoordinates: ({ x, y }: OpenSeadragon.Point) => point(x * 100, y * 100),
      viewer: {
        viewport: {
          getContainerSize: () => point(400, 400),
          getFlip: () => flipped,
          getRotation: () => rotation,
          pixelFromPoint: (p: OpenSeadragon.Point) => {
            const r = rotate(p, rotation);
            return point(r.x * 400, r.y * 400);
          },
          pointFromPixel: ({ x, y }: OpenSeadragon.Point) => rotate(point(x / 400, y / 400), -rotation)
        }
      }
    };
  }

  it.each([
    [0, true],
    [90, false],
    [90, true],
    [33, false],
    [-145, true]
  ])('handles viewer rotation %s° and flip %s consistently', (rotation, flipped) => {
    const tiledImage = createOrientedImage(rotation, flipped);
    const layout = getImageScreenLayout(tiledImage);

    expect(layout.scale).toBeCloseTo(4);
    expect(layout.width).toBeCloseTo(400);
    expect(layout.height).toBeCloseTo(200);

    // Orientation matches the viewport orientation used for Deck rendering
    getViewportOrientationMatrix(tiledImage.viewer.viewport).forEach((value, i) =>
      expect(layout.orientation[i]).toBeCloseTo(value));

    // Determinant is -1 when flipped
    const [a, b, c, d] = layout.orientation;
    expect(a * d - b * c).toBeCloseTo(flipped ? -1 : 1);

    [[0, 0], [100, 50], [12.5, 37]].forEach(([x, y]) => {
      const screen = imageToScreenPoint(tiledImage, x!, y!);

      const [lx, ly] = layoutToScreenPoint(layout, x!, y!);
      expect(lx).toBeCloseTo(screen.x);
      expect(ly).toBeCloseTo(screen.y);

      const roundtrip = screenToImagePoint(tiledImage, screen.x, screen.y);
      expect(roundtrip.x).toBeCloseTo(x!);
      expect(roundtrip.y).toBeCloseTo(y!);
    });
  });

  it('mirrors screen x around the container center when flipped', () => {
    const tiledImage = createOrientedImage(0, true);
    // Image origin is at viewport (0, 0) -> screen (0, 0) unflipped -> (400, 0) flipped
    expect(imageToScreenPoint(tiledImage, 0, 0)).toEqual(point(400, 0));
    expect(getImageScreenLayout(tiledImage).orientation.map(v => Math.round(v))).toEqual([-1, 0, 0, 1]);
  });

  it.each([
    [0, false, { minX: 40, minY: 80, maxX: 120, maxY: 120 }],
    [0, true, { minX: 280, minY: 80, maxX: 360, maxY: 120 }],
    [90, false, { minX: 280, minY: 40, maxX: 320, maxY: 120 }]
  ])('computes screen-aligned bounds for rotation %s° and flip %s', (rotation, flipped, expected) => {
    const layout = getImageScreenLayout(createOrientedImage(rotation, flipped));
    const bounds = layoutToScreenBounds(layout, { minX: 10, minY: 20, maxX: 30, maxY: 30 });

    expect(bounds.minX).toBeCloseTo(expected.minX);
    expect(bounds.minY).toBeCloseTo(expected.minY);
    expect(bounds.maxX).toBeCloseTo(expected.maxX);
    expect(bounds.maxY).toBeCloseTo(expected.maxY);
  });

  it('uses exact viewport orientation values for multiples of 90°', () => {
    const viewport = (rotation: number, flipped = false) =>
      ({ getRotation: () => rotation, getFlip: () => flipped }) as unknown as OpenSeadragon.Viewport;

    expect(getViewportOrientationMatrix(viewport(0))).toEqual([1, 0, -0, 1]);
    expect(getViewportOrientationMatrix(viewport(90))).toEqual([0, 1, -1, 0]);
    expect(getViewportOrientationMatrix(viewport(-90))).toEqual([0, -1, 1, 0]);
    expect(getViewportOrientationMatrix(viewport(450, true))).toEqual([-0, 1, 1, 0]);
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
      container: { clientWidth: 200, clientHeight: 100 },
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
      container: { clientWidth: 200, clientHeight: 100 },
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
