import { createMemo, createSignal, onCleanup } from 'solid-js';
import { createSelection, isImageAnnotation, unionBounds } from '@annotorious/core-image';
import type { SelectionOverlayProps } from './selection-overlay';
import { getImageScreenLayout, getShapeParts, layoutToScreenBounds } from '../../utils';

export const createSelectionGeometry = <E,>(props: SelectionOverlayProps<E>) => {
  const selected = createSelection(props.state);

  const [version, setVersion] = createSignal(0, { ownedWrite: true });
  const refresh = () => setVersion(value => value + 1);

  props.store.observe(refresh);

  props.viewer.addHandler('update-viewport', refresh);

  onCleanup(() => {
    props.store.unobserve(refresh);
    props.viewer.removeHandler('update-viewport', refresh);
  });

  const shapes = createMemo(() => {
    version();
    props.images.all();

    if (selected().length < 2) return [];

    return selected().flatMap(({ id }) => {
      const annotation = props.store.getAnnotation(id);
      if (!annotation || !isImageAnnotation(annotation)) return [];

      const source = props.images.resolveSource(annotation.target.source);

      const image = source === null ? undefined : props.images.get(source);
      if (!image) return [];

      const layout = getImageScreenLayout(image);
      const bounds = annotation.target.selector.geometry.bounds;
      const parts = getShapeParts(annotation.target.selector);

      return [{ annotation, layout, bounds, parts }];
    });
  });

  const union = createMemo(() => {
    const items = shapes();
    if (!items.length) return undefined;

    // Screen-aligned bounds of each (possibly rotated or flipped) shape bounds
    return unionBounds(items.map(({ bounds, layout }) => layoutToScreenBounds(layout, bounds)));
  });

  return { shapes, union };
}