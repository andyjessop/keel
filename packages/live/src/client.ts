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
  type LiveAccepts,
  type LiveClient,
  type LiveClose,
  LiveClosedError,
  type LiveHandle,
  LiveInvalidSnapshotError,
  type LiveSnapshot,
  liveCloseStatus,
} from "./socket.ts";
