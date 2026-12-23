import type OpenSeadragon from 'openseadragon';

export type TileSources = OpenSeadragon.Options['tileSources'];

type ReplaceableViewer = Pick<OpenSeadragon.Viewer, 'addTiledImage' | 'viewport' | 'world'>;

/**
 * Replaces all images in the viewer's world, without re-creating the viewer. 
 * (Re-creating is slow, risks race conditions, and breaks plugins attached 
 * to the viewer.) The annotator follows along through the world's 
 * add-item/remove-item events. Ported from v3.
 */
export const replaceTileSources = (viewer: ReplaceableViewer, tileSources: TileSources) => {
  viewer.world.removeAll();

  if (!tileSources) return;

  const sources: unknown[] = Array.isArray(tileSources) ? tileSources : [tileSources];

  sources.forEach((tileSource, index) => {
    // Nested notation: { tileSource, ...imageOptions }
    // https://github.com/openseadragon/openseadragon/issues/2659#issuecomment-2583944426
    const spec = typeof tileSource === 'object' && tileSource !== null && 'tileSource' in tileSource
      ? tileSource 
      : { tileSource };

    viewer.addTiledImage({
      ...spec,
      index,
      success: () => {
        if (index === 0) viewer.viewport.goHome();
      }
    } as OpenSeadragon.TileSourceSpecifier);
  });
}
