"use client";

import { useState } from "react";

export function CollapsiblePasscoSection({
  description,
  summary,
  children,
}: {
  description: string;
  summary?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="section-kicker">PASSCO report</p>
          <h3 className="mt-1 text-lg font-semibold">Stored PASSCO position</h3>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="btn btn-secondary shrink-0 gap-2"
        >
          <span>{open ? "Collapse" : "Expand"}</span>
          <svg
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {!open && summary ? <div className="mt-4">{summary}</div> : null}
      {open ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}
