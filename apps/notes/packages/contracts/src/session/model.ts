import { z } from "zod";

export const userId = z.string().min(1).max(128);
/** Just enough of the person for the app to greet them. No credentials. */
export const user = z.strictObject({
  id: userId,
  name: z.string().min(1).max(200),
});
/**
 * The proof the app must send in `x-csrf-token` with every unsafe request.
 * The server derives it from the session, so it is not a credential on its
 * own: without the session cookie it proves nothing.
 */
export const csrfToken = z.string().min(1).max(256);
/** What the browser may know about its session. The cookie stays out of reach. */
export const session = z.strictObject({ user, csrfToken });

export const signInInput = z.strictObject({
  email: z.email().max(320),
  password: z.string().min(1).max(128),
});
export const signUpInput = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email: z.email().max(320),
  password: z.string().min(8).max(128),
});

export type User = z.infer<typeof user>;
export type Session = z.infer<typeof session>;
export type SignInInput = z.infer<typeof signInInput>;
export type SignUpInput = z.infer<typeof signUpInput>;
