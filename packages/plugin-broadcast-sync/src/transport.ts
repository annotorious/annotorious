/**
 * Moves sync messages between peers. `mountSync` only ever talks to this
 * interface, so a WebSocket relay, a WebRTC data channel, etc. can replace
 * the BroadcastChannel transport without changes to the sync logic.
 *
 * Transports are not required to filter out the sender's own messages,
 * or to guarantee delivery. `mountSync` ignores its own messages, and
 * heartbeats reconcile drafts after lost messages.
 */
export interface SyncTransport<M = unknown> {

  send(message: M): void;

  /** Registers a listener for incoming messages. Returns a function that unregisters it. **/
  onMessage(callback: (message: M) => void): () => void;

  destroy(): void;

}

/**
 * Transport based on the browser's native BroadcastChannel. Same-origin,
 * cross-tab, no server required. Messages are copied with the structured
 * clone algorithm, so plain annotation objects pass through as-is.
 */
export const createBroadcastChannelTransport = <M = unknown>(channel: string): SyncTransport<M> => {
  const bc = new BroadcastChannel(channel);

  const listeners = new Set<(message: M) => void>();

  bc.onmessage = (event: MessageEvent<M>) => listeners.forEach(fn => fn(event.data));

  const send = (message: M) => bc.postMessage(message);

  const onMessage = (callback: (message: M) => void) => {
    listeners.add(callback);
    return () => { listeners.delete(callback); };
  }

  const destroy = () => {
    listeners.clear();
    bc.onmessage = null;
    bc.close();
  }

  return { send, onMessage, destroy };
}
