import { omit, Show, type Component } from 'solid-js';
import type { RuntimeDraftAnnotation, User } from '@annotorious/core';
import type { RuntimeImageAnnotation, Shape } from '../../model';
import type { ImageAnnotationStore } from '../../state';
import type { DrawingToolProps } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';

import './tool-mount.css';

interface ToolComponentProps extends DrawingToolProps {

  component: Component<DrawingToolProps>;
  
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  source?: string;

  user: User;

}

export const ToolMount = (props: ToolComponentProps & { tool: RegisteredTool }) => {
  const toolProps = omit(props, 'tool');

  return (
    <Show when={props.tool} keyed>
      {Tool => <ToolComponent {...toolProps} opts={Tool.opts} component={Tool.component} />}
    </Show>
  )

}

const ToolComponent = (props: ToolComponentProps) => {
  const toolProps = omit(props, 
    'component', 
    'store', 
    'source', 
    'user', 
    'onStart',
    'onUpdate',
    'onCancel',
    'onComplete');

  let draftId: string | undefined;

  const start = (shape: Shape) => {
    if (draftId !== undefined)
      throw new Error('Cannot start a drawing while a draft is active');

    draftId = crypto.randomUUID();

    props.store.startDraft({
      draftId,
      target: {
        ...(props.source === undefined ? {} : { source: props.source }),
        selector: shape,
        creator: props.user,
        created: new Date().toISOString()
      }
    });
  }

  const update = (shape: Shape) => {
    if (draftId === undefined)
      throw new Error('Cannot update a drawing without an active draft');

    const draft = props.store.getDraft(draftId);
    if (!draft)
      throw new Error(`Cannot update missing drawing draft ${draftId}`);

    props.store.updateDraft({ ...draft, target: { ...draft.target, selector: shape } });
  }

  const cancel = () => {
    if (draftId === undefined) return;

    const id = draftId;
    draftId = undefined;

    props.store.cancelDraft(id);
  }

  const complete = (shape: Shape) => {
    if (draftId === undefined)
      throw new Error(`Cannot complete missing draft ${draftId}`);

    update(shape);

    const id = draftId;
    draftId = undefined;

    props.store.completeDraft(id);
  }

  return (
    <props.component 
      {...toolProps} 
      onStart={start} 
      onUpdate={update} 
      onCancel={cancel}
      onComplete={complete} />
  )

}