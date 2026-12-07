import { Args, Flags } from "@oclif/core";

import { tokenFor } from "../../account.ts";
import { NotesCommand } from "../../command.ts";
import { createNote } from "../../notes.ts";

export default class NotesCreate extends NotesCommand {
  static override description = "Create a note.";

  static override args = {
    title: Args.string({ description: "The note's title.", required: true }),
  };

  static override flags = {
    body: Flags.string({ description: "The note's text.", default: "" }),
  };

  async run(): Promise<void> {
    const { args, flags } = await this.parse(NotesCreate);
    const server = await this.signedInServer(flags.url);
    const token = await tokenFor(server, this.store);
    const { noteId } = await createNote(server, token, {
      title: args.title,
      body: flags.body,
    });
    this.log(`Created note ${noteId}.`);
  }
}
