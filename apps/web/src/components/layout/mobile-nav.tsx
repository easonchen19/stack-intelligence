"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog, DialogTrigger, DrawerContent } from "@/components/ui/dialog";
import { buttonStyles } from "@/components/ui/button";
import type { NavItem } from "./nav-links";

type MobileNavProps = { primary: NavItem[]; secondary: NavItem[]; cta?: NavItem };

/** Reads the URL. Mounted only while the drawer is open, so never during prerendering. */
function PrimaryLinks({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.href + item.label}>
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={pathname === item.href ? "page" : undefined}
            className="flex h-12 items-center border-b border-border text-base text-text aria-[current=page]:text-accent-text"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Rendered only when there is at least one live destination to show. */
export function MobileNav({ primary, secondary, cta }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="inline-flex size-9 items-center justify-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text @5xl:hidden"
        aria-label="Open menu"
      >
        <Menu aria-hidden className="size-5" />
      </DialogTrigger>
      <DrawerContent title="Menu">
        <nav aria-label="Mobile">
          <PrimaryLinks items={primary} onNavigate={close} />
          {secondary.length > 0 && (
            <ul className="mt-4 flex flex-col">
              {secondary.map((item) => (
                <li key={item.href + item.label}>
                  <Link
                    href={item.href}
                    onClick={close}
                    className="flex h-10 items-center text-sm text-text-muted hover:text-text"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {cta && (
            <Link href={cta.href} onClick={close} className={buttonStyles({ className: "mt-6 w-full" })}>
              {cta.label}
            </Link>
          )}
        </nav>
      </DrawerContent>
    </Dialog>
  );
}
