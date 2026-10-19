import { AlertCircle } from "lucide-react";

/**
 * Inline validation message shown directly under a field (or a form).
 * Renders in an always-present, `aria-live` region so showing/clearing it never
 * shifts the layout. Pair with `aria-invalid` + `aria-describedby={id}` on the
 * input so screen readers announce the error for that field (WCAG 3.3.1).
 */
export function FieldError({
  id,
  message,
  className,
}: {
  id?: string;
  message?: string | null;
  className?: string;
}) {
  // Live region stays mounted (0 height when empty) so it announces on change
  // but adds no vertical gap when there's no error.
  return (
    <div aria-live="polite" className={className}>
      {message ? (
        <p id={id} role="alert" className="text-destructive mt-1 flex items-center gap-1 text-xs">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}
    </div>
  );
}
