import Link from "next/link";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        {eyebrow ? <p className="section-kicker">{eyebrow}</p> : null}
        <h2 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h2>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function HeroBanner({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="hero-banner px-6 py-5 text-white">
      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
            {eyebrow}
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-white/80">{description}</p>
        </div>
        {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
      </div>
    </section>
  );
}

export function Card({
  children,
  className = "",
  compact = false,
}: {
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return <section className={`card ${compact ? "p-4" : "p-6"} ${className}`}>{children}</section>;
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "light";
}) {
  const styles =
    variant === "primary"
      ? "btn-primary"
      : variant === "light"
        ? "border border-white/20 bg-white/10 text-white hover:bg-white/16"
        : "btn-secondary";

  return (
    <Link href={href} className={`btn ${styles}`}>
      {children}
    </Link>
  );
}

export function StatusBadge({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "muted";
  children: React.ReactNode;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-mint text-brand">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 7h16v12H4V7Zm3-3h10v3H7V4Z" />
        </svg>
      </div>
      <div className="text-sm text-muted">{children}</div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "green",
  compact = false,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "green" | "teal" | "amber" | "deep";
  compact?: boolean;
}) {
  const toneClass =
    tone === "teal"
      ? "stat-card-teal"
      : tone === "amber"
        ? "stat-card-amber"
        : tone === "deep"
          ? "stat-card-deep"
          : "";

  return (
    <div className={`stat-card ${toneClass} ${compact ? "p-3.5 pl-5" : "p-5 pl-6"}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className={`font-semibold tracking-tight text-brand ${compact ? "mt-1 text-xl" : "mt-2 text-2xl"}`}>
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function SectionTitle({
  step,
  title,
  description,
}: {
  step?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-4">
      {step ? <p className="section-kicker">{step}</p> : null}
      <h3 className="mt-1 text-lg font-semibold">{title}</h3>
      {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
    </div>
  );
}
