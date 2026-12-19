<script lang="ts" generics="I extends Annotation, E extends unknown">
  import { onMount, type SvelteComponent } from 'svelte';
  import { v4 as uuidv4 } from 'uuid';
  import OpenSeadragon, { type FlipEvent } from 'openseadragon';
  import type { Annotation, DrawingStyleExpression, Filter, Selection, StoreChangeEvent, User } from '@annotorious/core';
  import { EditorMount } from '@annotorious/annotorious/src'; // Import Svelte components from source
  import { getEditor as _getEditor, getTool, isImageAnnotation, isTouch, listDrawingTools, UserSelectAction } from '@annotorious/annotorious';
  import type { ImageAnnotation, Shape, ImageAnnotatorState, DrawingMode } from '@annotorious/annotorious';
  import { getViewerOffsetPoint, updateSelection, viewerOffsetPointToImageXY } from '../../../utils';
  import OSDLayer from '../OSDLayer.svelte';
  import OSDToolMount from './OSDToolMount.svelte';

  /** Props **/
  export let disableRectangleRotation = false;
  export let drawingEnabled: boolean;
  export let filter: Filter<I> | undefined;
  export let multiSelect: boolean | undefined;
  export let preferredDrawingMode: DrawingMode;
  export let state: ImageAnnotatorState<I, E>;
  export let style: DrawingStyleExpression<ImageAnnotation> | undefined = undefined;
  export let toolName: string = listDrawingTools()[0];
  export let user: User;
  export let viewer: OpenSeadragon.Viewer;

  const HIT_TOLERANCE_BASE = isTouch ? 10 : 2;

  // Viewer flip
  let isFlipped = viewer.viewport.getFlip();

  // SVG element
  let isHovered = false;

  // Trick to force tool re-mounting on cancelDrawing
  let toolMountKey = 0;

  /** API methods */
  export const cancelDrawing = () => toolMountKey += 1;
  export const getDrawingTool = () => toolName;
  export const isDrawingEnabled = () => drawingEnabled;

  $: ({ tool, opts } = getTool(toolName) || { tool: undefined, opts: undefined });
  
  /** Drawing tool layer **/
  let drawingEl: SVGGElement;

  /** Tool lifecycle **/
  $: drawingMode = opts?.drawingMode || preferredDrawingMode;
  
  $: drawingEnabled && drawingMode === 'drag' ? viewer.setMouseNavEnabled(false) : viewer.setMouseNavEnabled(true); 

  $: drawingEnabled && selection.clear();

  /** Selection tracking **/
  const { store, selection, hover } = state;

  let storeObserver: (event: StoreChangeEvent<I>) => void;

  let editableAnnotations: I[] | undefined;

  let grabbedAt: number | undefined;
 
  $: if (($selection as Selection).selected.length === 0 && drawingMode === 'drag' && drawingEnabled) { viewer.setMouseNavEnabled(false) }

  $: trackSelection(($selection as Selection).selected);

  const trackSelection = (selected: { id: string, editable?: boolean}[]) => {
    store.unobserve(storeObserver);

    // Track only editable annotations
    const editableIds = 
      selected.filter(({ editable }) => editable).map(({ id }) => id);

    if (editableIds.length > 0) {
      // Resolve selected IDs from the store
      editableAnnotations = editableIds.map(id => store.getAnnotation(id)!);

      // Track updates on the selected annotations
      storeObserver = (event: StoreChangeEvent<I>) => {
        const { updated } = event.changes;
        editableAnnotations = (updated || []).map(change => change.newValue);
      }   
      
      store.observe(storeObserver, { annotations: editableIds });

      // As of May 16, 2024 Firefox has the following fun bug: despite the SVG elements
      // being properly in the markup, FF DOES NOT RENDER THEM VISIBLY on the screen.
      // This doesn't always happen. I can't figure out a reliable pattern, but timing
      // must play a role. (It doesn't happen in the simple examples. But happens in 
      // the Recogito React-based interface.) 
      //
      // As soon as the first re-render is triggered, FF wakes up, and the shapes display
      // correctly. One reliable way of 'waking up' the FF renderer is to change the
      // transform attribute on an SVG element. By panning OpenSeadragon by one tenth of a 
      // pixel (!), we're triggering such a refresh without causing a change that's visible
      // to the user. *sigh* 

      // Update: same now happens on Chrome...
      viewer.forceRedraw();
    } else {
      editableAnnotations = undefined;
    }
  }

  // Coordinate transform, viewer-local pixels to OSD image coordinates
  const toolTransform = (offsetX: number, offsetY: number): [number, number] => {
    const { x, y } = viewerOffsetPointToImageXY(viewer, new OpenSeadragon.Point(offsetX, offsetY));
    return [x, y];
  }

  const eventToImage = (evt: PointerEvent): [number, number] => {
    const { x, y } = getViewerOffsetPoint(viewer, evt);
    return toolTransform(x, y);
  }

  const getCurrentScale = () => {
    const containerWidth = viewer.viewport.getContainerSize().x;
    const zoom = viewer.viewport.getZoom(true);
    return zoom * containerWidth / viewer.world.getContentFactor();
  }

  const getHitTolerance = () => HIT_TOLERANCE_BASE / getCurrentScale();

  const onGrab = (evt: CustomEvent<PointerEvent>) => {
    viewer.setMouseNavEnabled(false);

    // Record timestamp, so we can differentiate between actual
    // grab (edit) and click (possibly select overlapping shape)
    grabbedAt = evt.timeStamp;
  }

  const onRelease = (evt: CustomEvent<PointerEvent>) => { 
    viewer.setMouseNavEnabled(true);

    const timeDifference = performance.now() - (grabbedAt || 0);
    if (timeDifference < 300) {
      // Click - check if another shape needs selecting
      const [x, y] = eventToImage(evt.detail);
      const buffer = getHitTolerance();

      const hits = store.getAt(x, y, undefined, buffer, true);
      const topSelectable = hits.filter(hit => 
        selection.evalSelectAction(hit) !== UserSelectAction.NONE && // Hit is selectable...
        (!filter || filter(hit)))[0]; // ...and not filtered

      if (topSelectable && !editableAnnotations!.find(e => e.id === topSelectable.id)) {
        hover.set(topSelectable.id);

        const next = updateSelection(topSelectable.id, evt.detail, selection, multiSelect);
        selection.userSelect(next);
      }
    }
  }

  const onPointerMove = (evt: PointerEvent) => {
    const { x, y } = viewerOffsetPointToImageXY(viewer, getViewerOffsetPoint(viewer, evt));

    const buffer = getHitTolerance();
    const hit = store.getAt(x, y, filter, buffer);
    if (hit) {
      if ($hover !== hit.id)
        hover.set(hit.id);
    } else {
      // Should never happen, since move would only fire above an SVG shape
      if ($hover)
        hover.set(undefined);
    }
  }

  const onChangeSelected = (annotation: ImageAnnotation) => (event: CustomEvent<Shape>) => {  
    const { target } = annotation;

    // We don't consider a shape edit an 'update' if it happens within 10mins
    const GRACE_PERIOD = 10 * 60 * 1000;

    const isUpdate = 
      target.creator?.id !== user.id ||
      !target.created ||
      new Date().getTime() - target.created.getTime() > GRACE_PERIOD;

    store.updateTarget({
      ...target,
      selector: event.detail,
      created: isUpdate ? target.created : new Date(),
      updated: isUpdate ? new Date() : undefined,
      updatedBy: isUpdate ? user : undefined
    });
  }

  const onSelectionCreated = <T extends Shape>(evt: CustomEvent<T>) => {
    const id = uuidv4();

    const annotation: ImageAnnotation = {
      id,
      bodies: [],
      target: {
        annotation: id,
        selector: evt.detail,
        creator: user,
        created: new Date()
      }
    }

    // @ts-ignore
    store.addAnnotation(annotation);

    selection.setSelected(annotation.id);

    viewer.setMouseNavEnabled(true);
  }

  // To get around lack of TypeScript support in Svelte markup
  const getEditor = (shape: Shape): typeof SvelteComponent => _getEditor(shape)!;

  onMount(() => {
    const onPointerMove = (evt: PointerEvent) => {
      if (($selection as Selection).selected.length === 0) return;

      const { x, y } = viewerOffsetPointToImageXY(viewer, getViewerOffsetPoint(viewer, evt));
      const buffer = getHitTolerance();

      isHovered = Boolean(store.getAt(x, y, filter, buffer));    
    }

    const onFlip = (evt: FlipEvent) => {
      isFlipped = evt.flipped;
    }

    viewer.addHandler('flip', onFlip);
    (viewer.element as HTMLElement).addEventListener('pointermove', onPointerMove);

    return () => {
      viewer.removeHandler('flip', onFlip);
      (viewer.element as HTMLElement)?.removeEventListener('pointermove', onPointerMove);
    }
  });
</script>

<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
<OSDLayer viewer={viewer} let:transform let:scale>
  <svg 
    tabindex={0}
    class="a9s-annotationlayer a9s-osd-drawinglayer"
    class:drawing={drawingEnabled}
    class:editing={editableAnnotations}
    class:hover={isHovered}
    data-flipped={isFlipped}
    on:pointermove={onPointerMove}>
    <g 
      bind:this={drawingEl}
      transform={transform}>
      {#if drawingEl && editableAnnotations?.length === 1}
        {#each editableAnnotations.filter(a => isImageAnnotation(a)) as editable}
          {@const editor = getEditor(editable.target.selector)}
          {#if editor}
            {#key editable.id}
              <EditorMount
                target={drawingEl}
                editor={getEditor(editable.target.selector)}
                disableRectangleRotation={disableRectangleRotation}
                annotation={editable}
                style={style}
                transform={{ elementToImage: toolTransform }}
                viewportScale={scale}
                on:grab={onGrab} 
                on:change={onChangeSelected(editable)}
                on:release={onRelease} />
            {/key}
          {/if}
        {/each}
      {:else if (drawingEl && tool && drawingEnabled)} 
        {#key `${toolName}-${toolMountKey}`}
          <OSDToolMount
            target={drawingEl}
            tool={tool}
            drawingMode={drawingMode}
            transform={{ elementToImage: toolTransform }}
            viewer={viewer}
            viewportScale={scale}
            opts={opts}
            on:create={onSelectionCreated} />
        {/key}
      {/if}
    </g>
  </svg>
</OSDLayer>

<style>
  svg {
    pointer-events: none;
  }
  
  svg.drawing, 
  svg.editing * {
    pointer-events: all;
  }

  svg.hover {
    cursor: pointer;
  }

  svg * {
    pointer-events: all;
  }
</style>
