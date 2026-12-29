import type { ComponentProps, KeyboardEvent } from "react";

/** What the browser does for Enter in a one-line field: it presses the form's main button. */
function submitForm(form: HTMLFormElement | null) {
  if (!form) return;
  const main = form.querySelector<HTMLButtonElement>("button:not([type]), button[type='submit']");
  if (!main) form.requestSubmit();
  else if (!main.disabled) form.requestSubmit(main);
}

/**
 * A field for one line, such as a title or a task. A long text wraps and stays readable as a
 * whole instead of running out at the side. Enter sends the form, there are no line breaks.
 */
export function LineField({
  onChange,
  onKeyDown,
  ...props
}: Omit<ComponentProps<"textarea">, "rows">) {
  return (
    <textarea
      {...props}
      rows={1}
      data-line=""
      onChange={(event) => {
        const { value } = event.target;
        if (/[\r\n]/.test(value)) event.target.value = value.replace(/\s*[\r\n]+\s*/g, " ");
        onChange?.(event);
      }}
      onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
        onKeyDown?.(event);
        if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing)
          return;
        event.preventDefault();
        submitForm(event.currentTarget.form);
      }}
    />
  );
}

/** Says how much still fits, but only shortly before the end. */
export function FieldLeft({ value, max }: { value: string; max: number }) {
  const left = max - value.length;
  if (left > Math.min(200, max * 0.2)) return null;
  return (
    <small className="alo-field-left" data-full={left <= 0 || undefined}>
      {left > 0 ? `Noch ${left.toLocaleString("de-DE")} Zeichen` : "Mehr passt hier nicht hinein."}
    </small>
  );
}
