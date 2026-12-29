import { mtToKg, toDecimal } from "@/lib/decimal";

type KgTotals = {
  localKg: { toString(): string };
  importedKg: { toString(): string };
  damagedKg: { toString(): string };
  totalKg: { toString(): string };
};

type PasscoClosing = {
  closingLocal: { toString(): string };
  closingImported: { toString(): string };
  closingTotal: { toString(): string };
};

export function currentFiguresFromPassco(zone: PasscoClosing | null | undefined, live: KgTotals) {
  if (!zone) {
    return {
      localKg: toDecimal(live.localKg.toString()),
      importedKg: toDecimal(live.importedKg.toString()),
      damagedKg: toDecimal(live.damagedKg.toString()),
      totalKg: toDecimal(live.totalKg.toString()),
      fromReport: false,
    };
  }

  return {
    localKg: mtToKg(zone.closingLocal.toString()),
    importedKg: mtToKg(zone.closingImported.toString()),
    damagedKg: toDecimal(live.damagedKg.toString()),
    totalKg: mtToKg(zone.closingTotal.toString()),
    fromReport: true,
  };
}

export function remainingCapacityKg(
  capacityMt: { toString(): string } | string | number | null | undefined,
  totalKg: { toString(): string },
) {
  if (capacityMt == null) {
    return null;
  }

  return toDecimal(capacityMt.toString()).mul(1000).sub(toDecimal(totalKg.toString()));
}
