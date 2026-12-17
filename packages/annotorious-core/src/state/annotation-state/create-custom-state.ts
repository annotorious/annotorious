import { atom } from 'nanostores';
import type { RuntimeAnnotation } from '../../model';
import type { AnnotationStore } from '../annotation-store';
import type { StoreChangeEvent } from '../annotation-store-observer';

export interface CustomStateChange<C> {

  id: string;

  value: C | undefined;

  removed: boolean;

}

export interface CustomState<C> {

  readonly current: ReadonlyMap<string, C>;

  get(id: string): C | undefined;

  set(id: string, value: C): void;

  remove(id: string): void;

  clear(): void;

  subscribe(listener: (values: ReadonlyMap<string, C>, oldValue?: ReadonlyMap<string, C>) => void): () => void;

  listen(listener: (change: CustomStateChange<C>) => void): () => void;

  destroy(): void;

}

export const createCustomState = <I extends RuntimeAnnotation, C = unknown>(
  store: Pick<AnnotationStore<I>, 'observe' | 'unobserve'>
) => {
  const values = atom<ReadonlyMap<string, C>>(new Map());
  const changes = atom<CustomStateChange<C> | undefined>(undefined);

  const set = (id: string, value: C) => {
    const current = values.get();
    if (current.has(id) && Object.is(current.get(id), value))
      return;

    const next = new Map(current);
    next.set(id, value);
    values.set(next);
    changes.set({ id, value, removed: false });
  }

  const listen = (listener: (change: CustomStateChange<C>) => void) =>
    changes.listen(change => {
      if (change)
        listener(change);
    });

  const remove = (id: string) => {
    const current = values.get();
    if (!current.has(id))
      return;

    const next = new Map(current);
    next.delete(id);
    values.set(next);
    changes.set({ id, value: undefined, removed: true });
  }

  const clear = () => {
    const current = values.get();
    if (current.size === 0)
      return;

    values.set(new Map());
    current.forEach((value, id) => changes.set({ id, value, removed: true }));
  }

  const onChange = ({ changes }: StoreChangeEvent<I>) =>
    (changes.deleted || []).forEach(({ id }) => remove(id));

  store.observe(onChange);

  return {
    get current() {
      return values.get();
    },
    get: (id: string) => values.get().get(id),
    set,
    remove,
    clear,
    subscribe: values.subscribe.bind(values),
    listen,
    destroy: () => store.unobserve(onChange)
  }

}
