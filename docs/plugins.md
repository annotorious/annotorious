# Plugins

## Using plugins

Add a plugin with `anno.addPlugin(plugin, options)`. It returns the plugin's instance, which provides the plugin's own API (if any), and a `destroy()` method.

```ts
import { BroadcastSync } from '@annotorious/plugin-broadcast-sync';

const sync = anno.addPlugin(BroadcastSync, { channel: 'my-document-id' });

// Optional: remove the plugin again
sync.destroy();
```

`anno.destroy()` destroys all plugins, so you only need to call `destroy()` on a plugin to remove it earlier.

In React, use the `usePlugin(plugin, options)` hook or the `<AnnotoriousPlugin>` component.

## Writing plugins

A plugin is a function that takes the annotator, and optionally an options argument. It returns an object with a `destroy()` method, which must undo everything the plugin did. Add your plugin's API to the same object.

```ts
import type { AnyAnnotator } from '@annotorious/core';

export const CounterPlugin = (anno: AnyAnnotator, opts: { label?: string } = {}) => {
  const onChange = () => console.log(opts.label ?? 'Annotations', getCount());

  const getCount = () => anno.store.getAnnotations().length;

  anno.store.observe(onChange, { scope: 'annotations' });

  return {
    getCount,
    destroy: () => anno.store.unobserve(onChange)
  };
}
```

- **Ask only for what you need.** The type of the first argument determines which annotators the plugin can be added to. The plugin above works with every annotator. A plugin that asks for an `OpenSeadragonAnnotator` can use `anno.viewer`, but TypeScript won't let users add it to an image annotator.
- **Don't restrict the annotation format.** Annotators with a format adapter, such as `W3CImageFormat`, have a different type. Use `AnyAnnotator`, `AnyImageAnnotator` or `OpenSeadragonAnnotator<any, any>` to support them, too.
- **`destroy()` runs before the annotator is destroyed.** You can still use the annotator, its store and the viewer. If the plugin was added with `addPlugin`, `destroy()` runs only once.

### Graphics on top of the image

Plugins that render their own graphics on top of the image should ask for an `AnyImageAnnotator`. Two methods help to keep them in sync with the annotations:

- `anno.observeImageTransform(source, onChange)` reports where the image is on screen, as `[a, b, c, d, e, f]`. That's the same order as in an SVG or CSS `matrix()`. It maps image coordinates to CSS pixels, and includes rotation and flipping. It is `undefined` while the image is not on screen. `source` is the `source` of the annotation target, and can be `undefined` if there is only one image.
- `anno.observeAnnotationFilter(onChange)` reports a function that tells whether an annotation or draft is shown, or hidden through `setFilter()` or `setVisible()`. It doesn't tell if the annotation is in the viewport.

Both call `onChange` right away, then on every change, and return a function that stops observing.

```ts
import type { AnyImageAnnotator } from '@annotorious/core-image';

export const OutlinePlugin = (anno: AnyImageAnnotator, opts: { path: string }) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  svg.innerHTML = '<path fill="none" stroke="red" vector-effect="non-scaling-stroke" />';

  const path = svg.querySelector('path')!;
  path.setAttribute('d', opts.path);

  anno.element.appendChild(svg);

  const unobserve = anno.observeImageTransform(undefined, transform => {
    svg.style.display = transform ? '' : 'none';
    if (transform) path.setAttribute('transform', `matrix(${transform.join(' ')})`);
  });

  return {
    destroy: () => {
      unobserve();
      svg.remove();
    }
  };
}
```

With OpenSeadragon, `anno.element` also contains the viewer's own controls. Append your element to `viewer.canvas` instead to keep it below them.

See [`@annotorious/plugin-presence`](../packages/plugin-presence) for a complete example.

### Drawing tools and shape editors

Plugins that add drawing tools or shape editors should ask for an `AnyImageAnnotator`: every image annotator supports custom tools and editors. That way, they work with both `@annotorious/image` and `@annotorious/openseadragon`.

```ts
import type { AnyImageAnnotator } from '@annotorious/core-image';
import { EllipseEditor } from './ellipse-editor';
import { EllipseTool } from './ellipse-tool';

export const EllipsePlugin = (anno: AnyImageAnnotator) => {
  const removeTool = anno.registerDrawingTool('ellipse', EllipseTool);
  const removeEditor = anno.registerShapeEditor('ELLIPSE', EllipseEditor);

  return {
    destroy: () => {
      removeTool();
      removeEditor();
    }
  };
}
```

```ts
anno.addPlugin(EllipsePlugin);
anno.setDrawingTool('ellipse');
```

- Tools and editors are registered for **this annotator only**.
- Registering an existing tool name replaces that tool, including built-in ones. Removing yours restores it.
- If the current tool is removed, the annotator switches back to `rectangle`.
- Set `{ drawingMode: 'click' }` or `{ drawingMode: 'drag' }` in the registration options if your tool only works in one mode. Otherwise, it should support both, and check `props.drawingMode`.
- In drag mode, call `stopImmediatePropagation()` on `pointerup` events that belong to your tool, such as a click that adds a vertex. Otherwise, the click also selects the annotation underneath.

#### Choosing an editor by annotation

The first argument of `registerShapeEditor` is either a shape type, or a function that decides whether the editor applies to an annotation. Use a function if your editor supports only some shapes of a type. For example, this adds a dedicated editor for lines, next to a general `POLYLINE` editor:

```ts
anno.registerShapeEditor('POLYLINE', PathEditor);

anno.registerShapeEditor(
  ({ target: { selector } }) =>
    selector.type === 'POLYLINE' &&
    selector.editAs === 'line' &&
    selector.geometry.points.length === 2,
  LineEditor
);
```

Sometimes, the geometry alone doesn't tell which editor is the right one. A polyline with two points could be a simple line, or a path that the user wants to extend later. That's what the optional `editAs` field is for. Your drawing tool can set it on the shapes it creates, next to `type`, and your match function can check for it:

```ts
props.onComplete({ type: 'POLYLINE', editAs: 'line', geometry });
```

- `editAs` is a preference, not a rule. You can use any label. If no editor claims it, the shape gets the regular editor for its type.
- Editors should keep the field when they change a shape, e.g. `{ ...shape, geometry }`.
- `W3CImageFormat` keeps the field. It's stored as a `data-edit-as` attribute in the SVG, which other software ignores. Straight polylines with two points and `editAs: 'line'` are stored as SVG `<line>` instead. Rectangles without rotation are stored as `xywh` fragments, and lose the field.

How editors are chosen:

- **The latest match wins**, whether it was registered with a shape type or a function. Register general editors before specific ones: in reverse order, `PathEditor` would be used for all polylines. The built-in editors count as registered first.
- Removing an editor restores the one that matches next. If there is none, the annotation can't be edited, and renders normally.
- **An annotation keeps its editor while it is selected**, even if an edit changes the result of your function. If the user adds a third point in the `LineEditor`, it stays open. `PathEditor` is used the next time the annotation is selected. Your editor must therefore be able to handle every shape it can produce.
- While an annotation is selected, its editor only changes if the shape type changes, the editor is removed, or a new editor is registered that matches the annotation.
- The function receives the whole annotation in Annotorious' internal format, even if the annotator uses a format adapter. Annotorious doesn't validate the geometry for you. If your editor has requirements, check them in the function.

#### Building tools and editors

Tools and editors are [Solid](https://www.solidjs.com) components. They receive `DrawingToolProps` and `EditorImplementationProps`, respectively. `@annotorious/core-image` exports the building blocks of the built-in editors: `Editor`, `Handle` and `MidpointHandle`.

> [!IMPORTANT]
> Declare `solid-js`, `@solidjs/web`, `@annotorious/core` and `@annotorious/core-image` as **peer dependencies**, and don't bundle them. Your components must use the same copy of Solid as the annotator, or reactivity and cleanup won't work.
