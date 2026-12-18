import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { PolygonTool } from '../../../src/components/tools/polygon';
import { type DrawingMode, IdentityTransform } from '../../../src/components';

const setup = (mode: DrawingMode, scale = 1) => {
  const listeners = new Map<string, EventListener>();
  const onCreate = vi.fn();
  const onStart = vi.fn();
  const onUpdate = vi.fn();
  const onCancel = vi.fn();

  const dispose = createRoot(dispose => {
    PolygonTool({
      drawingMode: mode,
      viewportScale: scale,
      transform: IdentityTransform,
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onStart, onUpdate, onCancel,
      onCreate
    });
    return dispose;
  });

  const send = (type: string, x: number, y: number) => {
    const event = Object.assign(new Event(type), {
      offsetX: x, offsetY: y, clientX: x, clientY: y, pointerType: 'mouse'
    });
    listeners.get(type)!(event);
    flush();
  }

  const click = (x: number, y: number) => {
    send('pointermove', x, y);
    send('pointerdown', x, y);
    send('pointerup', x, y);
  }

  return { send, click, onStart, onUpdate, onCancel, onCreate, dispose };
}

describe('polygon drawing', () => {
  it('reports provisional vertices and cancels interrupted drawings', () => {
    const { send, click, onStart, onUpdate, onCancel, onCreate, dispose } = setup('click');
    click(10, 10);
    expect(onStart.mock.calls[0]![0].geometry.points).toEqual([[10, 10]]);
    send('pointermove', 90, 10);
    expect(onUpdate.mock.calls.at(-1)![0].geometry).toEqual({
      points: [[10, 10], [90, 10]],
      bounds: { minX: 10, minY: 10, maxX: 90, maxY: 10 }
    });
    click(90, 10);
    send('pointermove', 90, 90);
    expect(onUpdate.mock.calls.at(-1)![0].geometry.points).toEqual([[10, 10], [90, 10], [90, 90]]);
    send('pointercancel', 90, 90);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onCreate).not.toHaveBeenCalled();
    dispose();
  });

  it('closes a click-drawn polygon at its first point', () => {
    const { click, onCreate, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 10);

    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate).toHaveBeenCalledWith({
      type: 'POLYGON',
      geometry: {
        points: [[10, 10], [90, 10], [90, 90]],
        bounds: { minX: 10, minY: 10, maxX: 90, maxY: 90 }
      }
    });
    dispose();
  });

  it('cancels a short initial drag', () => {
    const { send, click, onStart, onCancel, onCreate, dispose } = setup('drag');

    send('pointerdown', 10, 10);
    send('pointermove', 12, 12);
    send('pointerup', 12, 12);
    expect(onStart).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();

    click(90, 10);

    expect(onCreate).not.toHaveBeenCalled();
    dispose();
  });

  it('does not start a click-drawn polygon after pointer cancellation', () => {
    const { send, onStart, dispose } = setup('click');
    send('pointerdown', 10, 10);
    send('pointercancel', 10, 10);
    send('pointerup', 10, 10);
    expect(onStart).not.toHaveBeenCalled();
    dispose();
  });

  it('does not start a click-drawn polygon while dragging', () => {
    const { send, click, onCreate, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);

    click(40, 40);
    click(90, 40);
    click(90, 90);
    click(40, 40);

    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.calls[0]![0].geometry.points).toEqual([
      [40, 40], [90, 40], [90, 90]
    ]);
    dispose();
  });

  it('closes on double click without retaining the duplicate vertex', () => {
    const { click, send, onCreate, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 90);
    click(10, 90);

    send('dblclick', 10, 90);

    expect(onCreate).toHaveBeenCalledOnce();
    expect(onCreate.mock.calls[0]![0].geometry.points).toEqual([
      [10, 10], [90, 10], [90, 90], [10, 90]
    ]);
    dispose();
  });

  it('uses screen distance when closing a polygon at a zoomed scale', () => {
    const { click, onCreate, dispose } = setup('click', 2);

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(21, 10);

    expect(onCreate).not.toHaveBeenCalled();

    click(15, 10);

    expect(onCreate).toHaveBeenCalledOnce();
    dispose();
  });
});
