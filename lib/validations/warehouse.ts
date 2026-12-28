import { z } from "zod";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";

export const warehouseSchema = z.object({
  name: z.string().trim().min(2, { error: "Warehouse name is required." }).max(120),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, { error: "Warehouse code is required." })
    .max(20)
    .regex(/^[A-Z0-9-]+$/, {
      error: "Code may contain only letters, numbers, and hyphens.",
    }),
  province: z.enum(PAKISTAN_PROVINCES, { error: "Select a province." }),
  district: z.string().trim().min(2, { error: "District is required." }).max(80),
  address: z.string().trim().min(5, { error: "Address is required." }).max(500),
});

export const warehouseUpdateSchema = warehouseSchema.omit({ code: true });

export type FormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
      success?: string;
    }
  | undefined;
