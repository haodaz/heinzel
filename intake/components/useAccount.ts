"use client";

import { useCallback, useEffect, useState } from "react";
import type { VisitorLook } from "@/lib/world/manifest";

export interface Account {
  id: string;
  /** The display name: what we call the person in greetings, on cards, receipts and the board. */
  name: string;
  /** What the account signs in with; only shown to its owner. */
  login: string;
  look: VisitorLook | null;
}

export interface AccountState {
  /** Whether accounts exist yet (migration 0003); false keeps the app in name-only mode. */
  available: boolean;
  /** Whether accounts have a login apart from the display name (migration 0004); false: the name is the login. */
  logins: boolean;
  user: Account | null;
}

const NAME_ONLY: AccountState = { available: false, logins: false, user: null };

function stateFrom(body: Partial<AccountState>): AccountState {
  const available = body.available === true;
  return { available, logins: available && body.logins === true, user: body.user ?? null };
}

/** Whether accounts are on and who is signed in; a failure leaves the app in name-only mode. */
export function useAccount() {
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
  }, []);
  return { ...state, refresh };
}

export type AccountError =
  | "name_taken"
  | "login_taken"
  | "wrong_credentials"
  | "too_many_attempts"
  | "invalid_request"
  | "failed";

const KNOWN_ERRORS: readonly AccountError[] = [
  "name_taken",
  "login_taken",
  "wrong_credentials",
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
  look: VisitorLook;
}

/** Registers an account (needs the team-code session) and signs it in. */
export function registerAccount({ login, displayName, password, look }: Registration): Promise<Account> {
  return post("/api/account", login === undefined ? { name: displayName, password, look } : { login, displayName, password, look });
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
