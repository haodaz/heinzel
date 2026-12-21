"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { sanitizeColors, type LookColors } from "@/lib/world/appearance";
import { isVisitorLook, type VisitorLook } from "@/lib/world/manifest";

export interface Account {
  id: string;
  /** The display name: what we call the person in greetings, on cards, receipts and the board. */
  name: string;
  /** What the account signs in with; only shown to its owner. */
  login: string;
  look: VisitorLook | null;
  /** The colours picked in the avatar editor (migration 0007), or null. */
  lookColors?: LookColors | null;
  /** The owner's account (OWNER_LOGIN, decided by the server): the 管理后台 item. */
  isOwner?: boolean;
}

export interface AccountState {
  /** Whether accounts exist yet (migration 0003); false keeps the app in name-only mode. */
  available: boolean;
  /** Whether accounts have a login apart from the display name (migration 0004); false: the name is the login. */
  logins: boolean;
  user: Account | null;
}

const NAME_ONLY: AccountState = { available: false, logins: false, user: null };

function userFrom(raw: unknown): Account | null {
  const user = raw as Partial<Account> | null | undefined;
  if (!user || typeof user.id !== "string" || typeof user.name !== "string") return null;
  return {
    id: user.id,
    name: user.name,
    login: typeof user.login === "string" ? user.login : user.name.toLowerCase(),
    look: isVisitorLook(user.look) ? user.look : null,
    lookColors: sanitizeColors(user.lookColors),
    isOwner: user.isOwner === true,
  };
}

function stateFrom(body: Partial<AccountState>): AccountState {
  const available = body.available === true;
  return { available, logins: available && body.logins === true, user: userFrom(body.user) };
}

export type AccountApi = AccountState & { refresh: () => Promise<void> };

/** Shared by everything on the page under AccountProvider (the top bar's profile menu, the workshop, the desk). */
export const AccountContext = createContext<AccountApi | null>(null);

/** Fetches whether accounts are on and who is signed in (only when `enabled`); a failure keeps name-only mode. */
export function useAccountState(enabled = true): AccountApi {
  const [state, setState] = useState<AccountState>(NAME_ONLY);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/account", { cache: "no-store" });
      if (!response.ok) return;
      setState(stateFrom((await response.json()) as Partial<AccountState>));
    } catch {
      // offline or not deployed yet: name-only mode
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch("/api/account", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !active) return;
        const body = (await response.json()) as Partial<AccountState>;
        if (active) setState(stateFrom(body));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enabled]);
  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}

/** Whether accounts are on and who is signed in: from AccountProvider, or fetched here when there is none. */
export function useAccount(): AccountApi {
  const shared = useContext(AccountContext);
  const own = useAccountState(shared === null);
  return shared ?? own;
}

export type AccountError =
  | "name_taken"
  | "login_taken"
  | "wrong_credentials"
  | "wrong_invite"
  | "too_many_attempts"
  | "invalid_request"
  | "failed";

const KNOWN_ERRORS: readonly AccountError[] = [
  "name_taken",
  "login_taken",
  "wrong_credentials",
  "wrong_invite",
  "too_many_attempts",
  "invalid_request",
];

async function post(url: string, body: unknown): Promise<Account> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { user?: Account; error?: string };
  if (!response.ok || !data.user) {
    throw new Error(KNOWN_ERRORS.includes(data.error as AccountError) ? data.error : "failed");
  }
  return data.user;
}

export interface Registration {
  /** What to sign in with (with migration 0004); without it, the display name is the login. */
  login?: string;
  displayName: string;
  password: string;
  /** The invite code (the team code). */
  inviteCode: string;
}

/** Registers an account (the invite code or a session past the gate) and signs it in. The look comes afterwards. */
export function registerAccount({ login, displayName, password, inviteCode }: Registration): Promise<Account> {
  const names = login === undefined ? { name: displayName } : { login, displayName };
  return post("/api/account", { ...names, password, inviteCode });
}

/** Saves the signed-in account's look and colours; resolves to where the colours were kept. */
export async function saveAppearance(look: VisitorLook, lookColors: LookColors | null): Promise<"account" | "device" | "failed"> {
  try {
    const response = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ look, lookColors }),
    });
    if (!response.ok) return "failed";
    const body = (await response.json().catch(() => ({}))) as { colors?: string };
    return body.colors === "account" ? "account" : "device";
  } catch {
    return "failed";
  }
}

/** Signs in with login and password (before migration 0004 the login is the account's name). */
export function signInAccount(login: string, password: string): Promise<Account> {
  return post("/api/account/login", { login, password });
}

/** Changes the name the signed-in account is called by. */
export async function saveDisplayName(displayName: string): Promise<boolean> {
  try {
    const response = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** The error key of a failed account call. */
export function accountError(error: unknown): AccountError {
  const message = error instanceof Error ? error.message : "failed";
  return KNOWN_ERRORS.find((k) => k === message) ?? "failed";
}
