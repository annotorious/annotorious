// @annotorious/react
//
// Implementation-agnostic React bindings: provider, hooks and generic
// components that work with any Annotorious annotator. Implementation-
// specific bindings live in subpath exports (e.g. @annotorious/react/openseadragon).
//
// Naming rule: vanilla types own the nouns. This package never exports a
// component or function named like a vanilla type. Vanilla types are 
// re-exported under their original names.

export { AnnotoriousProvider, type AnnotoriousProviderProps } from './annotorious-provider';
export * from './hooks';

export type {
  Annotation,
  AnnotationBody,
  AnnotationFilter,
  Annotator,
  DrawingStyle,
  DrawingStyleExpression,
  FormatAdapter,
  SelectedItem,
  Selection,
  User
} from '@annotorious/core';

export {
  createAnonymousGuest,
  Origin,
  UserSelectAction
} from '@annotorious/core';
