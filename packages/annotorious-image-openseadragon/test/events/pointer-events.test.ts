import { createRoot, flush } from 'solid-js';
import type OpenSeadragon from 'openseadragon';
import { UserSelectAction } from '@annotorious/core';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import type {
  ImageAnnotationStore,
  RuntimeImageAnnotation
} from '@annotorious/core-image';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { attachPointerEvents } from '../../src/events/pointer-events';
import type { AnnotationIndexes, ImageRegistry } from '../../src/state';
import { PolygonTool } from '../../../annotorious-core-image/src/components/tools/polygon';

vi.mock('../../src/utils/viewer-utils', () => ({
  clientToScreenPoint: (_viewer: OpenSeadragon.Viewer, event: PointerEvent) =>
    ({ x: event.clientX, y: event.clientY }),
  canvasEventToScreenPoint: (_viewer: OpenSeadragon.Viewer, event: OpenSeadragon.CanvasEvent) => event.position,
  getImageScreenLayout: () => ({ scale: 1 }),
  screenToImagePoint: () => ({ x: 10, y: 20 })
}));

const point = (x: number, y: number) => ({ x, y } as OpenSeadragon.Point);

describe('OpenSeadragon pointer handling', () => {
  let handlers: Map<string, Set<(event: never) => void>>;
  let domHandlers: Map<string, (event: PointerEvent) => void>;
  let selection: {
    clear: ReturnType<typeof vi.fn>;
    evalSelectAction: ReturnType<typeof vi.fn>;
    isEmpty: ReturnType<typeof vi.fn>;
    selected: { id: string }[];
    subscribe: ReturnType<typeof vi.fn>;
    userSelect: ReturnType<typeof vi.fn>;
  };
  let selected = false;
  let viewer: OpenSeadragon.Viewer;

  beforeEach(() => {
    handlers = new Map();
    domHandlers = new Map();
    selected = false;
    selection = {
      clear: vi.fn(),
      evalSelectAction: vi.fn(() => UserSelectAction.EDIT),
      isEmpty: vi.fn(() => !selected),
      selected: [],
      subscribe: vi.fn(() => () => {}),
      userSelect: vi.fn(() => { selected = true; })
    };

    viewer = {
      addHandler: vi.fn((name: string, handler: (event: never) => void) => {
        const listeners = handlers.get(name) || new Set();
        listeners.add(handler);
        handlers.set(name, listeners);
      }),
      removeHandler: vi.fn((name: string, handler: (event: never) => void) => {
        handlers.get(name)?.delete(handler);
      }),
      element: {
        addEventListener: vi.fn((name: string, handler: (event: PointerEvent) => void, capture?: boolean) =>
          domHandlers.set(`${name}:${!!capture}`, handler)),
        removeEventListener: vi.fn((name: string, _handler: (event: PointerEvent) => void, capture?: boolean) =>
          domHandlers.delete(`${name}:${!!capture}`))
      },
      canvas: {
        contains: (target: { isOutsideCanvas?: boolean }) => !target.isOutsideCanvas
      }
    } as unknown as OpenSeadragon.Viewer;
  });

  const fire = (name: string, event: unknown) =>
    handlers.get(name)?.forEach(handler => handler(event as never));

  const setup = (drawingEnabled: boolean, drawingMode: 'click' | 'drag', multiSelect = false, modalSelect = false) => {
    const annotation = {
      id: 'annotation-1',
      target: { source: 'image-1', selector: {} }
    } as RuntimeImageAnnotation;
    const store = {
      getAnnotation: vi.fn(() => annotation)
    } as unknown as ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;
    const registry = {
      getImageAt: vi.fn(() => ({ source: 'image-1', tiledImage: {} }))
    } as unknown as ImageRegistry;
    const indexes = {
      get: vi.fn(() => ({
        getAt: vi.fn(() => [{ annotationId: 'annotation-1' }])
      }))
    } as unknown as AnnotationIndexes;
    const state = {
      selection,
      hover: { current: null, set: vi.fn() }
    } as unknown as AnnotationStateStore<RuntimeImageAnnotation, never>;

    const onClickAnnotation = vi.fn();

    const { onClick } = attachPointerEvents(viewer, store, state, registry, indexes, {
      drawingEnabled: () => drawingEnabled,
      drawingMode: () => drawingMode,
      getFilter: () => undefined,
      modalSelect: () => modalSelect,
      multiSelect: () => multiSelect,
      onClickAnnotation
    });
    return { onClickAnnotation, onClick, registry, state };
  };

  const releaseGesture = (start: OpenSeadragon.Point, end: OpenSeadragon.Point, modifiers = {}, duringPress?: () => void) => {
    const makeEvent = (position: OpenSeadragon.Point) => ({
      ...modifiers,
      clientX: position.x,
      clientY: position.y,
      pointerId: 1,
      button: 0,
      isPrimary: true,
      target: { closest: () => null }
    } as unknown as PointerEvent);
    domHandlers.get('pointerdown:true')?.(makeEvent(start));
    duringPress?.();
    const up = makeEvent(end);
    domHandlers.get('pointerup:true')?.(up);
    domHandlers.get('pointerup:false')?.(up);
  };

  it.each(['shiftKey', 'ctrlKey', 'metaKey'])('toggles with %s when enabled', key => {
    setup(false, 'drag', true);
    selected = true;
    selection.selected = [{ id: 'other' }];
    releaseGesture(point(10, 20), point(10, 20), { [key]: true });
    expect(selection.userSelect).toHaveBeenLastCalledWith(['other', 'annotation-1'], expect.anything());

    selection.selected = [{ id: 'other' }, { id: 'annotation-1' }];
    releaseGesture(point(10, 20), point(10, 20), { [key]: true });
    expect(selection.userSelect).toHaveBeenLastCalledWith(['other'], expect.anything());

    releaseGesture(point(10, 20), point(10, 20));
    expect(selection.userSelect).toHaveBeenLastCalledWith('annotation-1', expect.anything());
  });

  it('only preserves a selection on modifier-clicking empty space when enabled', () => {
    const { registry } = setup(false, 'drag', true);
    selected = true;
    vi.mocked(registry.getImageAt).mockReturnValue(undefined);
    releaseGesture(point(10, 20), point(10, 20), { shiftKey: true });
    expect(selection.userSelect).not.toHaveBeenCalled();
    releaseGesture(point(10, 20), point(10, 20));
    expect(selection.userSelect).toHaveBeenCalledWith([], expect.anything());
  });

  it('ignores selection modifiers when multi-selection is disabled', () => {
    const { registry } = setup(false, 'drag');
    selected = true;
    selection.selected = [{ id: 'other' }];
    releaseGesture(point(10, 20), point(10, 20), { ctrlKey: true });
    expect(selection.userSelect).toHaveBeenLastCalledWith('annotation-1', expect.anything());
    vi.mocked(registry.getImageAt).mockReturnValue(undefined);
    releaseGesture(point(10, 20), point(10, 20), { ctrlKey: true });
    expect(selection.userSelect).toHaveBeenLastCalledWith([], expect.anything());
  });

  it('selects an annotation inside the edited shape, or toggles it with a modifier key', () => {
    const { onClickAnnotation, onClick } = setup(false, 'drag', true);
    selection.selected = [{ id: 'outer' }];

    const click = (id: string, modifiers = {}) => onClick(
      { clientX: 10, clientY: 20, ...modifiers } as PointerEvent,
      { id } as RuntimeImageAnnotation);

    click('outer');
    expect(onClickAnnotation).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'annotation-1' }), expect.anything());
    expect(selection.userSelect).toHaveBeenLastCalledWith('annotation-1', expect.anything());

    click('outer', { shiftKey: true });
    expect(selection.userSelect).toHaveBeenLastCalledWith(['outer', 'annotation-1'], expect.anything());

    // Nothing else under the pointer: the selection stays
    selection.userSelect.mockClear();
    click('annotation-1');
    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  describe('with modal select', () => {

    it('selects if there is no selection', () => {
      setup(false, 'drag', false, true);
      releaseGesture(point(10, 20), point(10, 20));
      expect(selection.userSelect).toHaveBeenCalledExactlyOnceWith('annotation-1', expect.anything());
    });

    it('reports clicks on other annotations, but keeps the selection', () => {
      const { onClickAnnotation, onClick } = setup(false, 'drag', false, true);
      selected = true;
      selection.selected = [{ id: 'other' }];

      releaseGesture(point(10, 20), point(10, 20));
      releaseGesture(point(10, 20), point(10, 20), { shiftKey: true });

      // Click on the open editor, with a smaller annotation inside
      onClick({ clientX: 10, clientY: 20 } as PointerEvent, { id: 'other' } as RuntimeImageAnnotation);

      expect(onClickAnnotation).toHaveBeenCalledTimes(3);
      expect(selection.userSelect).not.toHaveBeenCalled();
    });

    it.each([[false, 'drag'], [true, 'drag'], [true, 'click']] as const)(
      'keeps the selection on empty space clicks (drawing enabled: %s, mode: %s)', (drawingEnabled, mode) => {
        const { registry } = setup(drawingEnabled, mode, false, true);
        selected = true;
        selection.selected = [{ id: 'other' }];
        vi.mocked(registry.getImageAt).mockReturnValue(undefined);
        releaseGesture(point(10, 20), point(10, 20));
        expect(selection.userSelect).not.toHaveBeenCalled();
      });

    it('adds to the selection with a modifier key, if multi-select is enabled', () => {
      setup(false, 'drag', true, true);
      selected = true;
      selection.selected = [{ id: 'other' }];
      releaseGesture(point(10, 20), point(10, 20), { shiftKey: true });
      expect(selection.userSelect).toHaveBeenCalledExactlyOnceWith(['other', 'annotation-1'], expect.anything());
    });

    it.each([[false, 'drag'], [true, 'click']] as const)(
      'clears a multi-selection on empty space clicks (drawing enabled: %s, mode: %s)', (drawingEnabled, mode) => {
        const { registry } = setup(drawingEnabled, mode, true, true);
        selected = true;
        selection.selected = [{ id: 'a' }, { id: 'b' }];
        vi.mocked(registry.getImageAt).mockReturnValue(undefined);
        releaseGesture(point(10, 20), point(10, 20));
        expect(selection.userSelect).toHaveBeenCalledExactlyOnceWith([], expect.anything());
      });

  });

  it('selects annotations when drawing is disabled', () => {
    setup(false, 'click');

    releaseGesture(point(10, 20), point(11, 20));

    expect(selection.userSelect).toHaveBeenCalledOnce();
    expect(selection.userSelect).toHaveBeenCalledWith(
      'annotation-1',
      expect.objectContaining({ clientX: 11, clientY: 20 })
    );
  });

  it('ignores clicks on UI outside the canvas, such as popups or navigation buttons', () => {
    setup(false, 'drag');
    selected = true;

    const event = {
      clientX: 10, clientY: 20, pointerId: 1, button: 0, isPrimary: true,
      target: { closest: () => null, isOutsideCanvas: true }
    } as unknown as PointerEvent;

    domHandlers.get('pointerdown:true')?.(event);
    domHandlers.get('pointerup:true')?.(event);
    domHandlers.get('pointerup:false')?.(event);

    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it('clears the hover state when the pointer moves onto UI outside the canvas', () => {
    const { state } = setup(false, 'drag');
    const move = (isOutsideCanvas: boolean) => domHandlers.get('pointermove:false')?.(
      { clientX: 10, clientY: 20, target: { isOutsideCanvas } } as unknown as PointerEvent);

    move(false);
    expect(state.hover.set).toHaveBeenLastCalledWith('annotation-1');

    move(true);
    expect(state.hover.set).toHaveBeenLastCalledWith(null);

    // Does not re-evaluate hover underneath the other UI
    fire('update-viewport', {});
    expect(state.hover.set).toHaveBeenLastCalledWith(null);
  });

  it('allows single-click selection in drag drawing mode', () => {
    setup(true, 'drag');

    releaseGesture(point(10, 20), point(11, 20));

    expect(selection.userSelect).toHaveBeenCalledOnce();
  });

  it('does not select underneath a tool that completed and selected a shape on the click', () => {
    setup(true, 'drag');

    const event = {
      clientX: 10, clientY: 20, pointerId: 1, button: 0, isPrimary: true,
      target: { closest: () => null }
    } as unknown as PointerEvent;

    domHandlers.get('pointerdown:true')?.(event);
    domHandlers.get('pointerup:true')?.(event);
    selection.selected = [{ id: 'just-created' }];
    domHandlers.get('pointerup:false')?.(event);

    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it.each(['click', 'drag'] as const)('keeps a shape selected that was completed during the press, in %s mode', mode => {
    const { onClickAnnotation } = setup(true, mode);

    releaseGesture(point(10, 20), point(10, 20), {}, () => {
      selected = true;
      selection.selected = [{ id: 'completed' }];
    });

    expect(selection.userSelect).not.toHaveBeenCalled();
    expect(onClickAnnotation).not.toHaveBeenCalled();
  });

  it('does not click or select in click drawing mode and suppresses OSD click-to-zoom', () => {
    const { onClickAnnotation } = setup(true, 'click');
    const clickEvent = {
      position: point(10, 20),
      preventDefaultAction: false
    } as OpenSeadragon.CanvasClickEvent;

    releaseGesture(point(10, 20), point(11, 20));
    fire('canvas-click', clickEvent);

    expect(onClickAnnotation).not.toHaveBeenCalled();
    expect(selection.userSelect).not.toHaveBeenCalled();
    expect(clickEvent.preventDefaultAction).toBe(true);
  });

  it('clears an existing selection on an outside click in click drawing mode', () => {
    setup(true, 'click');
    selected = true;

    releaseGesture(point(10, 20), point(11, 20));

    expect(selection.userSelect).toHaveBeenCalledOnce();
    expect(selection.userSelect).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ clientX: 11, clientY: 20 })
    );
  });

  it('preserves a selection on modifier-click in click drawing mode when multi-selection is enabled', () => {
    setup(true, 'click', true);
    selected = true;
    releaseGesture(point(10, 20), point(10, 20), { shiftKey: true });
    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it('does not clear a selection on a drag in click drawing mode', () => {
    setup(true, 'click');
    selected = true;

    releaseGesture(point(10, 20), point(20, 20));

    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it('does not click or select after a pan gesture', () => {
    const { onClickAnnotation } = setup(false, 'drag');

    releaseGesture(point(10, 20), point(20, 20));

    expect(onClickAnnotation).not.toHaveBeenCalled();
    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it('reports a click, but does not select, if the selection action is NONE', () => {
    const { onClickAnnotation } = setup(false, 'drag');
    selection.evalSelectAction.mockReturnValue(UserSelectAction.NONE);

    releaseGesture(point(10, 20), point(10, 20));

    expect(onClickAnnotation).toHaveBeenCalledOnce();
    expect(selection.userSelect).not.toHaveBeenCalled();
  });

  it('lets a polygon consume vertex clicks over existing annotations', () => {
    const { onClickAnnotation } = setup(true, 'drag');
    const toolHandlers = new Map<string, EventListener>();
    const onComplete = vi.fn();
    const dispose = createRoot(dispose => {
      PolygonTool({
        drawingMode: 'drag',
        viewportScale: 1,
        transform: { toImageCoordinates: event => [event.clientX, event.clientY] },
        addEventListener: (type, listener) => { toolHandlers.set(type, listener); },
        onStart: vi.fn(),
        onUpdate: vi.fn(),
        onCancel: vi.fn(),
        onComplete
      });
      return dispose;
    });

    const send = (type: string, x: number, y: number) => {
      let stopped = false;
      const event = {
        clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse',
        button: 0, isPrimary: true, timeStamp: 0,
        target: { closest: () => null },
        stopImmediatePropagation: () => { stopped = true; }
      } as unknown as PointerEvent;
      domHandlers.get(`${type}:true`)?.(event);
      toolHandlers.get(type)?.(event);
      if (!stopped) domHandlers.get(`${type}:false`)?.(event);
      flush();
    };

    send('pointerdown', 10, 10);
    send('pointermove', 90, 10);
    send('pointerup', 90, 10);
    send('pointermove', 90, 90);
    send('pointerdown', 90, 90);
    send('pointerup', 90, 90);

    expect(selection.userSelect).not.toHaveBeenCalled();

    send('pointermove', 10, 10);
    send('pointerdown', 10, 10);
    send('pointerup', 10, 10);
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.calls[0]![0].geometry.points).toEqual([
      [10, 10], [90, 10], [90, 90]
    ]);
    expect(selection.userSelect).not.toHaveBeenCalled();
    expect(onClickAnnotation).not.toHaveBeenCalled();

    send('pointermove', 100, 100);
    send('pointerdown', 100, 100);
    send('pointerup', 100, 100);
    expect(selection.userSelect).toHaveBeenCalledWith(
      'annotation-1',
      expect.objectContaining({ clientX: 100, clientY: 100 })
    );
    dispose();
  });
});
