import type { Layer } from '@deck.gl/core';
import { PathLayer, ScatterplotLayer, SolidPolygonLayer } from '@deck.gl/layers';
import type { Matrix4 } from '@math.gl/core/matrix';
import type { RenderRow, RenderStyle } from './deck-overlay-utils';

export interface HoveredAnnotation {

  annotationId: string;

  style: RenderStyle;

}

type Chunks = readonly (readonly RenderRow[])[];

export interface BuildDeckLayersOptions {

  source: string | undefined;

  polygonChunks: Chunks;

  pathChunks: Chunks;

  pointChunks: Chunks;

  modelMatrix: Matrix4;

  /** The hovered annotation is rendered in the given style instead of its own **/
  hovered?: HoveredAnnotation | undefined;

  /** Indices of the chunks that contain rows of the hovered annotation **/
  hoveredPolygonChunks?: readonly number[];

  hoveredPathChunks?: readonly number[];

  hoveredPointChunks?: readonly number[];

}

export const buildDeckLayers = (opts: BuildDeckLayersOptions): Layer[] => {
  // Explicit sources are non-empty, so the empty suffix is reserved for the default image.
  const id = encodeURIComponent(opts.source ?? '');

  const { hovered } = opts;

  const styleOf = (row: RenderRow) =>
    hovered && row.annotationId === hovered.annotationId ? hovered.style : row.style;

  // Makes deck.gl re-evaluate colors and widths (but not the geometry) of a
  // chunk when one of its annotations is hovered, un-hovered or restyled.
  const hoverTrigger = (chunks: readonly number[] | undefined, chunk: number) =>
    hovered && chunks?.includes(chunk) ? hovered : null;

  // One layer per chunk of rows. A chunk's `data` array keeps its identity until one of its
  // rows changes, so deck.gl only updates the chunks that changed.
  const polygons = opts.polygonChunks.map((rows, chunk) => new SolidPolygonLayer<RenderRow>({
    id: `a9s-polygons-${id}-${chunk}`,
    data: rows,
    modelMatrix: opts.modelMatrix,
    pickable: false,
    filled: true,
    getPolygon: row => row.polygon!,
    getFillColor: row => styleOf(row).fillColor,
    updateTriggers: {
      getFillColor: hoverTrigger(opts.hoveredPolygonChunks, chunk)
    }
  }));

  const paths = opts.pathChunks.map((rows, chunk) => new PathLayer<RenderRow>({
    id: `a9s-paths-${id}-${chunk}`,
    data: rows,
    modelMatrix: opts.modelMatrix,
    pickable: false,
    widthUnits: 'pixels',
    getPath: row => row.path!,
    getColor: row => styleOf(row).lineColor,
    getWidth: row => styleOf(row).lineWidth,
    updateTriggers: {
      getColor: hoverTrigger(opts.hoveredPathChunks, chunk),
      getWidth: hoverTrigger(opts.hoveredPathChunks, chunk)
    }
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
    getFillColor: row => styleOf(row).fillColor,
    getLineColor: row => styleOf(row).lineColor,
    getLineWidth: row => styleOf(row).lineWidth,
    lineWidthUnits: 'pixels',
    updateTriggers: {
      getFillColor: hoverTrigger(opts.hoveredPointChunks, chunk),
      getLineColor: hoverTrigger(opts.hoveredPointChunks, chunk),
      getLineWidth: hoverTrigger(opts.hoveredPointChunks, chunk)
    }
  }));

  return [...polygons, ...paths, ...points];
}