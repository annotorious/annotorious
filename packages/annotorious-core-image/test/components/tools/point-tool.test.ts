import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { NoSnap } from '../../../src/snapping';
import type { DrawingMode } from '../../../src/components';
import { PointTool } from '../../../src/components/tools/point';

const setup = (drawingMode: DrawingMode) => {
  const listeners = new Map<string, EventListener>();

  const onStart = vi.fn();
  const onUpdate = vi.fn();
  const onCancel = vi.fn();
  const onComplete = vi.fn();

  const dispose = createRoot(dispose => {
    PointTool({
      drawingMode,
      viewportScale: 1,
      snap: NoSnap,
      transform: { toImageCoordinates: evt => [evt.offsetX * 2, evt.offsetY * 3] },
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onStart,
      onUpdate,
      onCancel,
      onComplete
    });
    return dispose;
  });

  const send = (type: string, options: {
    x?: number, y?: number, pointerId?: number, button?: number, isPrimary?: boolean, time?: number
  } = {}) => {
    const event = Object.assign(new Event(type), {
      offsetX: options.x ?? 10,
      offsetY: options.y ?? 20,
      clientX: options.x ?? 10,
      clientY: options.y ?? 20,
      pointerId: options.pointerId ?? 1,
      button: options.button ?? 0,
      isPrimary: options.isPrimary ?? true
    });

    Object.defineProperty(event, 'timeStamp', { value: options.time ?? 0 });

    const stop = vi.spyOn(event, 'stopImmediatePropagation');
    listeners.get(type)!(event);

    return stop;
  };

  return { send, onStart, onUpdate, onCancel, onComplete, dispose };
}

describe('point drawing', () => {
  it('starts and completes a transformed point on click in click mode', () => {
    const { send, onStart, onComplete, onUpdate, onCancel, dispose } = setup('click');

    send('pointerdown');
    const stop = send('pointerup', { x: 12, y: 21, time: 100 });

    const point = {
      type: 'POINT',
      geometry: { x: 24, y: 63, bounds: { minX: 24, minY: 63, maxX: 24, maxY: 63 } }
    };

    expect(onStart).toHaveBeenCalledOnce();
    expect(onStart).toHaveBeenCalledWith(point);
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith(point);
    expect(onStart.mock.invocationCallOrder[0]).toBeLessThan(onComplete.mock.invocationCallOrder[0]!);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledOnce();
    dispose();
  });

  it('creates a point on click, not drag, in drag mode', () => {
    const { send, onStart, onComplete, dispose } = setup('drag');

    send('pointerdown');
    send('pointerup', { x: 12, time: 100 });

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith({
      type: 'POINT',
      geometry: { x: 24, y: 60, bounds: { minX: 24, minY: 60, maxX: 24, maxY: 60 } }
    });

    send('pointerdown');
    send('pointerup', { x: 26, time: 100 });

    expect(onStart).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('ignores drags, long presses and non-primary buttons in click mode', () => {
    const { send, onStart, onComplete, dispose } = setup('click');
    send('pointerdown');

    const stop = send('pointerup', { x: 26, time: 100 });
    send('pointerdown');
    send('pointerup', { time: 301 });
    send('pointerdown', { button: 2 });
    send('pointerup', { button: 2, time: 100 });

    expect(onStart).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
    dispose();
  });

  it('ignores unrelated pointers and cancels an interrupted click', () => {
    const { send, onStart, onComplete, dispose } = setup('click');

    send('pointerdown');
    send('pointerup', { pointerId: 2 });
    send('pointercancel');
    send('pointerup');

    expect(onStart).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    dispose();
  });

  it('starts a new click after an earlier pointer was released outside the tool', () => {
    const { send, onComplete, dispose } = setup('click');

    send('pointerdown');
    send('pointerdown', { pointerId: 2 });
    send('pointerup', { pointerId: 2, button: 2 });
    send('pointerup', { pointerId: 2, time: 100 });

    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('leaves the event unconsumed and does not complete if onStart throws', () => {
    const { send, onStart, onComplete, dispose } = setup('click');
    onStart.mockImplementation(() => { throw new Error('draft active'); });

    send('pointerdown');
    const event = new Event('pointerup');
    expect(() => send('pointerup', { time: 100 })).toThrow('draft active');

    expect(onComplete).not.toHaveBeenCalled();
    dispose();
  });
});