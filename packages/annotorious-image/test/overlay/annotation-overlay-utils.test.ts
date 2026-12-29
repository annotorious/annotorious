import { describe, expect, it } from 'vitest';
import { clientToImagePoint, buildPointerTransform } from '../../src/overlay/annotation-overlay-utils';

// A layer rendered at 50% scale, at (100, 20) on screen
const layer = {
  getBoundingClientRect: () => ({ left: 100, top: 20, width: 320, height: 200 })
} as Element;

const size = { width: 640, height: 400 };

describe('clientToImagePoint', () => {
  it('maps client coordinates proportionally through the layer bounds', () => {
    expect(clientToImagePoint(layer, size, { clientX: 100, clientY: 20 })).toEqual([0, 0]);
    expect(clientToImagePoint(layer, size, { clientX: 260, clientY: 120 })).toEqual([320, 200]);
  });

  it('optionally clamps to the image', () => {
    expect(clientToImagePoint(layer, size, { clientX: 0, clientY: 500 })).toEqual([-200, 960]);
    expect(clientToImagePoint(layer, size, { clientX: 0, clientY: 500 }, true)).toEqual([0, 400]);
  });

  it('handles layers without size', () => {
    const hidden = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) } as Element;
    expect(clientToImagePoint(hidden, size, { clientX: 10, clientY: 10 })).toEqual([0, 0]);
  });
});

describe('buildPointerTransform', () => {
  it('converts pointer events, clamped or unclamped', () => {
    const event = new PointerEvent('pointermove', { clientX: 900, clientY: 120 });
    expect(buildPointerTransform(() => layer, () => size, true).toImageCoordinates(event)).toEqual([640, 200]);
    expect(buildPointerTransform(() => layer, () => size, false).toImageCoordinates(event)).toEqual([1600, 200]);
  });
});
