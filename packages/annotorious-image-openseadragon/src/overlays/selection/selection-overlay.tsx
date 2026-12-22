import type OpenSeadragon from 'openseadragon';
import { For, Show } from 'solid-js';
import type { AnnotationStateStore, RuntimeDraftAnnotation } from '@annotorious/core';
import { pointsToSVGPath } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import type { ImageRegistry } from '../../state';
import { layoutToSVGTransform } from '../../utils';
import { createSelectionGeometry } from './create-selection-geometry';

export interface SelectionOverlayProps<E> {

  viewer: OpenSeadragon.Viewer;
  
  images: ImageRegistry;
  
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>;
  
  state: AnnotationStateStore<RuntimeImageAnnotation, E>;

}

export const SelectionOverlay = <E,>(props: SelectionOverlayProps<E>) => {
  const { shapes, union } = createSelectionGeometry(props);

  return (
    <svg class="a9s-osd-selection-layer">
      <Show when={union()} keyed>
        {bounds => (
          <>
            <rect class="a9s-union-bg" x={bounds.minX} y={bounds.minY}
              width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY} />
            <rect class="a9s-union-fg" x={bounds.minX} y={bounds.minY}
              width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY} />
          </>
        )}
      </Show>

      <For each={shapes()}>
        {item => (
          <g transform={layoutToSVGTransform(item.layout)}>
            <For each={item.parts}>
              {part => (
                <>
                  <Show when={part.polygon}>
                    {polygon => <path class="a9s-selected-fill" fill-rule="evenodd"
                      d={polygon().map(ring => pointsToSVGPath(ring)).join(' ')} />}
                  </Show>
                  <For each={part.paths}>
                    {path => <path class="a9s-selected-stroke" d={pointsToSVGPath(path, false)} />}
                  </For>
                </>
              )}
            </For>
            <Show when={item.annotation.target.selector.type === 'POINT'}>
              <circle class="a9s-selected-point"
                cx={item.bounds.minX} cy={item.bounds.minY} r={4 / (item.layout.scale || 1)} />
            </Show>
          </g>
        )}
      </For>
    </svg>
  )
  
}
