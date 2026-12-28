import { z } from "zod";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";
import { passwordSchema } from "@/lib/validations/auth";

const adminProfileSchema = z.object({
  name: z.string().trim().min(2, { error: "Admin name is required." }).max(120),
  fatherName: z
    .string()
    .trim()
    .min(2, { error: "Father name is required." })
    .max(120),
  cnic: z
    .string()
    .trim()
    .refine(isCnic, { error: "CNIC must be in the format 00000-0000000-0." }),
  phone: z
    .string()
    .trim()
    .transform(normalizePakistanPhone)
    .refine(isPakistanMobile, { error: "Enter a valid mobile number, such as 03001234567." }),
  designation: z
    .string()
    .trim()
    .min(2, { error: "Designation is required." })
    .max(80),
  email: z.email({ error: "Enter a valid email address." }).trim().toLowerCase(),
  password: passwordSchema,
});

export const createAdminSchema = adminProfileSchema.extend({
  warehouseId: z.string().min(1, { error: "Select a warehouse." }),
});

export const replaceAdminSchema = createAdminSchema;

export const deactivateAdminSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().min(3, { error: "Enter a reason for deactivation." }).max(300),
});
