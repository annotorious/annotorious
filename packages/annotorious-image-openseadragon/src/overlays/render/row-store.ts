export interface DirtyRange {
  startRow: number;
  endRow: number;
}

export interface RowStoreOptions<Row> {

  /**
   * Number of vertices a row contributes to the layer's geometry buffers.
   * deck.gl partial updates only work if this never changes for a row that
   * is replaced in place.
   */
  layoutKey?: (row: Row) => number;

}

export const createRowStore = <Row>(idOf: (row: Row) => string, opts: RowStoreOptions<Row> = {}) => {
  let rows: Row[] = [];

  const indexById = new Map<string, number>();
  const dirty = new Set<number>();

  // True if row count, row order or any row's vertex layout changed since the last read.
  let structural = false;

  const upsert = (id: string, row: Row) => {
    const index = indexById.get(id);

    if (index !== undefined) {
      if (opts.layoutKey && opts.layoutKey(rows[index]!) !== opts.layoutKey(row))
        structural = true;

      rows[index] = row;
      dirty.add(index);
      return;
    }

    structural = true;
    indexById.set(id, rows.length);
    rows = [...rows, row];
    dirty.add(rows.length - 1);
  }

  const upsertMany = (newRows: readonly Row[]) => {
    if (newRows.length === 0) return;

    // Single copy of the array for the whole batch (replaces/appends handled inline).
    const next = rows.slice();

    for (const row of newRows) {
      const id = idOf(row);
      const index = indexById.get(id);

      if (index !== undefined) {
        if (opts.layoutKey && opts.layoutKey(next[index]!) !== opts.layoutKey(row))
          structural = true;
        next[index] = row;
        dirty.add(index);
      } else {
        structural = true;
        indexById.set(id, next.length);
        dirty.add(next.length);
        next.push(row);
      }
    }

    rows = next;
  }

  const remove = (id: string) => {
    const index = indexById.get(id);
    if (index === undefined) return;

    structural = true;
    indexById.delete(id);

    const lastIndex = rows.length - 1;
    if (index === lastIndex) {
      rows = rows.slice(0, lastIndex);
      dirty.delete(index);
      return;
    }

    const moved = rows[lastIndex]!;

    rows = rows.slice(0, lastIndex);
    rows[index] = moved;

    indexById.set(idOf(moved), index);
    dirty.add(index);
    dirty.delete(lastIndex);
  }

  const clear = () => {
    structural = true;
    rows = [];
    indexById.clear();
    dirty.clear();
  }

  /**
   * Returns the ranges for a deck.gl partial update, or `null` if the layer
   * must do a full update (deck.gl falls back to one when `_dataDiff` is falsy).
   */
  const consumeDirty = (): DirtyRange[] | null => {
    if (structural) {
      structural = false;
      dirty.clear();
      return null;
    }

    if (dirty.size === 0) return [];

    const sorted = [...dirty].sort((a, b) => a - b);
    dirty.clear();

    const ranges: DirtyRange[] = [];

    let start = sorted[0]!;
    let end = start + 1;

    for (const index of sorted.slice(1)) {
      if (index === end) {
        end++;
      } else {
        ranges.push({ startRow: start, endRow: end });
        start = index;
        end = index + 1;
      }
    }

    ranges.push({ startRow: start, endRow: end });
    return ranges;
  }

  return {
    clear,
    consumeDirty,
    data: () => rows,
    has: (id: string) => indexById.has(id),
    indexOf: (id: string) => indexById.get(id),
    remove,
    size: () => rows.length,
    upsert,
    upsertMany
  };
}
