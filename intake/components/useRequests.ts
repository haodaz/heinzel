"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { IntakeRequest } from "@/lib/types";

export type RequestsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; requests: IntakeRequest[] };

type FetchResult = RequestsState | "unauthorized";

/** Fetches the list; never rejects. */
async function fetchRequestList(): Promise<FetchResult> {
  try {
    const response = await fetch("/api/requests", { cache: "no-store" });
    if (response.status === 401) {
      return "unauthorized";
    }
    if (!response.ok) {
      return { status: "error" };
    }
    const body = (await response.json()) as { requests: IntakeRequest[] };
    return { status: "ready", requests: body.requests };
  } catch {
    return { status: "error" };
  }
}

const FAILED: FetchResult = { status: "error" };

/** Loads the request list on mount; reload() fetches it again (after sending, or from the refresh button). */
export function useRequests() {
  const router = useRouter();
  const [state, setState] = useState<RequestsState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback(
    (result: FetchResult) => {
      if (result === "unauthorized") {
        router.replace("/");
      } else {
        setState(result);
      }
      setRefreshing(false);
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    const applyIfActive = (result: FetchResult) => {
      if (active) {
        apply(result);
      }
    };
    fetchRequestList().then(applyIfActive, () => applyIfActive(FAILED));
    return () => {
      active = false;
    };
  }, [apply]);

  const reload = useCallback(() => {
    setRefreshing(true);
    fetchRequestList().then(apply, () => apply(FAILED));
  }, [apply]);

  return { state, refreshing, reload };
}
