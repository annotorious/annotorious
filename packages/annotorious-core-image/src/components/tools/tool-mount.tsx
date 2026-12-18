import { omit, onCleanup, Show, type Component } from 'solid-js';
import type { RuntimeDraftAnnotation, User } from '@annotorious/core';
import type { ImageAnnotationStore } from '../../state';
import type { RuntimeImageAnnotation, Shape } from '../../model';
import type { DrawingToolProps } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';

import './tool-mount.css';

interface ToolMountProps extends Omit<DrawingToolProps, 'onStart' | 'onUpdate' | 'onCreate'> {

  tool: RegisteredTool;

  svg: SVGSVGElement;

  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;

  creator: User;

  source?: string;

  onCreate(annotation: RuntimeImageAnnotation): void;

}

export const ToolMount = (props: ToolMountProps) => {
  const toolProps = omit(props, 'tool', 'svg');

  return (
    <Show when={props.tool} keyed>
      {Tool => <ToolComponent {...toolProps} opts={Tool.opts} component={Tool.component} />}
    </Show>
  )

}

const ToolComponent = (props: Omit<ToolMountProps, 'tool' | 'svg'> & { component: Component<DrawingToolProps> }) => {
  const toolProps = omit(props, 'component', 'store', 'creator', 'source', 'onCreate', 'onCancel');

  let draftId: string | undefined;

  const cancel = () => {
    if (draftId === undefined) return;
    const id = draftId;
    draftId = undefined;
    props.store.deleteDraft(id);
    props.onCancel?.();
  }

  const start = (shape: Shape) => {
    if (draftId !== undefined)
      throw new Error('Cannot start a drawing while a draft is active');
    const id = crypto.randomUUID();
    if (props.store.getDraft(id))
      throw new Error(`Cannot add draft ${id} - exists already`);
    draftId = id;
    props.store.addDraft({
      draftId,
      target: {
        ...(props.source === undefined ? {} : { source: props.source }),
        selector: shape,
        creator: props.creator,
        created: new Date().toISOString()
      }
    });
  }

  const update = (shape: Shape) => {
    if (draftId === undefined)
      throw new Error('Cannot update a drawing without an active draft');
    const draft = props.store.getDraft(draftId);
    if (!draft)
      throw new Error(`Cannot update drawing draft ${draftId} - does not exist`);
    props.store.updateDraft({ ...draft, target: { ...draft.target, selector: shape } });
  }

  const complete = (shape: Shape) => {
    if (draftId === undefined) start(shape);
    else update(shape);
    if (draftId === undefined)
      throw new Error('Cannot complete a drawing without an active draft');
    const id = draftId;
    draftId = undefined;
    let annotation: RuntimeImageAnnotation;
    try {
      annotation = props.store.promoteDraft(id);
    } catch (error) {
      if (props.store.getDraft(id)) draftId = id;
      throw error;
    }
    props.onCreate(annotation);
  }

  onCleanup(cancel);

  return (
    <props.component {...toolProps} onStart={start} onUpdate={update} onCancel={cancel} onCreate={complete} />
  )

}