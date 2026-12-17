import { Suspense } from "react";
import type { Metadata } from "next";
import { Shapes } from "lucide-react";
import { CatalogPage } from "@/components/studio/catalog-page";
import { db } from "@/lib/db";
import { removeEventType, restoreEventType, saveEventType } from "@/lib/studio/actions";
import { PageSkeleton } from "@/components/studio/page-skeleton";
import { requireTemplateAuthor } from "@/lib/studio/auth";
import { listEventTypes } from "@/lib/studio/store";

export const metadata: Metadata = { title: "Types of event" };

export default function EventTypesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EventTypes />
    </Suspense>
  );
}

async function EventTypes() {
  await requireTemplateAuthor();
  const types = await listEventTypes(db);

  return (
    <CatalogPage
      title="Types of event"
      description="What can happen. Types group templates in the catalogue; a template can go without one."
      noun="type of event"
      icon={Shapes}
      items={types.map((type) => ({
        ...type,
        useCount: type.templateCount,
        inUse: type.templateCount > 0,
      }))}
      nameMax={80}
      useLabel="Templates"
      save={saveEventType}
      remove={removeEventType}
      restore={restoreEventType}
    />
  );
}
