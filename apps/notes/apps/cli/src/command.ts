import { Command, Flags } from "@oclif/core";

import { SIGN_IN_FIRST } from "./account.ts";
import type { Server } from "./api.ts";
import { ApiError, CliError } from "./errors.ts";
import { DEFAULT_URL, serverOrigin } from "./server.ts";
import { configDirectory, type SessionStore, sessionStore } from "./store.ts";

/** What every command shares: which server, where the sign-in is, how failures read. */
export abstract class NotesCommand extends Command {
  static override baseFlags = {
    url: Flags.string({
      description: `The Notes server. Defaults to the one you signed in to, or ${DEFAULT_URL}.`,
      env: "KEEL_NOTES_URL",
    }),
  };

  protected readonly store: SessionStore = sessionStore(configDirectory());

  /** The server named by --url or KEEL_NOTES_URL, or `fallback`. */
  protected server(url: string | undefined, fallback: string): Server {
    return {
      origin: serverOrigin(url ?? fallback),
      fetch: globalThis.fetch,
    };
  }

  /** The server for a command that needs a sign-in: by default, the saved one. */
  protected async signedInServer(url: string | undefined): Promise<Server> {
    return this.server(url, (await this.store.read())?.url ?? DEFAULT_URL);
  }

  /** Prints a failure as a sentence, without a stack trace. */
  protected override async catch(
    error: Error & { exitCode?: number },
  ): Promise<void> {
    if (error instanceof ApiError && error.status === 401) {
      this.error(SIGN_IN_FIRST, { exit: 1 });
    }
    if (error instanceof CliError) {
      this.error(error.message, { exit: 1 });
    }
    await super.catch(error);
  }
}
