import { describe, expectTypeOf, it, vi } from 'vitest';
import type { Annotation, User } from '@annotorious/core';
import type { ImageAnnotation, Shape } from '@annotorious/core-image';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { useAnnotator } from '../src';
import { ImageAnnotationLayer } from '../src/image';
import { OpenSeadragonAnnotationLayer } from '../src/image-openseadragon';

vi.mock('openseadragon', () => ({ default: vi.fn() }));

vi.mock('@annotorious/core-image', () => ({ isTouch: false }));

vi.mock('@annotorious/image', () => ({ createImageAnnotator: vi.fn() }));

vi.mock('@annotorious/openseadragon', () => ({ createOpenSeadragonAnnotator: vi.fn() }));

interface Link extends Annotation<{ from: string, to: string }> {

  motivation: 'linking';

}

interface Member extends User { role: 'admin' | 'editor' }

const LINK: Link = { id: 'link', bodies: [], motivation: 'linking', target: { selector: { from: 'a', to: 'b' } } };

describe('custom annotation types', () => {
  // Checked by the compiler, not rendered
  it('are supported by the annotation layers', () => {
    const OpenSeadragonExample = () => (
      <OpenSeadragonAnnotationLayer<ImageAnnotation | Link>
        annotations={[LINK]}
        filter={({ target }) => 'from' in target.selector}
        style={annotation => 'motivation' in annotation ? undefined : { fill: '#ff0000' }}
        onCreateAnnotation={a => expectTypeOf(a).toEqualTypeOf<ImageAnnotation | Link>()} />
    );

    const ImageExample = () => (
      <ImageAnnotationLayer<ImageAnnotation<Shape, Member>>
        filter={({ target }) => target.creator?.role === 'admin'}
        user={{ id: 'a', role: 'editor' }}>
        <img src="image.jpg" />
      </ImageAnnotationLayer>
    );

    const useStored = () => {
      const stored = useAnnotator<OpenSeadragonAnnotator<ImageAnnotation | Link>>()?.store.getAnnotation('a');
      if (stored && 'motivation' in stored)
        expectTypeOf(stored.target.selector).toEqualTypeOf<{ from: string, to: string }>();
    }

    expectTypeOf([OpenSeadragonExample, ImageExample]).items.toBeFunction();
    expectTypeOf(useStored).returns.toBeVoid();
  });
});
