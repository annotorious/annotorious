import { createRoot, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PolygonTool } from '../../../src/components/tools/polygon';
import { type DrawingMode, IdentityTransform } from '../../../src/components';

const setup = (mode: DrawingMode, scale = 1) => {
  const listeners = new Map<string, EventListener>();

  const onStart = vi.fn();
  const onUpdate = vi.fn();
  const onCancel = vi.fn();
  const onComplete = vi.fn();

  const dispose = createRoot(dispose => {
    PolygonTool({
      drawingMode: mode,
      viewportScale: scale,
      transform: IdentityTransform,
      addEventListener: (type, listener) => { listeners.set(type, listener); },
      onStart,
      onUpdate,
      onCancel,
      onComplete
    });
    return dispose;
  });

  /** Unlike `send`, this doesn't flush, as if more events followed in the same task **/
  const dispatch = (type: string, x = 0, y = 0, extra: Record<string, unknown> = {}) => {
    const event = Object.assign(new Event(type), {
      offsetX: x, offsetY: y, clientX: x, clientY: y,
      pointerType: 'mouse',
      pointerId: 1,
      button: 0,
      isPrimary: true,
      ...extra
    });
    listeners.get(type)!(event);
  }

  const send = (...args: Parameters<typeof dispatch>) => {
    dispatch(...args);
    flush();
  }

  const click = (x: number, y: number) => {
    send('pointermove', x, y);
    send('pointerdown', x, y);
    send('pointerup', x, y);
  }

  return { dispatch, send, click, onStart, onUpdate, onCancel, onComplete, dispose };
}

describe('polygon drawing', () => {
  it('closes a click-drawn polygon at its first point', () => {
    const { click, onStart, onUpdate, onCancel, onComplete, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 10);

    expect(onStart).toHaveBeenCalledOnce();
    expect(onUpdate).toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith({
      type: 'POLYGON',
      geometry: {
        points: [[10, 10], [90, 10], [90, 90]],
        bounds: { minX: 10, minY: 10, maxX: 90, maxY: 90 }
      }
    });
    expect(onStart.mock.invocationCallOrder[0]).toBeLessThan(onComplete.mock.invocationCallOrder[0]!);
    dispose();
  });

  it('cancels a short initial drag', () => {
    const { send, click, onStart, onCancel, onComplete, dispose } = setup('drag');

    send('pointerdown', 10, 10);
    send('pointermove', 12, 12);
    send('pointerup', 12, 12);

    // The deferred start was flushed by the move, so the draft exists and is canceled
    expect(onStart).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();

    click(90, 10);

    expect(onComplete).not.toHaveBeenCalled();
    dispose();
  });

  it('does not start a click-drawn polygon while dragging', () => {
    const { send, click, onComplete, dispose } = setup('click');

    send('pointerdown', 10, 10);
    send('pointermove', 30, 30);
    send('pointerup', 30, 30);

    click(40, 40);
    click(90, 40);
    click(90, 90);
    click(40, 40);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([
      [40, 40], [90, 40], [90, 90]
    ]);
    dispose();
  });

  it('closes on double click without retaining the duplicate vertex', () => {
    const { click, send, onComplete, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 90);
    click(10, 90);

    send('dblclick', 10, 90);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([
      [10, 10], [90, 10], [90, 90], [10, 90]
    ]);
    dispose();
  });

  it('keeps the last vertex if click and double click arrive in the same task', () => {
    const { click, dispatch, send, onComplete, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 90);

    // This is how OpenSeadragon forwards them
    send('pointerdown', 10, 90);
    dispatch('pointerup', 10, 90);
    dispatch('dblclick', 10, 90);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([
      [10, 10], [90, 10], [90, 90], [10, 90]
    ]);
    dispose();
  });

  describe('when the finger stays in place', () => {
    const touch = { pointerType: 'touch' };

    const drawTwoEdges = () => {
      const tool = setup('drag');

      const drag = (from: [number, number], to: [number, number]) => {
        tool.send('pointerdown', ...from, touch);
        tool.send('pointermove', ...to, touch);
        tool.send('pointerup', ...to, touch);
      }

      drag([10, 10], [90, 10]);
      drag([90, 10], [90, 90]);
      return tool;
    }

    beforeEach(() => { vi.useFakeTimers(); });

    afterEach(() => { vi.useRealTimers(); });

    it('finishes the polygon at the position of the finger', () => {
      const { send, onComplete, dispose } = drawTwoEdges();

      send('pointerdown', 90, 90, touch);
      send('pointermove', 10, 90, touch);
      vi.advanceTimersByTime(1500);

      expect(onComplete).toHaveBeenCalledOnce();
      expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([
        [10, 10], [90, 10], [90, 90], [10, 90]
      ]);
      dispose();
    });

    it('does not duplicate a vertex underneath the finger', () => {
      const { send, onComplete, dispose } = drawTwoEdges();

      send('pointerdown', 90, 90, touch);
      send('pointermove', 91, 92, touch);
      vi.advanceTimersByTime(1500);

      expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([[10, 10], [90, 10], [90, 90]]);
      dispose();
    });

    it('closes the polygon at the first point', () => {
      const { send, onComplete, dispose } = drawTwoEdges();

      send('pointerdown', 90, 90, touch);
      send('pointermove', 12, 12, touch);
      vi.advanceTimersByTime(1500);

      expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([[10, 10], [90, 10], [90, 90]]);
      dispose();
    });
  });

  it('uses screen distance when closing a polygon at a zoomed scale', () => {
    const { click, onComplete, dispose } = setup('click', 2);

    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(14, 10); // 8 screen pixels

    expect(onComplete).not.toHaveBeenCalled();

    click(11, 10); // 2 screen pixels

    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });

  it('does not complete a polygon with a near-zero area', () => {
    const { click, onComplete, onCancel, dispose } = setup('click');

    click(10, 10);
    click(50, 10);
    click(90, 10);
    click(10, 10); // closable, but the shape is a line

    expect(onComplete).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    dispose();
  });

  it('cancels a half-drawn polygon on Escape', () => {
    const { click, send, onCancel, onComplete, dispose } = setup('click');

    click(10, 10);
    click(90, 10);
    send('keydown', 0, 0, { key: 'Escape' });

    expect(onCancel).toHaveBeenCalledOnce();

    // The tool is idle again: a new drawing starts from scratch
    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 10);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry.points).toHaveLength(3);
    dispose();
  });

  it('ignores Escape when nothing is being drawn', () => {
    const { send, onCancel, dispose } = setup('click');

    send('keydown', 0, 0, { key: 'Escape' });

    expect(onCancel).not.toHaveBeenCalled();
    dispose();
  });

  it('ignores non-primary pointers', () => {
    const { send, onStart, dispose } = setup('click');

    send('pointerdown', 10, 10, { isPrimary: false, pointerId: 2 });
    send('pointerup', 10, 10, { isPrimary: false, pointerId: 2 });

    expect(onStart).not.toHaveBeenCalled();
    dispose();
  });

  it('stays idle if onStart throws, and can start again', () => {
    const { click, onStart, onComplete, dispose } = setup('click');
    onStart.mockImplementationOnce(() => { throw new Error('draft active'); });

    expect(() => click(10, 10)).toThrow('draft active');

    // No rubberband state was committed, so this is a fresh start
    click(10, 10);
    click(90, 10);
    click(90, 90);
    click(10, 10);

    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onComplete).toHaveBeenCalledOnce();
    dispose();
  });
});