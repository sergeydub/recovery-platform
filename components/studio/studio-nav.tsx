"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const items = [
  { title: "Templates", href: "/studio/templates" },
  { title: "Types of event", href: "/studio/event-types" },
  { title: "Recovery roles", href: "/studio/recovery-roles" },
];

/** Renders without a highlighted item when pathname is null. */
export function StudioNav({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Template studio" className="flex items-center gap-1">
      {items.map((item) => {
        const active = pathname?.startsWith(item.href) ?? false;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              active && "bg-muted font-medium text-foreground",
            )}
          >
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}

// The URL isn't known when the shell is prerendered, so the layout wraps this
// in <Suspense> with a plain <StudioNav> as the fallback.
export function ActiveStudioNav() {
  return <StudioNav pathname={usePathname()} />;
}
