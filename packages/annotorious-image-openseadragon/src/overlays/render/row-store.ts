export interface RowLocation {

  chunk: number;

  index: number;

}

/**
 * Rows live in one flat list (O(1) upsert and swap-remove) but are handed to deck.gl in
 * fixed-size chunks, one layer per chunk. deck.gl compares each layer's `data` by identity,
 * so a chunk's array stays the same until one of its rows changes and is then replaced by a
 * fresh copy. Result: panning updates nothing, hovering only re-evaluates the colors and
 * widths of the affected chunks (no re-tessellation), and editing or removing a row
 * re-tessellates only its chunk, in full. No deck.gl partial-update API is involved, so
 * it can't go stale whatever the geometry does to the triangulation.
 */
export const createRowStore = <Row>(idOf: (row: Row) => string, chunkSize = 5000) => {
  const rows: Row[] = [];
  const indexById = new Map<string, number>();

  const snapshots: Row[][] = [];
  const stale = new Set<number>();

  const touch = (rowIndex: number) => stale.add(Math.floor(rowIndex / chunkSize));

  const upsert = (id: string, row: Row) => {
    let index = indexById.get(id);

    if (index === undefined) {
      index = rows.length;
      indexById.set(id, index);
      rows.push(row);
    } else {
      rows[index] = row;
    }

    touch(index);
  }

  const upsertMany = (newRows: readonly Row[]) => {
    newRows.forEach(row => upsert(idOf(row), row));
  }

  const remove = (id: string) => {
    const index = indexById.get(id);
    if (index === undefined) return;

    indexById.delete(id);

    // Swap-remove: the last row fills the freed slot, so two chunks change.
    const lastIndex = rows.length - 1;
    const last = rows.pop()!;
    touch(lastIndex);

    if (index < lastIndex) {
      rows[index] = last;
      indexById.set(idOf(last), index);
      touch(index);
    }
  }

  const clear = () => {
    rows.length = 0;
    indexById.clear();
    snapshots.length = 0;
    stale.clear();
  }

  const chunks = (): readonly (readonly Row[])[] => {
    const count = Math.ceil(rows.length / chunkSize);
    snapshots.length = count;

    stale.forEach(chunk => {
      if (chunk < count)
        snapshots[chunk] = rows.slice(chunk * chunkSize, (chunk + 1) * chunkSize);
    });

    stale.clear();
    return snapshots;
  }

  const locate = (id: string): RowLocation | undefined => {
    const index = indexById.get(id);
    return index === undefined
      ? undefined
      : { chunk: Math.floor(index / chunkSize), index: index % chunkSize };
  }

  return {
    chunks,
    clear,
    has: (id: string) => indexById.has(id),
    locate,
    remove,
    size: () => rows.length,
    upsert,
    upsertMany
  };
}