import { render } from '@solidjs/web';
import type { AnyImageAnnotator } from '@annotorious/core-image';
import { PresenceLayer } from './layer/presence-layer';
import { mountPresenceState, type MountedPresenceState, type PresenceStateOptions } from './state';

import './presence.css';

/** With OpenSeadragon, the layer goes below the viewer's own controls **/
const getLayerParent = (anno: AnyImageAnnotator): HTMLElement =>
  (anno as { viewer?: { canvas: HTMLElement } }).viewer?.canvas ?? anno.element;

/**
 * Shows which annotations other users have selected, and which shapes they are drawing. Works 
 * with all image annotators.
 */
export const PresencePlugin = (
  anno: AnyImageAnnotator,
  opts: PresenceStateOptions
): MountedPresenceState => {
  const presence = mountPresenceState(anno, opts);

  const container = document.createElement('div');
  getLayerParent(anno).appendChild(container);

  const disposeLayer = render(() => <PresenceLayer anno={anno} presence={presence} />, container);

  const destroy = () => {
    disposeLayer();
    container.remove();
    presence.destroy();
  }

  return { ...presence, destroy };
}
