import { Skeleton } from "@/components/ui/skeleton";

// Every studio page reads the session and the database, which are only known
// at request time. Each page wraps that work in <Suspense> with this as the
// fallback, so the shell shows at once on a page load and on a navigation
// between studio pages alike. (A loading.tsx above the pages would cover the
// first but not the second.)
export function PageSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
