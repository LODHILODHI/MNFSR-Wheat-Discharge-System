import { z } from "zod";
import { isCnic } from "@/lib/cnic";
import { isPakistanMobile, normalizePakistanPhone } from "@/lib/phone";
import { PAKISTAN_PROVINCES, type PakistanProvince } from "@/lib/pakistan";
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

function optionalCnic() {
  return z
    .string()
    .trim()
    .refine((value) => !value || isCnic(value), {
      error: "CNIC must be in the format 00000-0000000-0.",
    });
}

function optionalDate(error: string) {
  return z
    .string()
    .trim()
    .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), { error });
}

export function dispatchVehicleSchema(requireAllFields = true) {
  return z.object({
    quantityUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for this vehicle." }),
    quantity: optionalText,
    bagWeightKg: optionalText,
    bags: optionalText,
    vehicleRegistration: requireAllFields
      ? requiredText(3, 40, "Vehicle registration is required.")
      : optionalFilledText(40),
    vehicleType: requireAllFields
      ? requiredText(2, 80, "Vehicle type is required.")
      : optionalFilledText(80),
    transporter: requireAllFields
      ? requiredText(2, 120, "Transporter is required.")
      : optionalFilledText(120),
    driverName: requireAllFields
      ? requiredText(2, 120, "Driver name is required.")
      : optionalFilledText(120),
    driverCnic: requireAllFields
      ? z.string().trim().refine(isCnic, {
          error: "CNIC must be in the format 00000-0000000-0.",
        })
      : optionalCnic(),
    driverPhone: requireAllFields ? phoneSchema : optionalPhone(),
    licenceNumber: requireAllFields
      ? requiredText(3, 60, "Licence number is required.")
      : optionalFilledText(60),
    licenceExpiry: requireAllFields
      ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid licence expiry date." })
      : optionalDate("Enter a valid licence expiry date."),
    plateVisibleConfirmed: requireAllFields
      ? z.literal("yes", {
          error: "Confirm that the number plate is visible in the front and back photos.",
        })
      : z
          .string()
          .optional()
          .transform((value) => (value === "yes" ? "yes" : "")),
  });
}

export function dispatchSchemaFor(requireAllFields = true) {
  return z.object({
    warehouseId: z.string().min(1, { error: "Select a warehouse." }),
    wheatType: wheatTypeSchema,
    dispatchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a valid Stock Out date." }),
    destinationPlace: requireAllFields
      ? requiredText(2, 160, "Destination place is required.")
      : optionalFilledText(160),
    destinationProvince: requireAllFields
      ? z.enum(PAKISTAN_PROVINCES, {
          error: "Select a destination province.",
        })
      : z
          .string()
          .trim()
          .refine(
            (value) =>
              !value || PAKISTAN_PROVINCES.includes(value as PakistanProvince),
            { error: "Select a destination province." },
          ),
    destinationDistrict: requireAllFields
      ? requiredText(2, 120, "Destination district is required.")
      : optionalFilledText(120),
    destinationAddress: requireAllFields
      ? requiredText(5, 500, "Destination address is required.")
      : optionalFilledText(500),
    receiverName: requireAllFields
      ? requiredText(2, 120, "Receiver name is required.")
      : optionalFilledText(120),
    receiverPhone: requireAllFields ? phoneSchema : optionalPhone(),
    releasedUnit: z.enum(QUANTITY_UNITS, { error: "Select kg, MT, or bags for released quantity." }),
    releasedQuantity: optionalText,
    releasedBagWeightKg: optionalText,
    releasedBags: optionalText,
    vehicles: z
      .array(dispatchVehicleSchema(requireAllFields))
      .min(1, { error: "Add at least one vehicle." })
      .max(10, { error: "A Stock Out can include at most 10 vehicles." }),
    confirmLocked: z.literal("yes", {
      error: "Confirm that this Stock Out is correct.",
    }),
  });
}

export const dispatchSchema = dispatchSchemaFor(true);

export type DispatchVehicleInput = z.infer<ReturnType<typeof dispatchVehicleSchema>>;
