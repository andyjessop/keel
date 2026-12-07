import { keelBaseQuery } from "@keel/core/http";
import { createApi } from "@reduxjs/toolkit/query/react";

// Modules add their endpoints with api.injectEndpoints.
export const api = createApi({
  reducerPath: "api",
  baseQuery: keelBaseQuery(),
  tagTypes: [],
  endpoints: () => ({}),
});
