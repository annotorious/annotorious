// @vitest-environment jsdom
import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeDraftAnnotation } from '@annotorious/core';
import {
  IdentityTransform,
  ToolMount,
  type DrawingToolProps,
  type RegisteredTool
} from '../../../src/components';
import type { DraftPromotion } from '../../../src/annotorious-image-opts';
import type { Rectangle, RuntimeImageAnnotation } from '../../../src/model';
import { createImageAnnotationStore } from '../../../src/state';

const rectangle = (w = 10): Rectangle => ({
  type: 'RECTANGLE',
  geometry: { x: 0, y: 0, w, h: 10, bounds: { minX: 0, minY: 0, maxX: w, maxY: 10 } }
});

let dispose: (() => void) | undefined;

const unmount = () => {
  dispose?.();
  dispose = undefined;
}

afterEach(unmount);

const setup = (draftPromotion: DraftPromotion = 'auto') => {
  const store = createImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>();
  const onChangeDraft = vi.fn();

  // A stub tool that hands us its lifecycle callbacks
  let tool!: DrawingToolProps;

  const registered: RegisteredTool = {
    component: props => { tool = props; return null; }
  };

  dispose = render(() => (
    <ToolMount
      tool={registered}
      drawingMode="drag"
      transform={IdentityTransform}
      viewportScale={1}
      addEventListener={() => {}}
      draftPromotion={draftPromotion}
      store={store}
      selection={{ setSelected: () => {} }}
      user={{ id: 'alice' }}
      onChangeDraft={onChangeDraft} />
  ), document.body);

  flush();

  return { onChangeDraft, store, tool };
}

describe('ToolMount', () => {
  it.each(['auto', 'controlled'] as const)('reports the active draft until completion (%s)', promotion => {
    const { onChangeDraft, store, tool } = setup(promotion);
    expect(onChangeDraft).not.toHaveBeenCalled();

    tool.onStart(rectangle());
    const { draftId } = store.getDrafts()[0]!;
    expect(onChangeDraft.mock.calls).toEqual([[draftId]]);

    tool.onUpdate(rectangle(20));
    expect(onChangeDraft).toHaveBeenCalledTimes(1);

    tool.onComplete(rectangle(20));
    expect(onChangeDraft.mock.calls).toEqual([[draftId], [undefined]]);
    expect(store.getDrafts()).toHaveLength(promotion === 'auto' ? 0 : 1);
  });

  it('reports when drawing is cancelled', () => {
    const { onChangeDraft, store, tool } = setup();

    tool.onStart(rectangle());
    tool.onCancel();

    expect(onChangeDraft).toHaveBeenLastCalledWith(undefined);
    expect(store.getDrafts()).toHaveLength(0);
  });

  it('reports when the tool is unmounted while drawing', () => {
    const { onChangeDraft, store, tool } = setup();

    tool.onStart(rectangle());
    unmount();

    expect(onChangeDraft).toHaveBeenLastCalledWith(undefined);
    expect(store.getDrafts()).toHaveLength(0);
  });
});
