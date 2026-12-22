import { createSignal } from 'solid-js';
import type OpenSeadragon from 'openseadragon';
import type { RuntimeDraftAnnotation, StoreChangeEvent } from '@annotorious/core';
import { isImageAnnotationTarget } from '@annotorious/core-image';
import type { ImageAnnotationStore, RuntimeImageAnnotation } from '@annotorious/core-image';
import { screenToViewportPoint } from '../utils/viewer-utils';

export interface RegisteredImage {

  source: string | undefined;

  tiledImage: OpenSeadragon.TiledImage;

}

export type ImageRegistry = ReturnType<typeof buildImageRegistry>['registry'];

type RegistryChangeListener = (
  reason: 'bounds' | 'registered' | 'removed' | 'order',
  source?: string
) => void;

export const isSourceLessDraft = (draft: RuntimeDraftAnnotation) =>
  isImageAnnotationTarget(draft.target) && draft.target.source === undefined;

export const buildImageRegistry = (
  viewer: OpenSeadragon.Viewer,
  store: ImageAnnotationStore<RuntimeImageAnnotation, RuntimeDraftAnnotation>
) => {
  const bySource = new Map<string, RegisteredImage>();
  const byImage = new Map<OpenSeadragon.TiledImage, string>();
  let onChange: RegistryChangeListener | undefined;

  // Image that was automatically registered from OSD - no source ID!
  let autoRegisteredImage: RegisteredImage | undefined;

  // The default image that source-less annotations are bound to
  let defaultImage: OpenSeadragon.TiledImage | undefined;

  let warnedMissingSource = false;
  let readyForDefault = false;
  let trackingSourceLessAnnotations = false;

  // Reactive tracker
  const [version, setVersion] = createSignal(0, { ownedWrite: true });

  const notifyChange: RegistryChangeListener = (reason, source) => {
    setVersion(value => value + 1);
    onChange?.(reason, source);
  }

  const onBoundsChange = (event: OpenSeadragon.TiledImageEvent) =>
    notifyChange('bounds', byImage.get(event.eventSource));

  const onRemoveItem = (event: OpenSeadragon.RemoveItemWorldEvent) => {
    if (viewer.world.getItemCount() === 0) readyForDefault = false;

    const source = byImage.get(event.item);

    if (autoRegisteredImage?.tiledImage === event.item) {
      autoRegisteredImage = undefined;
      event.item.removeHandler('bounds-change', onBoundsChange);
      notifyChange('removed');
    } else if (source !== undefined) {
      byImage.delete(event.item);
      bySource.delete(source);
      event.item.removeHandler('bounds-change', onBoundsChange);
      notifyChange('removed', source);
    } else {
      notifyChange('order');
    }
  }

  const onAddItem = () => notifyChange('order');

  const onItemIndexChange = () => notifyChange('order');

  viewer.world.addHandler('add-item', onAddItem);
  viewer.world.addHandler('remove-item', onRemoveItem);
  viewer.world.addHandler('item-index-change', onItemIndexChange);

  const register = (tiledImage: OpenSeadragon.TiledImage, source: string) => {
    if (!source.trim())
      throw new Error('Image source must be a non-empty string');

    if (tiledImage.viewer !== viewer)
      throw new Error('Cannot register a TiledImage from a different OpenSeadragon viewer');

    if (tiledImage.getRotation(true) !== 0)
      throw new Error('Rotated TiledImages are not supported');

    const existingImage = bySource.get(source);
    if (existingImage && existingImage.tiledImage !== tiledImage)
      throw new Error(`An image is already registered for source '${source}'`);

    const existingSource = byImage.get(tiledImage);
    if (existingSource && existingSource !== source)
      throw new Error(`This TiledImage is already registered as '${existingSource}'`);

    if (existingSource === source)
      return;

    if (autoRegisteredImage?.tiledImage === tiledImage) {
      autoRegisteredImage = undefined;
      tiledImage.removeHandler('bounds-change', onBoundsChange);
      notifyChange('removed');
    }

    bySource.set(source, { source, tiledImage });
    byImage.set(tiledImage, source);

    tiledImage.addHandler('bounds-change', onBoundsChange);

    notifyChange('registered', source);
  }

  const unregister = (source: string) => {
    const tiledImage = bySource.get(source)?.tiledImage;
    if (!tiledImage) return;

    bySource.delete(source);
    byImage.delete(tiledImage);

    tiledImage.removeHandler('bounds-change', onBoundsChange);

    notifyChange('removed', source);
  }

  const all = (): RegisteredImage[] => {
    version();
    const count = viewer.world.getItemCount();
    const images: RegisteredImage[] = [];

    for (let i = 0; i < count; i++) {
      const tiledImage = viewer.world.getItemAt(i);
      const source = byImage.get(tiledImage);

      if (source !== undefined)
        images.push(bySource.get(source)!);
      else if (count === 1 && autoRegisteredImage?.tiledImage === tiledImage)
        images.push(autoRegisteredImage);
    }

    return images;
  }

  const get = (source: string | undefined) => {
    version();
    return source === undefined
      ? viewer.world.getItemCount() === 1 ? autoRegisteredImage?.tiledImage : undefined
      : bySource.get(source)?.tiledImage;
  }

  const getSource = (tiledImage: OpenSeadragon.TiledImage) => byImage.get(tiledImage);

  // undefined identifies the auto-registred image, null means there is no unambiguous image.
  const resolveSource = (source: string | undefined): string | undefined | null => {
    version();
    if (source !== undefined) return source;

    const count = viewer.world.getItemCount();
    const image = count === 1 ? viewer.world.getItemAt(0) : undefined;

    const registered = image && (byImage.has(image) || autoRegisteredImage?.tiledImage === image);

    if (readyForDefault && registered && (!defaultImage || defaultImage === image)) {
      defaultImage = image;
      warnedMissingSource = false;
      return byImage.get(image);
    }

    if ((count > 1 || (image && defaultImage && defaultImage !== image)) && !warnedMissingSource) {
      console.warn('Annotations without a source cannot be assigned to this image; provide an explicit source.');
      warnedMissingSource = true;
    }

    return null;
  }

  const registerSingleImage = () => {
    if (viewer.world.getItemCount() !== 1) return;

    const image = viewer.world.getItemAt(0);
    if (byImage.has(image) || autoRegisteredImage?.tiledImage === image) return;

    if (image.getRotation(true) !== 0)
      throw new Error('Rotated TiledImages are not supported');

    autoRegisteredImage = { source: undefined, tiledImage: image };

    image.addHandler('bounds-change', onBoundsChange);
  }

  const onOpen = () => {
    readyForDefault = true;
    registerSingleImage();
    notifyChange('order');
  }

  const trackSourceLessAnnotations = ({ changes }: StoreChangeEvent<RuntimeImageAnnotation, RuntimeDraftAnnotation>) => {
    const { deleted, updated, drafts } = changes;

    const removedSourceLess = 
      deleted.some(annotation => annotation.target.source === undefined) ||
      updated.some(({ oldValue, newValue }) =>
        oldValue.target.source === undefined && newValue.target.source !== undefined) ||
      drafts.canceled.some(isSourceLessDraft) ||
      drafts.promoted.some(({ draft }) => isSourceLessDraft(draft)) ||
      drafts.updated?.some(({ oldValue, newValue }) =>
        isSourceLessDraft(oldValue) && !isSourceLessDraft(newValue));
    if (!removedSourceLess) return;

    const hasSourceLessAnnotations = store.getAnnotations().some(annotation => annotation.target.source === undefined);
    const hasSourceLessDrafts = store.getDrafts().some(isSourceLessDraft);
    if (!hasSourceLessAnnotations && !hasSourceLessDrafts)
      defaultImage = undefined;
  }

  const startAutoRegistration = () => {
    if (!trackingSourceLessAnnotations) {
      // Start after the index and render observers, which still need the old binding.
      store.observe(trackSourceLessAnnotations);
      trackingSourceLessAnnotations = true;
    }
    viewer.addHandler('open', onOpen);
    if (viewer.isOpen()) onOpen();
  }

  const getImageAt = (point: OpenSeadragon.Point): RegisteredImage | undefined => {
    const viewportPoint = screenToViewportPoint(viewer.viewport, point);

    for (let i = viewer.world.getItemCount() - 1; i >= 0; i--) {
      const tiledImage = viewer.world.getItemAt(i);
      const local = tiledImage.viewportToImageCoordinates(viewportPoint, true);
      const size = tiledImage.getContentSize();

      if (local.x >= 0 && local.y >= 0 && local.x <= size.x && local.y <= size.y) {
        const source = byImage.get(tiledImage);
        if (source !== undefined) return bySource.get(source);
        return viewer.world.getItemCount() === 1 && autoRegisteredImage?.tiledImage === tiledImage
          ? autoRegisteredImage : undefined;
      }
    }
  }

  const destroy = () => {
    if (trackingSourceLessAnnotations)
      store.unobserve(trackSourceLessAnnotations);

    viewer.removeHandler('open', onOpen);

    viewer.world.removeHandler('add-item', onAddItem);
    viewer.world.removeHandler('remove-item', onRemoveItem);
    viewer.world.removeHandler('item-index-change', onItemIndexChange);

    autoRegisteredImage?.tiledImage.removeHandler('bounds-change', onBoundsChange);

    byImage.forEach((_, tiledImage) => tiledImage.removeHandler('bounds-change', onBoundsChange));

    byImage.clear();
    bySource.clear();
  }

  return {
    registry: {
      all, destroy, get, getImageAt, getSource,
      register, resolveSource,
      startAutoRegistration, unregister
    },
    setOnChange: (listener: RegistryChangeListener) => { onChange = listener; }
  };
}
