import { describe, expect, it } from 'vitest';
import { createRowStore } from '../../../src/overlays/render/row-store';

interface Row {

  id: string;

  value: number;

}

// 5 rows in chunks of 2: [a, b] [c, d] [e]
const fiveRows = () => {
  const store = createRowStore<Row>(row => row.id, 2);
  store.upsertMany(['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, value: i })));
  return store;
};

const ids = (chunk: readonly Row[] | undefined) => chunk?.map(row => row.id);

describe('row store', () => {
  it('splits rows into chunks and keeps their identity while nothing changes', () => {
    const store = fiveRows();
    const chunks = store.chunks();

    expect(chunks.map(ids)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);

    const again = store.chunks();
    expect(again[0]).toBe(chunks[0]);
    expect(again[1]).toBe(chunks[1]);
    expect(again[2]).toBe(chunks[2]);
  });

  it('replaces only the chunk containing an edited row', () => {
    const store = fiveRows();
    const before = [...store.chunks()];

    store.upsert('c', { id: 'c', value: 99 });
    const after = store.chunks();

    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(after[1]?.[0]).toEqual({ id: 'c', value: 99 });
    expect(before[1]?.[0]).toEqual({ id: 'c', value: 2 });
    expect(after[2]).toBe(before[2]);
  });

  it('swap-removes: replaces the removed row\'s chunk and the last chunk, nothing else', () => {
    const store = fiveRows();
    const before = [...store.chunks()];

    store.remove('a');
    const after = store.chunks();

    expect(after.map(ids)).toEqual([['e', 'b'], ['c', 'd']]);
    expect(after[1]).toBe(before[1]);
    expect(after[0]).not.toBe(before[0]);
    expect(store.locate('e')).toEqual({ chunk: 0, index: 0 });
    expect(store.has('a')).toBe(false);
  });

  it('drops a chunk when its last row is removed', () => {
    const store = fiveRows();
    store.chunks();

    store.remove('e');

    expect(store.chunks().map(ids)).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('locates rows by chunk and index within the chunk', () => {
    const store = fiveRows();

    expect(store.locate('a')).toEqual({ chunk: 0, index: 0 });
    expect(store.locate('d')).toEqual({ chunk: 1, index: 1 });
    expect(store.locate('e')).toEqual({ chunk: 2, index: 0 });
    expect(store.locate('missing')).toBeUndefined();
  });

  it('replaces rows with an existing id in upsertMany instead of duplicating them', () => {
    const store = fiveRows();

    store.upsertMany([{ id: 'b', value: 50 }, { id: 'f', value: 6 }]);

    expect(store.size()).toBe(6);
    expect(store.chunks()[0]?.[1]).toEqual({ id: 'b', value: 50 });
    expect(store.chunks().map(ids)).toEqual([['a', 'b'], ['c', 'd'], ['e', 'f']]);
  });

  it('starts a new chunk when the last one is full, and clears completely', () => {
    const store = fiveRows();
    store.upsert('f', { id: 'f', value: 5 });
    store.upsert('g', { id: 'g', value: 6 });

    expect(store.chunks().map(ids)).toEqual([['a', 'b'], ['c', 'd'], ['e', 'f'], ['g']]);

    store.clear();
    expect(store.chunks()).toEqual([]);
    expect(store.size()).toBe(0);
  });

  it('ignores removal of an unknown id', () => {
    const store = fiveRows();
    const before = [...store.chunks()];

    store.remove('missing');

    expect(store.chunks()[0]).toBe(before[0]);
    expect(store.chunks()[2]).toBe(before[2]);
  });
});