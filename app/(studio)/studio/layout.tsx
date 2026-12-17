import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { PencilRuler } from "lucide-react";
import { ActiveStudioNav, StudioNav } from "@/components/studio/studio-nav";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: { template: "%s · Template studio", default: "Template studio" },
};

// Shell for the template studio, where the provider's template authors write
// the templates that sites copy. It has no organization switcher: a template
// author belongs to no host organization. It doesn't gate access either:
// layouts don't re-run on client navigation, so each page calls
// requireTemplateAuthor().
export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b bg-background/95 px-4 backdrop-blur">
        <Link href="/studio/templates" className="flex items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <PencilRuler className="size-4" />
          </span>
          <span className="hidden font-semibold sm:inline">Template studio</span>
        </Link>
        <Suspense fallback={<StudioNav pathname={null} />}>
          <ActiveStudioNav />
        </Suspense>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <UserButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
