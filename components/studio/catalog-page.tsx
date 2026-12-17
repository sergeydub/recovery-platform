import type { LucideIcon } from "lucide-react";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Field } from "@/components/studio/field";
import { ActionButton, FormDialog } from "@/components/studio/form-kit";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { StudioAction } from "@/lib/studio/action-state";

// Types of event and recovery roles are the same screen: a short managed list
// with a name-and-description form. A row that something uses is archived
// rather than deleted.

type Item = {
  id: string;
  name: string;
  description: string | null;
  archivedAt: Date | null;
  /** How many templates or tasks use it. */
  useCount: number;
  /** Used by anything at all, so it can be archived but not deleted. */
  inUse: boolean;
};

function ItemFields({ item, nameMax }: { item?: Item; nameMax: number }) {
  const key = item?.id ?? "new";
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Field label="Name" htmlFor={`name-${key}`}>
        <Input
          id={`name-${key}`}
          name="name"
          defaultValue={item?.name}
          maxLength={nameMax}
          required
          autoFocus
        />
      </Field>
      <Field label="Description" htmlFor={`description-${key}`}>
        <Textarea
          id={`description-${key}`}
          name="description"
          defaultValue={item?.description ?? ""}
          maxLength={300}
        />
      </Field>
    </>
  );
}

export function CatalogPage({
  title,
  description,
  noun,
  icon,
  items,
  nameMax,
  useLabel,
  save,
  remove,
  restore,
}: {
  title: string;
  description: string;
  /** "type of event" or "recovery role", for buttons and messages. */
  noun: string;
  icon: LucideIcon;
  items: Item[];
  nameMax: number;
  /** Column heading for the use count, such as "Templates". */
  useLabel: string;
  save: StudioAction;
  remove: StudioAction;
  restore: StudioAction;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-6">
      <PageHeader title={title} description={description}>
        <FormDialog
          trigger={
            <>
              <Plus /> New {noun}
            </>
          }
          variant="default"
          title={`New ${noun}`}
          action={save}
          submitLabel="Add"
        >
          <ItemFields nameMax={nameMax} />
        </FormDialog>
      </PageHeader>

      {items.length === 0 ? (
        <EmptyState icon={icon} title={`No ${noun}s yet`} description={`Add the first ${noun} to use it in templates.`} />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="w-28 text-right">{useLabel}</TableHead>
                  <TableHead className="w-24 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap items-center gap-2 font-medium">
                        {item.name}
                        {item.archivedAt && <Badge variant="outline">Archived</Badge>}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 text-muted-foreground">{item.description}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{item.useCount}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <FormDialog
                          trigger={<Pencil />}
                          triggerLabel={`Edit ${item.name}`}
                          variant="ghost"
                          size="icon-sm"
                          title={`Edit ${noun}`}
                          action={save}
                        >
                          <ItemFields item={item} nameMax={nameMax} />
                        </FormDialog>
                        {item.archivedAt ? (
                          <ActionButton
                            action={restore}
                            fields={{ id: item.id }}
                            label={`Restore ${item.name}`}
                          >
                            <RotateCcw />
                          </ActionButton>
                        ) : (
                          <FormDialog
                            trigger={<Trash2 />}
                            triggerLabel={`${item.inUse ? "Archive" : "Delete"} ${item.name}`}
                            variant="ghost"
                            size="icon-sm"
                            title={
                              item.inUse
                                ? `Archive "${item.name}"?`
                                : `Delete "${item.name}"?`
                            }
                            description={
                              item.inUse
                                ? `It is in use, so it is archived rather than deleted. It stays where it is used and is no longer offered for new work.`
                                : `Nothing uses this ${noun}, so it is deleted for good.`
                            }
                            action={remove}
                            submitLabel={item.inUse ? "Archive" : "Delete"}
                            destructive
                          >
                            <input type="hidden" name="id" value={item.id} />
                          </FormDialog>
                        )}
                      </div>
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
