"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { ActionState } from "@/lib/studio/action-state";
import { getTemplateAuthor } from "@/lib/studio/auth";
import * as store from "@/lib/studio/store";

// The template studio's Server Actions. Each one checks for a template author
// itself, because an action can be called by a direct POST, not only from the
// page that renders its form. The rules live in lib/studio/store.ts.

type Author = NonNullable<Awaited<ReturnType<typeof getTemplateAuthor>>>;

const NO_ID = "00000000-0000-0000-0000-000000000000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
/** An id that must be there. A malformed one finds nothing rather than failing. */
const id = (form: FormData, key: string) => (UUID.test(text(form, key)) ? text(form, key) : NO_ID);
/** An id that may be left empty. */
const optionalId = (form: FormData, key: string) => (UUID.test(text(form, key)) ? text(form, key) : "");
const draft = (form: FormData): store.Draft => ({
  versionId: id(form, "versionId"),
  token: text(form, "token"),
});
const direction = (form: FormData) => (text(form, "direction") === "up" ? "up" : "down");

async function run<T>(change: (author: Author) => Promise<T>) {
  const author = await getTemplateAuthor();
  if (!author) {
    const denied: ActionState = {
      ok: false,
      message: "You do not have access to the template studio.",
    };
    return { state: denied };
  }
  try {
    const value = await change(author);
    refresh();
    const done: ActionState = { ok: true };
    return { state: done, value };
  } catch (err) {
    if (!(err instanceof store.StudioError)) throw err;
    const failed: ActionState = { ok: false, message: err.message, field: err.field };
    return { state: failed };
  }
}

const editorPath = (templateId: string, taskId?: string) =>
  `/studio/templates/${templateId}${taskId ? `?task=${taskId}` : ""}`;

// --- Types of event

export async function saveEventType(form: FormData) {
  const { state } = await run(() =>
    store.saveEventType(db, {
      id: optionalId(form, "id") || undefined,
      name: text(form, "name"),
      description: text(form, "description"),
    }),
  );
  return state;
}

export async function removeEventType(form: FormData) {
  return (await run(() => store.removeEventType(db, id(form, "id")))).state;
}

export async function restoreEventType(form: FormData) {
  return (await run(() => store.restoreEventType(db, id(form, "id")))).state;
}

// --- Recovery roles

export async function saveRole(form: FormData) {
  const { state } = await run(() =>
    store.saveRole(db, {
      id: optionalId(form, "id") || undefined,
      name: text(form, "name"),
      description: text(form, "description"),
    }),
  );
  return state;
}

export async function removeRole(form: FormData) {
  return (await run(() => store.removeRole(db, id(form, "id")))).state;
}

export async function restoreRole(form: FormData) {
  return (await run(() => store.restoreRole(db, id(form, "id")))).state;
}

// --- Templates

const templateDetails = (form: FormData) => ({
  name: text(form, "name"),
  eventTypeId: optionalId(form, "eventTypeId"),
  summary: text(form, "summary"),
  whenToUse: text(form, "whenToUse"),
});

export async function createTemplate(form: FormData) {
  const startFrom = text(form, "startFrom");
  const { state, value: templateId } = await run((author) =>
    store.createTemplate(db, {
      ...templateDetails(form),
      startFrom: startFrom === "standard" || startFrom === "copy" ? startFrom : "empty",
      copyTemplateId: optionalId(form, "copyTemplateId") || undefined,
      userId: author.userId,
    }),
  );
  if (templateId) redirect(editorPath(templateId));
  return state;
}

export async function updateTemplate(form: FormData) {
  const { state } = await run(() =>
    store.updateTemplate(db, { id: id(form, "templateId"), ...templateDetails(form) }),
  );
  return state;
}

export async function setTemplateArchived(form: FormData) {
  const { state } = await run(() =>
    store.setTemplateArchived(db, id(form, "templateId"), text(form, "archived") === "true"),
  );
  return state;
}

// --- Versions

export async function publishDraft(form: FormData) {
  if (text(form, "confirmed") !== "on") {
    const unconfirmed: ActionState = {
      ok: false,
      message: "Tick the box to confirm you have reviewed this template.",
      field: "confirmed",
    };
    return unconfirmed;
  }
  const { state, value } = await run((author) =>
    store.publishDraft(db, draft(form), {
      changeNote: text(form, "changeNote"),
      userId: author.userId,
    }),
  );
  // Drop ?task: the published copy is shown from the top.
  if (value) redirect(editorPath(id(form, "templateId")));
  return state;
}

export async function createDraft(form: FormData) {
  const templateId = id(form, "templateId");
  const { state, value } = await run(() => store.createDraft(db, templateId));
  // The draft has new task ids, so a selected task would no longer be found.
  if (value) redirect(editorPath(templateId));
  return state;
}

export async function discardDraft(form: FormData) {
  const { state, value } = await run(async () => {
    await store.discardDraft(db, draft(form));
    return true;
  });
  if (value) redirect(editorPath(id(form, "templateId")));
  return state;
}

// --- Phases

export async function addPhase(form: FormData) {
  return (await run(() => store.addPhase(db, draft(form), { name: text(form, "name") }))).state;
}

export async function renamePhase(form: FormData) {
  const { state } = await run(() =>
    store.renamePhase(db, draft(form), { phaseId: id(form, "phaseId"), name: text(form, "name") }),
  );
  return state;
}

export async function deletePhase(form: FormData) {
  const { state, value } = await run(async () => {
    await store.deletePhase(db, draft(form), id(form, "phaseId"));
    return true;
  });
  // The selected task may have gone with the phase.
  if (value) redirect(editorPath(id(form, "templateId")));
  return state;
}

export async function movePhase(form: FormData) {
  const { state } = await run(() =>
    store.movePhase(db, draft(form), id(form, "phaseId"), direction(form)),
  );
  return state;
}

// --- Tasks and sub-tasks

export async function addTask(form: FormData) {
  const parentTaskId = optionalId(form, "parentTaskId");
  const { state, value: taskId } = await run(() =>
    store.addTask(db, draft(form), {
      phaseId: optionalId(form, "phaseId") || undefined,
      parentTaskId: parentTaskId || undefined,
      title: text(form, "title"),
    }),
  );
  // A new task opens in the panel. A new sub-task doesn't, so the author can
  // keep typing the next one.
  if (taskId && !parentTaskId) redirect(editorPath(id(form, "templateId"), taskId));
  return state;
}

export async function updateTask(form: FormData) {
  const { state } = await run(() =>
    store.updateTask(db, draft(form), {
      taskId: id(form, "taskId"),
      title: text(form, "title"),
      guidance: text(form, "guidance"),
      ownerRoleId: optionalId(form, "ownerRoleId"),
      dueValue: text(form, "dueValue"),
      dueUnit: text(form, "dueUnit"),
      phaseId: optionalId(form, "phaseId"),
      // The form asks the opposite: "Sites may remove this task".
      isRequired: text(form, "removable") !== "on",
    }),
  );
  return state;
}

export async function deleteTask(form: FormData) {
  const { state, value: task } = await run(() =>
    store.deleteTask(db, draft(form), id(form, "taskId")),
  );
  // After a sub-task, back to its task; after a task, to the outline.
  if (task) redirect(editorPath(id(form, "templateId"), task.parentTaskId ?? undefined));
  return state;
}

export async function moveTask(form: FormData) {
  const { state } = await run(() =>
    store.moveTask(db, draft(form), id(form, "taskId"), direction(form)),
  );
  return state;
}

// --- Dependencies

export async function addDependency(form: FormData) {
  const { state } = await run(() =>
    store.addDependency(db, draft(form), {
      waitingTaskId: id(form, "taskId"),
      requiredTaskId: optionalId(form, "requiredTaskId"),
    }),
  );
  return state;
}

export async function removeDependency(form: FormData) {
  const { state } = await run(() =>
    store.removeDependency(db, draft(form), id(form, "dependencyId")),
  );
  return state;
}

// --- Notification rules

export async function addRule(form: FormData) {
  // The recipient select offers "owner", "coordinator", "everyone" and one
  // "role:<id>" entry per recovery role.
  const [recipient, roleId = ""] = text(form, "recipient").split(":");
  const { state } = await run(() =>
    store.addRule(db, draft(form), {
      taskId: id(form, "taskId"),
      trigger: text(form, "trigger"),
      recipient,
      recipientRoleId: UUID.test(roleId) ? roleId : "",
      delayMinutes: text(form, "delayMinutes"),
    }),
  );
  return state;
}

export async function removeRule(form: FormData) {
  const { state } = await run(() =>
    store.removeRule(db, draft(form), { taskId: id(form, "taskId"), ruleId: id(form, "ruleId") }),
  );
  return state;
}
