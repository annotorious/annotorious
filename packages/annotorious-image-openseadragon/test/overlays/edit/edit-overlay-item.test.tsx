// @vitest-environment jsdom
import type OpenSeadragon from 'openseadragon';
import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnnotationStateStore, type RuntimeAnnotation, type RuntimeDraftAnnotation } from '@annotorious/core';
import {
  createImageAnnotationStore,
  type ActiveTool,
  type AnnotationEditorEntry,
  type DrawingToolProps,
  type EditorImplementationProps,
  type Rectangle,
  type RuntimeImageAnnotation,
  type RuntimeImageAnnotationTarget
} from '@annotorious/core-image';
import { EditOverlayItem } from '../../../src/overlays/edit/edit-overlay-item';
import type { ImageRegistry, RegisteredImage } from '../../../src/state';

vi.mock('openseadragon', () => ({
  default: {
    Point: class {
      constructor(public x = 0, public y = 0) {}
    }
  }
}));

vi.mock('../../../src/utils/viewer-utils', () => ({
  clientToScreenPoint: (_: unknown, { clientX, clientY }: PointerEvent) => ({ x: clientX, y: clientY }),
  convertShapeToImage: (shape: unknown) => shape,
  getImageScreenLayout: () => ({ left: 0, top: 0, width: 100, height: 100, scale: 1 }),
  layoutToCSSTransform: () => '',
  screenToImagePoint: (_: unknown, x: number, y: number) => ({ x, y })
}));

const alice = { id: 'alice' };
const bob = { id: 'bob' };

const rectangle = (x: number): Rectangle => ({
  type: 'RECTANGLE',
  geometry: { x, y: 10, w: 10, h: 10, bounds: { minX: x, minY: 10, maxX: x + 10, maxY: 20 } }
});

const tiledImage = () => ({
  getContentSize: () => ({ x: 100, y: 100 }),
  addHandler: vi.fn(),
  removeHandler: vi.fn()
}) as unknown as OpenSeadragon.TiledImage;

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
});

const setup = ({ drawing = false } = {}) => {
  const store = createImageAnnotationStore<RuntimeAnnotation, RuntimeDraftAnnotation>();
  const state = createAnnotationStateStore<RuntimeAnnotation, RuntimeAnnotation>(store);

  const annotation: RuntimeImageAnnotation = {
    id: 'a',
    bodies: [],
    target: {
      annotationId: 'a',
      source: 'one',
      selector: rectangle(10),
      creator: alice,
      created: new Date().toISOString()
    }
  };

  store.addAnnotation(annotation);

  const images: RegisteredImage[] = ['one', 'two'].map(source => ({ source, tiledImage: tiledImage() }));

  const registry = {
    get: (source: string) => images.find(i => i.source === source)?.tiledImage,
    getImageAt: vi.fn(() => images[0]),
    resolveSource: (source: string) => source
  } as unknown as ImageRegistry;

  const viewer = {
    addHandler: vi.fn(),
    removeHandler: vi.fn(),
    setMouseNavEnabled: vi.fn()
  } as unknown as OpenSeadragon.Viewer;

  // A stub editor that hands us its callbacks
  let editor!: EditorImplementationProps;

  const entries = [{
    annotation: store.getAnnotation('a')!,
    editor: { component: (props: EditorImplementationProps) => { editor = props; return null; } }
  }] as unknown as AnnotationEditorEntry[];

  // A stub tool that hands us its callbacks
  let tool!: DrawingToolProps;
  const stub = { component: (props: DrawingToolProps) => { tool = props; return null; } };
  const activeTool: ActiveTool | undefined = drawing ? { tool: stub, mode: 'drag', cancelVersion: 0 } : undefined;

  const onChangeDraft = vi.fn();
  const onClickEditor = vi.fn();

  dispose = render(() => (
    <EditOverlayItem
      viewer={viewer}
      image={images[0]!}
      registry={registry}
      editors={() => drawing ? [] : entries}
      currentUser={bob}
      activeTool={() => activeTool}
      draftPromotion="auto"
      state={state}
      store={store}
      onChangeDraft={onChangeDraft}
      onClickEditor={onClickEditor} />
  ), document.body);

  flush();

  const target = () => store.getAnnotation('a')!.target as RuntimeImageAnnotationTarget;

  const drag = (x: number, type = 'pointerup') => {
    editor.onGrab!(new PointerEvent('pointerdown'), 'SHAPE');
    editor.onChange({ ...target(), selector: rectangle(x) });
    editor.onRelease!(new PointerEvent(type, { clientX: x }));
    flush();
  }

  return { drag, images, onChangeDraft, onClickEditor, registry, store, target, tool };
}

describe('EditOverlayItem', () => {
  it('reports the draft that is being drawn', () => {
    const { onChangeDraft, store, tool } = setup({ drawing: true });

    tool.onStart(rectangle(10));
    const { draftId } = store.getDrafts()[0]!;
    expect(onChangeDraft.mock.calls).toEqual([[draftId]]);

    tool.onComplete(rectangle(10));
    expect(onChangeDraft.mock.calls).toEqual([[draftId], [undefined]]);
  });

  it('reports clicks on the edited shape, but not drags', () => {
    const { drag, onClickEditor } = setup();

    drag(50);
    drag(0, 'pointercancel');
    expect(onClickEditor).not.toHaveBeenCalled();

    drag(2);
    expect(onClickEditor).toHaveBeenCalledExactlyOnceWith(expect.any(PointerEvent), expect.objectContaining({ id: 'a' }));
  });

  it('sets modified and modifiedBy on edits', () => {
    const { drag, target } = setup();

    drag(50);

    expect(target().selector).toEqual(rectangle(50));
    expect(target().modifiedBy).toEqual(bob);
    expect(target().modified).toBeDefined();
  });

  it('sets modified and modifiedBy when moving to another image', () => {
    const { drag, images, registry, target } = setup();
    vi.mocked(registry.getImageAt).mockReturnValue(images[1]);

    drag(50);

    expect(target().source).toBe('two');
    expect(target().modifiedBy).toEqual(bob);
  });

  it.each([
    ['is cancelled', 50, 'pointercancel'],
    ['ends outside the image', 500, 'pointerup']
  ])('restores the original target if the drag %s', (_, x, type) => {
    const { drag, target } = setup();
    const before = target();

    drag(x, type);

    expect(target()).toEqual(before);
    expect(target()).not.toHaveProperty('modified');
    expect(target()).not.toHaveProperty('modifiedBy');
  });
});
