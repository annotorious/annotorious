// @annotorious/react/openseadragon
//
// React bindings for @annotorious/openseadragon. Requires the optional
// peer dependencies @annotorious/openseadragon and openseadragon.

export * from './openseadragon-viewer';
export * from './openseadragon-annotator-layer';

export type { 
  OpenSeadragonAnnotator 
} from '@annotorious/openseadragon';

export type {
  AnnotoriousImageOpts,
  DrawingMode,
  DrawingTool,
  ImageAnnotation
} from '@annotorious/core-image';
