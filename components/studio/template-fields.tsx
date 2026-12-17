import { Field } from "@/components/studio/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type EventType = { id: string; name: string; archivedAt: Date | null };

/** Form 3, template details: the fields shared by "New template" and "Edit details". */
export function TemplateFields({
  template,
  eventTypes,
}: {
  template?: {
    name: string;
    eventTypeId: string | null;
    summary: string | null;
    whenToUse: string | null;
  };
  eventTypes: EventType[];
}) {
  // An archived type is offered only to the template that already has it.
  const offered = eventTypes.filter((t) => !t.archivedAt || t.id === template?.eventTypeId);
  return (
    <>
      <Field label="Name" htmlFor="template-name">
        <Input
          id="template-name"
          name="name"
          defaultValue={template?.name}
          maxLength={120}
          required
          autoFocus
        />
      </Field>
      <Field
        label="Type of event"
        htmlFor="template-type"
        hint="Optional. Groups templates in the catalogue."
      >
        <NativeSelect
          id="template-type"
          name="eventTypeId"
          defaultValue={template?.eventTypeId ?? ""}
        >
          <option value="">No type</option>
          {offered.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Summary" htmlFor="template-summary" hint="One or two sentences for the catalogue.">
        <Textarea
          id="template-summary"
          name="summary"
          defaultValue={template?.summary ?? ""}
          maxLength={300}
        />
      </Field>
      <Field label="When to use" htmlFor="template-when" hint="Guidance on when this template applies.">
        <Textarea
          id="template-when"
          name="whenToUse"
          defaultValue={template?.whenToUse ?? ""}
          maxLength={1000}
        />
      </Field>
    </>
  );
}
