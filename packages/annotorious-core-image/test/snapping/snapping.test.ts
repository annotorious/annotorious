import { describe, expect, it, vi } from 'vitest';
import type { Bounds, RuntimeImageAnnotationTarget, Shape } from '../../src/model';
import { snapDelta } from '../../src/components/editors/editor';
import {
  composeSnappers,
  createGridSnapper,
  createPointSnapper,
  createSnapHelper,
  createVertexSnapper,
  NoSnap,
  type SnapContext,
  type Snapper
} from '../../src/snapping';

const polygon = (id: string, points: [number, number][]): RuntimeImageAnnotationTarget => {
  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);
  return {
    annotationId: id,
    selector: {
      type: 'POLYGON',
      geometry: {
        points,
        bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
      }
    }
  };
}

const intersects = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

const context = (targets: RuntimeImageAnnotationTarget[] = [], viewportScale = 1): SnapContext => ({
  viewportScale,
  getIntersecting: bounds => targets.filter(t => intersects(t.selector.geometry.bounds, bounds))
});

describe('grid snapper', () => {
  it('snaps a point to the nearest grid intersection', () => {
    const grid = createGridSnapper({ size: 10 });
    expect(grid.snap([[12, 17]], context())).toEqual([-2, 3]);
  });

  it('supports non-square cells and a grid origin', () => {
    const grid = createGridSnapper({ size: [10, 20], origin: [5, 5] });
    expect(grid.snap([[12, 31]], context())).toEqual([3, -6]);
  });

  it('snaps the point of a set that is closest to the grid', () => {
    const grid = createGridSnapper({ size: 10 });
    expect(grid.snap([[14, 14], [21, 39]], context())).toEqual([-1, 1]);
  });

  it('rejects invalid cell sizes', () => {
    expect(() => createGridSnapper({ size: 0 })).toThrow();
    expect(() => createGridSnapper({ size: [10, -1] })).toThrow();
  });
});

describe('vertex snapper', () => {
  const targets = [polygon('a', [[100, 100], [200, 100], [200, 200]])];

  it('snaps to the nearest vertex within the threshold', () => {
    const vertices = createVertexSnapper({ threshold: 10 });
    expect(vertices.snap([[195, 104]], context(targets))).toEqual([5, -4]);
  });

  it('does not snap beyond the threshold', () => {
    const vertices = createVertexSnapper({ threshold: 10 });
    expect(vertices.snap([[150, 150]], context(targets))).toBeUndefined();
  });

  it('measures the threshold in screen pixels', () => {
    const vertices = createVertexSnapper({ threshold: 10 });

    // 8 image px = 32 screen px at scale 4
    expect(vertices.snap([[108, 100]], context(targets, 4))).toBeUndefined();

    // 8 image px = 4 screen px at scale 0.5
    expect(vertices.snap([[108, 100]], context(targets, 0.5))).toEqual([-8, 0]);
  });

  it('snaps to the corners of rotated rectangles', () => {
    const rect: Shape = {
      type: 'RECTANGLE',
      geometry: { x: 0, y: 0, w: 100, h: 100, rot: Math.PI / 4, bounds: { minX: -21, minY: -21, maxX: 121, maxY: 121 } }
    };

    const vertices = createVertexSnapper();
    const [dx, dy] = vertices.snap([[52, -19]], context([{ annotationId: 'r', selector: rect }]))!;

    // Top corner of the 45° rotated square
    expect(52 + dx).toBeCloseTo(50);
    expect(-19 + dy).toBeCloseTo(50 - 50 * Math.SQRT2);
  });
});

describe('createPointSnapper', () => {
  it('picks the point closest to its snap target', () => {
    const snapper = createPointSnapper(([x, y]) => x > 0 ? [x + x, y] : undefined);
    expect(snapper.snap([[-1, 0], [5, 0], [2, 0]], context())).toEqual([2, 0]);
    expect(snapper.snap([[-1, 0]], context())).toBeUndefined();
  });
});

describe('composeSnappers', () => {
  it('uses the first snapper that snaps', () => {
    const targets = [polygon('a', [[100, 100], [200, 100], [200, 200]])];
    const snapper = composeSnappers(createVertexSnapper(), createGridSnapper({ size: 10 }));

    // Grid would only move by 1, but the vertex wins
    expect(snapper.snap([[104, 101]], context(targets))).toEqual([-4, -1]);

    // No vertex nearby: falls back to grid
    expect(snapper.snap([[151, 149]], context(targets))).toEqual([-1, 1]);
  });
});

describe('snap helper', () => {
  const grid = createGridSnapper({ size: 10 });

  it('returns points unchanged without a snapper', () => {
    const snap = createSnapHelper({ snapper: () => undefined, viewportScale: () => 1 });
    expect(snap.point([12, 17])).toEqual([12, 17]);
    expect(snap.offset([[12, 17]])).toEqual([0, 0]);
  });

  it('snaps points', () => {
    const snap = createSnapHelper({ snapper: () => grid, viewportScale: () => 1 });
    expect(snap.point([12, 17])).toEqual([10, 20]);
  });

  it('is suspended while disabled', () => {
    let enabled = false;

    const snap = createSnapHelper({ snapper: () => grid, viewportScale: () => 1, enabled: () => enabled });
    expect(snap.point([12, 17])).toEqual([12, 17]);

    enabled = true;
    expect(snap.point([12, 17])).toEqual([10, 20]);
  });

  it('excludes the given annotation from snap targets', () => {
    const targets = [polygon('a', [[100, 100], [200, 100], [200, 200]]), polygon('b', [[105, 105], [150, 105], [150, 150]])];

    const snap = createSnapHelper({
      snapper: () => createVertexSnapper(),
      viewportScale: () => 1,
      getIntersecting: bounds => context(targets).getIntersecting(bounds),
      exclude: () => 'b'
    });

    expect(snap.point([104, 104])).toEqual([100, 100]);
  });

  it('passes the current viewport scale to the snapper', () => {
    const snapFn = vi.fn<Snapper['snap']>(() => undefined);
    const snapper: Snapper = { snap: snapFn };

    let scale = 2;
    const snap = createSnapHelper({ snapper: () => snapper, viewportScale: () => scale });

    snap.point([0, 0]);
    scale = 3;
    snap.point([0, 0]);

    expect(snapFn.mock.calls.map(([, ctx]) => ctx.viewportScale)).toEqual([2, 3]);
  });
});

describe('snapDelta', () => {
  const snap = createSnapHelper({ snapper: () => createGridSnapper({ size: 10 }), viewportScale: () => 1 });

  it('snaps the handle position, not the pointer', () => {
    // Handle at 20,20, grabbed off-center: the pointer moved by 13,8 - the
    // handle lands on 33,28, which snaps to 30,30
    expect(snapDelta(snap, [[20, 20]], [13, 8])).toEqual([10, 10]);
  });

  it('snaps the best of multiple handle points', () => {
    expect(snapDelta(snap, [[0, 0], [24, 24]], [5, 5])).toEqual([6, 6]);
  });

  it('leaves the delta unchanged without handle points', () => {
    expect(snapDelta(snap, [], [13, 8])).toEqual([13, 8]);
    expect(snapDelta(NoSnap, [[20, 20]], [13, 8])).toEqual([13, 8]);
  });
});
