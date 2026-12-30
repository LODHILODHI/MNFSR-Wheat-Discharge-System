import { z } from "zod";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";
import { wheatTypeSchema } from "@/lib/validations/stock";

function requiredText(min: number, max: number, error: string) {
  return z.string().trim().min(min, { error }).max(max);
}

function optionalFilledText(max: number) {
  return z.string().trim().max(max);
}

function optionalPhone() {
  return z
    .string()
    .trim()
    .transform((value) => (value ? normalizePakistanPhone(value) : ""))
    .refine((value) => !value || isPakistanMobile(value), {
      error: "Enter a valid mobile number, for example 03001234567.",
    });
}

export function recoverySchemaFor(requireAllFields = true) {
  return z.object({
    warehouseId: z.string().min(1, { error: "Select a warehouse." }),
    wheatType: wheatTypeSchema,
    recoveredFromName: requireAllFields
      ? requiredText(2, 120, "Name is required.")
      : optionalFilledText(120),
    recoveredFromFather: requireAllFields
      ? requiredText(2, 120, "Father name is required.")
      : optionalFilledText(120),
    recoveredFromCnic: requireAllFields
      ? z.string().trim().refine(isCnic, { error: "CNIC must be in the format 00000-0000000-0." })
      : z
          .string()
          .trim()
          .refine((value) => !value || isCnic(value), {
            error: "CNIC must be in the format 00000-0000000-0.",
          }),
    recoveredFromPhone: requireAllFields
      ? z
          .string()
          .trim()
          .transform(normalizePakistanPhone)
          .refine(isPakistanMobile, {
            error: "Enter a valid mobile number, for example 03001234567.",
          })
      : optionalPhone(),
    recoveredFromAddress: requireAllFields
      ? requiredText(5, 500, "Address is required.")
      : optionalFilledText(500),
    recoveryDate: requireAllFields
      ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid recovery date." })
      : z
          .string()
          .trim()
          .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), {
            error: "Enter a valid recovery date.",
          }),
    place: requireAllFields ? requiredText(2, 160, "Place is required.") : optionalFilledText(160),
    reason: requireAllFields ? requiredText(5, 1000, "Reason is required.") : optionalFilledText(1000),
    firCaseNumber: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((value) => (value ? value : undefined)),
    recoveringOfficerName: requireAllFields
      ? requiredText(2, 120, "Recovering officer name is required.")
      : optionalFilledText(120),
    remarks: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((value) => (value ? value : undefined)),
    goodUnit: z.enum(["KG", "MT", "BAGS"], { error: "Select kg, MT, or bags for good quantity." }),
    goodQuantity: z.string().trim().optional(),
    goodBagWeightKg: z.string().trim().optional(),
    goodBags: z.string().trim().optional(),
    damagedUnit: z.enum(["KG", "MT", "BAGS"], { error: "Select kg, MT, or bags for damaged quantity." }),
    damagedQuantity: z.string().trim().optional(),
    damagedBagWeightKg: z.string().trim().optional(),
    damagedBags: z.string().trim().optional(),
    confirmLocked: z.literal("yes", {
      error: "Confirm that this recovery cannot be edited after submit.",
    }),
  });
}

export const recoverySchema = recoverySchemaFor(true);

export type RecoveryFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
    }
  | undefined;
