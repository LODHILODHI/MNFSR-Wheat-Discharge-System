"use client";

import { useState } from "react";

export function Tabs({
  tabs,
  defaultTab,
}: {
  tabs: Array<{
    id: string;
    label: string;
    hint: string;
    content: React.ReactNode;
  }>;
  defaultTab?: string;
}) {
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.id);

  return (
    <div className="space-y-5">
      <div className="flex w-full flex-wrap gap-1 rounded-2xl border border-[#c5e4d0] bg-white p-1 md:inline-flex md:w-auto">
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActive(tab.id)}
              className={`min-w-[7.5rem] flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition md:flex-none ${
                selected ? "bg-brand text-white" : "text-muted hover:bg-mint/60 hover:text-foreground"
              }`}
              title={tab.hint}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted">{tabs.find((tab) => tab.id === active)?.hint}</p>
      {tabs.find((tab) => tab.id === active)?.content}
    </div>
  );
}
