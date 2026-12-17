import Link from "next/link";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { editorHref, type DraftFields } from "@/components/studio/editor/shared";
import type { Editor } from "@/lib/studio/store";

/** Shown on the right while no task is selected: the publish checks. */
export function Overview({
  editor,
  draft,
  viewingVersionId,
}: {
  editor: Editor;
  draft: DraftFields;
  viewingVersionId: string | undefined;
}) {
  const { template, problems, phases } = editor;
  const taskCount = phases.reduce((n, p) => n + p.tasks.length, 0);
  const subTaskCount = phases.reduce(
    (n, p) => n + p.tasks.reduce((m, t) => m + t.subTasks.length, 0),
    0,
  );
  const groups = [
    {
      title: "Must be fixed",
      list: problems.filter((p) => p.level === "error"),
      icon: CircleAlert,
      tone: "text-destructive",
    },
    {
      title: "Worth checking",
      list: problems.filter((p) => p.level === "warning"),
      icon: TriangleAlert,
      tone: "text-amber-700 dark:text-amber-400",
    },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-1 text-sm">
        <p>
          {phases.length} {phases.length === 1 ? "phase" : "phases"}, {taskCount}{" "}
          {taskCount === 1 ? "task" : "tasks"}, {subTaskCount}{" "}
          {subTaskCount === 1 ? "sub-task" : "sub-tasks"}.
        </p>
        <p className="text-muted-foreground">
          {taskCount > 0
            ? "Choose a task on the left to see it here."
            : draft
              ? "Add a task to a phase on the left to begin."
              : ""}
        </p>
      </div>

      {template.whenToUse && (
        <div className="grid gap-1 text-sm">
          <h2 className="font-medium">When to use</h2>
          <p className="whitespace-pre-line text-muted-foreground">{template.whenToUse}</p>
        </div>
      )}

      {draft && (
        <div className="grid gap-3">
          <h2 className="font-medium">Before publishing</h2>
          {problems.length === 0 && (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
              <CircleCheck className="size-4" /> No problems found. This draft can be published.
            </p>
          )}
          {groups.map(
            ({ title, list, icon: Icon, tone }) =>
              list.length > 0 && (
                <div key={title} className="grid gap-1.5">
                  <h3 className={`flex items-center gap-2 text-sm font-medium ${tone}`}>
                    <Icon className="size-4" /> {title} ({list.length})
                  </h3>
                  <ul className="grid gap-1 pl-6 text-sm">
                    {list.map((problem, i) => (
                      <li key={i}>
                        {problem.taskId ? (
                          <Link
                            href={editorHref(editor, viewingVersionId, problem.taskId)}
                            className="underline-offset-4 hover:underline"
                          >
                            {problem.message}
                          </Link>
                        ) : (
                          problem.message
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ),
          )}
        </div>
      )}
    </div>
  );
}
