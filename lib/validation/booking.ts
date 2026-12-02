import { z } from "zod";

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.");
const timeField = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida.");

/** Texto opcional: vacío o ausente se guarda como null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const rescheduleSchema = z.object({ date: dateField, time: timeField });

export const publicBookingSchema = z.object({
  clinic_slug: z.string().min(1).max(120),
  service_id: z.string().uuid(),
  professional_id: z.string().uuid("Elige un profesional."),
  location_id: z
    .string()
    .nullish()
    .transform((v) => (v ? v : null))
    .pipe(z.string().uuid().nullable()),
  date: dateField,
  time: timeField,
  modality: z.enum(["in_person", "virtual"]),
  payment_provider_key: optionalText(40),
  full_name: z.string().trim().min(3, "Escribe tu nombre completo.").max(120),
  document_number: optionalText(30),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : null))
    .pipe(z.string().email("Revisa tu correo.").nullable()),
  phone: z
    .string({ error: "Escribe tu teléfono." })
    .trim()
    .max(30)
    .regex(/^[+\d][\d\s()-]{6,}$/, "Revisa tu teléfono."),
});

export type PublicBookingInput = z.infer<typeof publicBookingSchema>;
