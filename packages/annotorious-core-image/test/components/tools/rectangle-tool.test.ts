import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { RectangleTool } from '../../../src/components/tools/rectangle';
import type { DrawingMode } from '../../../src/components';

const setup = (drawingMode: DrawingMode, imageScale = 1) => {
  const listeners = new Map<string, EventListener>();

  const onCreate = vi.fn();
  const onStart = vi.fn();
  const onUpdate = vi.fn();
  const onCancel = vi.fn();

  const dispose = createRoot(dispose => {
    RectangleTool({
      drawingMode,
      viewportScale: 1,
      transform: {
        toImageCoordinates: evt => [evt.offsetX * imageScale, evt.offsetY * imageScale]
      },
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onStart, onUpdate, onCancel,
      onCreate
    });
    return dispose;
  });

  const send = (type: string, x: number, y: number, pointerId = 1) => {
    const event = Object.assign(new Event(type), {
      clientX: x, clientY: y, offsetX: x, offsetY: y, pointerId
    });
    listeners.get(type)!(event);
    flush();
  }

  return { send, onStart, onUpdate, onCancel, onCreate, dispose };
}

describe('rectangle drawing', () => {
  it('reports the live geometry and cancels rejected or interrupted draws', () => {
    const { send, onStart, onUpdate, onCancel, onCreate, dispose } = setup('drag');
    send('pointerdown', 30, 30);
    expect(onStart.mock.calls[0]![0].geometry).toMatchObject({ x: 30, y: 30, w: 1, h: 1 });
    send('pointermove', 10, 20);
    expect(onUpdate.mock.calls.at(-1)![0].geometry).toMatchObject({
      x: 10, y: 20, w: 20, h: 10,
      bounds: { minX: 10, minY: 20, maxX: 30, maxY: 30 }
    });
    send('pointercancel', 10, 20);
    expect(onCancel).toHaveBeenCalledOnce();
    send('pointerup', 10, 20);
    expect(onCreate).not.toHaveBeenCalled();

    send('pointerdown', 10, 10);
    send('pointerup', 12, 12);
    expect(onCancel).toHaveBeenCalledTimes(2);
    dispose();
  });

  it('does not start a click-drawn rectangle when the pointer is dragged', () => {
    const { send, onCreate, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);
    send('pointerdown', 40, 40);
    send('pointerup', 40, 40);
    send('pointermove', 60, 60);

    expect(onCreate).not.toHaveBeenCalled();

    send('pointerdown', 60, 60);
    send('pointerup', 60, 60);

    expect(onCreate).toHaveBeenCalledOnce();
    dispose();
  });

  it('does not start a click-drawn rectangle after pointer cancellation', () => {
    const { send, onStart, dispose } = setup('click');
    send('pointerdown', 10, 10);
    send('pointercancel', 10, 10);
    send('pointerup', 10, 10);
    expect(onStart).not.toHaveBeenCalled();
    dispose();
  });

  it('keeps a click-drawn rectangle when a later click is interrupted', () => {
    const { send, onStart, onCancel, onCreate, dispose } = setup('click');
    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    send('pointermove', 60, 60);
    send('pointerdown', 60, 60);
    send('pointercancel', 60, 60, 2);
    expect(onCancel).not.toHaveBeenCalled();
    send('pointercancel', 60, 60);
    expect(onCancel).not.toHaveBeenCalled();
    send('pointerdown', 60, 60);
    send('pointerup', 60, 60);
    expect(onStart).toHaveBeenCalledOnce();
    expect(onCreate).toHaveBeenCalledOnce();
    dispose();
  });

  it('requires a drag in screen pixels even when image coordinates are large', () => {
    const { send, onCreate, dispose } = setup('drag', 100);

    send('pointerdown', 10, 10);
    send('pointermove', 12, 12);
    send('pointerup', 12, 12);

    expect(onCreate).not.toHaveBeenCalled();

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);
    
    expect(onCreate).toHaveBeenCalledOnce();
    dispose();
  });
});
