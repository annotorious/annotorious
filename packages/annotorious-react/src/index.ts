// @annotorious/react
//
// Implementation-agnostic React bindings: <Annotorious> root, hooks and 
// plugins. Implementation-specific bindings live in subpath exports 
// (e.g. @annotorious/react/openseadragon).
//
// Naming rules: 
// - Vanilla types own the nouns, and are re-exported under their original names. 
// - "Annotator" = the vanilla instance (Annotator, AnnotatorPlugin, useAnnotator)
// - "Annotorious" = React components (<Annotorious>, <AnnotoriousPlugin>)

export * from './annotorious-plugin';
export * from './hooks';

export { 
  Annotorious, 
  type AnnotoriousProps 
} from './annotorious';

export type { AnnotationDataProps, AnnotatorEventProps } from './annotation-layer-props';

export type {
  Annotation,
  AnnotationBody,
  AnnotationFilter,
  AnnotationState,
  Annotator,
  AnnotatorPlugin,
  DrawingStyle,
  DrawingStyleExpression,
  FormatAdapter,
  LifecycleEvents,
  MountedPlugin,
  SelectedItem,
  Selection,
  StoreChangeEvent,
  StoreObserveOptions,
  User
} from '@annotorious/core';

export {
  createAnonymousGuest,
  Origin,
  UserSelectAction
} from '@annotorious/core';
