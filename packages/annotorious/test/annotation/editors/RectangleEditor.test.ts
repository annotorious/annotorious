import { tick } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { IdentityTransform } from '../../../src/annotation/Transform';
import { RectangleEditor } from '../../../src/annotation/editors/rectangle';
import { DISABLE_RECTANGLE_ROTATION } from '../../../src/annotation/editors/rectangle/context';
import { getRotatedCorners } from '../../../src/annotation/editors/rectangle/rotationUtils';
import { boundsFromPoints, ShapeType, type Rectangle } from '../../../src/model';

vi.mock('../../../src/annotation/utils/touch', () => ({ isTouch: false }));

describe.each([undefined, 0, Math.PI / 4])('RectangleEditor with rotation %s', rot => {
  it.each([
    'corner-handle-topleft', 'corner-handle-topright',
    'corner-handle-bottomleft', 'corner-handle-bottomright',
    'edge-handle-top', 'edge-handle-bottom', 'edge-handle-left', 'edge-handle-right',
    'shape-handle', 'rotation-handle'
  ])('updates bounds on every move of the %s', async handle => {
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.defineProperties(svgEl, { clientWidth: { value: 200 }, clientHeight: { value: 200 } });
    svgEl.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200);

    const bounds = boundsFromPoints(getRotatedCorners(10, 20, 80, 40, rot));
    let shape: Rectangle = {
      type: ShapeType.RECTANGLE,
      geometry: { x: 10, y: 20, w: 80, h: 40, rot, bounds }
    };

    const editor = new RectangleEditor({
      target: svgEl,
      props: { svgEl, shape, transform: IdentityTransform, computedStyle: undefined }
    });

    editor.$on('change', evt => {
      shape = evt.detail as Rectangle;
      editor.$set({ shape });
    });

    const target = svgEl.querySelector(`.a9s-${handle}`)!;
    const grip = target.querySelector('.a9s-handle-buffer') || target;
    grip.setPointerCapture = vi.fn();
    grip.dispatchEvent(new PointerEvent('pointerdown'));

    for (const [clientX, clientY] of [[30, 20], [60, 40]]) {
      if (handle === 'rotation-handle' && clientX === 60)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));

      const previous = shape.geometry.bounds;
      grip.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX, clientY }));
      await tick();

      const { x, y, w, h, rot, bounds } = shape.geometry;
      expect(bounds).toEqual(boundsFromPoints(getRotatedCorners(x, y, w, h, rot)));
      expect(bounds).not.toEqual(previous);
    }

    editor.$destroy();
  });
});

it('omits the rotation handle without changing the existing angle', () => {
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const rot = Math.PI / 4;
  const bounds = boundsFromPoints(getRotatedCorners(10, 20, 80, 40, rot));
  const shape: Rectangle = {
    type: ShapeType.RECTANGLE,
    geometry: { x: 10, y: 20, w: 80, h: 40, rot, bounds }
  };

  const editor = new RectangleEditor({
    target: svgEl,
    props: { svgEl, shape, transform: IdentityTransform, computedStyle: undefined },
    context: new Map([[DISABLE_RECTANGLE_ROTATION, true]])
  });

  try {
    expect(svgEl.querySelector('.a9s-rotation-handle-group')).toBeNull();
    expect(svgEl.querySelector('.a9s-shape-handle')?.getAttribute('points'))
      .toBe(getRotatedCorners(10, 20, 80, 40, rot).map(p => p.join(',')).join(' '));
    expect(svgEl.querySelector('.a9s-edge-handle-right')).not.toBeNull();
  } finally {
    editor.$destroy();
  }
});
