"use client";

import { usePathname } from "next/navigation";
import { NavList, type NavItem } from "./nav-links";

/** Reads the URL; render only inside the Suspense boundary that NavLinks provides. */
export function ActiveNavList({ items, className }: { items: NavItem[]; className?: string }) {
  return <NavList items={items} pathname={usePathname()} className={className} />;
}
