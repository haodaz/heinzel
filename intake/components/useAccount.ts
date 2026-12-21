"use client";

import { useCallback, useEffect, useState } from "react";
import type { VisitorLook } from "@/lib/world/manifest";

export interface Account {
  id: string;
  name: string;
  look: VisitorLook | null;
}

export interface AccountState {
  /** Whether accounts exist yet (migration 0003); false keeps the app in name-only mode. */
  available: boolean;
  user: Account | null;
}

const NAME_ONLY: AccountState = { available: false, user: null };

/** Whether accounts are on and who is signed in; a failure leaves the app in name-only mode. */
export function useAccount() {
  const [state, setState] = useState<AccountState>(NAME_ONLY);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/account", { cache: "no-store" });
      if (!response.ok) return;
      const body = (await response.json()) as Partial<AccountState>;
      setState({ available: body.available === true, user: body.user ?? null });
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
        if (active) setState({ available: body.available === true, user: body.user ?? null });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return { ...state, refresh };
}

export type AccountError = "name_taken" | "wrong_credentials" | "too_many_attempts" | "invalid_request" | "failed";

async function post(url: string, body: unknown): Promise<Account> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { user?: Account; error?: string };
  if (!response.ok || !data.user) {
    const known: AccountError[] = ["name_taken", "wrong_credentials", "too_many_attempts", "invalid_request"];
    throw new Error(known.includes(data.error as AccountError) ? data.error : "failed");
  }
  return data.user;
}

/** Registers an account (needs the team-code session) and signs it in. */
export function registerAccount(name: string, password: string, look: VisitorLook): Promise<Account> {
  return post("/api/account", { name, password, look });
}

/** Signs in with name and password. */
export function signInAccount(name: string, password: string): Promise<Account> {
  return post("/api/account/login", { name, password });
}

/** The error key of a failed account call. */
export function accountError(error: unknown): AccountError {
  const message = error instanceof Error ? error.message : "failed";
  return (["name_taken", "wrong_credentials", "too_many_attempts", "invalid_request"] as const).find((k) => k === message) ?? "failed";
}
