"use client";

import { createContext, useContext, useState, useTransition } from "react";
import type { VariantProps } from "class-variance-authority";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionState, StudioAction } from "@/lib/studio/action-state";

// The client half of every studio form. Each form saves on its own: it calls
// one Server Action, shows the message if the action refuses, and otherwise
// lets the refreshed page speak for itself.

type ButtonLook = VariantProps<typeof buttonVariants>;

const FormContext = createContext<{ state: ActionState | null; pending: boolean }>({
  state: null,
  pending: false,
});

export function ActionForm({
  action,
  onSuccess,
  resetOnSuccess = false,
  className,
  children,
}: {
  action: StudioAction;
  onSuccess?: () => void;
  /** Clear the fields after a save, for forms that add one thing at a time. */
  resetOnSuccess?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<ActionState | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Calling the action here, rather than through the form's `action`, keeps
    // what the author typed when a save is refused. stopPropagation: a dialog's
    // form is portalled out of, but still bubbles to, a form it was opened from.
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(form, submitter);
    setState(null);
    startTransition(async () => {
      const result = await action(data);
      setState(result);
      if (!result.ok) return;
      if (resetOnSuccess) form.reset();
      onSuccess?.();
    });
  }

  return (
    <form onSubmit={onSubmit} className={className}>
      <FormContext value={{ state, pending }}>{children}</FormContext>
    </form>
  );
}

/** The action's message when it refused the save. */
export function FormError({ className }: { className?: string }) {
  const { state } = useContext(FormContext);
  if (!state || state.ok) return null;
  return (
    <p role="alert" className={`text-sm text-destructive ${className ?? ""}`}>
      {state.message}
    </p>
  );
}

/** Confirms a save on forms that stay on screen afterwards. */
export function FormSaved({ className }: { className?: string }) {
  const { state, pending } = useContext(FormContext);
  if (pending || !state?.ok) return null;
  return (
    <p role="status" className={`text-sm text-emerald-700 dark:text-emerald-400 ${className ?? ""}`}>
      Saved
    </p>
  );
}

export function SubmitButton({
  children,
  disabled,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { pending } = useContext(FormContext);
  return (
    <Button type="submit" disabled={pending || disabled} {...props}>
      {children}
    </Button>
  );
}

/** A form in a dialog, which closes when the save goes through. */
export function FormDialog({
  trigger,
  triggerLabel,
  variant = "outline",
  size = "default",
  title,
  description,
  action,
  submitLabel = "Save",
  destructive = false,
  canSubmit = true,
  className,
  children,
}: {
  /** The button's content. Give `triggerLabel` too when it is only an icon. */
  trigger: React.ReactNode;
  triggerLabel?: string;
  title: string;
  description?: React.ReactNode;
  action: StudioAction;
  submitLabel?: string;
  destructive?: boolean;
  canSubmit?: boolean;
  className?: string;
  children?: React.ReactNode;
} & ButtonLook) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => setOpen(next)}>
      <DialogTrigger
        render={<Button variant={variant} size={size} aria-label={triggerLabel} title={triggerLabel} />}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent className={className ?? "sm:max-w-md"}>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          <FormError />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <SubmitButton variant={destructive ? "destructive" : "default"} disabled={!canSubmit}>
              {submitLabel}
            </SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** A single button that saves at once, such as "move up" or "remove". */
export function ActionButton({
  action,
  fields,
  label,
  children,
  variant = "ghost",
  size = "icon-sm",
  disabled,
}: {
  action: StudioAction;
  /** Sent as hidden fields. */
  fields: Record<string, string>;
  /** Names the button when its content is only an icon. */
  label?: string;
  children: React.ReactNode;
  disabled?: boolean;
} & ButtonLook) {
  return (
    <ActionForm action={action} className="inline-flex items-center gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant={variant} size={size} aria-label={label} title={label} disabled={disabled}>
        {children}
      </SubmitButton>
      <FormError className="text-xs" />
    </ActionForm>
  );
}
