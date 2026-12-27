import { describe, expect, it } from 'vitest';
import type { Annotator, SelectedItem } from '@annotorious/core';
import { createSnapshotStore } from '../src/hooks/internal/use-annotator-snapshot';
import { createSelectionSource, EMPTY_SELECTION } from '../src/hooks/use-selection';

/** A fake annotator with a mutable selection, and observable store updates. */
const createSelectableAnnotator = () => {
  const annotations = new Map([['a1', { id: 'a1', v: 1 }], ['a2', { id: 'a2', v: 1 }]]);

  let selected: SelectedItem[] = [];
  const selectionListeners = new Set<() => void>();
  const storeObservers = new Set<() => void>();

  const annotator = {
    getAnnotationById: (id: string) => {
      const a = annotations.get(id);
      return a ? { ...a } : undefined;
    },
    store: {
      observe: (fn: () => void) => storeObservers.add(fn),
      unobserve: (fn: () => void) => storeObservers.delete(fn)
    },
    state: {
      selection: {
        get selected() { return selected },
        event: null,
        listen: (fn: () => void) => {
          selectionListeners.add(fn);
          return () => selectionListeners.delete(fn);
        }
      }
    }
  } as unknown as Annotator;

  return {
    annotator,
    select: (...ids: string[]) => {
      selected = ids.map(id => ({ id, editable: true }));
      selectionListeners.forEach(fn => fn());
    },
    update: (id: string, v: number) => {
      annotations.set(id, { id, v });
      storeObservers.forEach(fn => fn());
    }
  };
}

const ids = (items: { annotation: unknown }[]) => items.map(i => (i.annotation as { id: string }).id);

describe('useSelection: previous', () => {

  it('holds the selection before the most recent selection change', () => {
    const { annotator, select, update } = createSelectableAnnotator();

    const store = createSnapshotStore(createSelectionSource(annotator), EMPTY_SELECTION);
    store.subscribe(() => {});

    expect(store.getSnapshot()).toEqual({ selected: [], previous: [] });

    select('a1');
    expect(ids(store.getSnapshot().selected)).toEqual(['a1']);
    expect(ids(store.getSnapshot().previous)).toEqual([]);

    select('a2');
    expect(ids(store.getSnapshot().selected)).toEqual(['a2']);
    expect(ids(store.getSnapshot().previous)).toEqual(['a1']);

    // An update to the selected annotation is not a selection change
    update('a2', 2);
    expect(store.getSnapshot().selected[0]?.annotation).toEqual({ id: 'a2', v: 2 });
    expect(ids(store.getSnapshot().previous)).toEqual(['a1']);

    select();
    expect(ids(store.getSnapshot().selected)).toEqual([]);
    expect(ids(store.getSnapshot().previous)).toEqual(['a2']);
  });

});
