# Recovery Platform — Template: Tables and Forms

Dec 10, 2026 · Sergey Dub

A template is stored in ten Postgres tables and edited through ten forms in the template studio. This document defines both, as the design to build the studio from.

## Decisions this design follows

Settled on 16 December 2026. The words follow version 2 of the terminology.

- A step is now a task. A site’s copy of a template is a plan.
- A task can have sub-tasks. A sub-task can have everything a task can, except sub-tasks of its own.
- There are no checklists in the first release. A sub-task that inherits its owner and due time does the same job.
- In a template and in a plan, a due time is an offset from the start. When a plan is started, each task gets an absolute date and time.
- A template author is a provider user with a special permission in Clerk, and belongs to no host organization.
- Templates and plans have separate tables. Templates are visible to every host organization; a plan is visible to one. This document covers the template tables only.
- Types of event are a flat list with a catch-all, Other.

## At a glance

A template is a tree: versions hold phases, phases hold tasks, tasks hold sub-tasks. Each arrow points to the table a row belongs to or refers to.

```mermaid
flowchart BT
  templates --> event_types
  template_versions --> templates
  template_phases --> template_versions
  template_tasks --> template_phases
  template_tasks -- "parent task" --> template_tasks
  template_tasks --> recovery_roles
  template_dependencies --> template_tasks
  template_notification_rules --> template_tasks
  template_content_links --> template_tasks
  template_content_links --> content_items
```

The centre column is the template itself, from its identity down to a single task. The tables on the left and right hang off tasks. A site’s plan gets its own parallel set of tables, filled by copying a published version.

## Tables

The tables follow the conventions already in `lib/db/schema.ts`: a `uuid` primary key named `id` with a random default, a `created_at` timestamp with time zone, snake\_case names in Postgres and camelCase in Drizzle. Those two columns are on every table and are not repeated below.

### event\_types

The managed list of what can happen. It is flat, with one type per template, and includes a catch-all type named Other that cannot be archived. Replaces the `incident_type` enum in today’s schema.

| Column | Type | Notes |
| --- | --- | --- |
| name | text, unique, required | “Missing student” |
| description | text | Shown when a coordinator chooses what happened |
| position | integer, required | Order in lists. Other is always last. |
| is\_catch\_all | boolean, default false | True for Other only |
| archived\_at | timestamptz | Set instead of deleting; hides the type from new templates |

### recovery\_roles

The parts people play. Tasks are assigned to these, never to people. Shared by templates and plans.

| Column | Type | Notes |
| --- | --- | --- |
| organization\_id | uuid, FK organizations | Null for roles the provider defines. Set for a role a host organization adds for itself. |
| name | text, required | “Press liaison”. Unique per organization\_id. |
| description | text | What the role is responsible for |
| position | integer, required | Order in lists |
| archived\_at | timestamptz | A role in use cannot be deleted, only archived |

### templates

The identity of a template. Its content lives in its versions.

| Column | Type | Notes |
| --- | --- | --- |
| event\_type\_id | uuid, FK event\_types, required | One type of event per template |
| name | text, required | “Violent death on campus — recovery” |
| summary | text | One or two sentences for the catalogue |
| when\_to\_use | text | Guidance on when this template applies |
| created\_by | uuid, FK users | Kept if the user is deleted (set null) |
| archived\_at | timestamptz | Withdraws the template from the catalogue. Sites that adopted it keep their plans. |

### template\_versions

One row per version. A template has at most one draft at a time; published versions never change.

| Column | Type | Notes |
| --- | --- | --- |
| template\_id | uuid, FK templates, required | Cascade delete |
| status | enum: draft, published, retired | Starts as draft |
| version\_number | integer | Null while draft. Assigned at publish: 1, 2, 3. Unique per template. |
| change\_note | text | What changed since the last version. Shown to sites that adopted an earlier one. |
| published\_at | timestamptz |  |
| published\_by | uuid, FK users |  |
| updated\_at | timestamptz, required | Changed on every edit to anything in the version. Used to detect two people editing at once. |

### template\_phases

A named group of tasks by time.

| Column | Type | Notes |
| --- | --- | --- |
| template\_version\_id | uuid, FK template\_versions, required | Cascade delete |
| name | text, required | “First hour” |
| position | integer, required | Order within the version |

### template\_tasks

Tasks and sub-tasks in one table. A row with no parent is a task; a row with a parent is a sub-task.

| Column | Type | Notes |
| --- | --- | --- |
| phase\_id | uuid, FK template\_phases, required | Cascade delete. A sub-task is always in its parent’s phase. |
| parent\_task\_id | uuid, FK template\_tasks | Null for a task. Set for a sub-task. Cascade delete. |
| lineage\_id | uuid, required | Stays the same when the row is copied into a new version or a site’s plan. Lets the product say what changed. |
| title | text, required | “Issue the first public statement” |
| guidance | text | Shown to the owner. Plain text with simple formatting. |
| owner\_role\_id | uuid, FK recovery\_roles | Task: required to publish. Sub-task: null means the parent’s owner. |
| due\_offset\_minutes | integer | Minutes after the start. Task: required to publish. Sub-task: null means the parent’s due time. |
| due\_unit | enum: minutes, hours, days | How the author entered it, so “Day 3” is shown as typed |
| is\_required | boolean, default true | False means a site may remove it |
| position | integer, required | Order within the phase, or within the parent task |
| updated\_at | timestamptz, required |  |

### template\_dependencies

“This waits for that.” Either side can be a task or a sub-task.

| Column | Type | Notes |
| --- | --- | --- |
| template\_version\_id | uuid, FK template\_versions, required | Cascade delete |
| waiting\_task\_id | uuid, FK template\_tasks, required | The one that waits |
| required\_task\_id | uuid, FK template\_tasks, required | The one that must be done first |

### template\_notification\_rules

Who is told about a task or sub-task, and when.

| Column | Type | Notes |
| --- | --- | --- |
| task\_id | uuid, FK template\_tasks, required | Cascade delete |
| trigger | enum: ready, due\_soon, done, overdue |  |
| recipient | enum: owner, coordinator, role, everyone |  |
| recipient\_role\_id | uuid, FK recovery\_roles | Set only when recipient is role |
| delay\_minutes | integer, default 0 | For overdue: how long after the due time. For due\_soon: how long before. |

### content\_items

The library. Listed here because tasks link to it; the library has its own design.

| Column | Type | Notes |
| --- | --- | --- |
| kind | enum: press\_release, letter, script, staff\_message, guidance, document |  |
| title | text, required |  |
| body | text | For written content, with placeholders |
| file\_key | text | For uploaded files, the object-storage key |

### template\_content\_links

Attaches a library item to a task or sub-task.

| Column | Type | Notes |
| --- | --- | --- |
| content\_item\_id | uuid, FK content\_items, required |  |
| task\_id | uuid, FK template\_tasks, required | Cascade delete |
| position | integer, required | Order of links on the task |

## Rules

### Versions

- A template’s content is edited only in its draft version. A published version is never changed.
- A template has at most one draft. A partial unique index on `template_versions (template_id) where status = 'draft'` enforces it.
- A new draft is a full copy of the latest published version: phases, tasks, sub-tasks, dependencies, notification rules and content links. Each copied task keeps its `lineage_id`.
- `lineage_id` is how two versions, or a template and a site’s plan, are compared. Same lineage with different content is a change; a lineage missing on one side is an addition or a removal.
- Publishing a new version marks the previous one retired. Retired versions stay readable, because site plans point at the version they were copied from.

### Sub-tasks

- A sub-task has everything a task has: title, guidance, owner, due time, dependencies, notifications and linked content.
- A sub-task cannot have sub-tasks. Nesting stops at one level.
- A sub-task with no owner or due time of its own takes its parent’s. That makes a quick sub-task as light as a checklist line.
- A new sub-task starts with no notification rules, so adding a list of them creates no noise. The author can add rules to any sub-task.
- A task with sub-tasks is done when the task itself is marked done. The run design decides whether open sub-tasks block that.

### Constraints the database enforces

| Rule | How |
| --- | --- |
| A sub-task’s parent is a task, not another sub-task | Trigger on insert and update of parent\_task\_id |
| A sub-task is in the same phase as its parent | Same trigger |
| A dependency does not point at itself and is not duplicated | Check constraint and unique index |
| A notification rule names a role only when its recipient is role | Check constraint |
| Version numbers are unique within a template | Unique index on (template\_id, version\_number) |
| Order is stable | Unique index on (parent, position), deferred so a reorder can swap positions in one transaction |
| Nothing in a published version changes | Trigger that rejects insert, update and delete under a version whose status is not draft |
| The catch-all type of event stays | Trigger that rejects archiving or deleting it |

### Rules the application enforces

- Dependencies form no cycle. Checked when a dependency is saved and again at publish.
- Both ends of a dependency are in the same template version.
- A sub-task’s due time is not later than its parent’s. Shown as a warning, not an error.
- A task that waits for another is not due before it. Shown as a warning.

### Due times

- In a template, a due time is an offset from the start, such as 2 hours or Day 3.
- A plan copied from the template keeps offsets, because it has no start time yet.
- When a plan is started as an exercise or a recovery, each task and sub-task gets an absolute date and time, calculated from the start. The coordinator can then move it.

### Who can read and write

- Template tables hold no host organization’s data. They are separate from the plan tables, which carry an `organization_id` on every row.
- Every signed-in member of any host organization can read published and retired versions and everything under them, so sites can browse and adopt.
- Drafts are readable and writable only by template authors.
- A template author is a user with a special permission and no host organization. The permission is set in Clerk on the user and copied to `users.is_template_author` by the existing webhook.
- The template studio does not require an active organization. Every other area of the product still does.
- Row-level security applies these rules in the database, so a bug in a page cannot leak a draft or let a customer edit a template.

## Forms

The template studio is a provider-only area with four screens. The editor is screen 1 of the screen mocks, which are not kept in this folder.

| Screen | Path | Holds |
| --- | --- | --- |
| Templates | /studio/templates | List of templates with type of event, latest version, draft status and last edit. “New template” opens form 3. |
| Template editor | /studio/templates/\[id\] | Outline of phases, tasks and sub-tasks on the left, the selected task on the right. Forms 3 to 10 open from here. |
| Types of event | /studio/event-types | List with form 1 |
| Recovery roles | /studio/recovery-roles | List with form 2 |

### How saving works

- Each form saves on its own with a Save button. There is no “save all” for the template.
- Reordering by drag, and ticking a checkbox, save at once.
- Every save updates the draft’s `updated_at`. A save made from a stale copy is refused with “Someone else changed this template. Reload to see their changes.”
- A published version opens read-only, with one action: “Create new draft”.
- Deleting asks for confirmation and says what goes with it, for example “Delete this task and its 5 sub-tasks?”

### 1. Type of event

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Name | Text | Yes | Up to 80 characters. Unique. | event\_types.name |
| Description | Text area | No | Up to 300 characters | event\_types.description |

Archive replaces delete once a template uses the type. Other can be renamed but not archived.

### 2. Recovery role

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Name | Text | Yes | Up to 60 characters. Unique among provider roles. | recovery\_roles.name |
| Description | Text area | No | Up to 300 characters | recovery\_roles.description |

This form also opens inline from the task form’s Owner role field, so an author can add a role without leaving the task.

### 3. Template details

Used to create a template and, later, to edit its details from the editor’s header.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Name | Text | Yes | Up to 120 characters | templates.name |
| Type of event | Select | Yes | From event\_types, not archived. Cannot change after the first publish. | templates.event\_type\_id |
| Summary | Text area | No | Up to 300 characters | templates.summary |
| When to use | Text area | No | Up to 1,000 characters | templates.when\_to\_use |
| Start from | Radio: empty, standard phases, copy of another template | On create only | Standard phases adds First hour, First day, Days 2 to 3, First week, Reopening | Creates the draft version and its phases |

### 4. Phase

A small inline form in the outline.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Name | Text | Yes | Up to 60 characters. Unique within the version. | template\_phases.name |

Phases are reordered by drag. A phase with tasks can be deleted only after confirming that its tasks go too.

### 5. Task

The main form, in the editor’s right panel.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Title | Text | Yes | Up to 140 characters | template\_tasks.title |
| Guidance | Text area with bold, lists and links | No | Up to 4,000 characters. Placeholders offered from a menu. | template\_tasks.guidance |
| Owner role | Select, with “Add role” | To publish | From recovery\_roles | template\_tasks.owner\_role\_id |
| Due after start | Number and unit (minutes, hours, days) | To publish | Zero or more. Whole numbers. | template\_tasks.due\_offset\_minutes, due\_unit |
| Phase | Select | Yes | Moving a task takes its sub-tasks with it | template\_tasks.phase\_id |
| Sites may remove this task | Checkbox | No | Unticked by default, so a task is required | template\_tasks.is\_required (inverted) |

Below the fields, the panel shows four lists, each with its own form: sub-tasks (form 6), dependencies (form 7), notifications (form 8) and linked content (form 9).

### 6. Sub-task

Sub-tasks are added in place, in the task panel, by typing a title. Enter on the last row adds the next one, so a list can be typed quickly. Opening a sub-task shows the full form.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Title | Text | Yes | Up to 140 characters | template\_tasks.title |
| Guidance | Text area with bold, lists and links | No | Up to 4,000 characters | template\_tasks.guidance |
| Owner role | Select, first option “Same as task” | No | Empty means the parent’s owner | template\_tasks.owner\_role\_id |
| Due after start | Number and unit, with “Same as task” | No | Empty means the parent’s due time. Warning if later than the parent’s. | template\_tasks.due\_offset\_minutes, due\_unit |
| Sites may remove this sub-task | Checkbox | No | Unticked by default | template\_tasks.is\_required (inverted) |

A sub-task has its own dependencies, notifications and linked content, through forms 7 to 9. It has no sub-task list. Sub-tasks are reordered by drag within their task.

### 7. Dependency

Opened from “Add dependency” on a task or a sub-task. The one that waits is the one it was opened from.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Waits for | Search-and-pick list of this template’s tasks and sub-tasks, grouped by phase and task | Yes | Not itself. Not already added. Must not create a cycle. | template\_dependencies.required\_task\_id |

The picker shows each candidate’s owner role and due time. A choice that is due later than the one waiting shows a warning.

### 8. Notifications

One small form per task or sub-task. New tasks start with the defaults shown; new sub-tasks start with none.

| Field | Control | Default for a task | Saved to |
| --- | --- | --- | --- |
| When it is ready, tell | Multi-select: owner, coordinator, a role, everyone | Owner | template\_notification\_rules, trigger ready |
| Remind before it is due | Multi-select, and minutes before | Owner, 15 minutes | trigger due\_soon, delay\_minutes |
| When it is done, tell | Multi-select | Coordinator | trigger done |
| When it is overdue, tell | Multi-select, and minutes after | Owner at once; coordinator after 10 minutes | trigger overdue, delay\_minutes |

Each selection is one row in `template_notification_rules`. Saving replaces the task’s rows for that trigger.

### 9. Link content

Opened from “Link content” on a task or a sub-task.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| Library item | Search-and-pick list, filtered by kind | Yes | Not already linked here | template\_content\_links.content\_item\_id |

Links are reordered by drag and removed with one click. Removing a link never deletes the library item.

### 10. Publish

A dialog from the editor’s header. Described in the next section.

| Field | Control | Required | Rules | Saved to |
| --- | --- | --- | --- | --- |
| What changed | Text area | From version 2 | Up to 1,000 characters | template\_versions.change\_note |
| Confirm | Checkbox: “I have previewed this template as a coordinator” | Yes |  | Not stored |

## Publishing

A version moves one way: draft, published, retired. Publishing is the only step with checks, and it either passes all of them or changes nothing.

### What the publish dialog checks

The dialog lists every problem with a link to the task concerned. Errors block publishing; warnings do not.

| Check | Level |
| --- | --- |
| The template has at least one phase, and every phase has at least one task | Error |
| Every task has a title, an owner role and a due time | Error |
| Every sub-task has a title | Error |
| No owner role or linked library item is archived | Error |
| Dependencies form no cycle | Error |
| A task is due before something it waits for | Warning |
| A sub-task is due after its task | Warning |
| A role owns tasks due at the same time in the first hour | Warning |

### What publishing does

In one transaction:

1. Sets the draft’s status to published, with the next version number, the time and the author.
2. Sets the previous published version to retired.
3. Writes an entry to the provider’s activity log.
4. Queues a notice to every host organization with a plan copied from an earlier version of this template.

### Starting the next version

“Create new draft” on a published version copies it in full into a new draft, keeping every `lineage_id`. The author edits the copy. The published version stays as it is until the new draft is published.

### Removing things

- A draft can be discarded. Its rows are deleted.
- A published version is never deleted. It can only be retired by a newer one.
- A template can be archived. It leaves the catalogue; plans already copied from it keep working.

## Open design questions

- [ ] Can a task be marked done while it has open sub-tasks?
- [ ] Does a task have exactly one owner role, or can a task be shared between roles?
- [ ] Are phases enough to group tasks, or are parallel tracks needed, such as Communications and Facilities running side by side?
- [ ] Should a template carry tasks that apply only in some cases, such as “if anyone was hospitalized”? The design above has no conditions.
- [ ] Do notification rules belong in the template, or should sites set them?
- [ ] Can a host organization add its own library content, or is the library provider-only?
- [ ] Does guidance need more than bold, lists and links, such as images or embedded video?
- [ ] Does one real plan from Cheri fit phases, tasks and sub-tasks without checklists?
