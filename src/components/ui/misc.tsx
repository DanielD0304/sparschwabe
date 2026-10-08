import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6", className)} {...props} />;
}

type BadgeTon = "neutral" | "primary" | "money" | "warning" | "danger";
const badgeTon: Record<BadgeTon, string> = {
  neutral: "bg-sand text-ink",
  primary: "bg-primary-soft text-primary-hover",
  money: "bg-money-soft text-money",
  warning: "bg-warning-soft text-[#7a4b00]",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ ton = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { ton?: BadgeTon }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold", badgeTon[ton], className)}
      {...props}
    />
  );
}

export function Container({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)} {...props} />;
}

export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm font-bold uppercase tracking-[0.12em] text-primary", className)} {...props} />;
}

export function Abschnitt({
  eyebrow,
  titel,
  intro,
  className,
  children,
  id,
}: {
  eyebrow?: string;
  titel: string;
  intro?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={cn("py-14 sm:py-20", className)}>
      <Container>
        <div className="max-w-2xl">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">{titel}</h2>
          {intro && <div className="mt-3 text-lg text-ink-muted">{intro}</div>}
        </div>
        {children && <div className="mt-8 sm:mt-10">{children}</div>}
      </Container>
    </section>
  );
}

export function Seitenkopf({ eyebrow, titel, intro }: { eyebrow?: string; titel: string; intro?: React.ReactNode }) {
  return (
    <header className="border-b border-line bg-sand/60">
      <Container className="py-10 sm:py-14">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">{titel}</h1>
        {intro && <div className="mt-3 max-w-2xl text-lg text-ink-muted">{intro}</div>}
      </Container>
    </header>
  );
}
