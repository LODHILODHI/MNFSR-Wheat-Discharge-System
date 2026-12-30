export const PASSCO_SOURCE = "PASSCO: Zone-wise Position of Wheat Stock";
export const PASSCO_UNIT = "metric_ton";
export const PASSCO_LOSSES_FORMULA =
  "shortage_theft + damaged_pcsir_unfit + damaged_flood + deteriorated";
export const PASSCO_CLOSING_FORMULA = "opening - total_losses - dispatch";

export const PASSCO_INPUT_FIELDS = [
  "openingLocal",
  "openingImported",
  "shortageTheftLocal",
  "shortageTheftImported",
  "damagedPcsirUnfitLocal",
  "damagedPcsirUnfitImported",
  "damagedFloodLocal",
  "damagedFloodImported",
  "deterioratedLocal",
  "deterioratedImported",
  "dispatchLocal",
  "dispatchImported",
] as const;

export type PasscoInputField = (typeof PASSCO_INPUT_FIELDS)[number];

export type PasscoInputFigures = Record<PasscoInputField, string>;

export type PasscoCalculatedFigures = PasscoInputFigures & {
  openingTotal: string;
  shortageTheftTotal: string;
  damagedPcsirUnfitTotal: string;
  damagedFloodTotal: string;
  deterioratedTotal: string;
  totalLossesLocal: string;
  totalLossesImported: string;
  totalLossesTotal: string;
  dispatchTotal: string;
  closingLocal: string;
  closingImported: string;
  closingTotal: string;
};

const NEGATIVE_ALLOWED = new Set<PasscoInputField>([
  "shortageTheftLocal",
  "shortageTheftImported",
]);

function toMilli(value: string) {
  const negative = value.startsWith("-");
  const raw = negative ? value.slice(1) : value;
  const [whole, fraction = ""] = raw.split(".");
  const milli = BigInt(whole) * 1000n + BigInt((fraction + "000").slice(0, 3));
  return negative ? -milli : milli;
}

function fromMilli(value: bigint) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 1000n;
  const fraction = (absolute % 1000n).toString().padStart(3, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

export function normalizePasscoMt(value: string, allowNegative = false) {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d{1,3})?$/.test(trimmed)) {
    return null;
  }
  if (!allowNegative && trimmed.startsWith("-") && toMilli(trimmed) !== 0n) {
    return null;
  }
  return fromMilli(toMilli(trimmed));
}

export function roundPasscoMt(value: string, allowNegative = false) {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }

  const negative = trimmed.startsWith("-");
  const raw = negative ? trimmed.slice(1) : trimmed;
  const [whole, fraction = ""] = raw.split(".");
  const extra = fraction.slice(3);
  const head = `${negative ? "-" : ""}${whole}.${(fraction + "000").slice(0, 3)}`;
  let milli = toMilli(head);
  if (extra && Number(extra[0]) >= 5) {
    milli += negative ? -1n : 1n;
  }
  if (!allowNegative && milli < 0n) {
    return null;
  }
  return fromMilli(milli);
}

export function emptyPasscoInput(): PasscoInputFigures {
  return {
    openingLocal: "0.000",
    openingImported: "0.000",
    shortageTheftLocal: "0.000",
    shortageTheftImported: "0.000",
    damagedPcsirUnfitLocal: "0.000",
    damagedPcsirUnfitImported: "0.000",
    damagedFloodLocal: "0.000",
    damagedFloodImported: "0.000",
    deterioratedLocal: "0.000",
    deterioratedImported: "0.000",
    dispatchLocal: "0.000",
    dispatchImported: "0.000",
  };
}

export function emptyPasscoFigures(): PasscoCalculatedFigures {
  return calculatePasscoFigures(emptyPasscoInput());
}

export function calculatePasscoFigures(input: PasscoInputFigures): PasscoCalculatedFigures {
  const openingLocal = toMilli(input.openingLocal);
  const openingImported = toMilli(input.openingImported);
  const shortageTheftLocal = toMilli(input.shortageTheftLocal);
  const shortageTheftImported = toMilli(input.shortageTheftImported);
  const damagedPcsirUnfitLocal = toMilli(input.damagedPcsirUnfitLocal);
  const damagedPcsirUnfitImported = toMilli(input.damagedPcsirUnfitImported);
  const damagedFloodLocal = toMilli(input.damagedFloodLocal);
  const damagedFloodImported = toMilli(input.damagedFloodImported);
  const deterioratedLocal = toMilli(input.deterioratedLocal);
  const deterioratedImported = toMilli(input.deterioratedImported);
  const dispatchLocal = toMilli(input.dispatchLocal);
  const dispatchImported = toMilli(input.dispatchImported);

  const openingTotal = openingLocal + openingImported;
  const shortageTheftTotal = shortageTheftLocal + shortageTheftImported;
  const damagedPcsirUnfitTotal = damagedPcsirUnfitLocal + damagedPcsirUnfitImported;
  const damagedFloodTotal = damagedFloodLocal + damagedFloodImported;
  const deterioratedTotal = deterioratedLocal + deterioratedImported;
  const totalLossesLocal =
    shortageTheftLocal + damagedPcsirUnfitLocal + damagedFloodLocal + deterioratedLocal;
  const totalLossesImported =
    shortageTheftImported +
    damagedPcsirUnfitImported +
    damagedFloodImported +
    deterioratedImported;
  const totalLossesTotal = totalLossesLocal + totalLossesImported;
  const dispatchTotal = dispatchLocal + dispatchImported;
  const closingLocal = openingLocal - totalLossesLocal - dispatchLocal;
  const closingImported = openingImported - totalLossesImported - dispatchImported;
  const closingTotal = closingLocal + closingImported;

  return {
    openingLocal: fromMilli(openingLocal),
    openingImported: fromMilli(openingImported),
    openingTotal: fromMilli(openingTotal),
    shortageTheftLocal: fromMilli(shortageTheftLocal),
    shortageTheftImported: fromMilli(shortageTheftImported),
    shortageTheftTotal: fromMilli(shortageTheftTotal),
    damagedPcsirUnfitLocal: fromMilli(damagedPcsirUnfitLocal),
    damagedPcsirUnfitImported: fromMilli(damagedPcsirUnfitImported),
    damagedPcsirUnfitTotal: fromMilli(damagedPcsirUnfitTotal),
    damagedFloodLocal: fromMilli(damagedFloodLocal),
    damagedFloodImported: fromMilli(damagedFloodImported),
    damagedFloodTotal: fromMilli(damagedFloodTotal),
    deterioratedLocal: fromMilli(deterioratedLocal),
    deterioratedImported: fromMilli(deterioratedImported),
    deterioratedTotal: fromMilli(deterioratedTotal),
    totalLossesLocal: fromMilli(totalLossesLocal),
    totalLossesImported: fromMilli(totalLossesImported),
    totalLossesTotal: fromMilli(totalLossesTotal),
    dispatchLocal: fromMilli(dispatchLocal),
    dispatchImported: fromMilli(dispatchImported),
    dispatchTotal: fromMilli(dispatchTotal),
    closingLocal: fromMilli(closingLocal),
    closingImported: fromMilli(closingImported),
    closingTotal: fromMilli(closingTotal),
  };
}

export function sumPasscoFigures(rows: PasscoCalculatedFigures[]): PasscoCalculatedFigures {
  if (rows.length === 0) {
    return emptyPasscoFigures();
  }

  const totals = emptyPasscoFigures();
  const keys = Object.keys(totals) as Array<keyof PasscoCalculatedFigures>;
  for (const key of keys) {
    const sum = rows.reduce((acc, row) => acc + toMilli(row[key]), 0n);
    totals[key] = fromMilli(sum);
  }
  return totals;
}

export function parsePasscoInputs(
  values: Partial<Record<PasscoInputField, string | null | undefined>>,
): { figures?: PasscoInputFigures; errors: Partial<Record<PasscoInputField, string>> } {
  const errors: Partial<Record<PasscoInputField, string>> = {};
  const figures = emptyPasscoInput();

  for (const field of PASSCO_INPUT_FIELDS) {
    const parsed = normalizePasscoMt(String(values[field] ?? ""), NEGATIVE_ALLOWED.has(field));
    if (parsed == null) {
      errors[field] = NEGATIVE_ALLOWED.has(field)
        ? "Enter a metric ton value with up to 3 decimals."
        : "Enter a zero or positive metric ton value with up to 3 decimals.";
      continue;
    }
    figures[field] = parsed;
  }

  return Object.keys(errors).length > 0 ? { errors } : { figures, errors };
}

export function passcoZoneName(warehouse: { name: string; district?: string | null }) {
  const stripped = warehouse.name.replace(/\s+PASSCO Zone$/i, "").trim();
  return stripped || warehouse.district || warehouse.name;
}
