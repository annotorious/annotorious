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

  const send = (type: string, x: number, y: number, detail = 1, pointerType = 'mouse') => {
    const event = Object.assign(new Event(type), {
      offsetX: x, offsetY: y, clientX: x, clientY: y, pointerType, pointerId: 1, detail
    });
    listeners.get(type)!(event);
    flush();
  }

  const click = (x: number, y: number, detail = 1, pointerType = 'mouse') => {
    send('pointermove', x, y, detail, pointerType);
    send('pointerdown', x, y, detail, pointerType);
    send('mousedown', x, y, detail);
    send('pointerup', x, y, detail, pointerType);
  }

  return { send, click, onStart, onUpdate, onCancel, onCreate, dispose };
}

describe('polygon drawing', () => {
  it('reports provisional vertices and retains the drawing when a vertex gesture is interrupted', () => {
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
    send('pointerdown', 90, 90);
    send('mousedown', 90, 90);
    send('pointercancel', 90, 90);
    expect(onCancel).not.toHaveBeenCalled();
    expect(onCreate).not.toHaveBeenCalled();
    click(90, 90);
    click(10, 10);
    expect(onCreate).toHaveBeenCalledOnce();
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

  it.each([
    ['click', 'mouse'], ['drag', 'mouse'], ['click', 'pen'], ['drag', 'pen']
  ] as const)('does not start another %s polygon after a %s double click closes at the first vertex', (mode, pointerType) => {
    const { click, send, onStart, onCreate, dispose } = setup(mode);
    if (mode === 'drag') {
      send('pointerdown', 10, 10, 1, pointerType);
      send('mousedown', 10, 10);
      send('pointermove', 90, 10, 1, pointerType);
      send('pointerup', 90, 10, 1, pointerType);
    } else {
      click(10, 10, 1, pointerType);
      click(90, 10, 1, pointerType);
    }
    click(90, 90, 1, pointerType);
    click(10, 10, 1, pointerType);
    click(10, 10, 2, pointerType);
    send('dblclick', 10, 10, 2);
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onStart).toHaveBeenCalledOnce();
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
