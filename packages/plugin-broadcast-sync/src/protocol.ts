import type { RuntimeAnnotation, RuntimeDraftAnnotation } from '@annotorious/core';

/**
 * Wire protocol version. Peers ignore messages with a different version,
 * e.g. from a stale tab still running an older build.
 */
export const PROTOCOL_VERSION = 1;

/**
 * Annotation and draft changes, as reported by a single local store change
 * event. Started and updated drafts are both sent as `upserted` – this keeps
 * the receiving side idempotent, and lets it recover from a missed `started`.
 */
export interface SyncChanges<
  T extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> {

  annotations: {

    /** Created or updated annotations. Excludes annotations created via draft promotion **/
    upserted: T[];

    deleted: string[];

  };

  drafts: {

    /** Started or updated drafts **/
    upserted: D[];

    completed: string[];

    canceled: string[];

    /** Drafts promoted to annotations. Carries the resulting annotation **/
    promoted: { draftId: string, annotation: T }[];

  };

}

/** Fields every message carries **/
export interface SyncEnvelope {

  v: typeof PROTOCOL_VERSION;

  /** The sender's peer ID **/
  peerId: string;

}

/** 
 * Optional presence state of the sender, e.g. who the user is, and what they have 
 * selected. Opaque to the sync logic. Undefined if the sender isn't sharing any.
 */
export interface WithPresence {

  presence?: unknown;

}

/** Message payloads, by type **/
export type SyncMessageBody<
  T extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> =

  /** Sent on mount (and on back/forward cache restore). Asks other peers for a snapshot **/
  | { type: 'hello' } & WithPresence

  /** Reply to `hello`, addressed to the new peer. Includes the sender's own drafts only **/
  | { type: 'snapshot', to: string, annotations: T[], drafts: D[] } & WithPresence

  /** One local store change event **/
  | { type: 'changes', changes: SyncChanges<T, D> }

  /** The sender's presence state has changed **/
  | { type: 'presence' } & WithPresence

  /** Periodic sign of life. Carries the sender's current drafts and presence, for reconciliation **/
  | { type: 'heartbeat', drafts: D[] } & WithPresence

  /** Sent when sync is destroyed, and on page hide. Lets other peers remove this peer's drafts immediately **/
  | { type: 'goodbye' };

export type SyncMessage<
  T extends RuntimeAnnotation = RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
> = SyncEnvelope & SyncMessageBody<T, D>;

export type SyncMessageType = SyncMessage['type'];
