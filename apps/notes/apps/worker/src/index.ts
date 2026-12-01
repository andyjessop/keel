import { createApp } from "./app.ts";
import { NotebookObjectBase } from "./modules/notebooks/object.ts";
import { firstPageProjection } from "./modules/notes/public.ts";

/**
 * The Durable Object Wrangler registers, one per notebook. The object lives
 * in the notebooks module but needs the notes module's first-page query, and
 * notes already imports notebooks, so the two are joined here, at the root.
 */
export class NotebookObject extends NotebookObjectBase {
  protected readonly firstPage = firstPageProjection;
}

/** Worker entry point. Wrangler serves the built web client for every other path. */
export default createApp();
