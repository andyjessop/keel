import { z } from "zod";

/** The one program that may ask for a device code: the Notes command line. */
export const DEVICE_CLIENT_ID = "keel-notes-cli";

export const clientId = z.string().min(1).max(100);
/** The secret the program polls with. A person never sees it. */
export const deviceCode = z.string().min(1).max(191);
/** The short code a person compares and approves. Case and hyphens don't matter. */
export const userCode = z.string().trim().min(1).max(32);

export const deviceCodeInput = z.strictObject({ clientId });
export const deviceAuthorisation = z.strictObject({
  deviceCode,
  userCode,
  verificationUri: z.url(),
  /** The same page with the code already filled in. */
  verificationUriComplete: z.url(),
  /** Seconds until both codes stop working. */
  expiresIn: z.int().positive(),
  /** Seconds to wait between polls. */
  interval: z.int().positive(),
});

export const deviceTokenInput = z.strictObject({ clientId, deviceCode });
/** A new session for the person who approved, to send as a bearer token. */
export const deviceToken = z.strictObject({
  token: z.string().min(1).max(512),
});

export const userCodeInput = z.strictObject({ userCode });
/** What a person is about to approve or deny. */
export const deviceRequest = z.strictObject({ userCode, clientId });

export type DeviceAuthorisation = z.infer<typeof deviceAuthorisation>;
export type DeviceRequest = z.infer<typeof deviceRequest>;
export type UserCodeInput = z.infer<typeof userCodeInput>;
