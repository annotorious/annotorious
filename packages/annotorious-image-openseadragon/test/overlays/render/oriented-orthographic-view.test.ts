import { describe, expect, it, vi } from 'vitest';
import { OrientedOrthographicView } from '../../../src/overlays/render/oriented-orthographic-view';
import { getViewportOrientationMatrix } from '../../../src/utils/viewer-utils';

vi.mock('openseadragon', () => ({ default: {} }));

const WIDTH = 800;
const HEIGHT = 600;

/** Reference: OSD rotates around the viewport center, then mirrors around the container center */
const osdPixelFromPoint = (
  [x, y]: [number, number],
  center: [number, number],
  scale: number,
  rotation: number,
  flipped: boolean
) => {
  const rad = rotation * Math.PI / 180;
  const dx = x - center[0];
  const dy = y - center[1];
  const px = WIDTH / 2 + (Math.cos(rad) * dx - Math.sin(rad) * dy) * scale;
  const py = HEIGHT / 2 + (Math.sin(rad) * dx + Math.cos(rad) * dy) * scale;
  return [flipped ? WIDTH - px : px, py];
}

describe('OrientedOrthographicView', () => {
  it.each([
    [0, false],
    [0, true],
    [90, false],
    [33, true],
    [-145, false],
    [212, true]
  ])('projects like OSD with rotation %s° and flip %s', (rotation, flipped) => {
    const center: [number, number] = [0.4, 0.7];
    const scale = 1234;

    const orientation = getViewportOrientationMatrix({
      getRotation: () => rotation,
      getFlip: () => flipped
    } as any);

    const viewport = new OrientedOrthographicView().makeViewport({
      width: WIDTH,
      height: HEIGHT,
      viewState: { target: [...center, 0], zoom: Math.log2(scale), orientation } as any
    })!;

    ([[0, 0], [0.4, 0.7], [1, 0.25], [-0.3, 1.2]] as [number, number][]).forEach(point => {
      const [x, y] = viewport.project([...point, 0]);
      const [ex, ey] = osdPixelFromPoint(point, center, scale, rotation, flipped);
      expect(x).toBeCloseTo(ex!, 6);
      expect(y).toBeCloseTo(ey!, 6);
    });
  });

  it('behaves like a plain OrthographicView without orientation', () => {
    const viewport = new OrientedOrthographicView().makeViewport({
      width: WIDTH,
      height: HEIGHT,
      viewState: { target: [10, 20, 0], zoom: 1 }
    })!;

    expect(viewport.project([10, 20, 0])).toEqual([400, 300, expect.any(Number)]);
    const [x, y] = viewport.project([11, 21, 0]);
    expect(x).toBeCloseTo(402);
    expect(y).toBeCloseTo(302);
  });
});
