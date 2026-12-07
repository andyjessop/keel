import { problemSchema } from "@keel-notes/contracts/problem";
import type { z } from "zod";

import { ApiError, CliError, printable, UnreachableError } from "./errors.ts";

export interface Server {
  /** The Worker's origin, such as http://127.0.0.1:8787. */
  origin: string;
  fetch: typeof globalThis.fetch;
}

export interface Call {
  method?: "GET" | "POST" | "DELETE";
  path: string;
  body?: unknown;
  /** The session this command line holds. */
  token?: string;
  headers?: Record<string, string>;
}

const TIMEOUT_MS = 30_000;

async function send(server: Server, call: Call): Promise<Response> {
  const headers: Record<string, string> = {
    // The Worker refuses an unsafe request from any origin but its own.
    origin: server.origin,
    ...call.headers,
  };
  if (call.token) {
    headers.authorization = `Bearer ${call.token}`;
  }
  if (call.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  let response: Response;
  try {
    response = await server.fetch(new URL(call.path, server.origin), {
      method: call.method ?? "GET",
      headers,
      ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
      // A redirect could carry the token somewhere else.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new UnreachableError(`Could not reach ${server.origin}.`);
  }
  if (!response.ok) {
    throw await refusal(response);
  }
  return response;
}

async function refusal(response: Response): Promise<ApiError> {
  const problem = problemSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!problem.success) {
    return new ApiError(
      response.status,
      "unknown",
      `The server answered ${response.status}.`,
    );
  }
  const { code, detail, title, requestId } = problem.data;
  return new ApiError(
    response.status,
    code,
    printable(`${detail ?? title} (request ${requestId})`),
  );
}

/** One request whose answer is read with a shared contract. */
export async function request<Schema extends z.ZodType>(
  server: Server,
  call: Call,
  schema: Schema,
): Promise<z.output<Schema>> {
  const response = await send(server, call);
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    throw new CliError(
      `${server.origin} sent an answer this version of keel-notes does not understand.`,
    );
  }
  return parsed.data;
}

/** One request that is answered with no body. */
export async function requestEmpty(server: Server, call: Call): Promise<void> {
  await send(server, call);
}
