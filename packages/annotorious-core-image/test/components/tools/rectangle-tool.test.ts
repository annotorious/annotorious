import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { createGridSnapper, createSnapHelper, NoSnap, type SnapHelper } from '../../../src/snapping';
import { RectangleTool } from '../../../src/components/tools/rectangle';
import type { DrawingMode } from '../../../src/components';

const setup = (drawingMode: DrawingMode, imageScale = 1, snap: SnapHelper = NoSnap) => {
  const listeners = new Map<string, EventListener>();

  const onStart = vi.fn();
  const onUpdate = vi.fn();
  const onCancel = vi.fn();
  const onComplete = vi.fn();

  const dispose = createRoot(dispose => {
    RectangleTool({
      drawingMode,
      viewportScale: 1,
      snap,
      transform: {
        toImageCoordinates: evt => [evt.offsetX * imageScale, evt.offsetY * imageScale]
      },
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onStart,
      onUpdate,
      onCancel,
      onComplete
    });
    return dispose;
  });

  const send = (type: string, x: number, y: number, extra: Record<string, unknown> = {}) => {
    const event = Object.assign(new Event(type), {
      clientX: x, clientY: y, offsetX: x, offsetY: y,
      pointerId: 1,
      ...extra
    });
    listeners.get(type)!(event);
    flush();
  }

  return { send, onStart, onUpdate, onCancel, onComplete, dispose };
}

describe('rectangle drawing', () => {
  it('does not start a click-drawn rectangle when the pointer is dragged', () => {
    const { send, onStart, onComplete, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);

    expect(onStart).not.toHaveBeenCalled();

    send('pointerdown', 40, 40);
    send('pointerup', 40, 40);

    expect(onStart).toHaveBeenCalledOnce();

    send('pointermove', 60, 60);

    expect(onComplete).not.toHaveBeenCalled();

    send('pointerdown', 60, 60);
    send('pointerup', 60, 60);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry).toMatchObject({ x: 40, y: 40, w: 20, h: 20 });
    expect(onStart.mock.invocationCallOrder[0]).toBeLessThan(onComplete.mock.invocationCallOrder[0]!);
    dispose();
  });

  it('requires a drag in screen pixels even when image coordinates are large', () => {
    const { send, onStart, onCancel, onComplete, dispose } = setup('drag', 100);

    send('pointerdown', 10, 10);
    send('pointermove', 12, 12);
    send('pointerup', 12, 12);

    // A 2px movement is a click, not a drag: the draft is started, then canceled
    expect(onStart).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);

    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('completes a click-drawn rectangle on touch, where no pointermove precedes the second tap', () => {
    const { send, onComplete, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    send('pointerdown', 60, 50);
    send('pointerup', 60, 50);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry).toMatchObject({ x: 10, y: 10, w: 50, h: 40 });
    dispose();
  });

  it('cancels a rectangle that is too small', () => {
    const { send, onCancel, onComplete, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    send('pointerdown', 11, 11);
    send('pointerup', 11, 11);

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();
    dispose();
  });

  it('streams updates while dragging', () => {
    const { send, onUpdate, dispose } = setup('drag');

    send('pointerdown', 10, 10);
    send('pointermove', 20, 20);
    send('pointermove', 40, 30);

    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(onUpdate.mock.lastCall![0].geometry).toMatchObject({ x: 10, y: 10, w: 30, h: 20 });
    dispose();
  });

  it('ignores a second pointer while a drag is in progress', () => {
    const { send, onStart, onComplete, dispose } = setup('drag');

    send('pointerdown', 10, 10, { pointerId: 1 });
    send('pointerdown', 50, 50, { pointerId: 2 });
    send('pointerup', 50, 50, { pointerId: 2 });

    expect(onStart).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();

    send('pointermove', 60, 60, { pointerId: 1 });
    send('pointerup', 60, 60, { pointerId: 1 });

    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('cancels an interrupted drag on pointercancel', () => {
    const { send, onCancel, onComplete, dispose } = setup('drag');

    send('pointerdown', 10, 10);
    send('pointermove', 40, 40);
    send('pointercancel', 40, 40);

    expect(onCancel).toHaveBeenCalledOnce();

    send('pointerup', 40, 40);
    expect(onComplete).not.toHaveBeenCalled();
    dispose();
  });

  it('stays idle if onStart throws, and can start again', () => {
    const { send, onStart, onComplete, dispose } = setup('click');
    onStart.mockImplementationOnce(() => { throw new Error('draft active'); });

    send('pointerdown', 10, 10);
    expect(() => send('pointerup', 10, 10)).toThrow('draft active');

    // No rubberband state was committed, so this is a fresh start
    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    send('pointerdown', 60, 60);
    send('pointerup', 60, 60);

    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('resets before onComplete, so a throwing completion does not leave the tool stuck', () => {
    const { send, onStart, onComplete, dispose } = setup('click');
    onComplete.mockImplementationOnce(() => { throw new Error('promotion failed'); });

    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    send('pointerdown', 60, 60);
    expect(() => send('pointerup', 60, 60)).toThrow('promotion failed');

    // Idle again: the next click starts a new rectangle
    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);

    expect(onStart).toHaveBeenCalledTimes(2);
    dispose();
  });
});

describe('rectangle drawing with snapping', () => {
  it('snaps both corners in drag mode', () => {
    const { send, onStart, onUpdate, onComplete, dispose } = setup('drag', 1, createSnapHelper({ snapper: () => createGridSnapper({ size: 10 }), viewportScale: () => 1 }));

    send('pointerdown', 12, 13);
    send('pointermove', 33, 41);
    send('pointerup', 47, 58);

    expect(onStart.mock.calls[0]![0].geometry).toMatchObject({ x: 10, y: 10 });
    expect(onUpdate.mock.calls.at(-1)![0].geometry).toMatchObject({ x: 10, y: 10, w: 20, h: 30 });
    expect(onComplete.mock.calls[0]![0].geometry).toMatchObject({ x: 10, y: 10, w: 40, h: 50 });
    dispose();
  });

  it('snaps both corners in click mode', () => {
    const { send, onComplete, dispose } = setup('click', 1, createSnapHelper({ snapper: () => createGridSnapper({ size: 10 }), viewportScale: () => 1 }));

    send('pointerdown', 12, 13);
    send('pointerup', 12, 13);
    send('pointerdown', 47, 58);
    send('pointerup', 47, 58);

    expect(onComplete.mock.calls[0]![0].geometry).toMatchObject({ x: 10, y: 10, w: 40, h: 50 });
    dispose();
  });
});
