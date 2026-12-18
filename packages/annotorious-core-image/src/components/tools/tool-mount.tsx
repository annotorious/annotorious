import { omit, onCleanup, Show, type Component } from 'solid-js';
import type { DrawingToolProps } from './drawing-tool';
import type { RegisteredTool } from './tool-registry';

import './tool-mount.css';

interface ToolMountProps extends DrawingToolProps {

  tool: RegisteredTool;

  svg: SVGSVGElement;

}

export const ToolMount = (props: ToolMountProps) => {
  const toolProps = omit(props, 'tool', 'svg');

  return (
    <Show when={props.tool} keyed>
      {Tool => <ToolComponent {...toolProps} opts={Tool.opts} component={Tool.component} />}
    </Show>
  )

}

const ToolComponent = (props: DrawingToolProps & { component: Component<DrawingToolProps> }) => {
  const toolProps = omit(props, 'component');

  onCleanup(() => props.onCancel?.());

  return (
    <props.component {...toolProps} />
  )

}