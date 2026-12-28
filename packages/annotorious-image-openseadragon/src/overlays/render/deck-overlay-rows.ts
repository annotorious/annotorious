import type { AnnotationRows, RenderRow } from './deck-overlay-utils';
import { createRowStore } from './row-store';

interface SourceRows {

  points: ReturnType<typeof createRowStore<RenderRow>>;

  polygons: ReturnType<typeof createRowStore<RenderRow>>;

  paths: ReturnType<typeof createRowStore<RenderRow>>;

}

interface RowIds {

  source: string | undefined;

  points: string[];

  polygons: string[];

  paths: string[];

}

export const createOverlayRows = (chunkSize?: number) => {
  const rowsBySource = new Map<string | undefined, SourceRows>();
  const rowIdsById = new Map<string, RowIds>();

  const rowsFor = (source: string | undefined): SourceRows => {
    let rows = rowsBySource.get(source);
    if (!rows) {
      rows = {
        points: createRowStore<RenderRow>(row => row.id, chunkSize),
        polygons: createRowStore<RenderRow>(row => row.id, chunkSize),
        paths: createRowStore<RenderRow>(row => row.id, chunkSize)
      };
      rowsBySource.set(source, rows);
    }
    return rows;
  }

  const remove = (id: string) => {
    const rowIds = rowIdsById.get(id);
    if (!rowIds) return;

    const rows = rowsBySource.get(rowIds.source);
    if (rows) {
      rowIds.points.forEach(rows.points.remove);
      rowIds.polygons.forEach(rows.polygons.remove);
      rowIds.paths.forEach(rows.paths.remove);
    }
    rowIdsById.delete(id);
  }

  const write = (id: string, source: string | undefined, generate: () => AnnotationRows) => {
    const rows = rowsFor(source);
    const existing = rowIdsById.get(id);

    const rowIds = existing && existing.source === source
      ? existing
      : { source, points: [], polygons: [], paths: [] };

    if (existing && existing.source !== source)
      remove(id);

    const generated = generate();
    const nextPointIds = new Set(generated.points.map(row => row.id));
    const nextPolygonIds = new Set(generated.polygons.map(row => row.id));
    const nextPathIds = new Set(generated.paths.map(row => row.id));

    rowIds.points.filter(id => !nextPointIds.has(id)).forEach(rows.points.remove);
    rowIds.polygons.filter(id => !nextPolygonIds.has(id)).forEach(rows.polygons.remove);
    rowIds.paths.filter(id => !nextPathIds.has(id)).forEach(rows.paths.remove);

    generated.points.forEach(row => rows.points.upsert(row.id, row));
    generated.polygons.forEach(row => rows.polygons.upsert(row.id, row));
    generated.paths.forEach(row => rows.paths.upsert(row.id, row));

    rowIds.points = generated.points.map(row => row.id);
    rowIds.polygons = generated.polygons.map(row => row.id);
    rowIds.paths = generated.paths.map(row => row.id);
    rowIdsById.set(id, rowIds);
  }

  const collect = (
    batch: AnnotationRows,
    id: string,
    source: string | undefined,
    generated: AnnotationRows
  ) => {
    batch.points.push(...generated.points);
    batch.polygons.push(...generated.polygons);
    batch.paths.push(...generated.paths);

    rowIdsById.set(id, {
      source,
      points: generated.points.map(row => row.id),
      polygons: generated.polygons.map(row => row.id),
      paths: generated.paths.map(row => row.id)
    });
  }

  const upsertBatch = (source: string | undefined, batch: AnnotationRows) => {
    const rows = rowsFor(source);
    rows.points.upsertMany(batch.points);
    rows.polygons.upsertMany(batch.polygons);
    rows.paths.upsertMany(batch.paths);
  }

  const clearSource = (source: string | undefined) => {
    const rows = rowsFor(source);
    rows.points.clear();
    rows.polygons.clear();
    rows.paths.clear();

    for (const [id, rowIds] of rowIdsById) {
      if (rowIds.source === source)
        rowIdsById.delete(id);
    }
  }

  // An annotation can have multiple rows (e.g. MultiPolygons), possibly across chunks
  const chunksOf = (ids: string[] | undefined, rows: SourceRows['points']): number[] =>
    [...new Set(ids?.flatMap(id => rows.locate(id)?.chunk ?? []))];

  const layerData = (source: string | undefined, hoveredId: string | undefined) => {
    const rows = rowsFor(source);
    const hovered = hoveredId ? rowIdsById.get(hoveredId) : undefined;
    const hoverRows = hovered?.source === source ? hovered : undefined;

    return {
      polygonChunks: rows.polygons.chunks(),
      pathChunks: rows.paths.chunks(),
      pointChunks: rows.points.chunks(),
      hoveredPolygonChunks: chunksOf(hoverRows?.polygons, rows.polygons),
      hoveredPathChunks: chunksOf(hoverRows?.paths, rows.paths),
      hoveredPointChunks: chunksOf(hoverRows?.points, rows.points)
    };
  }

  const clear = () => {
    rowsBySource.clear();
    rowIdsById.clear();
  }

  return {
    clear,
    clearSource,
    collect,
    layerData,
    remove,
    sources: () => rowsBySource.keys(),
    upsertBatch,
    write
  };
}