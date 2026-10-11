"use client";

import * as LabelPrimitive from "@radix-ui/react-label";
import * as React from "react";
import { cn } from "@/lib/utils";

const feldBasis =
  "w-full rounded-feld border border-line bg-surface px-3.5 text-base text-ink placeholder:text-ink-muted/70 transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/40 aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger-soft/40";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(feldBasis, "h-12", className)} {...props} />,
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(feldBasis, "min-h-32 py-3", className)} {...props} />
  ),
);
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref} className={cn(feldBasis, "h-12 appearance-none bg-[length:1.1em] bg-[right_0.9rem_center] bg-no-repeat pr-10", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235c524b' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}
    />
  ),
);
Select.displayName = "Select";

export const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root ref={ref} className={cn("text-fliess font-semibold text-ink", className)} {...props} />
));
Label.displayName = "Label";

// Feld mit Label, Hinweis und Fehlermeldung. Kind bekommt id/aria-Attribute automatisch.
export function Feld({
  id,
  label,
  hinweis,
  fehler,
  optional,
  className,
  children,
}: {
  id: string;
  label: string;
  hinweis?: string;
  fehler?: string;
  optional?: boolean;
  className?: string;
  children: React.ReactElement<Record<string, unknown>>;
}) {
  const beschreibung = [hinweis && `${id}-hinweis`, fehler && `${id}-fehler`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {optional && <span className="ml-1.5 font-normal text-ink-muted">(optional)</span>}
      </Label>
      {React.cloneElement(children, {
        id,
        "aria-invalid": fehler ? true : undefined,
        "aria-describedby": beschreibung,
      })}
      {hinweis && !fehler && (
        <p id={`${id}-hinweis`} className="text-sm text-ink-muted">
          {hinweis}
        </p>
      )}
      {fehler && (
        <p id={`${id}-fehler`} className="text-sm font-medium text-danger" role="alert">
          {fehler}
        </p>
      )}
    </div>
  );
}
