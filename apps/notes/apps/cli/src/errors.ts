/** A failure to tell the person about, in words meant for them. */
export class CliError extends Error {
  override name: string = "CliError";
}

/** The server said no, with an RFC 9457 problem body. */
export class ApiError extends CliError {
  override name: string = "ApiError";
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** No answer came back, so nothing is known about what the server did. */
export class UnreachableError extends CliError {
  override name: string = "UnreachableError";
}

/** Text from the server, safe to write to a terminal: no control characters. */
export const printable = (text: string): string =>
  text.replace(/\p{Cc}/gu, " ");
