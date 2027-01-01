import { useEffect, useState } from 'react';
import OpenSeadragon from 'openseadragon';
import { useAnnotator } from '../../src';
import type { OpenSeadragonAnnotator } from '../../src/image-openseadragon';

export const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';

const FIRST_SOURCE = 'image-1';
const SECOND_SOURCE = 'image-2';

export interface PlaygroundImage {

  source: string;

  tiledImage: OpenSeadragon.TiledImage;

}

/** Zooms out to show all images **/
export const fitImages = (viewer: OpenSeadragon.Viewer) => {
  const count = viewer.world.getItemCount();
  if (count === 0) return;

  const { x, y } = viewer.world.getItemAt(0).getContentSize();
  viewer.viewport.fitBounds(new OpenSeadragon.Rect(0, 0, count > 1 ? 2.2 : 1, y / x), true);
}

/** 
 * Registers the viewer's image with the annotator, and 
 * adds or removes a second image next to it.
 */
export const useImages = (onChangeStatus: (status: string) => void) => {
  const anno = useAnnotator<OpenSeadragonAnnotator>();

  const [first, setFirst] = useState<PlaygroundImage>();

  const [second, setSecond] = useState<PlaygroundImage>();

  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    if (!anno) return;

    const { viewer } = anno;

    const onOpen = () => {
      const tiledImage = viewer.world.getItemAt(0);
      anno.registerImage(tiledImage, FIRST_SOURCE);
      setFirst({ source: FIRST_SOURCE, tiledImage });
      onChangeStatus('');
    }

    const onOpenFailed = (event: OpenSeadragon.OpenFailedEvent) =>
      onChangeStatus(`Image failed to load: ${event.message}`);

    viewer.addHandler('open', onOpen);
    viewer.addHandler('open-failed', onOpenFailed);

    if (viewer.isOpen()) onOpen();

    return () => {
      viewer.removeHandler('open', onOpen);
      viewer.removeHandler('open-failed', onOpenFailed);
      setFirst(undefined);
      setSecond(undefined);
      setIsAdding(false);
    };
  }, [anno, onChangeStatus]);

  const addSecond = () => {
    if (!anno) return;

    setIsAdding(true);
    onChangeStatus('Adding second image…');

    anno.viewer.addTiledImage({
      tileSource: IMAGE,
      x: 1.2,
      y: 0,
      width: 1,
      success: event => {
        const tiledImage = (event as unknown as { item: OpenSeadragon.TiledImage }).item;
        anno.registerImage(tiledImage, SECOND_SOURCE);
        setSecond({ source: SECOND_SOURCE, tiledImage });
        setIsAdding(false);
        onChangeStatus('');
        fitImages(anno.viewer);
      },
      error: error => {
        setIsAdding(false);
        onChangeStatus(`Second image failed to load: ${(error as unknown as Error).message}`);
      }
    });
  }

  const removeSecond = () => {
    if (!anno || !second) return;

    anno.viewer.world.removeItem(second.tiledImage);
    setSecond(undefined);
    onChangeStatus('');
    fitImages(anno.viewer);
  }

  return {
    images: [first, second].filter(image => image !== undefined),
    hasSecond: second !== undefined,
    isAdding,
    isReady: first !== undefined,
    toggleSecond: second ? removeSecond : addSecond
  };
}
