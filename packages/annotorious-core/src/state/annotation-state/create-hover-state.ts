import { atom } from 'nanostores';
import type { RuntimeAnnotation } from '../../model';
import type { AnnotationStore } from '../annotation-store';
import type { StoreChangeEvent } from '../annotation-store-observer';

export type HoverState<T extends RuntimeAnnotation> = ReturnType<typeof createHoverState<T>>;

export const createHoverState = <T extends RuntimeAnnotation>(
  store: Pick<AnnotationStore<T>, 'observe' | 'unobserve'>
) => {
  const hovered = atom<string | null>(null);

  const onChange = ({ changes }: StoreChangeEvent<T>) => {
    const current = hovered.get();
    if (current && changes.deleted?.some(annotation => annotation.id === current))
      hovered.set(null);
  };

  store.observe(onChange);

  return { 
    get current() { return hovered.get() },
    subscribe: hovered.subscribe.bind(hovered), 
    listen: hovered.listen.bind(hovered),
    set: hovered.set.bind(hovered),
    destroy: () => store.unobserve(onChange)
  };

}
