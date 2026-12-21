import type { Layer } from '@deck.gl/core';
import { PathLayer, ScatterplotLayer, SolidPolygonLayer } from '@deck.gl/layers';
import type { Matrix4 } from '@math.gl/core';
import type { RenderRow, RenderStyle } from './deck-overlay-utils';
import type { RowLocation } from './row-store';

type Chunks = readonly (readonly RenderRow[])[];

export interface BuildDeckLayersOptions {

  source: string | undefined;

  polygonChunks: Chunks;

  pathChunks: Chunks;

  pointChunks: Chunks;

  modelMatrix: Matrix4;

  polygonHover?: RowLocation | null;

  pathHover?: RowLocation | null;

  pointHover?: RowLocation | null;

  hoverStyle?: RenderStyle | undefined;

}

const highlightedIndex = (hover: RowLocation | null | undefined, chunk: number) =>
  hover?.chunk === chunk ? hover.index : null;

export const buildDeckLayers = (opts: BuildDeckLayersOptions): Layer[] => {
  // Explicit sources are non-empty, so the empty suffix is reserved for the default image.
  const id = encodeURIComponent(opts.source ?? '');

  // One layer per chunk of rows. A chunk's `data` array keeps its identity until one of its
  // rows changes, so deck.gl only updates the chunks that changed.
  const polygons = opts.polygonChunks.map((rows, chunk) => new SolidPolygonLayer<RenderRow>({
    id: `a9s-polygons-${id}-${chunk}`,
    data: rows,
    modelMatrix: opts.modelMatrix,
    pickable: false,
    filled: true,
    getPolygon: row => row.polygon!,
    getFillColor: row => row.style.fillColor,
    highlightedObjectIndex: highlightedIndex(opts.polygonHover, chunk),
    highlightColor: opts.hoverStyle?.fillColor || [255, 255, 255, 255]
  }));

  const paths = opts.pathChunks.map((rows, chunk) => new PathLayer<RenderRow>({
    id: `a9s-paths-${id}-${chunk}`,
    data: rows,
    modelMatrix: opts.modelMatrix,
    pickable: false,
    widthUnits: 'pixels',
    getPath: row => row.path!,
    getColor: row => row.style.lineColor,
    getWidth: row => row.style.lineWidth,
    highlightedObjectIndex: highlightedIndex(opts.pathHover, chunk),
    highlightColor: opts.hoverStyle?.lineColor || [255, 255, 255, 255]
  }));

  const points = opts.pointChunks.map((rows, chunk) => new ScatterplotLayer<RenderRow>({
    id: `a9s-points-${id}-${chunk}`,
    data: rows,
    modelMatrix: opts.modelMatrix,
    pickable: false,
    stroked: true,
    filled: true,
    radiusUnits: 'pixels',
    radiusMinPixels: 4,
    getPosition: row => {
      if (row.selector.type !== 'POINT') return [0, 0];
      return [row.selector.geometry.x, row.selector.geometry.y];
    },
    getRadius: 4,
    getFillColor: row => row.style.fillColor,
    getLineColor: row => row.style.lineColor,
    getLineWidth: row => row.style.lineWidth,
    lineWidthUnits: 'pixels',
    highlightedObjectIndex: highlightedIndex(opts.pointHover, chunk),
    highlightColor: opts.hoverStyle?.fillColor || [255, 255, 255, 255]
  }));

  return [...polygons, ...paths, ...points];
}