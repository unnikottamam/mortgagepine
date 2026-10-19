import { AlertCircle } from "lucide-react";
import { cn } from "cn";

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
  return (
    <div aria-live="polite" className={cn("min-h-4", className)}>
      {message ? (
        <p id={id} role="alert" className="text-destructive flex items-center gap-1 text-xs">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}
    </div>
  );
}
