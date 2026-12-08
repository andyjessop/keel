import { isRequestError } from "@keel/core/errors";
import {
  failed,
  pending,
  ready,
  redirect,
  requirement,
} from "@keel/core/resolve";

import { copy } from "../../copy.ts";
import { router } from "../../router.ts";
import { sessionApi } from "./redux.ts";

const selectSession = sessionApi.endpoints.session.select();

/** The user must be signed in. A 401 sends them to sign in, and back here afterwards. */
export const signedIn = requirement({
  start: () => sessionApi.endpoints.session.initiate(),
  check: (state: Parameters<typeof selectSession>[0], route) => {
    const result = selectSession(state);
    if (result.data) {
      return ready();
    }
    if (result.isError) {
      return isRequestError(result.error) && result.error.status === 401
        ? redirect(router.replace("signIn", { query: { returnTo: route.url } }))
        : failed("error", copy.session.check.failed);
    }
    return pending();
  },
});
