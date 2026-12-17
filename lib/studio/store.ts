import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/lib/db/schema";
import { checkVersion, reaches } from "@/lib/studio/checks";
import { DUE_UNITS, toOffsetMinutes, type DueUnit } from "@/lib/studio/due";

// Reads and writes for the template studio. Takes the database as an argument
// (like lib/clerk-sync.ts) so scripts can use it; the Server Actions in
// lib/studio/actions.ts add the access check and call these.
// Design: .docs/Recovery Platform — Template Tables and Forms.md

const {
  eventTypes,
  recoveryRoles,
  templates,
  templateVersions,
  templatePhases,
  templateTasks,
  templateDependencies,
  templateNotificationRules,
  templateContentLinks,
} = schema;

export type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;

/** A rule the author broke. The message is shown to them as written. */
export class StudioError extends Error {
  constructor(
    message: string,
    /** The form field the message belongs to, when there is one. */
    readonly field?: string,
  ) {
    super(message);
  }
}

export const STALE_MESSAGE =
  "Someone else changed this template. Reload to see their changes.";

export const STANDARD_PHASES = [
  "First hour",
  "First day",
  "Days 2 to 3",
  "First week",
  "Reopening",
];

export const TRIGGERS = ["ready", "due_soon", "done", "overdue"] as const;
export const RECIPIENTS = ["owner", "coordinator", "role", "everyone"] as const;
export type Trigger = (typeof TRIGGERS)[number];
export type Recipient = (typeof RECIPIENTS)[number];

function isUniqueViolation(err: unknown) {
  const cause = (err as { cause?: unknown })?.cause ?? err;
  return (cause as { code?: string })?.code === "23505";
}

function requireText(value: string, label: string, max: number, field: string) {
  const text = value.trim();
  if (!text) throw new StudioError(`${label} is required.`, field);
  if (text.length > max) {
    throw new StudioError(`${label} can be up to ${max} characters.`, field);
  }
  return text;
}

function optionalText(value: string, label: string, max: number, field: string) {
  const text = value.trim();
  if (text.length > max) {
    throw new StudioError(`${label} can be up to ${max} characters.`, field);
  }
  return text || null;
}

// --- Types of event

export async function listEventTypes(db: Conn) {
  return db
    .select({
      id: eventTypes.id,
      name: eventTypes.name,
      description: eventTypes.description,
      archivedAt: eventTypes.archivedAt,
      templateCount: sql<number>`count(${templates.id})::int`,
    })
    .from(eventTypes)
    .leftJoin(templates, eq(templates.eventTypeId, eventTypes.id))
    .groupBy(eventTypes.id)
    .orderBy(asc(eventTypes.position), asc(eventTypes.name));
}

export async function saveEventType(
  db: Db,
  input: { id?: string; name: string; description: string },
) {
  const name = requireText(input.name, "Name", 80, "name");
  const description = optionalText(input.description, "Description", 300, "description");
  try {
    if (input.id) {
      await db.update(eventTypes).set({ name, description }).where(eq(eventTypes.id, input.id));
    } else {
      await db.insert(eventTypes).values({
        name,
        description,
        position: sql`(select coalesce(max(position), 0) + 1 from event_types)`,
      });
    }
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new StudioError("A type of event with this name already exists.", "name");
    }
    throw err;
  }
}

/** Deletes an unused type; archives one that a template uses. */
export async function removeEventType(db: Db, id: string) {
  return db.transaction(async (tx) => {
    const [type] = await tx.select().from(eventTypes).where(eq(eventTypes.id, id));
    if (!type) return;
    const [used] = await tx
      .select({ id: templates.id })
      .from(templates)
      .where(eq(templates.eventTypeId, id))
      .limit(1);
    if (used) {
      await tx.update(eventTypes).set({ archivedAt: new Date() }).where(eq(eventTypes.id, id));
    } else {
      await tx.delete(eventTypes).where(eq(eventTypes.id, id));
    }
  });
}

export async function restoreEventType(db: Db, id: string) {
  await db.update(eventTypes).set({ archivedAt: null }).where(eq(eventTypes.id, id));
}

// --- Recovery roles (the provider's; an organization's own roles come later)

export async function listRoles(db: Conn) {
  return db
    .select({
      id: recoveryRoles.id,
      name: recoveryRoles.name,
      description: recoveryRoles.description,
      archivedAt: recoveryRoles.archivedAt,
      // Plain SQL: Drizzle drops table names inside a single-table select,
      // which would make these sub-queries compare a column with itself.
      taskCount: sql<number>`(select count(*)::int from template_tasks t where t.owner_role_id = recovery_roles.id)`,
      ruleCount: sql<number>`(select count(*)::int from template_notification_rules n where n.recipient_role_id = recovery_roles.id)`,
    })
    .from(recoveryRoles)
    .where(isNull(recoveryRoles.organizationId))
    .orderBy(asc(recoveryRoles.position), asc(recoveryRoles.name));
}

export async function saveRole(
  db: Db,
  input: { id?: string; name: string; description: string },
) {
  const name = requireText(input.name, "Name", 60, "name");
  const description = optionalText(input.description, "Description", 300, "description");
  try {
    if (input.id) {
      await db
        .update(recoveryRoles)
        .set({ name, description })
        .where(and(eq(recoveryRoles.id, input.id), isNull(recoveryRoles.organizationId)));
      return input.id;
    }
    const [row] = await db
      .insert(recoveryRoles)
      .values({
        name,
        description,
        position: sql`(select coalesce(max(position), 0) + 1 from recovery_roles where organization_id is null)`,
      })
      .returning({ id: recoveryRoles.id });
    return row.id;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new StudioError("A recovery role with this name already exists.", "name");
    }
    throw err;
  }
}

/** Deletes an unused role; archives one that a task or notification uses. */
export async function removeRole(db: Db, id: string) {
  await db.transaction(async (tx) => {
    const provider = and(eq(recoveryRoles.id, id), isNull(recoveryRoles.organizationId));
    const [owned] = await tx
      .select({ id: templateTasks.id })
      .from(templateTasks)
      .where(eq(templateTasks.ownerRoleId, id))
      .limit(1);
    const [notified] = await tx
      .select({ id: templateNotificationRules.id })
      .from(templateNotificationRules)
      .where(eq(templateNotificationRules.recipientRoleId, id))
      .limit(1);
    if (owned || notified) {
      await tx.update(recoveryRoles).set({ archivedAt: new Date() }).where(provider);
    } else {
      await tx.delete(recoveryRoles).where(provider);
    }
  });
}

export async function restoreRole(db: Db, id: string) {
  await db.update(recoveryRoles).set({ archivedAt: null }).where(eq(recoveryRoles.id, id));
}

// --- Templates

export async function listTemplates(db: Conn) {
  const [rows, versions] = await Promise.all([
    db
      .select({
        id: templates.id,
        name: templates.name,
        summary: templates.summary,
        archivedAt: templates.archivedAt,
        createdAt: templates.createdAt,
        eventTypeName: eventTypes.name,
      })
      .from(templates)
      .leftJoin(eventTypes, eq(eventTypes.id, templates.eventTypeId))
      .orderBy(asc(templates.name)),
    db
      .select({
        templateId: templateVersions.templateId,
        status: templateVersions.status,
        versionNumber: templateVersions.versionNumber,
        updatedAt: templateVersions.updatedAt,
      })
      .from(templateVersions),
  ]);

  return rows.map((template) => {
    const own = versions.filter((v) => v.templateId === template.id);
    const published = own.find((v) => v.status === "published");
    return {
      ...template,
      publishedVersion: published?.versionNumber ?? null,
      hasDraft: own.some((v) => v.status === "draft"),
      lastEditedAt: own.reduce(
        (latest, v) => (v.updatedAt > latest ? v.updatedAt : latest),
        template.createdAt,
      ),
    };
  });
}

type TemplateDetails = {
  name: string;
  eventTypeId: string;
  summary: string;
  whenToUse: string;
};

async function validTemplateDetails(
  db: Conn,
  input: TemplateDetails,
  currentTypeId?: string | null,
) {
  const name = requireText(input.name, "Name", 120, "name");
  const summary = optionalText(input.summary, "Summary", 300, "summary");
  const whenToUse = optionalText(input.whenToUse, "When to use", 1000, "whenToUse");
  // The type only groups templates, so a template can go without one.
  if (!input.eventTypeId) return { name, summary, whenToUse, eventTypeId: null };
  const [type] = await db.select().from(eventTypes).where(eq(eventTypes.id, input.eventTypeId));
  // An archived type can stay on a template that already has it.
  if (!type || (type.archivedAt && type.id !== currentTypeId)) {
    throw new StudioError("Choose a type of event from the list.", "eventTypeId");
  }
  return { name, summary, whenToUse, eventTypeId: type.id };
}

export type StartFrom = "empty" | "standard" | "copy";

export async function createTemplate(
  db: Db,
  input: TemplateDetails & { startFrom: StartFrom; copyTemplateId?: string; userId: string },
) {
  return db.transaction(async (tx) => {
    const details = await validTemplateDetails(tx, input);

    let source: { id: string } | undefined;
    if (input.startFrom === "copy") {
      if (!input.copyTemplateId) {
        throw new StudioError("Choose the template to copy.", "copyTemplateId");
      }
      // The published version when there is one, otherwise the draft.
      [source] = await tx
        .select({ id: templateVersions.id })
        .from(templateVersions)
        .where(
          and(
            eq(templateVersions.templateId, input.copyTemplateId),
            inArray(templateVersions.status, ["published", "draft"]),
          ),
        )
        .orderBy(desc(templateVersions.status))
        .limit(1);
      if (!source) throw new StudioError("That template has nothing to copy.", "copyTemplateId");
    }

    const [template] = await tx
      .insert(templates)
      .values({ ...details, createdBy: input.userId })
      .returning({ id: templates.id });
    const [draft] = await tx
      .insert(templateVersions)
      .values({ templateId: template.id, updatedAt: new Date() })
      .returning({ id: templateVersions.id });

    if (source) {
      // A different template, so its tasks start their own lineage.
      await copyVersionContent(tx, source.id, draft.id, { keepLineage: false });
    } else if (input.startFrom === "standard") {
      await tx.insert(templatePhases).values(
        STANDARD_PHASES.map((name, position) => ({
          templateVersionId: draft.id,
          name,
          position,
        })),
      );
    }
    return template.id;
  });
}

export async function updateTemplate(db: Db, input: TemplateDetails & { id: string }) {
  await db.transaction(async (tx) => {
    const [template] = await tx.select().from(templates).where(eq(templates.id, input.id));
    if (!template) throw new StudioError("This template no longer exists.");
    const details = await validTemplateDetails(tx, input, template.eventTypeId);
    await tx.update(templates).set(details).where(eq(templates.id, template.id));
  });
}

export async function setTemplateArchived(db: Db, id: string, archived: boolean) {
  await db
    .update(templates)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(templates.id, id));
}

// --- The editor's view of one version

export async function getEditor(db: Conn, templateId: string, versionId?: string) {
  const [template] = await db
    .select({
      id: templates.id,
      name: templates.name,
      summary: templates.summary,
      whenToUse: templates.whenToUse,
      archivedAt: templates.archivedAt,
      eventTypeId: templates.eventTypeId,
      eventTypeName: eventTypes.name,
    })
    .from(templates)
    .leftJoin(eventTypes, eq(eventTypes.id, templates.eventTypeId))
    .where(eq(templates.id, templateId));
  if (!template) return null;

  const [versions, roles] = await Promise.all([
    db
      .select()
      .from(templateVersions)
      .where(eq(templateVersions.templateId, templateId))
      .orderBy(desc(templateVersions.createdAt)),
    listRoles(db),
  ]);

  // The draft is what an author works on; without one, the published version.
  const version =
    (versionId && versions.find((v) => v.id === versionId)) ||
    versions.find((v) => v.status === "draft") ||
    versions.find((v) => v.status === "published") ||
    versions[0] ||
    null;

  const base = {
    template,
    versions,
    roles,
    hasBeenPublished: versions.some((v) => v.status !== "draft"),
  };
  if (!version) {
    return { ...base, version: null, phases: [], dependencies: [], rules: [], problems: [] };
  }

  const content = await getVersionContent(db, version.id);
  return {
    ...base,
    version,
    ...content,
    problems: checkVersion({ ...content, roles }),
  };
}

export type Editor = NonNullable<Awaited<ReturnType<typeof getEditor>>>;
export type EditorPhase = Editor["phases"][number];
export type EditorTask = EditorPhase["tasks"][number];
export type EditorSubTask = EditorTask["subTasks"][number];

async function getVersionContent(db: Conn, versionId: string) {
  const phaseRows = await db
    .select()
    .from(templatePhases)
    .where(eq(templatePhases.templateVersionId, versionId))
    .orderBy(asc(templatePhases.position));
  const phaseIds = phaseRows.map((p) => p.id);

  const taskRows = phaseIds.length
    ? await db
        .select()
        .from(templateTasks)
        .where(inArray(templateTasks.phaseId, phaseIds))
        .orderBy(asc(templateTasks.position))
    : [];
  const taskIds = taskRows.map((t) => t.id);

  const [dependencies, rules] = await Promise.all([
    db
      .select({
        id: templateDependencies.id,
        waitingTaskId: templateDependencies.waitingTaskId,
        requiredTaskId: templateDependencies.requiredTaskId,
      })
      .from(templateDependencies)
      .where(eq(templateDependencies.templateVersionId, versionId))
      .orderBy(asc(templateDependencies.createdAt)),
    taskIds.length
      ? db
          .select()
          .from(templateNotificationRules)
          .where(inArray(templateNotificationRules.taskId, taskIds))
          .orderBy(asc(templateNotificationRules.delayMinutes), asc(templateNotificationRules.createdAt))
      : [],
  ]);

  const phases = phaseRows.map((phase) => ({
    ...phase,
    tasks: taskRows
      .filter((t) => t.phaseId === phase.id && t.parentTaskId === null)
      .map((task) => ({
        ...task,
        subTasks: taskRows.filter((t) => t.parentTaskId === task.id),
      })),
  }));
  return { phases, dependencies, rules };
}

// --- Editing a draft
//
// Every edit runs in a transaction that starts with touchDraft(). It refuses a
// save made from a stale copy of the page, refuses anything but a draft, and
// holds the version's row lock so two edits can't interleave.

async function touchDraft(tx: Tx, versionId: string, token: string) {
  if (Number.isNaN(Date.parse(token))) throw new StudioError(STALE_MESSAGE);
  const rows = await tx
    .update(templateVersions)
    .set({ updatedAt: new Date() })
    .where(
      and(
        eq(templateVersions.id, versionId),
        eq(templateVersions.status, "draft"),
        sql`date_trunc('milliseconds', ${templateVersions.updatedAt}) = ${token}::timestamptz`,
      ),
    )
    .returning({ id: templateVersions.id });
  if (rows.length === 0) throw new StudioError(STALE_MESSAGE);
}

/** Identifies the draft a form was rendered from. */
export type Draft = { versionId: string; token: string };

function edit<T>(db: Db, draft: Draft, change: (tx: Tx) => Promise<T>) {
  return db.transaction(async (tx) => {
    await touchDraft(tx, draft.versionId, draft.token);
    return change(tx);
  });
}

async function phaseInVersion(tx: Tx, phaseId: string, versionId: string) {
  const [phase] = await tx
    .select()
    .from(templatePhases)
    .where(and(eq(templatePhases.id, phaseId), eq(templatePhases.templateVersionId, versionId)));
  if (!phase) throw new StudioError("This phase no longer exists.");
  return phase;
}

async function taskInVersion(tx: Tx, taskId: string, versionId: string) {
  const [row] = await tx
    .select({ task: templateTasks })
    .from(templateTasks)
    .innerJoin(templatePhases, eq(templatePhases.id, templateTasks.phaseId))
    .where(and(eq(templateTasks.id, taskId), eq(templatePhases.templateVersionId, versionId)));
  if (!row) throw new StudioError("This task no longer exists.");
  return row.task;
}

async function providerRole(tx: Tx, roleId: string, field: string) {
  const [role] = await tx
    .select({ id: recoveryRoles.id })
    .from(recoveryRoles)
    .where(and(eq(recoveryRoles.id, roleId), isNull(recoveryRoles.organizationId)));
  if (!role) throw new StudioError("Choose a recovery role from the list.", field);
  return role.id;
}

/** Swaps a row with its neighbour. The position constraints are deferred. */
function neighbour<T extends { id: string; position: number }>(
  siblings: T[],
  id: string,
  direction: "up" | "down",
) {
  const index = siblings.findIndex((s) => s.id === id);
  const other = siblings[index + (direction === "up" ? -1 : 1)];
  return index >= 0 && other ? ([siblings[index], other] as const) : null;
}

// Phases

async function validPhaseName(tx: Tx, versionId: string, value: string, exceptId?: string) {
  const name = requireText(value, "Name", 60, "name");
  const existing = await tx
    .select({ id: templatePhases.id, name: templatePhases.name })
    .from(templatePhases)
    .where(eq(templatePhases.templateVersionId, versionId));
  if (existing.some((p) => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase())) {
    throw new StudioError("This template already has a phase with this name.", "name");
  }
  return name;
}

export function addPhase(db: Db, draft: Draft, input: { name: string }) {
  return edit(db, draft, async (tx) => {
    const name = await validPhaseName(tx, draft.versionId, input.name);
    await tx.insert(templatePhases).values({
      templateVersionId: draft.versionId,
      name,
      position: sql`(select coalesce(max(position), -1) + 1 from template_phases where template_version_id = ${draft.versionId})`,
    });
  });
}

export function renamePhase(db: Db, draft: Draft, input: { phaseId: string; name: string }) {
  return edit(db, draft, async (tx) => {
    await phaseInVersion(tx, input.phaseId, draft.versionId);
    const name = await validPhaseName(tx, draft.versionId, input.name, input.phaseId);
    await tx.update(templatePhases).set({ name }).where(eq(templatePhases.id, input.phaseId));
  });
}

export function deletePhase(db: Db, draft: Draft, phaseId: string) {
  return edit(db, draft, async (tx) => {
    await phaseInVersion(tx, phaseId, draft.versionId);
    await tx.delete(templatePhases).where(eq(templatePhases.id, phaseId));
  });
}

export function movePhase(db: Db, draft: Draft, phaseId: string, direction: "up" | "down") {
  return edit(db, draft, async (tx) => {
    const siblings = await tx
      .select({ id: templatePhases.id, position: templatePhases.position })
      .from(templatePhases)
      .where(eq(templatePhases.templateVersionId, draft.versionId))
      .orderBy(asc(templatePhases.position));
    const pair = neighbour(siblings, phaseId, direction);
    if (!pair) return;
    const [a, b] = pair;
    await tx.update(templatePhases).set({ position: b.position }).where(eq(templatePhases.id, a.id));
    await tx.update(templatePhases).set({ position: a.position }).where(eq(templatePhases.id, b.id));
  });
}

// Tasks and sub-tasks

function siblingsOf(phaseId: string, parentTaskId: string | null) {
  return and(
    eq(templateTasks.phaseId, phaseId),
    parentTaskId ? eq(templateTasks.parentTaskId, parentTaskId) : isNull(templateTasks.parentTaskId),
  );
}

async function nextTaskPosition(tx: Tx, phaseId: string, parentTaskId: string | null) {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${templateTasks.position}), -1) + 1` })
    .from(templateTasks)
    .where(siblingsOf(phaseId, parentTaskId));
  return Number(row.next);
}

/** What a new task tells people, unless the author changes it. */
const DEFAULT_RULES: { trigger: Trigger; recipient: Recipient; delayMinutes: number }[] = [
  { trigger: "ready", recipient: "owner", delayMinutes: 0 },
  { trigger: "due_soon", recipient: "owner", delayMinutes: 15 },
  { trigger: "done", recipient: "coordinator", delayMinutes: 0 },
  { trigger: "overdue", recipient: "owner", delayMinutes: 0 },
  { trigger: "overdue", recipient: "coordinator", delayMinutes: 10 },
];

/** Adds a task to a phase or, with `parentTaskId`, a sub-task to a task. */
export function addTask(
  db: Db,
  draft: Draft,
  input: { phaseId?: string; parentTaskId?: string; title: string },
) {
  return edit(db, draft, async (tx) => {
    const title = requireText(input.title, "Title", 140, "title");
    let phaseId: string;
    let parentTaskId: string | null = null;

    if (input.parentTaskId) {
      const parent = await taskInVersion(tx, input.parentTaskId, draft.versionId);
      if (parent.parentTaskId) throw new StudioError("A sub-task cannot have sub-tasks.");
      phaseId = parent.phaseId;
      parentTaskId = parent.id;
    } else {
      phaseId = (await phaseInVersion(tx, input.phaseId ?? "", draft.versionId)).id;
    }

    const [task] = await tx
      .insert(templateTasks)
      .values({
        phaseId,
        parentTaskId,
        title,
        position: await nextTaskPosition(tx, phaseId, parentTaskId),
      })
      .returning({ id: templateTasks.id });

    // Sub-tasks start with no rules, so a quick list of them makes no noise.
    if (!parentTaskId) {
      await tx
        .insert(templateNotificationRules)
        .values(DEFAULT_RULES.map((rule) => ({ ...rule, taskId: task.id })));
    }
    return task.id;
  });
}

export type TaskInput = {
  taskId: string;
  title: string;
  guidance: string;
  ownerRoleId: string;
  dueValue: string;
  dueUnit: string;
  /** Ignored for a sub-task, which stays in its task's phase. */
  phaseId: string;
  isRequired: boolean;
};

export function updateTask(db: Db, draft: Draft, input: TaskInput) {
  return edit(db, draft, async (tx) => {
    const task = await taskInVersion(tx, input.taskId, draft.versionId);
    const title = requireText(input.title, "Title", 140, "title");
    const guidance = optionalText(input.guidance, "Guidance", 4000, "guidance");
    const ownerRoleId = input.ownerRoleId
      ? await providerRole(tx, input.ownerRoleId, "ownerRoleId")
      : null;

    let dueOffsetMinutes: number | null = null;
    let dueUnit: DueUnit | null = null;
    if (input.dueValue.trim() !== "") {
      const value = Number(input.dueValue);
      if (!Number.isInteger(value) || value < 0) {
        throw new StudioError("Enter a whole number, zero or more.", "dueValue");
      }
      if (!DUE_UNITS.includes(input.dueUnit as DueUnit)) {
        throw new StudioError("Choose minutes, hours or days.", "dueValue");
      }
      dueUnit = input.dueUnit as DueUnit;
      dueOffsetMinutes = toOffsetMinutes(value, dueUnit);
      if (dueOffsetMinutes > 2_000_000) {
        throw new StudioError("That is too far from the start.", "dueValue");
      }
    }

    let phaseId = task.phaseId;
    let position = task.position;
    if (!task.parentTaskId && input.phaseId && input.phaseId !== task.phaseId) {
      // The database moves the task's sub-tasks along with it.
      phaseId = (await phaseInVersion(tx, input.phaseId, draft.versionId)).id;
      position = await nextTaskPosition(tx, phaseId, null);
    }

    await tx
      .update(templateTasks)
      .set({
        title,
        guidance,
        ownerRoleId,
        dueOffsetMinutes,
        dueUnit,
        phaseId,
        position,
        isRequired: input.isRequired,
      })
      .where(eq(templateTasks.id, task.id));
  });
}

export function deleteTask(db: Db, draft: Draft, taskId: string) {
  return edit(db, draft, async (tx) => {
    const task = await taskInVersion(tx, taskId, draft.versionId);
    await tx.delete(templateTasks).where(eq(templateTasks.id, task.id));
    return task;
  });
}

export function moveTask(db: Db, draft: Draft, taskId: string, direction: "up" | "down") {
  return edit(db, draft, async (tx) => {
    const task = await taskInVersion(tx, taskId, draft.versionId);
    const siblings = await tx
      .select({ id: templateTasks.id, position: templateTasks.position })
      .from(templateTasks)
      .where(siblingsOf(task.phaseId, task.parentTaskId))
      .orderBy(asc(templateTasks.position));
    const pair = neighbour(siblings, taskId, direction);
    if (!pair) return;
    const [a, b] = pair;
    await tx.update(templateTasks).set({ position: b.position }).where(eq(templateTasks.id, a.id));
    await tx.update(templateTasks).set({ position: a.position }).where(eq(templateTasks.id, b.id));
  });
}

// Dependencies: "this waits for that"

export function addDependency(
  db: Db,
  draft: Draft,
  input: { waitingTaskId: string; requiredTaskId: string },
) {
  return edit(db, draft, async (tx) => {
    if (!input.requiredTaskId) {
      throw new StudioError("Choose what this waits for.", "requiredTaskId");
    }
    if (input.waitingTaskId === input.requiredTaskId) {
      throw new StudioError("A task cannot wait for itself.", "requiredTaskId");
    }
    await taskInVersion(tx, input.waitingTaskId, draft.versionId);
    await taskInVersion(tx, input.requiredTaskId, draft.versionId);

    const existing = await tx
      .select({
        waitingTaskId: templateDependencies.waitingTaskId,
        requiredTaskId: templateDependencies.requiredTaskId,
      })
      .from(templateDependencies)
      .where(eq(templateDependencies.templateVersionId, draft.versionId));
    if (
      existing.some(
        (d) =>
          d.waitingTaskId === input.waitingTaskId && d.requiredTaskId === input.requiredTaskId,
      )
    ) {
      throw new StudioError("It already waits for that.", "requiredTaskId");
    }
    if (reaches(existing, input.requiredTaskId, input.waitingTaskId)) {
      throw new StudioError(
        "That one already waits for this one, so neither could start.",
        "requiredTaskId",
      );
    }
    await tx.insert(templateDependencies).values({
      templateVersionId: draft.versionId,
      waitingTaskId: input.waitingTaskId,
      requiredTaskId: input.requiredTaskId,
    });
  });
}

export function removeDependency(db: Db, draft: Draft, dependencyId: string) {
  return edit(db, draft, async (tx) => {
    await tx
      .delete(templateDependencies)
      .where(
        and(
          eq(templateDependencies.id, dependencyId),
          eq(templateDependencies.templateVersionId, draft.versionId),
        ),
      );
  });
}

// Notification rules

export function addRule(
  db: Db,
  draft: Draft,
  input: {
    taskId: string;
    trigger: string;
    recipient: string;
    recipientRoleId: string;
    delayMinutes: string;
  },
) {
  return edit(db, draft, async (tx) => {
    const task = await taskInVersion(tx, input.taskId, draft.versionId);
    if (!TRIGGERS.includes(input.trigger as Trigger)) {
      throw new StudioError("Choose when to tell them.", "trigger");
    }
    if (!RECIPIENTS.includes(input.recipient as Recipient)) {
      throw new StudioError("Choose who to tell.", "recipient");
    }
    const trigger = input.trigger as Trigger;
    const recipient = input.recipient as Recipient;

    let recipientRoleId: string | null = null;
    if (recipient === "role") {
      if (!input.recipientRoleId) throw new StudioError("Choose the role to tell.", "recipientRoleId");
      recipientRoleId = await providerRole(tx, input.recipientRoleId, "recipientRoleId");
    }

    // Only reminders and overdue notices are timed.
    let delayMinutes = 0;
    if (trigger === "due_soon" || trigger === "overdue") {
      delayMinutes = Number(input.delayMinutes || 0);
      if (!Number.isInteger(delayMinutes) || delayMinutes < 0 || delayMinutes > 100_000) {
        throw new StudioError("Enter a whole number of minutes, zero or more.", "delayMinutes");
      }
    }

    const existing = await tx
      .select()
      .from(templateNotificationRules)
      .where(eq(templateNotificationRules.taskId, task.id));
    if (
      existing.some(
        (r) =>
          r.trigger === trigger &&
          r.recipient === recipient &&
          r.recipientRoleId === recipientRoleId &&
          r.delayMinutes === delayMinutes,
      )
    ) {
      throw new StudioError("This notification is already on the list.", "recipient");
    }
    await tx
      .insert(templateNotificationRules)
      .values({ taskId: task.id, trigger, recipient, recipientRoleId, delayMinutes });
  });
}

export function removeRule(db: Db, draft: Draft, input: { taskId: string; ruleId: string }) {
  return edit(db, draft, async (tx) => {
    const task = await taskInVersion(tx, input.taskId, draft.versionId);
    await tx
      .delete(templateNotificationRules)
      .where(
        and(
          eq(templateNotificationRules.id, input.ruleId),
          eq(templateNotificationRules.taskId, task.id),
        ),
      );
  });
}

// --- Versions: publish, start the next draft, discard

export async function publishDraft(
  db: Db,
  draft: Draft,
  input: { changeNote: string; userId: string },
) {
  return edit(db, draft, async (tx) => {
    const [version] = await tx
      .select()
      .from(templateVersions)
      .where(eq(templateVersions.id, draft.versionId));

    const content = await getVersionContent(tx, version.id);
    const roles = await listRoles(tx);
    const errors = checkVersion({ ...content, roles }).filter((p) => p.level === "error");
    if (errors.length > 0) {
      throw new StudioError(
        errors.length === 1
          ? errors[0].message
          : `${errors.length} problems must be fixed before publishing. The first: ${errors[0].message}`,
      );
    }

    const [{ last }] = await tx
      .select({ last: sql<number>`coalesce(max(${templateVersions.versionNumber}), 0)` })
      .from(templateVersions)
      .where(eq(templateVersions.templateId, version.templateId));
    const versionNumber = Number(last) + 1;

    const changeNote = optionalText(input.changeNote, "What changed", 1000, "changeNote");
    if (versionNumber > 1 && !changeNote) {
      throw new StudioError("Say what changed since the last version.", "changeNote");
    }

    // Retire first: sites keep reading the version their plan was copied from.
    await tx
      .update(templateVersions)
      .set({ status: "retired" })
      .where(
        and(
          eq(templateVersions.templateId, version.templateId),
          eq(templateVersions.status, "published"),
        ),
      );
    const now = new Date();
    await tx
      .update(templateVersions)
      .set({
        status: "published",
        versionNumber,
        changeNote,
        publishedAt: now,
        publishedBy: input.userId,
        updatedAt: now,
      })
      .where(eq(templateVersions.id, version.id));
    return versionNumber;
  });
}

/** Copies the published version in full into a new draft, keeping lineage. */
export async function createDraft(db: Db, templateId: string) {
  try {
    return await db.transaction(async (tx) => {
      const [published] = await tx
        .select({ id: templateVersions.id })
        .from(templateVersions)
        .where(
          and(
            eq(templateVersions.templateId, templateId),
            eq(templateVersions.status, "published"),
          ),
        );
      const [draft] = await tx
        .insert(templateVersions)
        .values({ templateId, updatedAt: new Date() })
        .returning({ id: templateVersions.id });
      if (published) {
        await copyVersionContent(tx, published.id, draft.id, { keepLineage: true });
      }
      return draft.id;
    });
  } catch (err) {
    // The one-draft-per-template index.
    if (isUniqueViolation(err)) throw new StudioError("This template already has a draft.");
    throw err;
  }
}

export function discardDraft(db: Db, draft: Draft) {
  return edit(db, draft, async (tx) => {
    await tx.delete(templateVersions).where(eq(templateVersions.id, draft.versionId));
  });
}

async function copyVersionContent(
  tx: Tx,
  fromVersionId: string,
  toVersionId: string,
  { keepLineage }: { keepLineage: boolean },
) {
  const phases = await tx
    .select()
    .from(templatePhases)
    .where(eq(templatePhases.templateVersionId, fromVersionId));
  if (phases.length === 0) return;
  const phaseIds = new Map(phases.map((p) => [p.id, randomUUID()]));
  await tx.insert(templatePhases).values(
    phases.map((p) => ({
      id: phaseIds.get(p.id)!,
      templateVersionId: toVersionId,
      name: p.name,
      position: p.position,
    })),
  );

  const tasks = await tx
    .select()
    .from(templateTasks)
    .where(inArray(templateTasks.phaseId, [...phaseIds.keys()]));
  if (tasks.length === 0) return;
  const taskIds = new Map(tasks.map((t) => [t.id, randomUUID()]));
  const copyOf = (t: (typeof tasks)[number]) => ({
    id: taskIds.get(t.id)!,
    phaseId: phaseIds.get(t.phaseId)!,
    parentTaskId: t.parentTaskId ? taskIds.get(t.parentTaskId)! : null,
    lineageId: keepLineage ? t.lineageId : randomUUID(),
    title: t.title,
    guidance: t.guidance,
    ownerRoleId: t.ownerRoleId,
    dueOffsetMinutes: t.dueOffsetMinutes,
    dueUnit: t.dueUnit,
    isRequired: t.isRequired,
    position: t.position,
  });
  // Tasks before sub-tasks: the database checks each sub-task's parent.
  const parents = tasks.filter((t) => !t.parentTaskId).map(copyOf);
  const subTasks = tasks.filter((t) => t.parentTaskId).map(copyOf);
  await tx.insert(templateTasks).values(parents);
  if (subTasks.length > 0) await tx.insert(templateTasks).values(subTasks);

  const dependencies = await tx
    .select()
    .from(templateDependencies)
    .where(eq(templateDependencies.templateVersionId, fromVersionId));
  if (dependencies.length > 0) {
    await tx.insert(templateDependencies).values(
      dependencies.map((d) => ({
        templateVersionId: toVersionId,
        waitingTaskId: taskIds.get(d.waitingTaskId)!,
        requiredTaskId: taskIds.get(d.requiredTaskId)!,
      })),
    );
  }

  const sourceTaskIds = [...taskIds.keys()];
  const rules = await tx
    .select()
    .from(templateNotificationRules)
    .where(inArray(templateNotificationRules.taskId, sourceTaskIds));
  if (rules.length > 0) {
    await tx.insert(templateNotificationRules).values(
      rules.map((r) => ({
        taskId: taskIds.get(r.taskId)!,
        trigger: r.trigger,
        recipient: r.recipient,
        recipientRoleId: r.recipientRoleId,
        delayMinutes: r.delayMinutes,
      })),
    );
  }

  const links = await tx
    .select()
    .from(templateContentLinks)
    .where(inArray(templateContentLinks.taskId, sourceTaskIds));
  if (links.length > 0) {
    await tx.insert(templateContentLinks).values(
      links.map((l) => ({
        taskId: taskIds.get(l.taskId)!,
        contentItemId: l.contentItemId,
        position: l.position,
      })),
    );
  }
}
