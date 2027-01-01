import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '@annotorious/core';
import type { SyncMessage } from './protocol';
import { mountSync, type MountedSync, type Syncable, type SyncOptions } from './sync';
import { createBroadcastChannelTransport } from './transport';

export type { PeerPresence, PresenceChannel } from './presence';
export * from './protocol';
export * from './sync';
export * from './transport';

export const DEFAULT_CHANNEL = 'annotorious-broadcast-sync';

export interface BroadcastSyncOptions extends SyncOptions {

  /**
   * BroadcastChannel name. All annotators on the same channel (and origin)
   * sync with each other. Use one channel per document, e.g. derived from
   * the image URL or a document ID. Default: 'annotorious-broadcast-sync'
   */
  channel?: string;

}

/**
 * Syncs an annotator with all other annotators on the same BroadcastChannel,
 * across browser tabs and windows of the same origin.
 */
export const BroadcastSync = <
  T extends RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(
  anno: Syncable<T, D>,
  opts: BroadcastSyncOptions = {}
): MountedSync => {
  const { channel = DEFAULT_CHANNEL, ...syncOpts } = opts;

  const transport = createBroadcastChannelTransport<SyncMessage<T, D>>(channel);
  const sync = mountSync(anno, transport, syncOpts);

  const destroy = () => {
    sync.destroy();
    transport.destroy();
  }

  return { peerId: sync.peerId, presence: sync.presence, destroy };
}
