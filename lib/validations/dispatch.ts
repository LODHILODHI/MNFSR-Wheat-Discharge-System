import { z } from "zod";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";
import { PAKISTAN_PROVINCES } from "@/lib/pakistan";
import { QUANTITY_UNITS } from "@/lib/quantity-entry";
import { wheatTypeSchema } from "@/lib/validations/stock";

const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePakistanPhone)
  .refine(isPakistanMobile, {
    error: "Enter a valid mobile number, for example 03001234567.",
  });

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

export const dispatchSchema = z
  .object({
    warehouseId: z.string().min(1, { error: "Select a warehouse." }),
    wheatType: wheatTypeSchema,
    requestedUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for requested quantity." }),
    requestedQuantity: optionalText,
    requestedBagWeightKg: optionalText,
    requestedBags: optionalText,
    requestReference: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((value) => (value ? value : undefined)),
    requestDate: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value : undefined))
      .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), {
        error: "Enter a valid request date.",
      }),
    overReleaseRemark: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((value) => (value ? value : undefined)),
    destinationPlace: z.string().trim().min(2, { error: "Destination place is required." }).max(160),
    destinationProvince: z.enum(PAKISTAN_PROVINCES, {
      error: "Select a destination province.",
    }),
    destinationDistrict: z
      .string()
      .trim()
      .min(2, { error: "Destination district is required." })
      .max(120),
    destinationAddress: z
      .string()
      .trim()
      .min(5, { error: "Destination address is required." })
      .max(500),
    receiverName: z.string().trim().min(2, { error: "Receiver name is required." }).max(120),
    receiverPhone: phoneSchema,
    vehicleRegistration: z
      .string()
      .trim()
      .min(3, { error: "Vehicle registration is required." })
      .max(40),
    vehicleType: z.string().trim().min(2, { error: "Vehicle type is required." }).max(80),
    transporter: z.string().trim().min(2, { error: "Transporter is required." }).max(120),
    driverName: z.string().trim().min(2, { error: "Driver name is required." }).max(120),
    driverCnic: z.string().trim().refine(isCnic, {
      error: "CNIC must be in the format 00000-0000000-0.",
    }),
    driverPhone: phoneSchema,
    licenceNumber: z.string().trim().min(3, { error: "Licence number is required." }).max(60),
    licenceExpiry: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid licence expiry date." }),
    plateVisibleConfirmed: z.literal("yes", {
      error: "Confirm that the number plate is visible in the front and back photos.",
    }),
    releasedUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for released quantity." }),
    releasedQuantity: optionalText,
    releasedBagWeightKg: optionalText,
    releasedBags: optionalText,
    confirmLocked: z.literal("yes", {
      error: "Confirm that this Stock Out cannot be edited after submit.",
    }),
  });
