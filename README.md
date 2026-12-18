# Annotorious - JavaScript Image Annotation Framework

Annotorious is a JavaScript framework for building image annotation apps. It works with ordinary web images
as well as with high-resolution, deep-zoom images.

Annotorious takes care of the complicated parts: drawing tools, rendering, state management and the annotation lifecycle. You just mount the annotator, connect your storage, and customize the look and behavior through the API and plugins.

- **Deep-zoom ready:** annotate gigapixel-scale images, with the same API as for plain images
- **Flexible:** a rich API for everything from simple labeling tools to multi-user, real-time collaboration
- **Works with any stack:** plain JavaScript at its core, with optional React bindings
- **Fast:** stays smooth with tens of thousands of annotations
- **Standards-based:** compatible with the [W3C Web Annotation Data Model](https://www.w3.org/TR/annotation-model/) and [IIIF](https://iiif.io)

Visit the [project website](https://annotorious.dev) for documentation and live demos.

> [!CAUTION]
> **Annotorious 4 is a work in progress.** Some packages listed below are not published yet, and details may
> change before the official release. Upgrading from version 3? See the [migration guide](docs/migrations/v3-to-v4.md).

## Packages

Most applications use Annotorious through one of its **root-level packages**:

| Package | Description | Status |
| --- | --- | --- |
| `@annotorious/image` | Annotate plain images | Work in progress |
| `@annotorious/openseadragon` | Annotate zoomable images with [OpenSeadragon](https://openseadragon.github.io/) | Preview available |
| `@annotorious/react` | React bindings for `image` and `openseadragon` | Work in progress |

## Documentation

- [Project website](https://annotorious.dev): documentation and live demos
- [Migrating from version 3 to 4](docs/migrations/v3-to-v4.md)

## License

Annotorious is [MIT](LICENSE) licensed.

## Community

Visit the [Discussion Forum](https://github.com/annotorious/annotorious/discussions) for community support, or file an
issue on the [Issue Tracker](https://github.com/annotorious/annotorious/issues).