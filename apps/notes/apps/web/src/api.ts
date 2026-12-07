import { keelBaseQuery } from "@keel/core/http";
import { createApi } from "@reduxjs/toolkit/query/react";

// The CSRF token is read structurally from the session module's slice, so this file imports no module.
export const api = createApi({
  reducerPath: "api",
  baseQuery: keelBaseQuery<{ session: { csrfToken: string | null } }>({
    csrf: (state) => state.session.csrfToken,
  }),
  tagTypes: ["Note", "Members", "Tokens", "Attachments"],
  endpoints: () => ({}),
});
