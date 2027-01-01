import type { User } from '@annotorious/core';

/** What each peer shares with the others. Always the complete state, never just a change. **/
export interface PresenceUpdate {

  user: User;

  /** IDs of the annotations the user has selected **/
  selected: string[];

  /** IDs of the drafts the user is drawing **/
  drafts: string[];

}

/**
 * Connects the plugin to other peers. `BroadcastSync` and `mountSync` from
 * `@annotorious/plugin-broadcast-sync` have one built in: `sync.presence`.
 * Implement this interface to use the presence feature of your own backend.
 */
export interface PresenceProvider {

  /** Replaces what this peer shares. Undefined means that it no longer takes part. **/
  publish(update: PresenceUpdate | undefined): void;

  /**
   * Reports the latest update from every other peer (but not from this one) right away, then
   * whenever something changes. Peers that have left must no longer be in the list. Returns
   * a function that unsubscribes.
   */
  subscribe(onChange: (peers: { peerId: string, state: unknown }[]) => void): () => void;

}

const toStrings = (value: unknown) => Array.isArray(value)
  ? value.filter((item): item is string => typeof item === 'string') : [];

/** Updates come from the network, and possibly from other versions of this plugin **/
export const parseUpdate = (state: unknown): PresenceUpdate | undefined => {
  const { drafts, selected, user } = (state ?? {}) as Record<string, unknown>;

  if (typeof (user as User | undefined)?.id !== 'string') return;

  return { user: user as User, selected: toStrings(selected), drafts: toStrings(drafts) };
}
