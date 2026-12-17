import { Suspense } from "react";
import type { Metadata } from "next";
import { UserCog } from "lucide-react";
import { CatalogPage } from "@/components/studio/catalog-page";
import { db } from "@/lib/db";
import { removeRole, restoreRole, saveRole } from "@/lib/studio/actions";
import { PageSkeleton } from "@/components/studio/page-skeleton";
import { requireTemplateAuthor } from "@/lib/studio/auth";
import { listRoles } from "@/lib/studio/store";

export const metadata: Metadata = { title: "Recovery roles" };

export default function RecoveryRolesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RecoveryRoles />
    </Suspense>
  );
}

async function RecoveryRoles() {
  await requireTemplateAuthor();
  const roles = await listRoles(db);

  return (
    <CatalogPage
      title="Recovery roles"
      description="The parts people play in a recovery. Tasks are owned by a role, never by a person; each site says who fills each role."
      noun="recovery role"
      icon={UserCog}
      items={roles.map((role) => ({
        ...role,
        useCount: role.taskCount,
        inUse: role.taskCount + role.ruleCount > 0,
      }))}
      nameMax={60}
      useLabel="Tasks"
      save={saveRole}
      remove={removeRole}
      restore={restoreRole}
    />
  );
}
