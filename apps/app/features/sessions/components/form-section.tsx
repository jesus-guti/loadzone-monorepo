import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";

type FormSectionProps = {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
  readonly className?: string;
};

export function FormSection({
  title,
  description,
  children,
  className,
}: FormSectionProps) {
  return (
    <section className={cn("space-y-4", className)}>
      <header className="space-y-1">
        <h3 className="font-semibold text-base text-text-primary">{title}</h3>
        {description ? (
          <p className="text-text-secondary text-xs">{description}</p>
        ) : null}
      </header>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

type FieldLabelProps = {
  readonly children: ReactNode;
  readonly htmlFor?: string;
  readonly className?: string;
};

export function FieldLabel({ children, htmlFor, className }: FieldLabelProps) {
  return (
    <label
      className={cn(
        "block font-semibold text-[11px] text-text-tertiary uppercase tracking-[0.14em]",
        className
      )}
      htmlFor={htmlFor}
    >
      {children}
    </label>
  );
}
