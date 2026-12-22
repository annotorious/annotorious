import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { NoSnap } from '../../../src/snapping';
import type { Point, Shape } from '../../../src/model';
import { IdentityTransform } from '../../../src/components';
import { PointEditor } from '../../../src/components/editors/point';

const editor = vi.hoisted(() => ({
  editShape: undefined as ((shape: Shape, handle: string, delta: [number, number]) => Shape) | undefined
}));

vi.mock('../../../src/components/editors/editor', () => ({
  Editor: (props: { editShape: typeof editor.editShape }) => {
    editor.editShape = props.editShape;
    return null;
  }
}));

describe('point editor', () => {
  it('moves a point and updates its bounds', () => {
    const point: Point = {
      type: 'POINT',
      geometry: { x: 10, y: 20, bounds: { minX: 10, minY: 20, maxX: 10, maxY: 20 } }
    };
    
    const dispose = createRoot(dispose => {
      PointEditor({
        annotation: { id: 'a', bodies: [], target: { annotationId: 'a', selector: point } },
        transform: IdentityTransform,
        viewportScale: 1,
        snap: NoSnap,
        onChange: () => {}
      });
      return dispose;
    });

    expect(editor.editShape!(point, 'SHAPE', [5, -8])).toEqual({
      type: 'POINT',
      geometry: { x: 15, y: 12, bounds: { minX: 15, minY: 12, maxX: 15, maxY: 12 } }
    });
    expect(point.geometry.x).toBe(10);
    dispose();
  });
});
