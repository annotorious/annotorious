import { createMemo, For, Show } from 'solid-js';
import { unionBounds, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { ShapeElement } from './shapes';

interface SelectionOverlayProps {

  selected: RuntimeImageAnnotation[];

  viewportScale: number;

}

/**
 * Highlights a multi-selection: outlines each selected shape and draws the
 * union bounding box around all of them.
 */
export const SelectionOverlay = (props: SelectionOverlayProps) => {
  const union = createMemo(() => props.selected.length > 1
    ? unionBounds(props.selected.map(a => a.target.selector.geometry.bounds))
    : undefined);

  return (
    <g class="a9s-selection">
      <For each={props.selected}>
        {annotation => (
          <ShapeElement
            shape={annotation.target.selector}
            class="a9s-selected-outline"
            viewportScale={props.viewportScale} />
        )}
      </For>

      <Show when={union()}>
        {bounds => (
          <>
            <rect
              class="a9s-union-bg"
              x={bounds().minX}
              y={bounds().minY}
              width={bounds().maxX - bounds().minX}
              height={bounds().maxY - bounds().minY} />

            <rect
              class="a9s-union-fg"
              x={bounds().minX}
              y={bounds().minY}
              width={bounds().maxX - bounds().minX}
              height={bounds().maxY - bounds().minY} />
          </>
        )}
      </Show>
    </g>
  )

}
