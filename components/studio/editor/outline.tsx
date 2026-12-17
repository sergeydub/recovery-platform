import Link from "next/link";
import { ArrowDown, ArrowUp, CircleAlert, Pencil, Plus, Trash2 } from "lucide-react";
import { cn } from "cn";
import { editorHref, Hidden, type DraftFields } from "@/components/studio/editor/shared";
import { Field } from "@/components/studio/field";
import {
  ActionButton,
  ActionForm,
  FormDialog,
  FormError,
  SubmitButton,
} from "@/components/studio/form-kit";
import { Input } from "@/components/ui/input";
import { addPhase, addTask, deletePhase, movePhase, renamePhase } from "@/lib/studio/actions";
import { formatDue } from "@/lib/studio/due";
import type { Editor, EditorSubTask } from "@/lib/studio/store";

// The left side of the editor: phases, their tasks, and each task's sub-tasks.
// Choosing a row opens it in the panel on the right.

function TaskLink({
  editor,
  viewingVersionId,
  task,
  selectedId,
  isSubTask = false,
}: {
  editor: Editor;
  viewingVersionId: string | undefined;
  task: EditorSubTask;
  selectedId: string | undefined;
  isSubTask?: boolean;
}) {
  const role = editor.roles.find((r) => r.id === task.ownerRoleId);
  const due = formatDue(task.dueOffsetMinutes, task.dueUnit);
  const hasError = editor.problems.some((p) => p.taskId === task.id && p.level === "error");
  const selected = task.id === selectedId;
  return (
    <Link
      href={editorHref(editor, viewingVersionId, task.id)}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-muted",
        selected && "bg-muted",
        isSubTask && "text-[0.8rem]",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className={cn("block", !isSubTask && "font-medium")}>{task.title}</span>
        {(role || due) && (
          <span className="block text-xs text-muted-foreground">
            {[role?.name, due].filter(Boolean).join(" · ")}
          </span>
        )}
      </span>
      {hasError && (
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Has a problem" />
      )}
    </Link>
  );
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function Outline({
  editor,
  draft,
  viewingVersionId,
  selectedId,
}: {
  editor: Editor;
  draft: DraftFields;
  viewingVersionId: string | undefined;
  selectedId: string | undefined;
}) {
  const { phases } = editor;
  return (
    <div className="flex flex-col gap-4">
      {phases.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {draft
            ? "This template has no phases yet. Add the first one below."
            : "This version has no phases."}
        </p>
      )}

      {phases.map((phase, index) => {
        const taskCount = phase.tasks.length;
        const subTaskCount = phase.tasks.reduce((n, t) => n + t.subTasks.length, 0);
        return (
          <section
            key={phase.id}
            aria-label={phase.name}
            className="overflow-hidden rounded-xl ring-1 ring-foreground/10"
          >
            <div className="flex items-center gap-1 border-b bg-muted/50 py-1.5 pr-1.5 pl-3">
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{phase.name}</h2>
              {draft && (
                <>
                  <ActionButton
                    action={movePhase}
                    fields={{ ...draft, phaseId: phase.id, direction: "up" }}
                    label={`Move ${phase.name} up`}
                    disabled={index === 0}
                  >
                    <ArrowUp />
                  </ActionButton>
                  <ActionButton
                    action={movePhase}
                    fields={{ ...draft, phaseId: phase.id, direction: "down" }}
                    label={`Move ${phase.name} down`}
                    disabled={index === phases.length - 1}
                  >
                    <ArrowDown />
                  </ActionButton>
                  <FormDialog
                    trigger={<Pencil />}
                    triggerLabel={`Rename ${phase.name}`}
                    variant="ghost"
                    size="icon-sm"
                    title="Rename phase"
                    action={renamePhase}
                  >
                    <Hidden fields={{ ...draft, phaseId: phase.id }} />
                    <Field label="Name" htmlFor={`phase-name-${phase.id}`}>
                      <Input
                        id={`phase-name-${phase.id}`}
                        name="name"
                        defaultValue={phase.name}
                        maxLength={60}
                        required
                        autoFocus
                      />
                    </Field>
                  </FormDialog>
                  <FormDialog
                    trigger={<Trash2 />}
                    triggerLabel={`Delete ${phase.name}`}
                    variant="ghost"
                    size="icon-sm"
                    title={
                      taskCount === 0
                        ? `Delete the phase "${phase.name}"?`
                        : `Delete "${phase.name}" and its ${count(taskCount, "task")}?`
                    }
                    description={
                      taskCount === 0
                        ? "The phase has no tasks."
                        : `Its ${count(taskCount, "task")}${
                            subTaskCount > 0 ? ` and ${count(subTaskCount, "sub-task")}` : ""
                          } go with it, along with their dependencies and notifications.`
                    }
                    action={deletePhase}
                    submitLabel="Delete phase"
                    destructive
                  >
                    <Hidden fields={{ ...draft, phaseId: phase.id }} />
                  </FormDialog>
                </>
              )}
            </div>

            <div className="flex flex-col gap-0.5 p-1.5 text-sm">
              {taskCount === 0 && (
                <p className="px-2 py-1.5 text-muted-foreground">No tasks in this phase.</p>
              )}
              {phase.tasks.map((task) => (
                <div key={task.id}>
                  <TaskLink
                    editor={editor}
                    viewingVersionId={viewingVersionId}
                    task={task}
                    selectedId={selectedId}
                  />
                  {task.subTasks.length > 0 && (
                    <div className="ml-4 flex flex-col gap-0.5 border-l pl-1.5">
                      {task.subTasks.map((subTask) => (
                        <TaskLink
                          key={subTask.id}
                          editor={editor}
                          viewingVersionId={viewingVersionId}
                          task={subTask}
                          selectedId={selectedId}
                          isSubTask
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {draft && (
                <ActionForm action={addTask} resetOnSuccess className="mt-1 grid gap-1.5 px-0.5 pb-0.5">
                  <Hidden fields={{ ...draft, phaseId: phase.id }} />
                  <div className="flex gap-1.5">
                    <Input
                      name="title"
                      placeholder="Add a task"
                      aria-label={`New task in ${phase.name}`}
                      maxLength={140}
                      required
                    />
                    <SubmitButton variant="outline" size="icon" aria-label="Add task" title="Add task">
                      <Plus />
                    </SubmitButton>
                  </div>
                  <FormError className="px-1.5" />
                </ActionForm>
              )}
            </div>
          </section>
        );
      })}

      {draft && (
        <ActionForm action={addPhase} resetOnSuccess className="grid gap-1.5">
          <Hidden fields={draft} />
          <div className="flex gap-1.5">
            <Input
              name="name"
              placeholder="Add a phase, such as First hour"
              aria-label="New phase"
              maxLength={60}
              required
            />
            <SubmitButton variant="outline">Add phase</SubmitButton>
          </div>
          <FormError />
        </ActionForm>
      )}
    </div>
  );
}
