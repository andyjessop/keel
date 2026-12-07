/** The signed-in person, as the trusted server code sees them. Never on the wire. */
export interface Actor {
  userId: string;
  name: string;
}

export { csrfTokenFor, isValidCsrfToken } from "./csrf.ts";
export { registerSession } from "./http.ts";
export {
  authFor,
  requireSession,
  sameOriginGuard,
  sessionActor,
} from "./middleware.ts";
export { allowedOrigins } from "./origin.ts";
export { user } from "./schema.ts";
