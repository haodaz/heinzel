"use client";

import type { ReactNode } from "react";
import { AccountContext, useAccountState } from "./useAccount";

/** One account fetch for the whole page: the profile menu, the workshop and the desk read the same state. */
export function AccountProvider({ children }: Readonly<{ children: ReactNode }>) {
  const value = useAccountState(true);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
