/**
 * Read-only test-support entry. Browser tests import this to read the shared
 * resource ledger after removing a fixture. It never disposes of anything.
 */
export { resourceSnapshot, type ResourceSnapshot } from '../internal/resources';
