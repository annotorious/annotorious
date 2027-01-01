import { describe, expectTypeOf, it } from 'vitest';
import type { Annotation, AnnotationTarget, Annotator, RuntimeAnnotation, RuntimeOf, User } from '../../src';

interface Link extends Annotation<{ from: string, to: string }> {

  motivation: 'linking';

}

interface Note extends Annotation<string> {

  target: AnnotationTarget<string> & { page?: number };

}

describe('RuntimeOf', () => {
  it('adds the annotation ID to the target and bodies', () => {
    expectTypeOf<RuntimeOf<Annotation>>().toExtend<RuntimeAnnotation>();
    expectTypeOf<RuntimeAnnotation>().toExtend<RuntimeOf<Annotation>>();

    expectTypeOf<RuntimeOf<Link>['target']['annotationId']>().toEqualTypeOf<string>();
    expectTypeOf<RuntimeOf<Link>['bodies'][number]['annotationId']>().toEqualTypeOf<string>();

    const getIds = (annotation: RuntimeOf<Link>) => annotation.bodies.map(body => body.annotationId);
    expectTypeOf(getIds).returns.toEqualTypeOf<string[]>();
  });

  it('keeps custom properties', () => {
    expectTypeOf<RuntimeOf<Link>['motivation']>().toEqualTypeOf<'linking'>();
    expectTypeOf<RuntimeOf<Link>['target']['selector']>().toEqualTypeOf<{ from: string, to: string }>();
    expectTypeOf<RuntimeOf<Note>['target']['page']>().toEqualTypeOf<number | undefined>();

    // What comes out of the store is still a valid annotation of the original type
    expectTypeOf<RuntimeOf<Link>>().toExtend<Link>();
    expectTypeOf<RuntimeOf<Note>>().toExtend<Note>();
  });

  it('keeps the types in a union apart', () => {
    const getSelector = (annotation: RuntimeOf<Link | Note>) => {
      if ('motivation' in annotation) {
        expectTypeOf(annotation.target.selector).toEqualTypeOf<{ from: string, to: string }>();
      } else {
        expectTypeOf(annotation.target.selector).toEqualTypeOf<string>();
        expectTypeOf(annotation.target.page).toEqualTypeOf<number | undefined>();
      }
    }

    expectTypeOf(getSelector).returns.toBeVoid();
  });

  it('keeps any', () => {
    expectTypeOf<RuntimeOf<any>>().toBeAny();
  });

  it('works as the data model of an annotator', () => {
    type MultiAnnotator = Annotator<RuntimeOf<Link | Note>, Link | Note>;

    expectTypeOf<ReturnType<MultiAnnotator['getUser']>>().toEqualTypeOf<User>();
    expectTypeOf<Parameters<NonNullable<Parameters<MultiAnnotator['setFilter']>[0]>>[0]['target']['selector']>()
      .toEqualTypeOf<{ from: string, to: string } | string>();
  });
});
