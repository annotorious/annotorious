import { createMemo, createSignal, onCleanup } from 'solid-js';
import { createSelection, unionBounds } from '@annotorious/core-image';
import type { SelectionOverlayProps } from './selection-overlay';
import { getImageScreenLayout, getShapeParts, layoutToScreenPoint } from '../../utils';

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

    // Screen-aligned bounds of each (possibly rotated or flipped) shape bounds
    return unionBounds(items.map(({ bounds, layout }) => {
      const corners = [
        layoutToScreenPoint(layout, bounds.minX, bounds.minY),
        layoutToScreenPoint(layout, bounds.maxX, bounds.minY),
        layoutToScreenPoint(layout, bounds.maxX, bounds.maxY),
        layoutToScreenPoint(layout, bounds.minX, bounds.maxY)
      ];

      const xs = corners.map(([x]) => x);
      const ys = corners.map(([, y]) => y);

      return {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys)
      };
    }));
  });

  return { shapes, union };
}