import { CliError } from "./errors.ts";

export const DEFAULT_URL = "http://127.0.0.1:8787";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The origin to talk to. A token travels with most requests, so plain HTTP is
 * accepted only for a Worker on this machine.
 */
export function serverOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new CliError(`"${value}" is not a URL.`);
  }
  const local =
    LOCAL_HOSTS.has(url.hostname) || url.hostname.endsWith(".localhost");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new CliError(`Use https for ${url.host}.`);
  }
  return url.origin;
}
