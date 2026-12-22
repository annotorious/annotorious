import type OpenSeadragon from 'openseadragon';
import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { buildToolEventListener } from '../../../src/overlays/edit/tool-event-listener';
import type { ImageRegistry, RegisteredImage } from '../../../src/state';

vi.mock('openseadragon', () => ({ default: {} }));
vi.mock('../../../src/utils/viewer-utils', () => ({
  canvasEventToScreenPoint: (_viewer: OpenSeadragon.Viewer, event: OpenSeadragon.CanvasEvent) => event.position,
  clientToScreenPoint: (_viewer: OpenSeadragon.Viewer, event: PointerEvent) =>
    ({ x: event.clientX, y: event.clientY })
}));

const setup = (mode: 'click' | 'drag', sourceLess = false) => {
  const handlers = new Map<string, (event: never) => void>();
  const viewer = {
    addHandler: (name: string, handler: (event: never) => void) => handlers.set(name, handler),
    removeHandler: (name: string) => handlers.delete(name)
  } as unknown as OpenSeadragon.Viewer;
  const image = { source: sourceLess ? undefined : 'bottom', tiledImage: {} } as RegisteredImage;
  const top = { source: 'top', tiledImage: {} } as RegisteredImage;
  const registry = {
    getImageAt: (point: OpenSeadragon.Point) =>
      point.x < 100 ? image : point.x < 200 ? top : undefined
  } as ImageRegistry;
  const getDrawingMode = vi.fn(() => mode);
  const svg = Object.assign(new EventTarget(), { setPointerCapture: vi.fn() });
  const down = vi.fn();
  const move = vi.fn();
  const up = vi.fn();
  const doubleClick = vi.fn();

  const dispose = createRoot(dispose => {
    const add = buildToolEventListener(viewer, image, registry, getDrawingMode, () => svg as unknown as SVGSVGElement);
    add('pointerdown', down, true);
    add('pointermove', move);
    add('pointerup', up, true);
    add('dblclick', doubleClick, true);
    return dispose;
  });

  const send = (type: string, x: number) => {
    const event = Object.assign(new Event(type), {
      clientX: x, clientY: 0, pointerId: 1, button: 0, isPrimary: true
    });
    svg.dispatchEvent(event);
    return event;
  };

  return { down, move, up, doubleClick, getDrawingMode, svg, handlers, send, dispose };
};

describe('OpenSeadragon tool event routing', () => {
  it.each([150, 250])('ignores a press and release outside the topmost image at x=%i', x => {
    const { down, up, svg, send, dispose } = setup('drag');

    send('pointerdown', x);
    send('pointerup', x);

    expect(down).not.toHaveBeenCalled();
    expect(up).not.toHaveBeenCalled();
    expect(svg.setPointerCapture).not.toHaveBeenCalled();
    dispose();
  });

  it('ignores a forwarded release after a rejected press', () => {
    const { up, handlers, send, dispose } = setup('click');

    send('pointerdown', 250);
    const release = Object.assign(new Event('pointerup'), { pointerId: 1 });
    handlers.get('canvas-click')?.({ position: { x: 50, y: 0 }, originalEvent: release } as never);

    expect(up).not.toHaveBeenCalled();
    dispose();
  });

  it('delivers a drag release outside its starting image and avoids duplicate forwarding', () => {
    const { down, move, up, svg, handlers, send, dispose } = setup('drag');

    send('pointerdown', 50);
    send('pointermove', 150);
    const release = send('pointerup', 150);
    handlers.get('canvas-click')?.({ position: { x: 50, y: 0 }, originalEvent: release } as never);

    expect(svg.setPointerCapture).toHaveBeenCalledWith(1);
    expect(down).toHaveBeenCalledOnce();
    expect(move).toHaveBeenCalledOnce();
    expect(up).toHaveBeenCalledOnce();
    dispose();
    expect(handlers.size).toBe(0);
  });

  it('does not capture pointers in click drawing mode', () => {
    const { down, up, svg, send, dispose } = setup('click');

    send('pointerdown', 50);
    send('pointerup', 50);

    expect(down).toHaveBeenCalledOnce();
    expect(up).toHaveBeenCalledOnce();
    expect(svg.setPointerCapture).not.toHaveBeenCalled();
    dispose();
  });

  it('uses the current drawing mode before the reactive view updates', () => {
    const { getDrawingMode, svg, send, dispose } = setup('click');
    getDrawingMode.mockReturnValue('drag');

    send('pointerdown', 50);

    expect(svg.setPointerCapture).toHaveBeenCalledWith(1);
    dispose();
  });

  it('routes events for a source-less image without accepting events outside it', () => {
    const { down, up, send, dispose } = setup('click', true);
    send('pointerdown', 250);
    send('pointerup', 250);
    expect(down).not.toHaveBeenCalled();
    expect(up).not.toHaveBeenCalled();
    send('pointerdown', 50);
    send('pointerup', 50);
    expect(down).toHaveBeenCalledOnce();
    expect(up).toHaveBeenCalledOnce();
    dispose();
  });

  it('forwards canvas drag and double-click events once for the matching image', () => {
    const { move, doubleClick, handlers, send, dispose } = setup('click');
    const moveEvent = send('pointermove', 50);
    const doubleEvent = send('dblclick', 50);
    const fire = (name: string, x: number, event: Event) =>
      handlers.get(name)?.({ position: { x, y: 0 }, originalEvent: event } as never);

    fire('canvas-drag', 50, moveEvent);
    fire('canvas-double-click', 50, doubleEvent);
    fire('canvas-drag', 150, new Event('pointermove'));
    fire('canvas-double-click', 150, new Event('dblclick'));
    expect(move).toHaveBeenCalledOnce();
    expect(doubleClick).toHaveBeenCalledOnce();

    fire('canvas-drag', 50, new Event('pointermove'));
    fire('canvas-double-click', 50, new Event('dblclick'));
    expect(move).toHaveBeenCalledTimes(2);
    expect(doubleClick).toHaveBeenCalledTimes(2);
    dispose();
  });
});
