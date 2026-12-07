import { whoami } from "../account.ts";
import { NotesCommand } from "../command.ts";
import { printable } from "../errors.ts";

export default class Whoami extends NotesCommand {
  static override description = "Show which account you are signed in to.";

  async run(): Promise<void> {
    const { flags } = await this.parse(Whoami);
    const server = await this.signedInServer(flags.url);
    const { user } = await whoami(server, this.store);
    this.log(`Signed in to ${server.origin} as ${printable(user.name)}.`);
  }
}
