# @annotorious/plugin-broadcast-sync

Real-time multiplayer sync for Annotorious. Annotations, and shapes other users are still drawing, sync live between all annotators on the same [BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel): that is, across browser tabs and windows of the same origin. No server required.

The plugin also serves as the reference implementation for other transports (WebSocket, WebRTC, …). The sync logic only talks to a small `SyncTransport` interface.

## Usage

```ts
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { BroadcastSync } from '@annotorious/plugin-broadcast-sync';

const anno = createOpenSeadragonAnnotator(viewer);

const sync = anno.addPlugin(BroadcastSync, { channel: 'my-document-id' });

// Optional: stop syncing. Happens automatically when the annotator is destroyed.
sync.destroy();
```

The plugin works with any Annotorious annotator: it only uses `anno.store`.

### Options

| Option              | Default                        | Description |
|---------------------|--------------------------------|-------------|
| `channel`           | `'annotorious-broadcast-sync'` | BroadcastChannel name. Use one channel per document. |
| `peerId`            | random UUID                    | This peer's ID. Must be unique among connected peers. |
| `heartbeatInterval` | `5000`                         | Milliseconds between heartbeats. `0` disables heartbeats and peer timeouts. |
| `peerTimeout`       | `3 × heartbeatInterval`        | Milliseconds of silence after which a peer counts as gone, and its drafts are removed. |

### Presence

`sync.presence` shares one object per peer with all others. Use it with [`@annotorious/plugin-presence`](../plugin-presence) to show what other users have selected, and what they are drawing:

```ts
import { PresencePlugin } from '@annotorious/plugin-presence';

anno.addPlugin(PresencePlugin, { provider: sync.presence });
```

You can also use it directly:

- `publish(state)` replaces this peer's state. Use `undefined` to stop sharing. The transport must be able to send it.
- `subscribe(onChange)` reports the other peers' states as `{ peerId, state }[]`, right away and on every change. Peers that haven't published anything are not listed. Returns a function that unsubscribes.

There is only one state per peer. If you use the presence plugin, don't publish your own.

### Custom transports

```ts
import type { RuntimeImageAnnotation } from '@annotorious/core-image';
import { mountSync, type SyncMessage, type SyncTransport } from '@annotorious/plugin-broadcast-sync';

const transport: SyncTransport<SyncMessage<RuntimeImageAnnotation>> = {
  send: message => socket.send(JSON.stringify(message)),
  onMessage: callback => {
    const listener = (event: MessageEvent) => callback(JSON.parse(event.data));
    socket.addEventListener('message', listener);
    return () => socket.removeEventListener('message', listener);
  },
  destroy: () => socket.close()
};

const sync = anno.addPlugin(mountSync, transport);
```

A transport must deliver each message to all other peers. It does not need to filter out the sender's own messages.

## How it works

- **Local changes are broadcast; remote changes are applied with `Origin.REMOTE`.** Remote changes never echo back out, never enter the local undo history, and don't trigger lifecycle events such as `createAnnotation`. Use `anno.store.observe(...)` to react to them. Every local change is broadcast, including undo/redo and `clearAnnotations()`.
- **One message per store change event.** Bulk operations such as `clearAnnotations()` send a single message.
- **Drafts are mirrored under their original `draftId`.** The peer that started a draft owns it. Remote drafts render like local ones. When their owner promotes them, they turn into the resulting annotation everywhere.
- **Late joiners catch up.** A new peer sends `hello`, and every connected peer replies with a snapshot of its annotations and its own drafts.
- **Peers that disappear lose their drafts.** When sync is destroyed, and on page hide, peers send `goodbye`. Since browsers don't guarantee delivery during page teardown, peers also send periodic heartbeats. Heartbeats carry the sender's current drafts, so missed draft messages are repaired too. The same goes for presence state.

## Limitations

- **Last writer wins.** Concurrent edits of the same annotation overwrite each other, and so can undo after a remote edit.
- **Snapshots merge, they don't replace.** A peer that missed deletions (e.g. a page restored from the back/forward cache) keeps the deleted annotations.
- **Annotations loaded through the public API are not broadcast.** `setAnnotations()`, `addAnnotation()` and `loadAnnotations()` write with `Origin.REMOTE`: each peer is expected to load the same initial state from its own backend.
- **Background tabs may time out.** Browsers throttle timers in hidden tabs. If a hidden peer's heartbeats stop arriving, other peers remove its drafts, and restore them on its next heartbeat.
