// @vitest-environment jsdom
import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import type OpenSeadragon from 'openseadragon';
import { createAnnotationStateStore, Origin, type RuntimeDraftAnnotation, type StoreChangeEvent } from '@annotorious/core';
import { createImageAnnotationStore, type DrawingMode, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { describe, expect, it, vi } from 'vitest';
import { EditOverlayItem } from '../../../src/overlays/edit/edit-overlay-item';
import type { ImageRegistry, RegisteredImage } from '../../../src/state';

vi.mock('../../../src/utils/viewer-utils', () => ({
  getImageScreenLayout: () => ({ left: 0, top: 0, width: 100, height: 100, scale: 1 }),
  getViewerElementPoint: (_viewer: OpenSeadragon.Viewer, event: PointerEvent) =>
    ({ x: event.clientX, y: event.clientY })
}));

describe('drawing drafts', () => {
  it.each([
    { promotion: 'auto', promoteInObserver: false },
    { promotion: 'auto', promoteInObserver: true },
    { promotion: 'controlled', promoteInObserver: false }
  ] as const)('handles $promotion promotion (observer: $promoteInObserver) and cancellation', ({ promotion, promoteInObserver }) => {
    const viewer = {
      addHandler: vi.fn(), removeHandler: vi.fn(), setMouseNavEnabled: vi.fn()
    } as unknown as OpenSeadragon.Viewer;
    const tiledImage = {
      getContentSize: () => ({ x: 100, y: 100 }),
      addHandler: vi.fn(), removeHandler: vi.fn()
    } as unknown as OpenSeadragon.TiledImage;
    const image = { source: 'image-1', tiledImage } as RegisteredImage;
    const registry = {
      getImageAt: () => image,
      get: () => tiledImage,
      resolveSource: (source: string) => source
    } as unknown as ImageRegistry;
    const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
    const state = createAnnotationStateStore<RuntimeImageAnnotation, RuntimeImageAnnotation>(store);
    const events: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>[] = [];
    store.observe(event => {
      events.push(event);
      if (promoteInObserver && event.changes.drafts.completed?.length)
        store.promoteDraft(event.changes.drafts.completed[0]!.draftId);
    });
    const [version, setVersion] = createSignal(0);
    const [mode, setMode] = createSignal<DrawingMode>('click');
    const container = document.createElement('div');
    const dispose = render(() => (
      <EditOverlayItem
        viewer={viewer}
        image={image}
        registry={registry}
        editors={() => []}
        currentUser={{ id: 'user-1' }}
        drawing={{
          enabled: () => true,
          mode,
          draftPromotion: () => promotion,
          currentMode: mode,
          tool: () => 'rectangle',
          cancelVersion: version
        }}
        state={state}
        store={store} />
    ), container);
    flush();
    const svg = container.querySelector('svg')!;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 100, height: 100
    } as DOMRect);
    const send = (type: string, x: number, y: number) => {
      const event = Object.assign(new Event(type, { bubbles: true }), {
        clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0
      });
      svg.dispatchEvent(event);
      flush();
    };
    const click = (x: number, y: number) => {
      send('pointerdown', x, y);
      send('pointerup', x, y);
    };

    click(10, 10);
    const draft = store.getDrafts()[0]!;
    expect(draft.target).toMatchObject({ source: 'image-1', creator: { id: 'user-1' } });
    expect(events.at(-1)?.origin).toBe(Origin.LOCAL);
    send('pointermove', 60, 40);
    expect(store.getDraft(draft.draftId)?.target.selector).toMatchObject({
      type: 'RECTANGLE', geometry: { x: 10, y: 10, w: 50, h: 30 }
    });
    click(60, 40);
    if (promotion === 'controlled') {
      expect(store.getAnnotations()).toHaveLength(0);
      expect(store.isDraftCompleted(draft.draftId)).toBe(true);
      expect(events.at(-1)?.changes.drafts.completed?.[0]?.draftId).toBe(draft.draftId);
      click(20, 20);
      expect(store.getDraft(draft.draftId)).toBeDefined();
      store.promoteDraft(draft.draftId);
    }
    expect(store.getDrafts()).toHaveLength(promotion === 'controlled' ? 1 : 0);
    expect(store.getAnnotations()).toHaveLength(1);
    expect(events.at(-1)?.promotion).toEqual({ draftId: draft.draftId, annotation: store.getAnnotations()[0] });
    expect(events.some(event => event.changes.drafts.completed?.[0]?.draftId === draft.draftId)).toBe(true);
    expect(events.at(-1)?.changes.drafts.deleted?.[0]?.draftId).toBe(draft.draftId);
    if (promotion === 'auto' && !promoteInObserver)
      expect(state.selection.selected[0]?.id).toBe(store.getAnnotations()[0]?.id);

    if (promotion === 'auto') click(20, 20);
    const cancelled = store.getDrafts()[0]!;
    store.addDraft({
      draftId: 'remote',
      target: { selector: { type: 'POINT', geometry: { x: 1, y: 1, bounds: { minX: 1, minY: 1, maxX: 1, maxY: 1 } } } }
    }, Origin.REMOTE);
    setVersion(1);
    flush();
    expect(store.getDraft(cancelled.draftId)).toBeUndefined();
    expect(events.at(-1)?.changes.drafts.deleted?.[0]?.draftId).toBe(cancelled.draftId);
    expect(store.getDraft('remote')).toBeDefined();

    click(30, 30);
    const modeDraft = store.getDrafts().find(d => d.draftId !== 'remote')!;
    expect(modeDraft).toBeDefined();
    setMode('drag');
    flush();
    expect(store.getDraft(modeDraft.draftId)).toBeUndefined();
    expect(store.getDraft('remote')).toBeDefined();
    dispose();
    state.destroy();
  });
});
