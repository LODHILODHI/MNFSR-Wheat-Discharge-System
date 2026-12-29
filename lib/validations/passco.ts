import { z } from "zod";
import { PASSCO_INPUT_FIELDS } from "@/lib/passco-calc";

const dateField = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid date." });

export const passcoReportSchema = z.object({
  source: z.string().trim().min(3, { error: "Source is required." }).max(180),
  stockDate: dateField,
  openingCarriedFrom: dateField,
});

export const passcoZoneSchema = z.object({
  reportId: z.string().trim().min(1),
  warehouseId: z.string().trim().min(1, { error: "Select a warehouse." }),
  ...Object.fromEntries(
    PASSCO_INPUT_FIELDS.map((field) => [field, z.string().trim().min(1)]),
  ),
});

export type PasscoFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
    }
  | undefined;
