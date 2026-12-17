import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorHeader } from "@/components/studio/editor/header";
import { Outline } from "@/components/studio/editor/outline";
import { Overview } from "@/components/studio/editor/overview";
import { draftFieldsOf, findTask } from "@/components/studio/editor/shared";
import { TaskPanel } from "@/components/studio/editor/task-panel";
import { ActionButton } from "@/components/studio/form-kit";
import { PageSkeleton } from "@/components/studio/page-skeleton";
import { db } from "@/lib/db";
import { createDraft } from "@/lib/studio/actions";
import { requireTemplateAuthor } from "@/lib/studio/auth";
import { getEditor, listEventTypes } from "@/lib/studio/store";

export const metadata: Metadata = { title: "Template editor" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (value: string | string[] | undefined) =>
  typeof value === "string" && UUID.test(value) ? value : undefined;

// The outline on the left, the selected task on the right (?task=). Without
// ?version= it shows the draft, or the published version when there is none.
export default function TemplateEditorPage(props: PageProps<"/studio/templates/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TemplateEditor params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TemplateEditor(props: Pick<PageProps<"/studio/templates/[id]">, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([props.params, props.searchParams]);
  await requireTemplateAuthor();
  if (!UUID.test(id)) notFound();

  const viewingVersionId = uuid(query.version);
  const [editor, eventTypes] = await Promise.all([
    getEditor(db, id, viewingVersionId),
    listEventTypes(db),
  ]);
  if (!editor) notFound();

  const draft = draftFieldsOf(editor);
  const found = findTask(editor, uuid(query.task));

  return (
    <div className="flex flex-1 flex-col">
      <EditorHeader editor={editor} eventTypes={eventTypes} viewingVersionId={viewingVersionId} />

      {editor.version ? (
        <div className="flex flex-1 flex-col lg:flex-row">
          <div className="shrink-0 border-b p-4 lg:w-[26rem] lg:border-r lg:border-b-0">
            <Outline
              editor={editor}
              draft={draft}
              viewingVersionId={viewingVersionId}
              selectedId={found?.task.id}
            />
          </div>
          <div className="min-w-0 flex-1 p-6">
            <div className="max-w-3xl">
              {found ? (
                <TaskPanel
                  editor={editor}
                  draft={draft}
                  viewingVersionId={viewingVersionId}
                  found={found}
                />
              ) : (
                <Overview editor={editor} draft={draft} viewingVersionId={viewingVersionId} />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 p-6">
          <p className="text-sm text-muted-foreground">
            This template has no draft and has never been published.
          </p>
          <ActionButton
            action={createDraft}
            fields={{ templateId: editor.template.id }}
            variant="default"
            size="default"
          >
            Create a draft
          </ActionButton>
        </div>
      )}
    </div>
  );
}
