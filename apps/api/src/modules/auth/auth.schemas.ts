import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email("Email inválido").max(254);
const passwordSchema = z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(128);

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120),
  email: emailSchema,
  currentPassword: z.string().min(1).max(128).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Ingresa tu contraseña actual").max(128),
  newPassword: passwordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
