import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LayoutTemplate, Plus } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/components/studio/field";
import { FormDialog } from "@/components/studio/form-kit";
import { TemplateFields } from "@/components/studio/template-fields";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/lib/db";
import { createTemplate } from "@/lib/studio/actions";
import { PageSkeleton } from "@/components/studio/page-skeleton";
import { requireTemplateAuthor } from "@/lib/studio/auth";
import { listEventTypes, listTemplates, STANDARD_PHASES } from "@/lib/studio/store";

export const metadata: Metadata = { title: "Templates" };

const START_FROM = [
  { value: "standard", label: "Standard phases", hint: STANDARD_PHASES.join(", ") },
  { value: "empty", label: "Empty", hint: "No phases or tasks" },
  { value: "copy", label: "Copy of another template", hint: "Its phases, tasks and notifications" },
];

export default function TemplatesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Templates />
    </Suspense>
  );
}

async function Templates() {
  await requireTemplateAuthor();
  const [templates, eventTypes] = await Promise.all([listTemplates(db), listEventTypes(db)]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6">
      <PageHeader
        title="Templates"
        description="General plans, one per type of event, that sites copy and adapt."
      >
        <FormDialog
          trigger={
            <>
              <Plus /> New template
            </>
          }
          variant="default"
          title="New template"
          action={createTemplate}
          submitLabel="Create template"
          className="sm:max-w-lg"
        >
          <TemplateFields eventTypes={eventTypes} />
          <fieldset className="group grid gap-2">
            <legend className="mb-2 text-sm font-medium">Start from</legend>
            {START_FROM.filter((o) => o.value !== "copy" || templates.length > 0).map((option) => (
              <label key={option.value} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="startFrom"
                  value={option.value}
                  defaultChecked={option.value === "standard"}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  {option.label}
                  <span className="block text-xs text-muted-foreground">{option.hint}</span>
                </span>
              </label>
            ))}
            {/* Shown only while "Copy of another template" is chosen. */}
            <div className="hidden gap-1.5 pl-5 group-has-[input[value=copy]:checked]:grid">
              <Label htmlFor="copy-template">Template to copy</Label>
              <NativeSelect id="copy-template" name="copyTemplateId" defaultValue="">
                <option value="" disabled>
                  Choose a template
                </option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </fieldset>
        </FormDialog>
      </PageHeader>

      {templates.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="No templates yet"
          description="Create the first template. It stays a draft, visible only to template authors, until you publish it."
        />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template</TableHead>
                  <TableHead>Type of event</TableHead>
                  <TableHead>Published</TableHead>
                  <TableHead>Draft</TableHead>
                  <TableHead className="text-right">Last edit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((template) => (
                  <TableRow key={template.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/studio/templates/${template.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {template.name}
                        </Link>
                        {template.archivedAt && <Badge variant="outline">Archived</Badge>}
                      </div>
                      {template.summary && (
                        <p className="mt-0.5 max-w-prose text-muted-foreground">{template.summary}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {template.eventTypeName ?? <span className="text-muted-foreground">None</span>}
                    </TableCell>
                    <TableCell>
                      {template.publishedVersion ? (
                        <Badge variant="success">Version {template.publishedVersion}</Badge>
                      ) : (
                        <span className="text-muted-foreground">Not published</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {template.hasDraft ? (
                        <Badge variant="warning">Draft in progress</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {formatWhen(template.lastEditedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
