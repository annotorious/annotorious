import type OpenSeadragon from 'openseadragon';
import { createMemo, createSignal, onCleanup } from 'solid-js';
import { getImageScreenLayout } from '../utils';

export const createImageScreenLayout = (
  viewer: OpenSeadragon.Viewer,
  image: OpenSeadragon.TiledImage
) => {
  const [version, setVersion] = createSignal(0, { ownedWrite: true });

  const onChange = () => setVersion(value => value + 1);

  viewer.addHandler('update-viewport', onChange);
  
  image.addHandler('bounds-change', onChange);

  onCleanup(() => {
    viewer.removeHandler('update-viewport', onChange);
    image.removeHandler('bounds-change', onChange);
  });

  return createMemo(() => {
    version();
    return getImageScreenLayout(image);
  });
}
