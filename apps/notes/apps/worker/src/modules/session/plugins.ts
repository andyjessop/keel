import { DEVICE_CLIENT_ID } from "@keel-notes/contracts/device";
import { bearer, deviceAuthorization } from "better-auth/plugins";

/**
 * Sign-in for a command line, which has no browser of its own. The program
 * shows a code, a signed-in person approves it on `/device`, and the program
 * receives a new session as a token.
 *
 * `bearer()` lets every route that accepts the session cookie accept that
 * token in `Authorization: Bearer` too, so a command line can do whatever the
 * person who approved it can. Better Auth's own endpoints stay unexposed: the
 * routes are in `modules/device`.
 */
// biome-ignore lint/nursery/useExplicitType: the inferred type carries each plugin's endpoints.
export const authPlugins = () => [
  bearer(),
  deviceAuthorization({
    verificationUri: "/device",
    validateClient: (id: string) => id === DEVICE_CLIENT_ID,
  }),
];
