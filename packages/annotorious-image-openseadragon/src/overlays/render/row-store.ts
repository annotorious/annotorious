export interface DirtyRange {

  startRow: number;

  endRow: number;

}

export const createRowStore = <Row>(idOf: (row: Row) => string) => {
  let rows: Row[] = [];

  const indexById = new Map<string, number>();
  const dirty = new Set<number>();

  const upsert = (id: string, row: Row) => {
    const index = indexById.get(id);

    if (index !== undefined) {
      rows[index] = row;
      dirty.add(index);
      return;
    }

    indexById.set(id, rows.length);
    rows = [...rows, row];
    dirty.add(rows.length - 1);
  }

  const upsertMany = (newRows: readonly Row[]) => {
    if (newRows.length === 0) return;

    const start = rows.length;

    rows = [...rows, ...newRows];

    newRows.forEach((row, i) => {
      const index = start + i;
      indexById.set(idOf(row), index);
      dirty.add(index);
    });
  }

  const remove = (id: string) => {
    const index = indexById.get(id);
    if (index === undefined) return;

    indexById.delete(id);

    const lastIndex = rows.length - 1;
    if (index === lastIndex) {
      rows = rows.slice(0, lastIndex);
      dirty.delete(index);

      // An empty diff would leave Deck with stale buffers for the removed row
      if (lastIndex > 0) dirty.add(lastIndex - 1);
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
    rows = [];
    indexById.clear();
    dirty.clear();
  }

  const consumeDirty = (): DirtyRange[] => {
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