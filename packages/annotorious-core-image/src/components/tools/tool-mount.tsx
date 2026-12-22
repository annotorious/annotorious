import { omit, onCleanup, Show, type Component } from 'solid-js';
import { dequal } from 'dequal/lite';
import type { RuntimeDraftAnnotation, User } from '@annotorious/core';
import type { DraftPromotion } from '../../annotorious-image-opts';
import type { Bounds, RuntimeImageAnnotation, RuntimeImageAnnotationTarget, Shape } from '../../model';
import { createSnapHelper, type Snapper } from '../../snapping';
import type { ImageAnnotationStore } from '../../state';
import type { DrawingToolProps } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';
import { createKeyPressed, SNAP_BYPASS_KEY } from '../utils';

import './tool-mount.css';


type Lifecycle = 'onStart' | 'onUpdate' | 'onCancel' | 'onComplete';

interface ToolComponentProps extends Omit<DrawingToolProps, Lifecycle | 'snap'> {

  component: Component<DrawingToolProps>;

  draftPromotion: DraftPromotion;

  selection: { setSelected(id: string): void };

  snapper?: Snapper | undefined;

  /** The annotations on the current image that may serve as snap targets. **/
  snapCandidates?: ((bounds: Bounds) => RuntimeImageAnnotationTarget[]) | undefined;
  
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  source?: string;

  user: User;

}

export const ToolMount = (
  props: Omit<ToolComponentProps, 'component' | 'opts'> & { tool: RegisteredTool }
) => {
  const toolProps = omit(props, 'tool');

  return (
    <Show when={props.tool} keyed>
      {Tool => <ToolComponent {...toolProps} opts={Tool.opts} component={Tool.component} />}
    </Show>
  )

}

const ToolComponent = (props: ToolComponentProps) => {
  const toolProps = omit(props,
    'component', 'draftPromotion', 'selection', 'snapper', 'snapCandidates', 'store', 'source', 'user');

  const bypassSnapping = createKeyPressed(SNAP_BYPASS_KEY);

  const snap = createSnapHelper({
    snapper: () => props.snapper,
    viewportScale: () => props.viewportScale,
    getIntersecting: bounds => props.snapCandidates?.(bounds) ?? [],
    enabled: () => !bypassSnapping()
  });

  let draftId: string | undefined;

  const getActiveDraft = () => {
    if (draftId === undefined) return undefined;

    const draft = props.store.getDraft(draftId);
    if (!draft) draftId = undefined;
    return draft;
  }

  const start = (shape: Shape) => {
    if (getActiveDraft())
      throw new Error('Cannot start a drawing while a draft is active');

    const draft = props.store.startDraft({
      target: {
        ...(props.source === undefined ? {} : { source: props.source }),
        selector: shape,
        creator: props.user,
        created: new Date().toISOString()
      }
    });

    draftId = draft.draftId;
  }

  const update = (shape: Shape) => {
    const draft = getActiveDraft();
    if (!draft) return;

    props.store.updateDraft({ ...draft, target: { ...draft.target, selector: shape } });
  }

  const cancel = () => {
    if (draftId === undefined) return;

    const id = draftId;
    draftId = undefined;
    props.store.cancelDraft(id);
  }

  const complete = (shape: Shape) => {
    const draft = getActiveDraft();
    if (!draft) return;

    // Forget the draft before emitting, so a host observer that reacts
    // synchronously to `completed` never sees this tool holding a stale ID
    draftId = undefined;

    if (!dequal(draft.target.selector, shape))
      props.store.updateDraft({ ...draft, target: { ...draft.target, selector: shape } });

    props.store.completeDraft(draft.draftId);

    if (props.draftPromotion === 'auto') {
      const annotation = props.store.promoteDraft(draft.draftId);
      props.selection.setSelected(annotation.id);
    }
  }

  onCleanup(cancel);

  return (
    <props.component
      {...toolProps}
      snap={snap}
      onStart={start}
      onUpdate={update}
      onCancel={cancel}
      onComplete={complete} />
  )
}