# annotorious-image-openseadragon

Annotorious OpenSeadragon binding, using Deck.GL as renderig layer.

## Usage

```ts
import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from 'annotorious-image-openseadragon';

import 'annotorious-image-openseadragon/style.css';

const viewer = OpenSeadragon({
  element: document.getElementById('viewer')!,
  tileSources: '/images/slide.dzi'
});

const annotator = createOpenSeadragonAnnotator(viewer);

viewer.addHandler('open', () => {
  annotator.setAnnotations([{
    id: 'annotation-1',
    bodies: [],
    target: {
      selector: {
        type: 'RECTANGLE',
        geometry: {
          x: 1200, y: 800, w: 240, h: 160,
          bounds: { minX: 1200, minY: 800, maxX: 1440, maxY: 960 }
        }
      }
    }
  }]);
});
```

- The application owns the OpenSeadragon viewer and its image lifecycle.
  A single image opened through the viewer is registered automatically, and
  its annotations may omit `target.source`. Create the annotator before loading
  begins or after the viewer's `open` event, not midway through a multi-image load.
  Images added directly with `addTiledImage` still require explicit registration.
- For multiple images, register each `TiledImage` with a stable source identifier
  using `registerImage(tiledImage, source)`, and include that identifier in each
  annotation's `target.source`. Images can be supplied in OpenSeadragon's
  `tileSources` configuration or added later. Source-less annotations are not
  displayed while multiple images are present.
- Annotations are in the pixel coordinate space of their image. Source-less
  annotations stay associated with their original image during the session;
  clear them or give them an explicit source before replacing that image.
- The current implementation requires unrotated, unflipped images and viewport.
- During animated `TiledImage` resizing, hit-testing and cross-image transfers
  can be inaccurate because OpenSeadragon's inverse conversion uses the target
  image scale. Use immediate resizing when this matters.
- Edited shapes must overlap their image; a drop entirely outside an image returns 
  to the position before the edit. Drag a shape onto another registered image to
  transfer it to the topmost image under the pointer.
- Set `multiSelect: true` when creating the annotator to enable Shift, Ctrl, or
  Cmd-click selection toggling. A modifier-click on empty space preserves the
  selection; a plain click replaces or clears it. Multiple selected annotations,
  including programmatic selections, are highlighted inside one viewer-space
  union box across registered images. Individual editors return when only one
  annotation remains selected. Multi-selection is disabled by default.
- Set `modalSelect: true`, or call `setModalSelect(true)`, to build modal popups: clicks
  and Escape don't deselect a single selected annotation. Only the host application can,
  through the API (e.g. `cancelSelected()`). `clickAnnotation` events still fire. With
  `multiSelect`, users can still add annotations with a modifier key. A multi-selection
  works as usual, so that a plain click replaces or clears it. Disabled by default.
- When the viewer has keyboard focus, use Ctrl+Z/Ctrl+Y (Cmd+Z/Cmd+Shift+Z on
  macOS) to undo/redo. Set `undoRedoKeys: false` to disable these shortcuts.
  Undo/redo shortcuts are ignored in editable fields. Escape clears the selection or, if nothing is
  selected, cancels the shape the user is drawing.
- `fitBounds(id, options)` and `fitBoundsWithConstraints(id, options)` navigate
  to an annotation on its registered image. The ID can also be supplied as
  `{ id }`. Options include `immediately` and `padding` (a number or
  `[top, right, bottom, left]`, scaled relative to the viewer dimensions as
  in the previous version). Points use maximum zoom. Unknown annotations or
  unresolved images cause an error.
- `observeAnnotationClientBounds(id, onChange)` tracks where an annotation is in the
  browser window, e.g. to [build a popup](#popups).
- The `viewportIntersect` event reports the annotations whose bounding boxes intersect
  the visible area, across all registered images. It fires when annotations have come into
  or gone out of view: after pan, zoom, rotation or resize has finished, or when annotations
  or images change. Edits to annotations that stay visible don't fire it. Filters and 
  `setVisible` don't affect the result.
- `loadAnnotations(url, false)` upserts rather than replacing annotations.
  `updateAnnotation(annotation)` returns the previous annotation.
- Selected annotations remain in Deck.GL unless they are editable and have a
  registered editor. Use a style function that checks `state.selected` to
  emphasize selections rendered in Deck.GL; the default style does not do so.
- `registerDrawingTool(name, component, opts)` and
  `registerShapeEditor(match, component, opts)` add custom tools and editors to
  this annotator. Both return a function that removes the tool or editor again.
  `match` is a shape type, or a function that decides whether the editor applies to
  an annotation. The latest match wins, so register general editors before specific
  ones. An annotation keeps its editor while it is selected. See
  [Drawing tools and shape editors](../../docs/plugins.md#drawing-tools-and-shape-editors).
- `addPlugin(plugin, opts)` adds a plugin. See [Plugins](../../docs/plugins.md).
- Call `unregisterImage(source)` after removing an image from OpenSeadragon, and
  `destroy()` to dispose the annotator.

## Popups

Use `observeAnnotationClientBounds(id, onChange)` to keep a popup next to an annotation.
It calls `onChange` with a `DOMRect` immediately, and then whenever the annotation moves in
the browser window, e.g. when the user pans, zooms, scrolls or edits. The value is `undefined`
while the annotation or its image is not in the viewer. The method returns a function that
stops tracking.

```ts
const popup = document.createElement('div');
popup.style.position = 'fixed';
popup.hidden = true;

// Keeps the popup visible in fullscreen mode. Clicks on it don't affect the selection.
annotator.element.append(popup);

let stop: (() => void) | undefined;

annotator.on('selectionChanged', selected => {
  stop?.();
  popup.hidden = true;

  if (selected.length !== 1) return;

  popup.textContent = selected[0].id;

  stop = annotator.observeAnnotationClientBounds(selected[0].id, bounds => {
    popup.hidden = !bounds;
    if (!bounds) return;

    popup.style.left = `${bounds.left}px`;
    popup.style.top = `${bounds.bottom}px`;
  });
});
```

To use a positioning library such as [Floating UI](https://floating-ui.com), pass it
`{ getBoundingClientRect: () => bounds }` as the reference element.