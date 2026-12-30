export const QUANTITY_UNITS = ["KG", "MT", "BAGS"] as const;

export type QuantityUnit = (typeof QUANTITY_UNITS)[number];

export type QuantityEntryInput = {
  unit: string;
  quantity: string;
  bagWeightKg: string;
  bags: string;
};

export type QuantityEntryState = {
  unit: QuantityUnit;
  quantity: string;
  bagWeightKg: string;
  bags: string;
};

export type ResolvedQuantityEntry = {
  ok: true;
  unit: QuantityUnit;
  kg: number;
  bagWeightKg: string | null;
  bags: number | null;
};

export type QuantityEntryError = {
  ok: false;
  field: "unit" | "quantity" | "bagWeightKg" | "bags";
  message: string;
};

const DECIMAL = /^\d+(\.\d{1,3})?$/;
const WHOLE = /^\d+$/;

export function emptyQuantityEntry(quantity = ""): QuantityEntryState {
  return { unit: "KG", quantity, bagWeightKg: "", bags: "" };
}

export function quantityEntryFromStored(input: {
  unit: string;
  kg: { toString(): string } | string | number;
  bagWeightKg?: { toString(): string } | string | null;
  bags?: number | null;
}): QuantityEntryState {
  const unit = isQuantityUnit(input.unit) ? input.unit : "KG";
  const kg = Number(input.kg.toString());

  if (unit === "BAGS") {
    return {
      unit,
      quantity: "",
      bagWeightKg: input.bagWeightKg ? input.bagWeightKg.toString() : "",
      bags: input.bags ? String(input.bags) : "",
    };
  }

  if (unit === "MT") {
    return {
      unit,
      quantity: (kg / 1000).toFixed(3).replace(/\.?0+$/, ""),
      bagWeightKg: "",
      bags: "",
    };
  }

  return {
    unit: "KG",
    quantity: Number.isFinite(kg) ? String(kg) : "",
    bagWeightKg: "",
    bags: "",
  };
}

export function isQuantityUnit(value: string): value is QuantityUnit {
  return QUANTITY_UNITS.includes(value as QuantityUnit);
}

function mtStringToKg(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const thousandths = Number((fraction + "000").slice(0, 3));
  return Number(whole) * 1000 + thousandths;
}

function bagTotalKg(bagWeightKg: string, bags: number) {
  const weightThousandths = Math.round(Number(bagWeightKg) * 1000);
  return (weightThousandths * bags) / 1000;
}

export function resolveQuantityEntry(
  input: QuantityEntryInput,
  options: { label: string; allowZero?: boolean },
): ResolvedQuantityEntry | QuantityEntryError {
  if (!isQuantityUnit(input.unit)) {
    return { ok: false, field: "unit", message: `Select kg, MT, or bags for ${options.label}.` };
  }

  const allowZero = Boolean(options.allowZero);

  if (input.unit === "BAGS") {
    const bagWeightKg = input.bagWeightKg.trim();
    const bagsText = input.bags.trim();

    if (allowZero && !bagWeightKg && (!bagsText || bagsText === "0")) {
      return {
        ok: true,
        unit: "BAGS",
        kg: 0,
        bagWeightKg: null,
        bags: 0,
      };
    }

    if (!DECIMAL.test(bagWeightKg) || Number(bagWeightKg) <= 0 || Number(bagWeightKg) > 1000) {
      return {
        ok: false,
        field: "bagWeightKg",
        message: `${options.label} bag weight must be greater than 0 and at most 1000 kg.`,
      };
    }
    if (!WHOLE.test(bagsText) || (!allowZero && Number(bagsText) <= 0)) {
      return {
        ok: false,
        field: "bags",
        message: `${options.label} bags must be a whole number${allowZero ? "" : " greater than 0"}.`,
      };
    }

    const bags = Number(bagsText);
    const kg = bagTotalKg(bagWeightKg, bags);
    if (!allowZero && kg <= 0) {
      return { ok: false, field: "bags", message: `${options.label} must be greater than 0.` };
    }
    if (kg !== Math.trunc(kg)) {
      return {
        ok: false,
        field: "bagWeightKg",
        message: `${options.label} bag weight and bags must make a whole number of kilograms.`,
      };
    }

    return {
      ok: true,
      unit: "BAGS",
      kg,
      bagWeightKg,
      bags,
    };
  }

  const quantity = input.quantity.trim() || (allowZero ? "0" : "");
  if (!DECIMAL.test(quantity)) {
    return {
      ok: false,
      field: "quantity",
      message: `${options.label} must be a number with up to 3 decimal places.`,
    };
  }

  const kg = input.unit === "MT" ? mtStringToKg(quantity) : Number(quantity);
  if (input.unit === "KG" && kg !== Math.trunc(kg)) {
    return {
      ok: false,
      field: "quantity",
      message: `${options.label} must be a whole number of kilograms.`,
    };
  }
  if (!allowZero && kg <= 0) {
    return { ok: false, field: "quantity", message: `${options.label} must be greater than 0.` };
  }
  if (allowZero && kg < 0) {
    return { ok: false, field: "quantity", message: `${options.label} cannot be negative.` };
  }

  return {
    ok: true,
    unit: input.unit,
    kg,
    bagWeightKg: null,
    bags: null,
  };
}

export function formatEnteredQuantity(entry: ResolvedQuantityEntry) {
  const kg = `${entry.kg.toFixed(3)} kg`;
  const mt = `${(entry.kg / 1000).toFixed(3)} MT`;
  if (entry.unit === "BAGS" && entry.bags !== null && entry.bagWeightKg) {
    return `${entry.bags} bags of ${Number(entry.bagWeightKg).toFixed(3)} kg · ${kg} · ${mt}`;
  }
  if (entry.unit === "MT") {
    return `${mt} · ${kg}`;
  }
  return `${kg} · ${mt}`;
}

export function formatStoredQuantity(input: {
  unit?: string | null;
  kg: string | number | { toString(): string };
  bagWeightKg?: string | number | { toString(): string } | null;
  bags?: number | null;
}) {
  const kgNumber = Number(input.kg.toString());
  const kg = `${kgNumber.toFixed(3)} kg`;
  const mt = `${(kgNumber / 1000).toFixed(3)} MT`;
  if (input.unit === "BAGS" && input.bags && input.bagWeightKg != null) {
    return `${input.bags} bags of ${Number(input.bagWeightKg.toString()).toFixed(3)} kg · ${kg}`;
  }
  if (input.unit === "MT") {
    return `${mt} · ${kg}`;
  }
  return kg;
}
