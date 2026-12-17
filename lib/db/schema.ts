import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Column names are camelCase here and snake_case in Postgres (see `casing` in
// lib/db/index.ts and drizzle.config.ts).

const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();

// --- Mirrored from Clerk by webhooks (step 8). Clerk stays the source of truth.

export const organizations = pgTable("organizations", {
  id: uuid().primaryKey().defaultRandom(),
  clerkOrgId: text().notNull().unique("organizations_clerk_org_id_unique"),
  name: text().notNull(),
  plan: text().notNull().default("free"),
  seatCount: integer().notNull().default(0),
  createdAt,
});

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  clerkUserId: text().notNull().unique("users_clerk_user_id_unique"),
  email: text().notNull(),
  name: text(),
  // Provider staff who write templates. Copied from Clerk's public metadata
  // (`template_author: true`); such a user needs no organization.
  isTemplateAuthor: boolean().notNull().default(false),
  createdAt,
});

export const membershipRole = pgEnum("membership_role", ["admin", "member"]);

export const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: membershipRole().notNull().default("member"),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    index().on(t.userId),
  ],
);

// --- Owned by the app. Every row belongs to exactly one organization.

export const incidentType = pgEnum("incident_type", [
  "fire",
  "flood",
  "storm",
  "other",
]);

export const incidentStatus = pgEnum("incident_status", [
  "open",
  "in_progress",
  "resolved",
]);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    title: text().notNull(),
    type: incidentType().notNull(),
    status: incidentStatus().notNull().default("open"),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    createdAt,
  },
  (t) => [index().on(t.organizationId, t.occurredAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid().primaryKey().defaultRandom(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // Kept when the user is deleted, so the history stays readable.
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    action: text().notNull(),
    createdAt,
  },
  (t) => [index().on(t.organizationId, t.createdAt)],
);

// --- Templates. Written by the provider and readable by every organization,
// so these tables carry no organization_id. A site's plan gets its own tables.
// Design: .docs/Recovery Platform — Template Tables and Forms.md
// Rules a column can't express (one level of sub-tasks, published versions
// never change) are triggers in drizzle/0002.

const updatedAt = timestamp({ withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

export const eventTypes = pgTable("event_types", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique("event_types_name_unique"),
  description: text(),
  position: integer().notNull(),
  archivedAt: timestamp({ withTimezone: true }),
  createdAt,
});

export const recoveryRoles = pgTable(
  "recovery_roles",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Null for the provider's roles; set for a role an organization adds.
    organizationId: uuid().references(() => organizations.id, {
      onDelete: "cascade",
    }),
    name: text().notNull(),
    description: text(),
    position: integer().notNull(),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt,
  },
  (t) => [
    unique("recovery_roles_organization_id_name_unique")
      .on(t.organizationId, t.name)
      .nullsNotDistinct(),
  ],
);

export const templates = pgTable(
  "templates",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Optional: the type only groups templates.
    eventTypeId: uuid().references(() => eventTypes.id),
    name: text().notNull(),
    summary: text(),
    whenToUse: text(),
    createdBy: uuid().references(() => users.id, { onDelete: "set null" }),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt,
  },
  (t) => [index().on(t.eventTypeId)],
);

export const templateVersionStatus = pgEnum("template_version_status", [
  "draft",
  "published",
  "retired",
]);

export const templateVersions = pgTable(
  "template_versions",
  {
    id: uuid().primaryKey().defaultRandom(),
    templateId: uuid()
      .notNull()
      .references(() => templates.id, { onDelete: "cascade" }),
    status: templateVersionStatus().notNull().default("draft"),
    // Null while draft; 1, 2, 3 from the first publish.
    versionNumber: integer(),
    changeNote: text(),
    publishedAt: timestamp({ withTimezone: true }),
    publishedBy: uuid().references(() => users.id, { onDelete: "set null" }),
    // Set by hand on every edit in the version, to catch two people editing.
    // Not $onUpdate: retiring a published version must leave it untouched.
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt,
  },
  (t) => [
    unique("template_versions_template_id_version_number_unique").on(
      t.templateId,
      t.versionNumber,
    ),
    uniqueIndex("template_versions_one_draft")
      .on(t.templateId)
      .where(sql`${t.status} = 'draft'`),
  ],
);

export const templatePhases = pgTable(
  "template_phases",
  {
    id: uuid().primaryKey().defaultRandom(),
    templateVersionId: uuid()
      .notNull()
      .references(() => templateVersions.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: integer().notNull(),
    createdAt,
  },
  (t) => [index().on(t.templateVersionId, t.position)],
);

export const dueUnit = pgEnum("due_unit", ["minutes", "hours", "days"]);

// Tasks and sub-tasks: a row with a parent is a sub-task.
export const templateTasks = pgTable(
  "template_tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    phaseId: uuid()
      .notNull()
      .references(() => templatePhases.id, { onDelete: "cascade" }),
    parentTaskId: uuid().references((): AnyPgColumn => templateTasks.id, {
      onDelete: "cascade",
    }),
    // Unchanged when the row is copied into a new version or a site's plan.
    lineageId: uuid().notNull().defaultRandom(),
    title: text().notNull(),
    guidance: text(),
    // Required to publish a task. Null on a sub-task means the parent's.
    ownerRoleId: uuid().references(() => recoveryRoles.id),
    dueOffsetMinutes: integer(),
    dueUnit: dueUnit(),
    isRequired: boolean().notNull().default(true),
    position: integer().notNull(),
    updatedAt,
    createdAt,
  },
  (t) => [
    index().on(t.phaseId, t.position),
    index().on(t.parentTaskId),
    check(
      "template_tasks_due_offset_not_negative",
      sql`${t.dueOffsetMinutes} >= 0`,
    ),
  ],
);

// "This waits for that." Either side can be a task or a sub-task.
export const templateDependencies = pgTable(
  "template_dependencies",
  {
    id: uuid().primaryKey().defaultRandom(),
    templateVersionId: uuid()
      .notNull()
      .references(() => templateVersions.id, { onDelete: "cascade" }),
    waitingTaskId: uuid()
      .notNull()
      .references(() => templateTasks.id, { onDelete: "cascade" }),
    requiredTaskId: uuid()
      .notNull()
      .references(() => templateTasks.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [
    unique("template_dependencies_pair_unique").on(
      t.waitingTaskId,
      t.requiredTaskId,
    ),
    index().on(t.requiredTaskId),
    check(
      "template_dependencies_not_self",
      sql`${t.waitingTaskId} <> ${t.requiredTaskId}`,
    ),
  ],
);

export const notificationTrigger = pgEnum("notification_trigger", [
  "ready",
  "due_soon",
  "done",
  "overdue",
]);

export const notificationRecipient = pgEnum("notification_recipient", [
  "owner",
  "coordinator",
  "role",
  "everyone",
]);

export const templateNotificationRules = pgTable(
  "template_notification_rules",
  {
    id: uuid().primaryKey().defaultRandom(),
    taskId: uuid()
      .notNull()
      .references(() => templateTasks.id, { onDelete: "cascade" }),
    trigger: notificationTrigger().notNull(),
    recipient: notificationRecipient().notNull(),
    recipientRoleId: uuid().references(() => recoveryRoles.id),
    // Overdue: minutes after the due time. Due soon: minutes before.
    delayMinutes: integer().notNull().default(0),
    createdAt,
  },
  (t) => [
    index().on(t.taskId),
    check(
      "template_notification_rules_role_only_for_role",
      sql`(${t.recipient} = 'role') = (${t.recipientRoleId} is not null)`,
    ),
  ],
);

export const contentKind = pgEnum("content_kind", [
  "press_release",
  "letter",
  "script",
  "staff_message",
  "guidance",
  "document",
]);

// The library. Only what tasks need to link to; its own design comes later.
export const contentItems = pgTable("content_items", {
  id: uuid().primaryKey().defaultRandom(),
  kind: contentKind().notNull(),
  title: text().notNull(),
  body: text(),
  fileKey: text(),
  createdAt,
});

export const templateContentLinks = pgTable(
  "template_content_links",
  {
    id: uuid().primaryKey().defaultRandom(),
    contentItemId: uuid()
      .notNull()
      .references(() => contentItems.id),
    taskId: uuid()
      .notNull()
      .references(() => templateTasks.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    createdAt,
  },
  (t) => [
    unique("template_content_links_task_item_unique").on(
      t.taskId,
      t.contentItemId,
    ),
  ],
);
