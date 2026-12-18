// @vitest-environment jsdom
import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { createImageAnnotationStore } from '../../../src/state';
import { IdentityTransform } from '../../../src/components';
import { ToolMount } from '../../../src/components/tools/tool-mount';
import type { DrawingToolProps } from '../../../src/components/tools/drawing-tool';
import type { Shape } from '../../../src/model';
import { describe, expect, it, vi } from 'vitest';

const point = (x: number): Shape => ({
  type: 'POINT',
  geometry: { x, y: 10, bounds: { minX: x, minY: 10, maxX: x, maxY: 10 } }
});

const setup = () => {
  const store = createImageAnnotationStore();
  const onComplete = vi.fn((draftId: string) => { store.promoteDraft(draftId); });
  const onCancel = vi.fn();
  let tool!: DrawingToolProps;
  const container = document.createElement('div');
  const dispose = render(() => (
    <ToolMount
      svg={document.createElementNS('http://www.w3.org/2000/svg', 'svg')}
      tool={{ component: props => { tool = props; return null; } }}
      drawingMode="click"
      transform={IdentityTransform}
      viewportScale={1}
      addEventListener={() => {}}
      store={store}
      source="image"
      currentUser={{ id: 'user' }}
      onComplete={onComplete}
      onCancel={onCancel} />
  ), container);
  flush();
  return { store, tool, onComplete, onCancel, dispose };
};

describe('tool mount draft lifecycle', () => {
  it('promotes the final shape and does not cancel it on unmount', () => {
    const { store, tool, onComplete, onCancel, dispose } = setup();
    tool.onStart!(point(1));
    const draft = store.getDrafts()[0]!;
    expect(draft.target).toMatchObject({ creator: { id: 'user' }, source: 'image', selector: point(1) });
    tool.onUpdate!(point(2));
    expect(store.getDraft(draft.draftId)?.target.selector).toEqual(point(2));
    tool.onCreate(point(3));
    expect(store.getDrafts()).toEqual([]);
    expect(store.getAnnotations()[0]?.target.selector).toEqual(point(3));
    expect(onComplete).toHaveBeenCalledWith(draft.draftId);
    dispose();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancels an active draft once, including on unmount', () => {
    const { store, tool, onComplete, onCancel, dispose } = setup();
    tool.onStart!(point(1));
    tool.onCancel!();
    expect(store.getDrafts()).toEqual([]);
    expect(onCancel).toHaveBeenCalledOnce();
    tool.onStart!(point(2));
    dispose();
    expect(store.getDrafts()).toEqual([]);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('does not cancel when promotion synchronously unmounts the tool', () => {
    const { store, tool, onCancel, dispose } = setup();
    tool.onStart!(point(1));
    store.observe(event => { if (event.promotion) dispose(); });
    tool.onCreate(point(2));
    expect(store.getAnnotations()).toHaveLength(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('continues to support tools that only report a completed shape', () => {
    const { store, tool, onComplete, onCancel, dispose } = setup();
    tool.onCreate(point(1));
    expect(store.getDrafts()).toEqual([]);
    expect(onComplete).toHaveBeenCalledOnce();
    expect(store.getAnnotations()[0]?.target.selector).toEqual(point(1));
    dispose();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('keeps a failed promotion available for cancellation', () => {
    const { store, tool, onCancel, dispose } = setup();
    tool.onStart!(point(1));
    vi.spyOn(store, 'promoteDraft').mockImplementation(() => { throw new Error('promotion failed'); });
    expect(() => tool.onCreate(point(2))).toThrow('promotion failed');
    expect(store.getDrafts()).toHaveLength(1);
    dispose();
    expect(store.getDrafts()).toEqual([]);
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('does not cancel a completed draft when the tool unmounts', () => {
    const { store, tool, onComplete, onCancel, dispose } = setup();
    onComplete.mockImplementation(id => { store.completeDraft(id); });
    tool.onStart!(point(1));
    tool.onCreate(point(2));
    const draft = store.getDrafts()[0]!;
    dispose();
    expect(store.getDraft(draft.draftId)).toEqual(draft);
    expect(store.isDraftCompleted(draft.draftId)).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('retains a completed draft if the completion handler throws', () => {
    const { store, tool, onComplete, onCancel, dispose } = setup();
    onComplete.mockImplementation(id => {
      store.completeDraft(id);
      throw new Error('completion failed');
    });
    tool.onStart!(point(1));
    expect(() => tool.onCreate(point(2))).toThrow('completion failed');
    const draftId = store.getDrafts()[0]!.draftId;
    dispose();
    expect(store.getDraft(draftId)).toBeDefined();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
