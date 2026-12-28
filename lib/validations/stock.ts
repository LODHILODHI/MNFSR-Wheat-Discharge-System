import { z } from "zod";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";

export const wheatTypeSchema = z.enum(["LOCAL", "IMPORTED"], {
  error: "Select Local or Imported wheat.",
});

export const stockConditionSchema = z.enum(["GOOD", "DAMAGED"], {
  error: "Select Good or Damaged.",
});

const decimalString = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/, {
      error: `${label} must be a number with up to 3 decimal places.`,
    });

export const bagWeightSchema = decimalString("Bag weight").refine(
  (value) => Number(value) > 0 && Number(value) <= 1000,
  { error: "Bag weight must be greater than 0 and at most 1000 kg." },
);

export const bagCountSchema = z.coerce
  .number({ error: "Number of bags is required." })
  .int({ error: "Number of bags must be a whole number." })
  .positive({ error: "Number of bags must be greater than 0." })
  .max(1_000_000, { error: "Number of bags is too large." });

export const openingLineSchema = z.object({
  wheatType: wheatTypeSchema,
  bagWeightKg: bagWeightSchema,
  numberOfBags: bagCountSchema,
  condition: stockConditionSchema,
});

export const stockInLineSchema = z.object({
  bagWeightKg: bagWeightSchema,
  numberOfBags: bagCountSchema,
});

export const recoveryLineSchema = z.object({
  bagWeightKg: bagWeightSchema,
  numberOfBags: bagCountSchema,
  condition: stockConditionSchema,
});

export const warehouseSetupSchema = z.object({
  warehouseId: z.string().min(1, { error: "Warehouse is required." }),
  capacityMt: decimalString("Capacity").refine(
    (value) => Number(value) > 0 && Number(value) <= 1_000_000,
    { error: "Capacity must be greater than 0 and at most 1,000,000 MT." },
  ),
  inChargeName: z
    .string()
    .trim()
    .min(2, { error: "In-charge name is required." })
    .max(120),
  inChargePhone: z
    .string()
    .trim()
    .transform(normalizePakistanPhone)
    .refine(isPakistanMobile, {
      error: "Enter a valid mobile number, for example 03001234567.",
    }),
  openingLines: z.array(openingLineSchema).max(100, {
    error: "Too many opening stock lines.",
  }),
  confirmLocked: z.literal("yes", {
    error: "Confirm that setup cannot be edited after submit.",
  }),
});

export const stockInSchema = z.object({
  warehouseId: z.string().min(1, { error: "Select a warehouse." }),
  wheatType: wheatTypeSchema,
  sourceReference: z
    .string()
    .trim()
    .min(2, { error: "Source or shipment reference is required." })
    .max(120),
  stockInDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid stock-in date." }),
  remarks: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((value) => (value ? value : undefined)),
  lines: z
    .array(stockInLineSchema)
    .min(1, { error: "Add at least one bag line." })
    .max(100, { error: "Too many bag lines." }),
  confirmLocked: z.literal("yes", {
    error: "Confirm that this Stock In cannot be edited after submit.",
  }),
});

export type StockFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
    }
  | undefined;

export function parseJsonField(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
