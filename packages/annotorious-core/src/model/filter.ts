import type { Annotation } from './annotation';
import type { User } from './user';

export type AnnotationFilter<S = unknown, U extends User = User> = 
  (annotation: Annotation<S, U>) => boolean;