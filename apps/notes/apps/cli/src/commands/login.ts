import { setTimeout as wait } from "node:timers/promises";

import { intro, log, outro, spinner } from "@clack/prompts";

import { finishLogin, startLogin } from "../account.ts";
import { NotesCommand } from "../command.ts";
import { printable } from "../errors.ts";
import { DEFAULT_URL } from "../server.ts";

/**
 * What to show while waiting. A spinner redraws its line, which only a terminal
 * can do, so piped output gets one line at each end instead.
 */
function progress(): Pick<
  ReturnType<typeof spinner>,
  "start" | "stop" | "error"
> {
  return process.stdout.isTTY
    ? spinner()
    : {
        start: (message?: string): void => log.step(message ?? ""),
        stop: (message?: string): void => log.success(message ?? ""),
        error: (message?: string): void => log.error(message ?? ""),
      };
}

export default class Login extends NotesCommand {
  static override description = "Sign in with a code you approve in a browser.";

  async run(): Promise<void> {
    const { flags } = await this.parse(Login);
    const server = this.server(flags.url, DEFAULT_URL);
    const codes = await startLogin(server);

    intro("Sign in to Notes");
    // Printed as it is, so that a long link is never wrapped or boxed.
    this.log(`Open ${printable(codes.verificationUriComplete)}`);
    this.log(`Check that it shows the code ${printable(codes.userCode)}`);

    const waiting = progress();
    waiting.start("Waiting for you to approve it");
    try {
      const name = await finishLogin(server, this.store, codes, (ms) =>
        wait(ms),
      );
      waiting.stop(`Signed in as ${printable(name)}`);
    } catch (error) {
      waiting.error("Not signed in");
      throw error;
    }
    outro(`Saved to ${this.store.path}`);
  }
}
