import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { upsertUser } from "@/lib/clerk-sync";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

async function findUser(clerkUserId: string) {
  const [user] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId));
  return user;
}

/**
 * The signed-in template author, or null. A template author is provider staff:
 * a user whose Clerk public metadata has `template_author: true`, mirrored to
 * `users.is_template_author`. Unlike every other area, the studio needs no
 * active organization, so this never looks at one.
 */
export const getTemplateAuthor = cache(async () => {
  // A template author's session may be waiting on "choose an organization".
  const { userId: clerkUserId } = await auth({ treatPendingAsSignedOut: false });
  if (!clerkUserId) return null;

  let user = await findUser(clerkUserId);
  if (!user) {
    // A new user can get here before Clerk's webhook does.
    const clerk = await clerkClient();
    const clerkUser = await clerk.users.getUser(clerkUserId);
    if (clerkUser.raw) await upsertUser(db, clerkUser.raw);
    user = await findUser(clerkUserId);
  }
  return user?.isTemplateAuthor ? { userId: user.id, clerkUserId } : null;
});

/**
 * The gate for every studio page. Everyone else gets a 404, so the studio
 * doesn't advertise itself to customers.
 */
export async function requireTemplateAuthor() {
  const { userId, redirectToSignIn } = await auth({ treatPendingAsSignedOut: false });
  if (!userId) return redirectToSignIn();
  return (await getTemplateAuthor()) ?? notFound();
}
