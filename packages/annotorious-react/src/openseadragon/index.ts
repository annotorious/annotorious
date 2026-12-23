// @annotorious/react/openseadragon
//
// React bindings for @annotorious/openseadragon. Requires the optional
// peer dependencies @annotorious/openseadragon and openseadragon.
//
// Only *types* may be re-exported from the vanilla packages here. (Keeps
// the door open for lazy-loading OpenSeadragon, for server-side rendering.)

export * from './openseadragon-annotation-layer';
export * from './openseadragon-viewer';

export type { 
  OpenSeadragonAnnotator 
} from '@annotorious/openseadragon';

export type {
  AnnotoriousImageOpts,
  DrawingMode,
  DrawingTool,
  ImageAnnotation
} from '@annotorious/core-image';
