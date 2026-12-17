import { createMemo, createSignal, onCleanup } from 'solid-js';
import { createSelection, unionBounds } from '@annotorious/core-image';
import type { SelectionOverlayProps } from './selection-overlay';
import { getImageScreenLayout, getShapeParts } from '../../utils';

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
      if (!annotation) return [];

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

    return unionBounds(items.map(({ bounds, layout }) => ({
      minX: layout.left + bounds.minX * layout.scale,
      minY: layout.top + bounds.minY * layout.scale,
      maxX: layout.left + bounds.maxX * layout.scale,
      maxY: layout.top + bounds.maxY * layout.scale
    })));
  });

  return { shapes, union };
}