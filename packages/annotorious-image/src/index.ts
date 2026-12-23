export * from './annotorious';

export type { AnnotatableImage } from './utils';

// Essential re-exports, so that most applications only need this package

export type {
  Annotation,
  AnnotationBody,
  AnnotationFilter,
  AnnotationState,
  AnnotationTarget,
  Annotator,
  Color,
  DrawingStyle,
  DrawingStyleExpression,
  FormatAdapter,
  History,
  LifecycleEvents,
  ParseResult,
  SelectedItem,
  Selection,
  StoreChangeEvent,
  StoreObserveOptions,
  User,
  W3CAnnotation,
  W3CAnnotationBody,
  W3CAnnotationTarget
} from '@annotorious/core';

export {
  chainStyles,
  createAnonymousGuest,
  Origin,
  UserSelectAction
} from '@annotorious/core';

export type {
  AnnotoriousImageOpts,
  Bounds,
  DraftPromotion,
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorImplementationProps,
  Ellipse,
  EllipseGeometry,
  FragmentSelector,
  Geometry,
  ImageAnnotation,
  ImageAnnotationTarget,
  MultiPolygon,
  MultiPolygonElement,
  MultiPolygonGeometry,
  MultiPolygonRing,
  Point,
  PointGeometry,
  Polygon,
  PolygonGeometry,
  Polyline,
  PolylineGeometry,
  PolylinePoint,
  Rectangle,
  RectangleGeometry,
  Shape,
  ShapeType,
  SVGSelector,
  Transform,
  W3CImageAnnotation,
  W3CImageAnnotationTarget,
  W3CImageFormatAdapter,
  W3CImageFormatAdapterOpts,
  W3CImageSelector
} from '@annotorious/core-image';

export {
  parseW3CImageAnnotation,
  serializeW3CImageAnnotation,
  W3CImageFormat
} from '@annotorious/core-image';
