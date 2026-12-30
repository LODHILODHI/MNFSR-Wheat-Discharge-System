import { z } from "zod";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";
import { wheatTypeSchema } from "@/lib/validations/stock";

export const recoverySchema = z.object({
  warehouseId: z.string().min(1, { error: "Select a warehouse." }),
  wheatType: wheatTypeSchema,
  recoveredFromName: z.string().trim().min(2, { error: "Name is required." }).max(120),
  recoveredFromFather: z
    .string()
    .trim()
    .min(2, { error: "Father name is required." })
    .max(120),
  recoveredFromCnic: z
    .string()
    .trim()
    .refine(isCnic, { error: "CNIC must be in the format 00000-0000000-0." }),
  recoveredFromPhone: z
    .string()
    .trim()
    .transform(normalizePakistanPhone)
    .refine(isPakistanMobile, {
      error: "Enter a valid mobile number, for example 03001234567.",
    }),
  recoveredFromAddress: z
    .string()
    .trim()
    .min(5, { error: "Address is required." })
    .max(500),
  recoveryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid recovery date." }),
  place: z.string().trim().min(2, { error: "Place is required." }).max(160),
  reason: z.string().trim().min(5, { error: "Reason is required." }).max(1000),
  firCaseNumber: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value ? value : undefined)),
  recoveringOfficerName: z
    .string()
    .trim()
    .min(2, { error: "Recovering officer name is required." })
    .max(120),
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

export type RecoveryFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
    }
  | undefined;
