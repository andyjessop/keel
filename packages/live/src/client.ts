/** The client side of Keel's live queries. */
export {
  type LiveExtra,
  type LiveQueryOptions,
  liveQuery,
  liveReconnectDelay,
  type RefetchableApi,
} from "./query.ts";
export {
  createFakeLiveClient,
  createLiveClient,
  type FakeLiveClient,
  type LiveClient,
  type LiveClose,
  LiveClosedError,
  type LiveHandle,
  type LiveSnapshot,
  liveCloseStatus,
} from "./socket.ts";
