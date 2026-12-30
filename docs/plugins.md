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
- Registering an existing name or shape type replaces the built-in tool or editor. Removing yours restores it.
- If the current tool is removed, the annotator switches back to `rectangle`.
- Set `{ drawingMode: 'click' }` or `{ drawingMode: 'drag' }` in the registration options if your tool only works in one mode. Otherwise, it should support both, and check `props.drawingMode`.
- In drag mode, call `stopImmediatePropagation()` on `pointerup` events that belong to your tool, such as a click that adds a vertex. Otherwise, the click also selects the annotation underneath.

Tools and editors are [Solid](https://www.solidjs.com) components. They receive `DrawingToolProps` and `EditorImplementationProps`, respectively. `@annotorious/core-image` exports the building blocks of the built-in editors: `Editor`, `Handle` and `MidpointHandle`.

> [!IMPORTANT]
> Declare `solid-js`, `@solidjs/web`, `@annotorious/core` and `@annotorious/core-image` as **peer dependencies**, and don't bundle them. Your components must use the same copy of Solid as the annotator, or reactivity and cleanup won't work.
