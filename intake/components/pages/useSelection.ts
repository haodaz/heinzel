"use client";

import { useCallback, useEffect, useState } from "react";

/** The address with `?<param>=<id>` set (or removed), keeping everything else. */
export function selectionHref(href: string, param: string, id: string | null): string {
  const url = new URL(href);
  if (id === null) url.searchParams.delete(param);
  else url.searchParams.set(param, id);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * The list → detail selection of a full page, kept in the address (`/board?card=…`) so a detail can be linked and
 * the back button returns to the list, without reloading the page.
 */
export function useSelection(param: string, initial: string | null) {
  const [selected, setSelected] = useState<string | null>(initial);

  useEffect(() => {
    function onPop() {
      setSelected(new URL(window.location.href).searchParams.get(param));
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [param]);

  const select = useCallback(
    (id: string | null) => {
      setSelected(id);
      window.history.pushState(window.history.state, "", selectionHref(window.location.href, param, id));
    },
    [param],
  );

  return [selected, select] as const;
}
