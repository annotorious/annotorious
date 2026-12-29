import { omit, onCleanup, Show, type Component } from 'solid-js';
import { dequal } from 'dequal/lite';
import type { RuntimeDraftAnnotation, User } from '@annotorious/core';
import type { DraftPromotion } from '../../annotorious-image-opts';
import type { RuntimeImageAnnotation, Shape } from '../../model';
import type { ImageAnnotationStore } from '../../state';
import type { DrawingToolProps } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';

import './tool-mount.css';


type Lifecycle = 'onStart' | 'onUpdate' | 'onCancel' | 'onComplete';

interface ToolComponentProps extends Omit<DrawingToolProps, Lifecycle> {

  component: Component<DrawingToolProps>;

  draftPromotion: DraftPromotion;

  selection: { setSelected(id: string): void };
  
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  source?: string;

  user: User;

  /**
   * Reports the draft the tool is currently drawing, or undefined when it is
   * done. The tool renders this draft itself, so that the host can skip it.
   */
  onChangeDraft?(draftId: string | undefined): void;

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
    'component', 'draftPromotion', 'selection', 'store', 'source', 'user', 'onChangeDraft');

  let draftId: string | undefined;

  const setDraftId = (id: string | undefined) => {
    draftId = id;
    props.onChangeDraft?.(id);
  }

  const getActiveDraft = () => {
    if (draftId === undefined) return undefined;

    const draft = props.store.getDraft(draftId);
    if (!draft) setDraftId(undefined);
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

    setDraftId(draft.draftId);
  }

  const update = (shape: Shape) => {
    const draft = getActiveDraft();
    if (!draft) return;

    props.store.updateDraft({ ...draft, target: { ...draft.target, selector: shape } });
  }

  const cancel = () => {
    if (draftId === undefined) return;

    const id = draftId;
    setDraftId(undefined);
    props.store.cancelDraft(id);
  }

  const complete = (shape: Shape) => {
    const draft = getActiveDraft();
    if (!draft) return;

    // Forget the draft before emitting, so a host observer that reacts
    // synchronously to `completed` never sees this tool holding a stale ID
    setDraftId(undefined);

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
      onStart={start}
      onUpdate={update}
      onCancel={cancel}
      onComplete={complete} />
  )
}