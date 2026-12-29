"use client";

import Link from "next/link";
import { useState } from "react";
import { PasscoCalculationCheck } from "@/components/passco-calculation-check";
import { StatusBadge } from "@/components/ui";
import type { PasscoCalculationCheckData } from "@/lib/passco-check";

const HEAD_TONES: Record<string, string> = {
  Opening: "tone-opening",
  "Shortage / theft": "tone-shortage",
  "Damaged PCSIR unfit": "tone-pcsir",
  "Damaged flood": "tone-flood",
  Deteriorated: "tone-deteriorated",
  "Total losses": "tone-losses",
  Dispatch: "tone-dispatch",
  Closing: "tone-closing",
};

export type PasscoCollapseZone = {
  id: string;
  srNo: number;
  zone: string;
  warehouseId: string | null;
  warehouseCode: string | null;
  adminName: string | null;
  openingTotal: string;
  totalLossesTotal: string;
  dispatchTotal: string;
  closingTotal: string;
  heads: Array<{
    label: string;
    local: string;
    imported: string;
    total: string;
  }>;
  calculation: PasscoCalculationCheckData;
};

export function PasscoCollapsibleZones({
  zones,
  grandTotal,
}: {
  zones: PasscoCollapseZone[];
  grandTotal: {
    openingTotal: string;
    totalLossesTotal: string;
    dispatchTotal: string;
    closingTotal: string;
  };
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TotalTile label="Opening" value={grandTotal.openingTotal} tone="bg-[#e8f6ee]" />
        <TotalTile label="Total losses" value={grandTotal.totalLossesTotal} tone="bg-[#fff4df]" />
        <TotalTile label="Dispatch" value={grandTotal.dispatchTotal} tone="bg-[#e5f4f8]" />
        <TotalTile label="Closing" value={grandTotal.closingTotal} tone="bg-[#dff3e7]" />
      </div>

      {zones.map((zone) => {
        const open = openId === zone.id;
        return (
          <section
            key={zone.id}
            className={`card overflow-hidden ${open ? "ring-2 ring-brand/20" : ""}`}
          >
            <button
              type="button"
              onClick={() => setOpenId(open ? null : zone.id)}
              className="flex w-full flex-col gap-4 px-5 py-4 text-left lg:flex-row lg:items-center"
            >
              <span className="flex min-w-0 flex-1 items-center gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-sm font-semibold text-white">
                  {zone.srNo}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{zone.zone}</span>
                  <span className="text-sm text-muted">{zone.warehouseCode ?? "No warehouse"}</span>
                </span>
              </span>
              <span className="grid flex-1 gap-2 sm:grid-cols-3">
                <Chip label="Opening" value={zone.openingTotal} className="bg-[#e8f6ee] text-[#0f5a3d]" />
                <Chip label="Losses" value={zone.totalLossesTotal} className="bg-[#fff4df] text-[#8a5a12]" />
                <Chip label="Closing" value={zone.closingTotal} className="bg-[#dff3e7] text-[#0c3a2d]" />
              </span>
              <span className="text-sm font-semibold text-brand">{open ? "Hide" : "Calculation"}</span>
            </button>

            {open ? (
              <div className="border-t border-line bg-[#f7fcf8] px-5 py-4">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted">
                    PASSCO report figures for this zone, in metric tons, with the calculation for this zone.
                  </p>
                  <div className="flex items-center gap-2">
                    {zone.adminName ? (
                      <span className="text-sm font-medium">{zone.adminName}</span>
                    ) : (
                      <StatusBadge tone="warn">Unassigned</StatusBadge>
                    )}
                    {zone.warehouseId ? (
                      <Link href={`/warehouses/${zone.warehouseId}`} className="btn btn-secondary">
                        Open warehouse
                      </Link>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="table-wrap overflow-x-auto">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Head</th>
                          <th>Local</th>
                          <th>Imported</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {zone.heads.map((head) => {
                          const tone = HEAD_TONES[head.label] ?? "";
                          return (
                            <tr key={head.label}>
                              <td className={`${tone} font-medium`}>{head.label}</td>
                              <td className={tone}>{head.local}</td>
                              <td className={tone}>{head.imported}</td>
                              <td className={`${tone} font-medium`}>{head.total}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <PasscoCalculationCheck
                    title={`${zone.zone} calculation check`}
                    check={zone.calculation}
                  />
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

function TotalTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className={`rounded-2xl px-4 py-3 ${tone}`}>
      <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{label}</p>
      <p className="mt-1 text-xl font-semibold text-brand">{value} MT</p>
    </div>
  );
}

function Chip({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className: string;
}) {
  return (
    <span className={`rounded-xl px-3 py-2 ${className}`}>
      <span className="block text-[11px] font-semibold tracking-[0.08em] uppercase opacity-70">
        {label}
      </span>
      <span className="mt-0.5 block text-sm font-semibold">{value} MT</span>
    </span>
  );
}
