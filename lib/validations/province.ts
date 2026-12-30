import { z } from "zod";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";
import { QUANTITY_UNITS } from "@/lib/quantity-entry";
import { passwordSchema } from "@/lib/validations/auth";

export const createProvinceUserSchema = z.object({
  name: z.string().trim().min(2, { error: "Name is required." }).max(120),
  email: z.email({ error: "Enter a valid email address." }).trim().toLowerCase(),
  password: passwordSchema,
  province: z.enum(PAKISTAN_PROVINCES, { error: "Select a province." }),
});

export const deactivateProvinceUserSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().min(3, { error: "Enter a reason for deactivation." }).max(300),
});

const quantityFields = {
  receivedUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for received quantity." }),
  receivedQuantity: z.string().trim().optional(),
  receivedBagWeightKg: z.string().trim().optional(),
  receivedBags: z.string().trim().optional(),
  damagedUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for damaged quantity." }),
  damagedQuantity: z.string().trim().optional(),
  damagedBagWeightKg: z.string().trim().optional(),
  damagedBags: z.string().trim().optional(),
  reason: z.string().trim().max(500).optional(),
};

export const provinceReceiptSchema = z.object({
  dispatchId: z.string().min(1),
  remarks: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((value) => (value ? value : undefined)),
  vehicles: z
    .array(
      z.object({
        dispatchVehicleId: z.string().min(1),
        ...quantityFields,
      }),
    )
    .min(1, { error: "Enter the received quantity for every vehicle." }),
  confirmLocked: z.literal("yes", {
    error: "Confirm that this receipt cannot be edited after submit.",
  }),
});

export type ProvinceFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
      success?: string;
    }
  | undefined;
