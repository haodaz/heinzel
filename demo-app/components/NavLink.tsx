"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface NavLinkProps {
  href: string;
  children: ReactNode;
}

/** True when the current page belongs to this tab: "/" only matches itself, other tabs also match their sub-pages. */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A tab in the top bar; the highlight follows the current route, so only the tab you are on is highlighted. */
export function NavLink({ href, children }: Readonly<NavLinkProps>) {
  const active = isActivePath(usePathname(), href);
  return (
    <Link href={href} className={active ? "nav-active" : undefined} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
