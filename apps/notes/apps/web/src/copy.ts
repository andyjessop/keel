/**
 * Every word a person reads in the web client, in one place (rule K-28).
 *
 * Components, Redux messages, requirements and router titles import `copy` and
 * say `copy.<area>.<key>`. An area is a module or a root concern, grouped
 * inside by page, card or dialog. Values are plain strings, or small functions
 * where a sentence needs a number or a name. There is no translation layer.
 *
 * Wire values, error codes, route names, ids and class names stay in code; a
 * label chosen by a wire value is keyed by it. `index.html` keeps its own title.
 * A module copied into another app takes its area here with it.
 */

/** Said both when reading a file fails and when that failure's outcome is unknown. */
const fileUnreadable = "The file could not be read.";
/** Said when the reply to either command of an upload is lost. */
const attachUncertain =
  "We couldn't confirm that the file was attached. Try again to finish it without attaching it twice.";

export const copy = {
  app: {
    /** Route titles, which become the document title. */
    title: {
      signIn: "Sign in",
      signUp: "Create an account",
      notes: "Notes",
      noteDetail: "Note",
      newNote: "New note",
      accessTokens: "Access tokens",
      device: "Connect a command line",
      notFound: "Not found",
    },
    loading: "Loading",
    /** The heading of a route that failed, by the resolver's reason. */
    failure: {
      "not-found": "Not found",
      forbidden: "No access",
      unavailable: "Unavailable",
      error: "Something went wrong",
    },
    retryButton: "Try again",
    notesLink: "Your notes",
  },

  notFound: {
    title: "This page could not be found",
    description: "Check the address, or go back to your notes.",
    notesLink: "Your notes",
  },

  session: {
    fields: {
      name: "Name",
      email: "Email",
      password: "Password",
    },
    validation: {
      nameMissing: "Enter your name.",
      emailMissing: "Enter your email address.",
      passwordMissing: "Enter your password.",
      passwordTooShort: "Use at least 8 characters.",
    },
    signIn: {
      heading: "Sign in",
      submitButton: "Sign in",
      signUpLink: "Create an account",
      failed: "You could not be signed in.",
    },
    signUp: {
      heading: "Create an account",
      submitButton: "Create account",
      signInLink: "Already have an account? Sign in",
      failed: "Your account could not be created.",
    },
    signOut: {
      button: "Sign out",
      failed: "You could not be signed out.",
    },
    check: {
      failed: "Your session could not be checked.",
    },
  },

  notes: {
    list: {
      heading: "Notes",
      /** The sort button, keyed by the `sort` it would change to. */
      sortBy: {
        title: "Sort by title",
        updated: "Sort by last updated",
      },
      newNoteLink: "New note",
      accessTokensLink: "Access tokens",
      columns: {
        title: "Title",
        updated: "Updated",
        actions: "Actions",
      },
      loading: "Loading notes",
      emptyTitle: "No notes yet",
      emptyDescription: "Notes you write appear here.",
      failedTitle: "Something went wrong",
      loadFailed: "The notes could not be loaded.",
      retryButton: "Try again",
      loadMoreButton: "Load more notes",
      loadMoreFailed: "More notes could not be loaded.",
      dismissButton: "Dismiss",
      liveRevision: (revision: number) => `Live: notebook revision ${revision}`,
    },
    archive: {
      label: (title: string) => `Archive ${title}`,
      retryButton: "Retry archive",
      dismissButton: "Dismiss",
      failed: "The note could not be archived.",
      uncertain:
        "We couldn't confirm that the note was archived. Retry archive to finish it without a conflict.",
    },
    detail: {
      allNotesLink: "All notes",
      archived: "This note is archived.",
      loadFailed: "The note could not be loaded.",
    },
    editor: {
      heading: "New note",
      titleLabel: "Title",
      bodyLabel: "Note",
      saveButton: "Save",
      retryButton: "Retry save",
      titleMissing: "Enter a title.",
      titleTooLong: "Use 80 characters or fewer.",
      bodyTooLong: (max: number) =>
        `Use ${max.toLocaleString("en-GB")} characters or fewer.`,
      failed: "The note could not be saved.",
      invalid:
        "The note could not be saved. Check the title and text, then try again.",
      /** The server never wrote this: there was no reply to read. */
      uncertain:
        "We couldn't confirm that your note was saved. Your draft is still here. Retry to save it without making a duplicate.",
    },
    activity: {
      heading: "Activity",
      label: "Activity",
      loading: "Loading activity",
      failedTitle: "The activity could not be loaded",
      loadFailed: "The activity could not be loaded.",
      empty: "Nothing has happened in this notebook since activity began.",
      /** One line of activity, keyed by the event's kind. */
      line: {
        created: (actor: string, title: string) =>
          `${actor} created “${title}”`,
        renamed: (actor: string, title: string) =>
          `${actor} renamed “${title}”`,
        archived: (actor: string, title: string) =>
          `${actor} archived “${title}”`,
        attached: (actor: string, title: string) =>
          `${actor} attached a file to “${title}”`,
      },
    },
  },

  notebooks: {
    load: {
      failed: "Your notebooks could not be loaded.",
    },
    switcher: {
      label: "Notebook",
      sharedWithYou: (name: string) => `${name} (shared with you)`,
    },
    notice: {
      accessLost:
        "You no longer have access to that notebook. You're back in your own notes.",
      dismissButton: "Dismiss",
    },
    members: {
      label: "Sharing",
      heading: "Members",
      loading: "Loading members",
      failedTitle: "The members could not be loaded",
    },
    share: {
      emailLabel: "Email address",
      submitButton: "Share",
      retryButton: "Retry",
      invalid: "Enter the email address they signed up with.",
      notLoaded: "The member list hasn't loaded yet. Try again in a moment.",
      failed: "They could not be added to this notebook.",
      uncertain:
        "We couldn't confirm that they were added. Retry to add them without a conflict.",
    },
    remove: {
      label: (name: string) => `Remove ${name}`,
      retryButton: "Retry remove",
      dismissButton: "Dismiss",
      failed: "They could not be removed from this notebook.",
      uncertain:
        "We couldn't confirm that they were removed. Retry remove to finish it without a conflict.",
    },
  },

  attachments: {
    section: {
      label: "Note attachments",
      heading: "Attachments",
      listLabel: "Attachments",
      loading: "Loading attachments",
      failedTitle: "The attachments could not be loaded",
      loadFailed: "The attachments could not be loaded.",
      retryButton: "Try again",
      empty: "Nothing is attached to this note.",
    },
    row: {
      downloadLink: "Download",
      downloadLabel: (fileName: string) => `Download ${fileName}`,
    },
    chooser: {
      label: "Attach a file",
      hint: "Up to 10 MiB.",
    },
    /** A file's size, with the number already rounded. */
    size: {
      bytes: (count: number) => `${count} B`,
      kibibytes: (count: number) => `${count} KiB`,
      mebibytes: (count: string) => `${count} MiB`,
    },
    upload: {
      /** What a running upload says, keyed by its phase. */
      progress: {
        hashing: (fileName: string) => `Reading ${fileName}…`,
        reserving: (fileName: string) => `Preparing ${fileName}…`,
        uploading: (fileName: string) => `Uploading ${fileName}…`,
        finalising: (fileName: string) => `Finishing ${fileName}…`,
      },
      /** A step that was refused, keyed by the phase. */
      failed: {
        hashing: fileUnreadable,
        reserving: "The file could not be attached.",
        uploading: "The file could not be uploaded.",
        finalising: "The file could not be attached.",
      },
      /** A step whose outcome is unknown, keyed by the phase. */
      uncertain: {
        hashing: fileUnreadable,
        reserving: attachUncertain,
        uploading: "The upload was interrupted. Try again to send the file.",
        finalising: attachUncertain,
      },
      tooLarge:
        "That file is larger than 10 MiB, the most an attachment can be.",
      emptyFile: "That file is empty.",
      fileGone: "The file is no longer available. Choose it again.",
      reference: (requestId: string) => ` Reference: ${requestId}`,
      retryButton: "Try again",
      dismissButton: "Dismiss",
    },
  },

  tokens: {
    page: {
      heading: "Access tokens",
      notesLink: "Notes",
      intro:
        "A token lets a program, such as an MCP client, read or rename your notes as you. It works only at /api/mcp, stops at its expiry, and stops the moment you revoke it.",
    },
    list: {
      label: "Your access tokens",
      columns: {
        name: "Name",
        access: "Access",
        hint: "Ends with",
        expiry: "Expiry",
        actions: "Actions",
      },
      loading: "Loading access tokens",
      emptyTitle: "No access tokens",
      emptyDescription: "A token you create appears here, without its secret.",
      failedTitle: "Something went wrong",
      loadFailed: "Your access tokens could not be loaded.",
      retryButton: "Try again",
    },
    row: {
      readAndWrite: "Read and write",
      readOnly: "Read only",
      expired: "Expired",
      expires: (date: string) => `Expires ${date}`,
      revokeButton: "Revoke",
      revokeLabel: (name: string) => `Revoke ${name}`,
    },
    form: {
      label: "Create a token",
      heading: "New token",
      nameLabel: "Name",
      accessLabel: "Access",
      /** Keyed by the form's `access` value. */
      access: {
        read: "Read notes",
        write: "Read and rename notes",
      },
      expiryLabel: "Expires after",
      days: (days: string) => `${days} days`,
      submitButton: "Create token",
      nameMissing: "Name the token, so you can tell it apart later.",
      nameTooLong: "Use 80 characters or fewer.",
      failed: "The token could not be created.",
      uncertain:
        "We couldn't confirm that the token was created. If it appears in the list below, revoke it and create another: its secret can't be shown again.",
      tooMany: "You already hold the most tokens allowed. Revoke one first.",
    },
    reveal: {
      copyNow: (name: string) => `Copy “${name}” now. It won't be shown again.`,
      copyLabel: "Copy the token",
      doneButton: "I have copied it",
    },
    revoke: {
      dismissButton: "Dismiss",
      failed: "The token could not be revoked.",
      uncertain:
        "We couldn't confirm that it was revoked. Revoke it again to make sure.",
    },
  },

  device: {
    page: {
      heading: "Connect a command line",
      notesLink: "Your notes",
    },
    enter: {
      intro:
        "Enter the code your terminal is showing, to sign that command line in to your account.",
      codeLabel: "Code",
      checkButton: "Check code",
      codeMissing: "Enter the code shown in your terminal.",
      checkFailed: "The code could not be checked.",
    },
    confirm: {
      warning: (name: string | null) =>
        `Approve only if you started this sign-in yourself and your terminal shows the same code. The command line will be able to do anything you can do, as ${name ?? ""}, until it signs out.`,
      approveButton: "Approve",
      denyButton: "Deny",
      failed: "Your answer could not be sent. Try again.",
    },
    /** What happened, keyed by the decision sent. */
    done: {
      approve: "Command line approved. Return to your terminal.",
      deny: "Sign-in refused. The command line gets no access.",
    },
  },
};
