import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  draftFieldsOf,
  editorHref,
  Hidden,
  versionLabel,
} from "@/components/studio/editor/shared";
import { Field, formatWhen } from "@/components/studio/field";
import { ActionButton, FormDialog } from "@/components/studio/form-kit";
import { TemplateFields } from "@/components/studio/template-fields";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  createDraft,
  discardDraft,
  publishDraft,
  setTemplateArchived,
  updateTemplate,
} from "@/lib/studio/actions";
import type { Editor } from "@/lib/studio/store";

type EventType = { id: string; name: string; archivedAt: Date | null };

export function EditorHeader({
  editor,
  eventTypes,
  viewingVersionId,
}: {
  editor: Editor;
  eventTypes: EventType[];
  viewingVersionId: string | undefined;
}) {
  const { template, version, versions, problems } = editor;
  const draft = draftFieldsOf(editor);
  const existingDraft = versions.find((v) => v.status === "draft");
  const errors = problems.filter((p) => p.level === "error");
  const warnings = problems.filter((p) => p.level === "warning");
  const nextNumber = Math.max(0, ...versions.map((v) => v.versionNumber ?? 0)) + 1;

  return (
    <header className="flex flex-col gap-3 border-b px-6 py-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link href="/studio/templates" className="hover:text-foreground">
          Templates
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="text-foreground">{template.name}</span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{template.name}</h1>
            {version && (
              <Badge
                variant={
                  version.status === "draft"
                    ? "warning"
                    : version.status === "published"
                      ? "success"
                      : "outline"
                }
              >
                {version.status === "published"
                  ? `Published · Version ${version.versionNumber}`
                  : versionLabel(version)}
              </Badge>
            )}
            {template.archivedAt && <Badge variant="outline">Archived</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            {[template.eventTypeName, template.summary].filter(Boolean).join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FormDialog
            trigger="Edit details"
            title="Template details"
            action={updateTemplate}
            className="sm:max-w-lg"
          >
            <input type="hidden" name="templateId" value={template.id} />
            <TemplateFields template={template} eventTypes={eventTypes} />
          </FormDialog>

          {template.archivedAt ? (
            <ActionButton
              action={setTemplateArchived}
              fields={{ templateId: template.id, archived: "false" }}
              variant="outline"
              size="default"
            >
              Restore template
            </ActionButton>
          ) : (
            <FormDialog
              trigger="Archive"
              title={`Archive "${template.name}"?`}
              description="It leaves the catalogue, so no site can copy it from now on. Plans already copied from it keep working. You can restore it later."
              action={setTemplateArchived}
              submitLabel="Archive template"
              destructive
            >
              <Hidden fields={{ templateId: template.id, archived: "true" }} />
            </FormDialog>
          )}

          {draft && (
            <>
              <FormDialog
                trigger="Discard draft"
                title="Discard this draft?"
                description={
                  editor.hasBeenPublished
                    ? "Every change made since the published version is deleted. The published version stays as it is."
                    : "Its phases and tasks are deleted. The template itself stays, with nothing in it."
                }
                action={discardDraft}
                submitLabel="Discard draft"
                destructive
              >
                <Hidden fields={draft} />
              </FormDialog>

              <FormDialog
                trigger="Publish"
                variant="default"
                title={`Publish as version ${nextNumber}`}
                description="Publishing makes this version the one sites copy. A published version never changes; to change it later you start a new draft."
                action={publishDraft}
                submitLabel="Publish"
                canSubmit={errors.length === 0}
                className="sm:max-w-lg"
              >
                <Hidden fields={draft} />
                {errors.length > 0 && (
                  <div className="grid gap-1.5 rounded-lg bg-destructive/10 p-3 text-destructive">
                    <p className="font-medium">
                      {errors.length === 1
                        ? "1 problem must be fixed first"
                        : `${errors.length} problems must be fixed first`}
                    </p>
                    <ul className="list-disc space-y-0.5 pl-5">
                      {errors.map((problem, i) => (
                        <li key={i}>{problem.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {warnings.length > 0 && (
                  <div className="grid gap-1.5 rounded-lg bg-amber-500/10 p-3">
                    <p className="font-medium">
                      {warnings.length === 1 ? "1 thing to check" : `${warnings.length} things to check`}
                    </p>
                    <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                      {warnings.map((problem, i) => (
                        <li key={i}>{problem.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {nextNumber > 1 && (
                  <Field
                    label="What changed"
                    htmlFor="change-note"
                    hint="Shown to sites that adopted an earlier version."
                  >
                    <Textarea id="change-note" name="changeNote" maxLength={1000} required />
                  </Field>
                )}
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="confirmed" required className="mt-0.5 accent-primary" />
                  I have reviewed this template and it is ready for sites.
                </label>
              </FormDialog>
            </>
          )}

          {!existingDraft && version && (
            <ActionButton
              action={createDraft}
              fields={{ templateId: template.id }}
              variant="default"
              size="default"
            >
              Create new draft
            </ActionButton>
          )}
          {!draft && existingDraft && (
            <Link href={`/studio/templates/${template.id}`} className={buttonVariants()}>
              Open the draft
            </Link>
          )}
        </div>
      </div>

      {versions.length > 1 && (
        <nav aria-label="Versions" className="flex flex-wrap items-center gap-1 text-sm">
          <span className="mr-1 text-muted-foreground">Versions:</span>
          {versions.map((v) => (
            <Link
              key={v.id}
              href={editorHref(editor, v.id)}
              aria-current={v.id === version?.id ? "page" : undefined}
              className={`rounded-md px-2 py-0.5 hover:bg-muted ${
                v.id === version?.id ? "bg-muted font-medium" : "text-muted-foreground"
              }`}
            >
              {versionLabel(v)}
            </Link>
          ))}
        </nav>
      )}

      {version && version.status !== "draft" && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          {version.status === "published"
            ? "This version is published and cannot be changed."
            : "This version is retired. It stays readable because site plans were copied from it."}{" "}
          {version.publishedAt && `Published ${formatWhen(version.publishedAt)}.`}
          {version.changeNote && ` What changed: ${version.changeNote}`}
          {viewingVersionId ? "" : " To change the template, create a new draft."}
        </p>
      )}
    </header>
  );
}
