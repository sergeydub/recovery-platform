import { formatMinutes } from "@/lib/studio/due";
import type { Editor } from "@/lib/studio/store";

/**
 * What every form in the editor sends along: which draft it was rendered from
 * (so a stale save is refused) and the template, for the redirect afterwards.
 * Null when the version on screen is published or retired, which is read-only.
 */
export type DraftFields = { versionId: string; token: string; templateId: string } | null;

export function draftFieldsOf(editor: Editor): DraftFields {
  const { version, template } = editor;
  if (!version || version.status !== "draft") return null;
  return {
    versionId: version.id,
    token: version.updatedAt.toISOString(),
    templateId: template.id,
  };
}

export function Hidden({ fields }: { fields: Record<string, string> }) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

/** Links inside the editor keep the version being viewed. */
export function editorHref(editor: Editor, viewingVersionId: string | undefined, taskId?: string) {
  const query = new URLSearchParams();
  if (viewingVersionId) query.set("version", viewingVersionId);
  if (taskId) query.set("task", taskId);
  const suffix = query.size > 0 ? `?${query}` : "";
  return `/studio/templates/${editor.template.id}${suffix}`;
}

export function findTask(editor: Editor, taskId: string | undefined) {
  if (!taskId) return null;
  for (const phase of editor.phases) {
    for (const task of phase.tasks) {
      if (task.id === taskId) return { phase, task, parent: null };
      const subTask = task.subTasks.find((s) => s.id === taskId);
      if (subTask) return { phase, task: subTask, parent: task };
    }
  }
  return null;
}

export function versionLabel(version: { status: string; versionNumber: number | null }) {
  if (version.status === "draft") return "Draft";
  return `Version ${version.versionNumber}${version.status === "retired" ? " (retired)" : ""}`;
}

type Rule = Editor["rules"][number];

export function describeRule(rule: Rule, roleName: string | undefined) {
  const who = {
    owner: "the owner",
    coordinator: "the coordinator",
    everyone: "everyone",
    role: roleName ?? "a role",
  }[rule.recipient];
  switch (rule.trigger) {
    case "ready":
      return `When it is ready, tell ${who}`;
    case "due_soon":
      return `${formatMinutes(rule.delayMinutes)} before it is due, remind ${who}`;
    case "done":
      return `When it is done, tell ${who}`;
    case "overdue":
      return rule.delayMinutes === 0
        ? `When it is overdue, tell ${who} at once`
        : `When it is ${formatMinutes(rule.delayMinutes)} overdue, tell ${who}`;
  }
}
