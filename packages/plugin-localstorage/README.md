# @annotorious/plugin-localstorage

A demo plugin that persists annotations in the browser's [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

## Usage

```ts
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { LocalStoragePlugin } from '@annotorious/plugin-localstorage';

const anno = createOpenSeadragonAnnotator(viewer);

anno.addPlugin(LocalStoragePlugin, { storeName: 'my-document-id' });
```

The plugin works with any Annotorious annotator. When added, it replaces the current annotations with the stored ones, if there are any. After that, it saves all annotations on every change, including changes made through the API, such as `setAnnotations()`.

### Options

| Option      | Default                      | Description |
|-------------|------------------------------|-------------|
| `storeName` | `'annotorious-localstorage'` | The localStorage key. Use one per document. |

## Limitations

- **For demo purposes only.** Every change rewrites all annotations, and browsers limit localStorage to a few megabytes.
- **No sync between tabs.** If the same document is open in two tabs, the last change wins.
- **No migration.** Annotations stored by the v3 plugin use the v3 data model. Use a different `storeName`, or clear the old data.
