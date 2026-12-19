<script lang="ts">
  import type { DrawingStyleExpression } from '@annotorious/core';
  import { createEventDispatcher, getAllContexts, onMount, type SvelteComponent } from 'svelte';
  import type { ImageAnnotation, Shape } from '../../model';
  import { computeStyle } from '../utils/styling';
  import type { Transform } from '../Transform';
  import { DISABLE_RECTANGLE_ROTATION } from './rectangle/context';

  const dispatch = createEventDispatcher<{ grab: PointerEvent, release: PointerEvent, change: Shape }>();

  /** Props */
  export let annotation: ImageAnnotation;
  export let disableRectangleRotation = false;
  export let editor: typeof SvelteComponent;
  export let style: DrawingStyleExpression<ImageAnnotation> | undefined;
  export let target: SVGGElement;
  export let transform: Transform;
  export let viewportScale: number;

  const context = getAllContexts();

  let editorComponent: SvelteComponent;

  $: computedStyle = computeStyle(annotation, style, { selected: true, hovered: true });

  $: if (annotation) editorComponent?.$set({ shape: annotation.target.selector });
  $: if (editorComponent) editorComponent.$set({ transform });
  $: if (editorComponent) editorComponent.$set({ viewportScale });
  $: if (editorComponent && computedStyle) editorComponent.$set({ computedStyle });

  onMount(() => {
    const options = disableRectangleRotation
      ? { context: new Map(context).set(DISABLE_RECTANGLE_ROTATION, true) }
      : {};

    editorComponent = new editor({
      ...options,
      target,
      props: { 
        shape: annotation.target.selector, 
        computedStyle, 
        transform, 
        viewportScale,
        svgEl: target.closest('svg')
      }
    });

    editorComponent.$on('change', event => {
      editorComponent.$$set({ shape: event.detail });
      dispatch('change', event.detail);
    });

    editorComponent.$on('grab', event => dispatch('grab', event.detail));
    editorComponent.$on('release', event => dispatch('release', event.detail));

    return () => {
      editorComponent.$destroy();
    }
  });
</script>