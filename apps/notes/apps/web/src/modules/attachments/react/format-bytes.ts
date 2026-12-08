import { copy } from "../../../copy.ts";

/** A size as a person reads it: `812 B`, `293 KiB`, `4.2 MiB`. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return copy.attachments.size.bytes(bytes);
  }
  if (bytes < 1024 * 1024) {
    return copy.attachments.size.kibibytes(Math.round(bytes / 1024));
  }
  return copy.attachments.size.mebibytes((bytes / (1024 * 1024)).toFixed(1));
}
