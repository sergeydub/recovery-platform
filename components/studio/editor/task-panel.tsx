import Link from "next/link";
import { ArrowDown, ArrowUp, CircleAlert, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import {
  describeRule,
  editorHref,
  findTask,
  Hidden,
  type DraftFields,
} from "@/components/studio/editor/shared";
import { Field } from "@/components/studio/field";
import {
  ActionButton,
  ActionForm,
  FormDialog,
  FormError,
  FormSaved,
  SubmitButton,
} from "@/components/studio/form-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  addDependency,
  addRule,
  addTask,
  deleteTask,
  moveTask,
  removeDependency,
  removeRule,
  saveRole,
  updateTask,
} from "@/lib/studio/actions";
import { DUE_UNITS, dueValue, formatDue } from "@/lib/studio/due";
import type { Editor } from "@/lib/studio/store";

// The right side of the editor: the selected task or sub-task. The fields at
// the top are one form; each list under them saves on its own.

type Found = NonNullable<ReturnType<typeof findTask>>;

const TRIGGER_LABELS = {
  ready: "When it is ready",
  due_soon: "Before it is due",
  done: "When it is done",
  overdue: "When it is overdue",
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2 border-t pt-5">
      <div>
        <h3 className="font-medium">{title}</h3>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function TaskPanel({
  editor,
  draft,
  viewingVersionId,
  found,
}: {
  editor: Editor;
  draft: DraftFields;
  viewingVersionId: string | undefined;
  found: Found;
}) {
  const { task, parent, phase } = found;
  const noun = parent ? "sub-task" : "task";
  const subTasks = parent ? [] : (phase.tasks.find((t) => t.id === task.id)?.subTasks ?? []);
  const siblings = parent ? parent.subTasks : phase.tasks;
  const index = siblings.findIndex((s) => s.id === task.id);
  const problems = editor.problems.filter((p) => p.taskId === task.id);
  const activeRoles = editor.roles.filter((r) => !r.archivedAt);
  const roleName = (id: string | null) => editor.roles.find((r) => r.id === id)?.name;
  const href = (taskId?: string) => editorHref(editor, viewingVersionId, taskId);

  // Everything in the version, for the dependency lists.
  const everyTask = editor.phases.flatMap((p) =>
    p.tasks.flatMap((t) => [
      { ...t, parentTitle: null as string | null },
      ...t.subTasks.map((s) => ({ ...s, parentTitle: t.title as string | null })),
    ]),
  );
  const titleOf = (id: string) => {
    const other = everyTask.find((t) => t.id === id);
    if (!other) return "A deleted task";
    return other.parentTitle ? `${other.parentTitle} › ${other.title}` : other.title;
  };
  const waitsFor = editor.dependencies.filter((d) => d.waitingTaskId === task.id);
  const neededBy = editor.dependencies.filter((d) => d.requiredTaskId === task.id);
  const triggerOrder = Object.keys(TRIGGER_LABELS);
  const rules = editor.rules
    .filter((r) => r.taskId === task.id)
    .sort(
      (a, b) =>
        triggerOrder.indexOf(a.trigger) - triggerOrder.indexOf(b.trigger) ||
        a.delayMinutes - b.delayMinutes,
    );

  const parentOwner = parent ? roleName(parent.ownerRoleId) : undefined;
  const parentDue = parent ? formatDue(parent.dueOffsetMinutes, parent.dueUnit) : null;
  const fields = draft ? { ...draft, taskId: task.id } : null;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {phase.name}
          {parent && (
            <>
              {" › "}
              <Link
                href={href(parent.id)}
                className="underline underline-offset-4 hover:text-foreground"
              >
                {parent.title}
              </Link>
            </>
          )}
          {" › "}
          <span className="text-foreground">{parent ? "Sub-task" : "Task"}</span>
        </p>
        {fields && (
          <div className="flex items-center gap-1">
            <ActionButton
              action={moveTask}
              fields={{ ...fields, direction: "up" }}
              label={`Move this ${noun} up`}
              disabled={index === 0}
            >
              <ArrowUp />
            </ActionButton>
            <ActionButton
              action={moveTask}
              fields={{ ...fields, direction: "down" }}
              label={`Move this ${noun} down`}
              disabled={index === siblings.length - 1}
            >
              <ArrowDown />
            </ActionButton>
            <FormDialog
              trigger={<Trash2 />}
              triggerLabel={`Delete this ${noun}`}
              variant="ghost"
              size="icon-sm"
              title={
                subTasks.length > 0
                  ? `Delete this task and its ${subTasks.length} sub-task${subTasks.length === 1 ? "" : "s"}?`
                  : `Delete this ${noun}?`
              }
              description={`"${task.title}" is removed from the draft, along with its dependencies and notifications.`}
              action={deleteTask}
              submitLabel={`Delete ${noun}`}
              destructive
            >
              <Hidden fields={fields} />
            </FormDialog>
          </div>
        )}
      </div>

      {problems.length > 0 && (
        <ul className="grid gap-1.5">
          {problems.map((problem, i) => (
            <li
              key={i}
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
                problem.level === "error"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-amber-500/10 text-amber-800 dark:text-amber-300"
              }`}
            >
              {problem.level === "error" ? (
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
              ) : (
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              )}
              {problem.message}
            </li>
          ))}
        </ul>
      )}

      {/* key: a different task is a different form, not new defaults for this one. */}
      <ActionForm key={task.id} action={updateTask} className="grid gap-4">
        {fields && <Hidden fields={fields} />}
        <fieldset disabled={!draft} className="grid gap-4">
          <Field label="Title" htmlFor="task-title">
            <Input id="task-title" name="title" defaultValue={task.title} maxLength={140} required />
          </Field>
          <Field
            label="Guidance"
            htmlFor="task-guidance"
            hint="Shown to whoever owns this when the plan is run."
          >
            <Textarea
              id="task-guidance"
              name="guidance"
              defaultValue={task.guidance ?? ""}
              maxLength={4000}
              className="min-h-28"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <div className="flex h-4 items-center justify-between">
                <Label htmlFor="task-owner">Owner role</Label>
                {draft && (
                  <FormDialog
                    trigger="Add role"
                    variant="link"
                    size="xs"
                    title="New recovery role"
                    description="The role is added to the list. Choose it here afterwards."
                    action={saveRole}
                    submitLabel="Add"
                  >
                    <Field label="Name" htmlFor="new-role-name">
                      <Input id="new-role-name" name="name" maxLength={60} required autoFocus />
                    </Field>
                    <Field label="Description" htmlFor="new-role-description">
                      <Textarea id="new-role-description" name="description" maxLength={300} />
                    </Field>
                  </FormDialog>
                )}
              </div>
              <NativeSelect id="task-owner" name="ownerRoleId" defaultValue={task.ownerRoleId ?? ""}>
                <option value="">
                  {parent
                    ? `Same as task${parentOwner ? ` (${parentOwner})` : ""}`
                    : "No owner yet"}
                </option>
                {editor.roles
                  .filter((r) => !r.archivedAt || r.id === task.ownerRoleId)
                  .map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                      {role.archivedAt ? " (archived)" : ""}
                    </option>
                  ))}
              </NativeSelect>
              {!parent && (
                <p className="text-xs text-muted-foreground">Needed before publishing.</p>
              )}
            </div>

            <div className="grid content-start gap-1.5">
              <Label htmlFor="task-due" className="flex h-4 items-center">
                Due after start
              </Label>
              <div className="flex gap-1.5">
                <Input
                  id="task-due"
                  name="dueValue"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  defaultValue={
                    task.dueOffsetMinutes === null
                      ? ""
                      : dueValue(task.dueOffsetMinutes, task.dueUnit)
                  }
                  placeholder={parent ? "Same" : undefined}
                  className="w-24 shrink-0"
                />
                <NativeSelect
                  name="dueUnit"
                  aria-label="Unit"
                  defaultValue={task.dueUnit ?? parent?.dueUnit ?? "hours"}
                >
                  {DUE_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <p className="text-xs text-muted-foreground">
                {parent
                  ? `Leave empty to use the task's due time${parentDue ? ` (${parentDue.toLowerCase()})` : ""}.`
                  : "Needed before publishing. Zero means at the start."}
              </p>
            </div>
          </div>

          {!parent && (
            <Field label="Phase" htmlFor="task-phase" hint="Moving a task takes its sub-tasks with it.">
              <NativeSelect id="task-phase" name="phaseId" defaultValue={phase.id}>
                {editor.phases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="removable"
              defaultChecked={!task.isRequired}
              className="mt-0.5 accent-primary"
            />
            <span>
              Sites may remove this {noun}
              <span className="block text-xs text-muted-foreground">
                Leave unticked for a {noun} every site must keep.
              </span>
            </span>
          </label>
        </fieldset>

        {draft && (
          <div className="flex items-center gap-3">
            <SubmitButton>Save {noun}</SubmitButton>
            <FormSaved />
            <FormError />
          </div>
        )}
      </ActionForm>

      {!parent && (
        <Section
          title="Sub-tasks"
          description="Smaller actions inside this task. Each can have its own owner and due time, or use the task's."
        >
          {subTasks.length > 0 && (
            <ul className="grid gap-0.5 text-sm">
              {subTasks.map((subTask) => (
                <li key={subTask.id}>
                  <Link
                    href={href(subTask.id)}
                    className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-muted"
                  >
                    <span>{subTask.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {[
                        roleName(subTask.ownerRoleId),
                        formatDue(subTask.dueOffsetMinutes, subTask.dueUnit),
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Same owner and due time"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {subTasks.length === 0 && !draft && (
            <p className="text-sm text-muted-foreground">No sub-tasks.</p>
          )}
          {draft && (
            <ActionForm action={addTask} resetOnSuccess className="grid gap-1.5">
              <Hidden fields={{ ...draft, parentTaskId: task.id }} />
              <div className="flex gap-1.5">
                <Input
                  name="title"
                  placeholder="Add a sub-task and press Enter"
                  aria-label="New sub-task"
                  maxLength={140}
                  required
                />
                <SubmitButton
                  variant="outline"
                  size="icon"
                  aria-label="Add sub-task"
                  title="Add sub-task"
                >
                  <Plus />
                </SubmitButton>
              </div>
              <FormError />
            </ActionForm>
          )}
        </Section>
      )}

      <Section title="Waits for" description={`This ${noun} cannot start until these are done.`}>
        {waitsFor.length > 0 && (
          <ul className="grid gap-0.5 text-sm">
            {waitsFor.map((dependency) => (
              <li key={dependency.id} className="flex items-center justify-between gap-2 pl-2">
                <Link
                  href={href(dependency.requiredTaskId)}
                  className="underline-offset-4 hover:underline"
                >
                  {titleOf(dependency.requiredTaskId)}
                </Link>
                {fields && (
                  <ActionButton
                    action={removeDependency}
                    fields={{ ...fields, dependencyId: dependency.id }}
                    label={`Stop waiting for ${titleOf(dependency.requiredTaskId)}`}
                  >
                    <X />
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
        {waitsFor.length === 0 && !draft && (
          <p className="text-sm text-muted-foreground">It waits for nothing.</p>
        )}
        {fields && (
          <ActionForm action={addDependency} resetOnSuccess className="grid gap-1.5">
            <Hidden fields={fields} />
            <div className="flex gap-1.5">
              <NativeSelect name="requiredTaskId" aria-label="Waits for" defaultValue="" required>
                <option value="" disabled>
                  Choose a task or sub-task
                </option>
                {editor.phases.map((p) => (
                  <optgroup key={p.id} label={p.name}>
                    {everyTask
                      .filter(
                        (t) =>
                          t.phaseId === p.id &&
                          t.id !== task.id &&
                          !waitsFor.some((d) => d.requiredTaskId === t.id),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {[
                            `${t.parentTitle ? "— " : ""}${t.title}`,
                            roleName(t.ownerRoleId),
                            formatDue(t.dueOffsetMinutes, t.dueUnit),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </NativeSelect>
              <SubmitButton variant="outline">Add</SubmitButton>
            </div>
            <FormError />
          </ActionForm>
        )}
        {neededBy.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Waiting for this:{" "}
            {neededBy.map((dependency, i) => (
              <span key={dependency.id}>
                {i > 0 && ", "}
                <Link
                  href={href(dependency.waitingTaskId)}
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  {titleOf(dependency.waitingTaskId)}
                </Link>
              </span>
            ))}
          </p>
        )}
      </Section>

      <Section title="Notifications" description={`Who is told about this ${noun}, and when.`}>
        {rules.length > 0 ? (
          <ul className="grid gap-0.5 text-sm">
            {rules.map((rule) => (
              <li key={rule.id} className="flex items-center justify-between gap-2 pl-2">
                <span>{describeRule(rule, roleName(rule.recipientRoleId))}</span>
                {fields && (
                  <ActionButton
                    action={removeRule}
                    fields={{ ...fields, ruleId: rule.id }}
                    label="Remove this notification"
                  >
                    <X />
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody is told about this {noun}.</p>
        )}
        {fields && (
          <ActionForm action={addRule} className="grid gap-1.5">
            <Hidden fields={fields} />
            <div className="flex flex-wrap items-end gap-1.5">
              <div className="grid min-w-40 flex-1 gap-1">
                <Label htmlFor="rule-trigger" className="text-xs text-muted-foreground">
                  When
                </Label>
                <NativeSelect id="rule-trigger" name="trigger" defaultValue="ready">
                  {Object.entries(TRIGGER_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid min-w-40 flex-1 gap-1">
                <Label htmlFor="rule-recipient" className="text-xs text-muted-foreground">
                  Tell
                </Label>
                <NativeSelect id="rule-recipient" name="recipient" defaultValue="owner">
                  <option value="owner">The owner</option>
                  <option value="coordinator">The coordinator</option>
                  <option value="everyone">Everyone</option>
                  {activeRoles.length > 0 && (
                    <optgroup label="A role">
                      {activeRoles.map((role) => (
                        <option key={role.id} value={`role:${role.id}`}>
                          {role.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </NativeSelect>
              </div>
              <div className="grid w-24 gap-1">
                <Label htmlFor="rule-delay" className="text-xs text-muted-foreground">
                  Minutes
                </Label>
                <Input
                  id="rule-delay"
                  name="delayMinutes"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={0}
                  inputMode="numeric"
                />
              </div>
              <SubmitButton variant="outline">Add</SubmitButton>
            </div>
            <p className="text-xs text-muted-foreground">
              Minutes apply to reminders (how long before it is due) and to overdue notices (how
              long after).
            </p>
            <FormError />
          </ActionForm>
        )}
      </Section>
    </div>
  );
}
