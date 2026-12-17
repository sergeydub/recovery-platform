import { formatDue, type DueUnit } from "@/lib/studio/due";

// What the publish dialog checks. Pure, so the editor can show the same list
// the publish action enforces. Errors block publishing; warnings do not.
// Design: .docs/Recovery Platform — Template Tables and Forms.md, "Publishing".

export type CheckTask = {
  id: string;
  parentTaskId: string | null;
  title: string;
  ownerRoleId: string | null;
  dueOffsetMinutes: number | null;
  dueUnit: DueUnit | null;
};

export type CheckInput = {
  phases: { id: string; name: string; tasks: (CheckTask & { subTasks: CheckTask[] })[] }[];
  dependencies: { waitingTaskId: string; requiredTaskId: string }[];
  roles: { id: string; name: string; archivedAt: Date | null }[];
};

export type Problem = {
  level: "error" | "warning";
  message: string;
  /** The task to open to fix it, when there is one. */
  taskId?: string;
};

/** True when following "waits for" from `from` reaches `to`. */
export function reaches(
  dependencies: CheckInput["dependencies"],
  from: string,
  to: string,
) {
  const next = new Map<string, string[]>();
  for (const d of dependencies) {
    next.set(d.waitingTaskId, [...(next.get(d.waitingTaskId) ?? []), d.requiredTaskId]);
  }
  const seen = new Set<string>();
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(next.get(id) ?? []));
  }
  return false;
}

export function checkVersion({ phases, dependencies, roles }: CheckInput): Problem[] {
  const problems: Problem[] = [];
  const error = (message: string, taskId?: string) =>
    problems.push({ level: "error", message, taskId });
  const warning = (message: string, taskId?: string) =>
    problems.push({ level: "warning", message, taskId });

  const roleById = new Map(roles.map((r) => [r.id, r]));
  // A sub-task with no owner or due time of its own takes its task's.
  const effective = new Map<
    string,
    { title: string; ownerRoleId: string | null; due: number | null; unit: DueUnit | null }
  >();

  if (phases.length === 0) error("The template has no phases.");

  for (const phase of phases) {
    if (phase.tasks.length === 0) error(`The phase "${phase.name}" has no tasks.`);

    for (const task of phase.tasks) {
      const name = task.title.trim() || "Untitled task";
      if (!task.title.trim()) error("A task has no title.", task.id);
      if (!task.ownerRoleId) error(`"${name}" has no owner role.`, task.id);
      if (task.dueOffsetMinutes === null) error(`"${name}" has no due time.`, task.id);
      effective.set(task.id, {
        title: name,
        ownerRoleId: task.ownerRoleId,
        due: task.dueOffsetMinutes,
        unit: task.dueUnit,
      });

      for (const sub of task.subTasks) {
        const subName = sub.title.trim() || "Untitled sub-task";
        if (!sub.title.trim()) error(`A sub-task of "${name}" has no title.`, sub.id);
        const due = sub.dueOffsetMinutes ?? task.dueOffsetMinutes;
        effective.set(sub.id, {
          title: subName,
          ownerRoleId: sub.ownerRoleId ?? task.ownerRoleId,
          due,
          unit: sub.dueOffsetMinutes === null ? task.dueUnit : sub.dueUnit,
        });
        if (
          sub.dueOffsetMinutes !== null &&
          task.dueOffsetMinutes !== null &&
          sub.dueOffsetMinutes > task.dueOffsetMinutes
        ) {
          warning(`The sub-task "${subName}" is due after its task "${name}".`, sub.id);
        }
      }
    }
  }

  for (const [taskId, task] of effective) {
    const role = task.ownerRoleId ? roleById.get(task.ownerRoleId) : undefined;
    if (role?.archivedAt) {
      error(`"${task.title}" is owned by the archived role "${role.name}".`, taskId);
    }
  }

  if (dependencies.some((d) => reaches(dependencies, d.requiredTaskId, d.waitingTaskId))) {
    error("Some tasks wait for each other in a circle, so none of them could start.");
  }

  for (const d of dependencies) {
    const waiting = effective.get(d.waitingTaskId);
    const required = effective.get(d.requiredTaskId);
    if (!waiting || !required || waiting.due === null || required.due === null) continue;
    if (waiting.due < required.due) {
      warning(
        `"${waiting.title}" is due before "${required.title}", which it waits for.`,
        d.waitingTaskId,
      );
    }
  }

  // A role that owns several tasks due at the same moment in the first hour.
  // Sub-tasks are left out: they are part of their task, and usually share
  // its owner and due time.
  const clashes = new Map<string, string[]>();
  for (const task of phases.flatMap((p) => p.tasks)) {
    if (!task.ownerRoleId || task.dueOffsetMinutes === null || task.dueOffsetMinutes > 60) continue;
    const key = `${task.ownerRoleId}:${task.dueOffsetMinutes}`;
    clashes.set(key, [...(clashes.get(key) ?? []), task.id]);
  }
  for (const [key, taskIds] of clashes) {
    if (taskIds.length < 2) continue;
    const first = effective.get(taskIds[0])!;
    const role = roleById.get(key.split(":")[0]);
    warning(
      `${role?.name ?? "A role"} owns ${taskIds.length} tasks due at the same time (${formatDue(first.due, first.unit)?.toLowerCase()}).`,
      taskIds[0],
    );
  }

  return problems;
}
