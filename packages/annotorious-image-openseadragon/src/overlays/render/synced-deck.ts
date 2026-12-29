import { Deck } from '@deck.gl/core';
import type { OrientedOrthographicView } from './oriented-orthographic-view';

/**
 * Deck that can paint camera changes immediately, in the same frame as OSD.
 *
 * As of v10, every `setProps` call marks all layers as needing an update. A plain
 * `redraw()` paints the new camera, but leaves that update pending. Deck then runs it in
 * its next animation frame, and paints the same picture a second time. That doubles the
 * GPU load while panning and zooming.
 */
export class SyncedDeck extends Deck<OrientedOrthographicView> {

  /** Applies pending layer updates first, so that there's nothing left to repaint **/
  redrawSynced() {
    this.layerManager?.updateLayers();
    this.redraw();
  }

}
