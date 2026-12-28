import { z } from "zod";

export const complaintSchema = z.object({
  targetType: z.enum(["DISPATCH", "RECOVERY", "WAREHOUSE_SETUP"], {
    error: "Select what this complaint is about.",
  }),
  targetId: z.string().min(1, { error: "Select the record." }),
  description: z
    .string()
    .trim()
    .min(10, { error: "Describe the mistake in at least 10 characters." })
    .max(2000),
  correctValues: z
    .string()
    .trim()
    .min(3, { error: "Enter the correct values." })
    .max(2000),
});

export const complaintReplySchema = z.object({
  complaintId: z.string().min(1),
  message: z
    .string()
    .trim()
    .min(2, { error: "Reply cannot be empty." })
    .max(2000),
});

export const complaintResolveSchema = z.object({
  complaintId: z.string().min(1),
  resolutionNote: z
    .string()
    .trim()
    .min(3, { error: "A resolution note is required." })
    .max(2000),
});

export const complaintRejectSchema = z.object({
  complaintId: z.string().min(1),
  rejectReason: z
    .string()
    .trim()
    .min(3, { error: "A reject reason is required." })
    .max(2000),
});

export type ComplaintFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
      success?: string;
    }
  | undefined;
