import { createSignal, For } from 'solid-js';
import type { AnyImageAnnotator } from '@annotorious/core-image';
import type { MountedPresenceState } from '../state';
import { createElementSize } from './create-element-size';
import { createPresenceTargets } from './create-presence-targets';
import { PresenceMarker } from './presence-marker';

interface PresenceLayerProps {

  anno: AnyImageAnnotator;

  presence: Pick<MountedPresenceState, 'subscribe'>;

}

export const PresenceLayer = (props: PresenceLayerProps) => {
  const [layer, setLayer] = createSignal<HTMLElement>();

  const size = createElementSize(layer);

  const targets = createPresenceTargets(props.anno, props.presence);

  return (
    <div ref={setLayer} class="a9s-presence-layer" aria-hidden="true">
      <For each={targets()} keyed={target => target.id}>
        {target => <PresenceMarker anno={props.anno} target={target()} view={size()} />}
      </For>
    </div>
  )

}
