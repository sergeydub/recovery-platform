/** What every studio Server Action returns to the form that called it. */
export type ActionState =
  | { ok: true }
  | { ok: false; message: string; field?: string };

export type StudioAction = (formData: FormData) => Promise<ActionState>;
