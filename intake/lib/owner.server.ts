import "server-only";
// The owner (好大壮) is the account whose login equals OWNER_LOGIN, checked on the server only; the browser just
// learns `isOwner` for its own account (the 管理后台 item, /studio).

/** The owner's login from the environment, lower-cased, or null when it is not set. */
export function ownerLogin(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const login = env.OWNER_LOGIN?.trim().toLowerCase();
  return login ? login : null;
}

/** Whether an account's login is the owner's (ignoring case and surrounding spaces). */
export function isOwnerLogin(login: string | null | undefined, env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  const owner = ownerLogin(env);
  return owner !== null && typeof login === "string" && login.trim().toLowerCase() === owner;
}
