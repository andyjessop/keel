import { PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX } from "@keel-notes/contracts/notes";
import { Flags } from "@oclif/core";

import { tokenFor } from "../../account.ts";
import { NotesCommand } from "../../command.ts";
import { listNotes, noteLines } from "../../notes.ts";

export default class NotesList extends NotesCommand {
  static override description = "List your notes, newest change first.";

  static override flags = {
    limit: Flags.integer({
      description: "How many notes to show.",
      default: PAGE_SIZE_DEFAULT,
      min: 1,
      max: PAGE_SIZE_MAX,
    }),
  };

  async run(): Promise<void> {
    const { flags } = await this.parse(NotesList);
    const server = await this.signedInServer(flags.url);
    const token = await tokenFor(server, this.store);
    for (const line of noteLines(await listNotes(server, token, flags.limit))) {
      this.log(line);
    }
  }
}
