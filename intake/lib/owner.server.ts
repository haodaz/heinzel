import "server-only";
// The owner (好大壮) is the account whose login equals OWNER_LOGIN, checked on the server only; the browser just
// learns `isOwner` for its own account (the 管理后台 item, /studio).

let warnedMissing = false;

/** Forgets that the missing-OWNER_LOGIN warning was logged (tests only). */
export function resetOwnerWarning(): void {
  warnedMissing = false;
}

/**
 * The owner's login from the environment, lower-cased, or null when it is not set. When the server's own environment
 * lacks it, one line goes to the server log (once per process, never the value) so a missing Vercel variable is easy
 * to spot: without it nobody is the owner (no 管理后台, no 好大壮 sprite).
 */
export function ownerLogin(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const login = env.OWNER_LOGIN?.trim().toLowerCase();
  if (login) return login;
  if (env === process.env && !warnedMissing) {
    warnedMissing = true;
    console.warn("OWNER_LOGIN is not set: no account is treated as the owner (no 管理后台, owner sprite or /studio).");
  }
  return null;
}

/** Whether an account's login is the owner's (ignoring case and surrounding spaces). */
export function isOwnerLogin(login: string | null | undefined, env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  const owner = ownerLogin(env);
  return owner !== null && typeof login === "string" && login.trim().toLowerCase() === owner;
}
