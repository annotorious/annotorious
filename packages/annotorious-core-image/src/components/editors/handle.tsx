import { createSignal, Show } from 'solid-js';
import { isTouch } from '../utils';

interface HandleProps {

  x: number;

  y: number;

  scale: number;

  selected?: boolean;

  class?: string;

  style?: string | undefined;

  onDblClick?(evt: MouseEvent): void;

  onPointerEnter?(evt: PointerEvent): void;

  onPointerLeave?(evt: PointerEvent): void;

  onPointerDown?(evt: PointerEvent): void;

  onPointerUp?(evt: PointerEvent): void;

}

export const Handle = (props: HandleProps) => {
  const [touched, setTouched] = createSignal(false);

  const handleRadius = () => 4 / props.scale;

  const onPointerDown = (evt: PointerEvent) => {
    if (evt.pointerType === 'touch')
      setTouched(true);

    props.onPointerDown?.(evt);
  }

  const onPointerUp = (evt: PointerEvent) => {
    setTouched(false);
    props.onPointerUp?.(evt);
  }

  return isTouch ? (
    <g class="a9s-touch-handle">
      <circle
        class={['a9s-touch-halo', { touched: touched() }]}
        cx={props.x}
        cy={props.y}
        r={handleRadius() * 10} />

      <circle
        class="a9s-handle-buffer"
        cx={props.x}
        cy={props.y}
        r={handleRadius() + 10 / props.scale}
        role="button"
        tabindex="0"
        onDblClick={evt => props.onDblClick?.(evt)}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp} />

      <circle
        class="a9s-handle-dot"
        style={props.style}
        cx={props.x}
        cy={props.y}
        r={handleRadius() + 2 / props.scale} />
    </g>
  ) : (
    <g class={['a9s-handle', props.class]}>
      <circle
        class="a9s-handle-buffer"
        cx={props.x}
        cy={props.y}
        r={handleRadius() + 6 / props.scale}
        role="button"
        tabindex="0"
        onDblClick={evt => props.onDblClick?.(evt)}
        onPointerEnter={evt => props.onPointerEnter?.(evt)}
        onPointerLeave={evt => props.onPointerLeave?.(evt)}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp} />

      <Show when={props.selected}>
        <circle
          class="a9s-handle-selected"
          cx={props.x}
          cy={props.y}
          r={handleRadius() + 8 / props.scale} />
      </Show>

      <circle
        class={['a9s-handle-dot', { selected: props.selected }]}
        style={props.style}
        cx={props.x}
        cy={props.y}
        r={handleRadius()} />
    </g>
  );
}