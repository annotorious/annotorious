import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { Point, Rectangle, Shape } from '../../../src/model';
import { IdentityTransform } from '../../../src/components';
import type { EditorImplementationProps } from '../../../src/components/editors/editor-mount';
import { PointEditor } from '../../../src/components/editors/point';
import { RectangleEditor } from '../../../src/components/editors/rectangle';
import { NoSnap } from '../../../src/snapping';

type GetHandlePoints = (shape: Shape, handle: string) => [number, number][];

const editor = vi.hoisted(() => ({
  getHandlePoints: undefined as GetHandlePoints | undefined
}));

vi.mock('../../../src/components/editors/editor', () => ({
  Editor: (props: { getHandlePoints: GetHandlePoints }) => {
    editor.getHandlePoints = props.getHandlePoints;
    return null;
  }
}));

const mount = (component: (props: EditorImplementationProps) => unknown, selector: Shape) =>
  createRoot(dispose => {
    component({
      annotation: { id: 'a', bodies: [], target: { annotationId: 'a', selector } },
      transform: IdentityTransform,
      viewportScale: 1,
      snap: NoSnap,
      onChange: () => {}
    });
    return dispose;
  });

const rectangle = (rot = 0): Rectangle => ({
  type: 'RECTANGLE',
  geometry: { x: 10, y: 20, w: 100, h: 50, rot, bounds: { minX: 10, minY: 20, maxX: 110, maxY: 70 } }
});

describe('point editor handle points', () => {
  it('reports the point', () => {
    const point: Point = {
      type: 'POINT',
      geometry: { x: 10, y: 20, bounds: { minX: 10, minY: 20, maxX: 10, maxY: 20 } }
    };

    const dispose = mount(PointEditor, point);
    expect(editor.getHandlePoints!(point, 'SHAPE')).toEqual([[10, 20]]);
    dispose();
  });
});

describe('rectangle editor handle points', () => {
  it('reports corners and edges of axis-aligned rectangles', () => {
    const rect = rectangle();
    const dispose = mount(RectangleEditor, rect);
    const points = editor.getHandlePoints!;

    expect(points(rect, 'SHAPE')).toEqual([[10, 20], [110, 20], [110, 70], [10, 70]]);
    expect(points(rect, 'TOP_LEFT')).toEqual([[10, 20]]);
    expect(points(rect, 'BOTTOM_RIGHT')).toEqual([[110, 70]]);
    expect(points(rect, 'TOP')).toEqual([[10, 20], [110, 20]]);
    expect(points(rect, 'LEFT')).toEqual([[10, 70], [10, 20]]);
    expect(points(rect, 'ROTATION')).toEqual([]);
    dispose();
  });

  it('only snaps whole-shape moves of rotated rectangles', () => {
    const rect = rectangle(0.3);
    const dispose = mount(RectangleEditor, rect);
    const points = editor.getHandlePoints!;

    expect(points(rect, 'SHAPE')).toHaveLength(4);
    expect(points(rect, 'TOP_LEFT')).toEqual([]);
    expect(points(rect, 'TOP')).toEqual([]);
    dispose();
  });
});
