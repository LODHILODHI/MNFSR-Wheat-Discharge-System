import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, { error: "Password must be at least 8 characters." })
  .regex(/[A-Za-z]/, { error: "Password must contain at least one letter." })
  .regex(/[0-9]/, { error: "Password must contain at least one number." })
  .regex(/[^A-Za-z0-9]/, {
    error: "Password must contain at least one special character.",
  });

export const loginSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim().toLowerCase(),
  password: z.string().min(1, { error: "Password is required." }),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "Current password is required." }),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, { error: "Confirm your new password." }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    error: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    error: "New password must be different from the current password.",
    path: ["newPassword"],
  });

export type AuthFormState =
  | {
      errors?: Record<string, string[] | undefined>;
      message?: string;
      email?: string;
    }
  | undefined;
