import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Ingresa un correo válido."),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres."),
});

export const registerSchema = z.object({
  fullName: z.string().min(2, "Ingresa tu nombre completo."),
  clinicName: z.string().min(2, "Ingresa el nombre de tu consultorio."),
  email: z.string().email("Ingresa un correo válido."),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres."),
  token: z.string().min(20, "Tu enlace de registro no es válido.").max(100, "Tu enlace de registro no es válido."),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().email("Ingresa un correo válido."),
});

export const newPasswordSchema = z
  .object({
    password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres."),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

export const patientLoginSchema = z.object({
  email: z.string().email("Ingresa un correo válido."),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type PatientLoginInput = z.infer<typeof patientLoginSchema>;
