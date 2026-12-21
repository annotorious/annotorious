import { describe, expect, it } from 'vitest';
import { createRowStore } from '../../../src/overlays/render/row-store';

interface Row {

  id: string;

  value: number;

}

const seed = (ids: string[], opts = {}) => {
  const rows = createRowStore<Row>(row => row.id, opts);
  rows.upsertMany(ids.map((id, i) => ({ id, value: i + 1 })));
  rows.consumeDirty();
  return rows;
}

describe('row store', () => {
  it('updates one row in place and reports only its dirty range', () => {
    const rows = seed(['a', 'b', 'c']);

    const data = rows.data();
    rows.upsert('b', { id: 'b', value: 20 });

    expect(rows.data()).toBe(data);
    expect(rows.consumeDirty()).toEqual([{ startRow: 1, endRow: 2 }]);
  });

  it('merges adjacent dirty rows into ranges', () => {
    const rows = seed(['a', 'b', 'c', 'd']);

    rows.upsert('a', { id: 'a', value: 10 });
    rows.upsert('b', { id: 'b', value: 20 });
    rows.upsert('d', { id: 'd', value: 40 });

    expect(rows.consumeDirty()).toEqual([
      { startRow: 0, endRow: 2 },
      { startRow: 3, endRow: 4 }
    ]);
    expect(rows.consumeDirty()).toEqual([]);
  });

  it('uses a new array reference, updates the moved row index and forces a full update on removal', () => {
    const rows = seed(['a', 'b', 'c']);

    const data = rows.data();
    rows.remove('b');

    expect(rows.data()).not.toBe(data);
    expect(rows.data()).toEqual([{ id: 'a', value: 1 }, { id: 'c', value: 3 }]);
    expect(rows.indexOf('c')).toBe(1);
    expect(rows.has('b')).toBe(false);
    expect(rows.consumeDirty()).toBeNull();
    expect(rows.consumeDirty()).toEqual([]);
  });

  it('forces a full update when the last row is removed', () => {
    const rows = seed(['a', 'b']);

    rows.remove('b');

    expect(rows.data()).toEqual([{ id: 'a', value: 1 }]);
    expect(rows.consumeDirty()).toBeNull();
  });

  it('forces a full update when a row is appended', () => {
    const rows = seed(['a']);

    rows.upsert('b', { id: 'b', value: 2 });

    expect(rows.indexOf('b')).toBe(1);
    expect(rows.consumeDirty()).toBeNull();
  });

  it('replaces existing rows in upsertMany without a structural change', () => {
    const rows = seed(['a', 'b', 'c']);

    rows.upsertMany([{ id: 'c', value: 30 }, { id: 'a', value: 10 }]);

    expect(rows.data()).toEqual([
      { id: 'a', value: 10 },
      { id: 'b', value: 2 },
      { id: 'c', value: 30 }
    ]);
    expect(rows.size()).toBe(3);
    expect(rows.consumeDirty()).toEqual([
      { startRow: 0, endRow: 1 },
      { startRow: 2, endRow: 3 }
    ]);
  });

  it('forces a full update when an in-place replace changes the vertex layout', () => {
    const rows = seed(['a', 'b'], { layoutKey: (row: Row) => row.value > 100 ? 2 : 1 });

    rows.upsert('a', { id: 'a', value: 5 });
    expect(rows.consumeDirty()).toEqual([{ startRow: 0, endRow: 1 }]);

    rows.upsert('a', { id: 'a', value: 500 });
    expect(rows.consumeDirty()).toBeNull();

    rows.upsertMany([{ id: 'b', value: 200 }]);
    expect(rows.consumeDirty()).toBeNull();
  });

  it('forces a full update on clear', () => {
    const rows = seed(['a', 'b']);

    rows.clear();

    expect(rows.size()).toBe(0);
    expect(rows.consumeDirty()).toBeNull();
  });
});
