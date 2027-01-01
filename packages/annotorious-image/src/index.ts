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
  AnnotatorPlugin,
  Color,
  DrawingStyle,
  DrawingStyleExpression,
  FormatAdapter,
  History,
  LifecycleEvents,
  MountedPlugin,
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
  AnyImageAnnotator,
  Bounds,
  DraftPromotion,
  DrawingMode,
  DrawingTool,
  DrawingToolConfigOptions,
  DrawingToolProps,
  EditorConfigOptions,
  EditorImplementationProps,
  EditorMatchExpression,
  Ellipse,
  EllipseGeometry,
  FragmentSelector,
  Geometry,
  ImageAnnotation,
  ImageAnnotationTarget,
  ImageAnnotator,
  ImageTransform,
  IsVisible,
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
