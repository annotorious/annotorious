import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { flush } from 'solid-js';
import { UserSelectAction } from '@annotorious/core';
import type { Annotation, AnnotatorPlugin, FormatAdapter, History, RuntimeOf, User } from '@annotorious/core';
import { isImageAnnotation, type AnyImageAnnotator, type RuntimeImageAnnotation } from '@annotorious/core-image';
import { createImageAnnotator, W3CImageFormat, type ImageAnnotation, type Shape, type W3CImageAnnotation } from '../src';
import { annotation, rect, setup, teardown, tick } from './fixtures';

afterEach(teardown);

/** Not an image annotation: has no shape, and can't be displayed by the annotator itself **/
interface Link extends Annotation<{ from: string, to: string }> {

  motivation: 'linking';

}

const isLink = <T extends Annotation>(a: T): a is T & Link => 'motivation' in a && a.motivation === 'linking';

const A = annotation('a', rect(100, 100, 200, 100));

const LINK: Link = { id: 'link', bodies: [], motivation: 'linking', target: { selector: { from: 'a', to: 'b' } } };

describe('custom annotation types', () => {
  it('are stored, but not displayed', async () => {
    const style = vi.fn(() => ({ fill: '#ff0000' as const }));

    const { anno, shapes, editors } = setup<ImageAnnotation | Link>({ style });

    const onDelete = vi.fn();
    anno.on('deleteAnnotation', onDelete);

    anno.setAnnotations([A, LINK]);
    flush();
    expect(anno.getAnnotations().map(a => a.id)).toEqual(['a', 'link']);
    expect(shapes()).toHaveLength(1);

    anno.setSelected('link');
    anno.state.hover.set('link');
    flush();
    expect(anno.getSelected().filter(isLink)).toHaveLength(1);
    expect(editors()).toHaveLength(0);

    anno.updateAnnotation({ ...LINK, target: { selector: { from: 'a', to: 'c' } } });
    const link = anno.getAnnotations().find(isLink);
    expect(link?.target.selector.to).toBe('c');

    anno.removeAnnotation('link');
    await tick();
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ motivation: 'linking' }));

    style.mock.calls.forEach(args => expect(args).toEqual([expect.objectContaining({ id: 'a' }), expect.anything()]));
  });
});

// Checked by the compiler, not executed
const types = () => {
  const image = document.createElement('img');

  const plain = createImageAnnotator(image);

  const mixed = createImageAnnotator<ImageAnnotation | Link>(image, {
    style: annotation => {
      if (isImageAnnotation(annotation)) expectTypeOf(annotation.target.selector).toExtend<Shape>();
      return isLink(annotation) ? undefined : { fill: '#ff0000' };
    }
  });

  return { image, plain, mixed };
}

type Plain = ReturnType<typeof types>['plain'];

type Mixed = ReturnType<typeof types>['mixed'];

describe('annotator types', () => {
  it('default to image annotations', () => {
    expectTypeOf<ReturnType<Plain['getAnnotations']>>().toEqualTypeOf<ImageAnnotation[]>();

    type Stored = NonNullable<ReturnType<Plain['store']['getAnnotation']>>;
    expectTypeOf<Stored>().toExtend<RuntimeImageAnnotation>();
    expectTypeOf<RuntimeImageAnnotation>().toExtend<Stored>();

    expectTypeOf<ReturnType<Plain['getUser']>>().toEqualTypeOf<User>();
  });

  it('support unions of annotation types', () => {
    expectTypeOf<ReturnType<Mixed['getAnnotations']>>().toEqualTypeOf<(ImageAnnotation | Link)[]>();
    expectTypeOf<Parameters<Mixed['addAnnotation']>[0]>().toEqualTypeOf<ImageAnnotation | Link>();
    expectTypeOf<ReturnType<Mixed['getHistory']>>().toEqualTypeOf<History<RuntimeOf<ImageAnnotation | Link>>>();

    const useStore = (anno: Mixed) => {
      const stored = anno.store.getAnnotation('a')!;
      expectTypeOf(stored.target.annotationId).toEqualTypeOf<string>();

      if ('motivation' in stored) {
        expectTypeOf(stored.motivation).toEqualTypeOf<'linking'>();
        expectTypeOf(stored.target.selector).toEqualTypeOf<{ from: string, to: string }>();
      } else {
        expectTypeOf(stored.target.selector).toEqualTypeOf<Shape>();
        expectTypeOf(stored.target.source).toEqualTypeOf<string | undefined>();
      }

      anno.setFilter(({ target }) => 'from' in target.selector || target.selector.type === 'RECTANGLE');
      anno.setStyle(a => 'motivation' in a ? undefined : { fill: '#ff0000' });
      anno.setUserSelectAction(a => isLink(a) ? UserSelectAction.NONE : UserSelectAction.EDIT);
      anno.on('createAnnotation', a => expectTypeOf(a).toEqualTypeOf<ImageAnnotation | Link>());
    }

    const reject = (plain: Plain) => {
      // @ts-expect-error links need to be part of the annotator's type
      plain.addAnnotation(LINK);
    }

    expectTypeOf(useStore).returns.toBeVoid();
    expectTypeOf(reject).returns.toBeVoid();
  });

  it('support custom users', () => {
    interface Member extends User { role: 'admin' | 'editor' }

    const useMember = (anno: ReturnType<typeof createImageAnnotator<ImageAnnotation<Shape, Member>>>) => {
      expectTypeOf(anno.getUser()).toEqualTypeOf<Member>();
      anno.setUser({ id: 'a', role: 'admin' });
      anno.setFilter(({ target }) => target.creator?.role === 'admin');
      // @ts-expect-error no role
      anno.setUser({ id: 'a' });
    }

    expectTypeOf(useMember).returns.toBeVoid();
  });

  it('support format adapters', () => {
    interface ExternalLink { from: string, to: string }

    const useAdapters = (
      image: HTMLImageElement, 
      adapter: FormatAdapter<ImageAnnotation | Link, W3CImageAnnotation | ExternalLink>
    ) => {
      const w3c = createImageAnnotator(image, { adapter: W3CImageFormat('image.jpg') });
      expectTypeOf(w3c.getAnnotations()).toEqualTypeOf<W3CImageAnnotation[]>();
      expectTypeOf(w3c.store.getAnnotations()).toExtend<ImageAnnotation[]>();

      const custom = createImageAnnotator(image, { adapter });
      expectTypeOf(custom.getAnnotations()).toEqualTypeOf<(W3CImageAnnotation | ExternalLink)[]>();
      expectTypeOf(custom.store.getAnnotations().filter(isLink)).toExtend<Link[]>();
    }

    expectTypeOf(useAdapters).returns.toBeVoid();
  });

  it('are compatible with plugins for any image annotator', () => {
    expectTypeOf<Plain>().toExtend<AnyImageAnnotator>();
    expectTypeOf<Mixed>().toExtend<AnyImageAnnotator>();

    const addPlugin = (plain: Plain, mixed: Mixed, plugin: AnnotatorPlugin<AnyImageAnnotator>) => {
      plain.addPlugin(plugin);
      mixed.addPlugin(plugin);
    }

    expectTypeOf(addPlugin).returns.toBeVoid();
  });
});
