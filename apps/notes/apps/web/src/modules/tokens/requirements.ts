import { prefetch } from "@keel/core/resolve";

import { tokensApi } from "./redux/catalogue.ts";

/**
 * Start loading my tokens as the page opens, without making the route wait for
 * them. The page draws its own loading and failure states.
 */
export const tokensLoaded = prefetch(tokensApi.endpoints.listTokens);
