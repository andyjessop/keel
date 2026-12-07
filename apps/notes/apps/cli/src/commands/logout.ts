import { logout } from "../account.ts";
import { NotesCommand } from "../command.ts";

export default class Logout extends NotesCommand {
  static override description = "End this command line's session.";

  async run(): Promise<void> {
    const { flags } = await this.parse(Logout);
    const outcome = await logout(
      await this.signedInServer(flags.url),
      this.store,
    );
    this.log(
      outcome === "signed-out"
        ? "Signed out."
        : "Your session had already ended.",
    );
  }
}
