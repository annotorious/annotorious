import { describe, expect, it } from 'vitest';
import { createRowStore } from '../../../src/overlays/render/row-store';

interface Row {

  id: string;

  value: number;

}

describe('row store', () => {
  it('updates one row in place and reports only its dirty range', () => {
    const rows = createRowStore<Row>(row => row.id);
    rows.upsertMany([
      { id: 'a', value: 1 },
      { id: 'b', value: 2 },
      { id: 'c', value: 3 }
    ]);
    rows.consumeDirty();

    const data = rows.data();
    rows.upsert('b', { id: 'b', value: 20 });

    expect(rows.data()).toBe(data);
    expect(rows.consumeDirty()).toEqual([{ startRow: 1, endRow: 2 }]);
  });

  it('uses a new array reference and updates the moved row index on removal', () => {
    const rows = createRowStore<Row>(row => row.id);
    rows.upsertMany([
      { id: 'a', value: 1 },
      { id: 'b', value: 2 },
      { id: 'c', value: 3 }
    ]);
    rows.consumeDirty();

    const data = rows.data();
    rows.remove('b');

    expect(rows.data()).not.toBe(data);
    expect(rows.data()).toEqual([{ id: 'a', value: 1 }, { id: 'c', value: 3 }]);
    expect(rows.indexOf('c')).toBe(1);
    expect(rows.consumeDirty()).toEqual([{ startRow: 1, endRow: 2 }]);
  });

  it('reports a dirty range when the last row is removed', () => {
    const rows = createRowStore<Row>(row => row.id);
    rows.upsertMany([
      { id: 'a', value: 1 },
      { id: 'b', value: 2 }
    ]);
    rows.consumeDirty();

    rows.remove('b');

    expect(rows.data()).toEqual([{ id: 'a', value: 1 }]);
    expect(rows.consumeDirty()).toEqual([{ startRow: 0, endRow: 1 }]);
  });
});
