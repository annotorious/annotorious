import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { RectangleTool } from '../../../src/components/tools/rectangle';
import type { DrawingMode } from '../../../src/components';

const setup = (drawingMode: DrawingMode, imageScale = 1) => {
  const listeners = new Map<string, EventListener>();

  const onCreate = vi.fn();

  const dispose = createRoot(dispose => {
    RectangleTool({
      drawingMode,
      viewportScale: 1,
      transform: {
        toImageCoordinates: evt => [evt.offsetX * imageScale, evt.offsetY * imageScale]
      },
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onCreate
    });
    return dispose;
  });

  const send = (type: string, x: number, y: number) => {
    const event = Object.assign(new Event(type), {
      clientX: x, clientY: y, offsetX: x, offsetY: y
    });
    listeners.get(type)!(event);
    flush();
  }

  return { send, onCreate, dispose };
}

describe('rectangle drawing', () => {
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
