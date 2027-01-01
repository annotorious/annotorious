import { dequal } from 'dequal/lite';

export interface PeerPresence {

  peerId: string;

  /** Whatever the peer has published. Comes from the network: validate before use! **/
  state: unknown;

}

/** Shares a state object of your choice with all other peers, e.g. for `@annotorious/plugin-presence` **/
export interface PresenceChannel {

  /** Replaces this peer's state. Use undefined to stop sharing. **/
  publish(state: unknown): void;

  /** Reports the other peers' states right away, then whenever they change **/
  subscribe(onChange: (peers: PeerPresence[]) => void): () => void;

}

/** Keeps track of what this peer and others have published. Sending and receiving is up to `mountSync`. **/
export const createPresenceRegistry = (onPublish: () => void) => {
  let own: unknown;

  const peers = new Map<string, unknown>();

  const listeners = new Set<(peers: PeerPresence[]) => void>();

  const getPeers = (): PeerPresence[] => [...peers].map(([peerId, state]) => ({ peerId, state }));

  // Callbacks may add or remove listeners: iterate over a copy
  const notify = () => [...listeners].forEach(listener => listener(getPeers()));

  const set = (peerId: string, state: unknown) => {
    if (dequal(peers.get(peerId), state)) return;

    if (state === undefined)
      peers.delete(peerId);
    else
      peers.set(peerId, state);

    notify();
  }

  const clear = () => {
    const isEmpty = peers.size === 0;
    peers.clear();
    if (!isEmpty) notify();
    listeners.clear();
  }

  const channel: PresenceChannel = {
    publish: state => {
      own = state;
      onPublish();
    },
    subscribe: onChange => {
      listeners.add(onChange);
      onChange(getPeers());
      return () => { listeners.delete(onChange); };
    }
  };

  return {
    channel,
    clear,
    /** This peer's state, in the form that gets added to messages **/
    getOwn: () => own === undefined ? {} : { presence: own },
    set
  };
}
