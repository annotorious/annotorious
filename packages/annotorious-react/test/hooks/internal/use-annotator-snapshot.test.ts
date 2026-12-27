import { describe, expect, it } from 'vitest';
import { createSnapshotStore, type SnapshotSource } from '../../../src/hooks/internal/use-annotator-snapshot';

const createSource = (initial: number[]) => {
  let value = initial;
  let listener: (() => void) | undefined;
  let reads = 0;

  const source: SnapshotSource<number[]> = {
    subscribe: onChange => {
      listener = onChange;
      return () => { listener = undefined; };
    },
    read: () => {
      reads++;
      return [...value]; // Fresh copy on every read, like vanilla getters
    }
  };

  return {
    source,
    set: (next: number[]) => { value = next; listener?.(); },
    get reads() { return reads }
  };
}

const sameNumbers = (a: number[], b: number[]) =>
  a.length === b.length && a.every((n, i) => n === b[i]);

describe('createSnapshotStore', () => {

  it('returns the same reference until the source notifies a change', () => {
    const { source, set } = createSource([1, 2]);
    const store = createSnapshotStore(source, []);
    store.subscribe(() => {});

    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);

    set([1, 2, 3]);
    const second = store.getSnapshot();
    expect(second).not.toBe(first);
    expect(second).toEqual([1, 2, 3]);
  });

  it('re-reads lazily, once per change', () => {
    const fake = createSource([1]);
    const store = createSnapshotStore(fake.source, []);
    store.subscribe(() => {});

    store.getSnapshot();
    store.getSnapshot();
    expect(fake.reads).toBe(1);

    fake.set([2]);
    fake.set([3]);
    store.getSnapshot();
    expect(fake.reads).toBe(2);
  });

  it('keeps the previous reference if isEqual says nothing changed', () => {
    const { source, set } = createSource([1, 2]);
    const store = createSnapshotStore(source, [], sameNumbers);
    store.subscribe(() => {});

    const first = store.getSnapshot();
    set([1, 2]);
    expect(store.getSnapshot()).toBe(first);
  });

  it('notifies React subscribers on source changes', () => {
    const { source, set } = createSource([]);
    const store = createSnapshotStore(source, []);

    let notified = 0;
    const unsubscribe = store.subscribe(() => notified++);

    set([1]);
    expect(notified).toBe(1);

    unsubscribe();
    set([2]);
    expect(notified).toBe(1);
  });

});
