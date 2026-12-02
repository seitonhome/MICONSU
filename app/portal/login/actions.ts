"use server";

import { createAdminClient, createClient } from "@/lib/supabase/server";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { patientLoginSchema } from "@/lib/validation/auth";
import { checkRateLimit, getClientIp, rateLimitMessage, worstRateLimit } from "@/lib/security/rate-limit";

export type PatientAuthActionState = { error?: string; sent?: boolean };

export async function requestPatientLink(
  _prevState: PatientAuthActionState | undefined,
  formData: FormData,
): Promise<PatientAuthActionState> {
  const parsed = patientLoginSchema.safeParse({ email: formData.get("email") });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const ip = await getClientIp();
  const rate = worstRateLimit(...(await Promise.all([
    checkRateLimit(`portal-login:ip:${ip}`, { max: 10, windowSeconds: 900 }),
    checkRateLimit(`portal-login:email:${parsed.data.email.toLowerCase()}`, { max: 5, windowSeconds: 900 }),
  ])));
  if (rate !== "ok") {
    return { error: rateLimitMessage(rate) };
  }

  if (!(await verifyTurnstile(formData, ip))) {
    return { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." };
  }

  // Solo se crea cuenta (y se manda correo) si ese correo ya reservó en algún
  // consultorio. La respuesta es la misma en ambos casos para no revelar quién
  // es paciente de dónde.
  const admin = createAdminClient();
  const { count, error: lookupError } = await admin
    .from("patients")
    .select("id", { count: "exact", head: true })
    .ilike("email", escapeLike(parsed.data.email))
    .is("deleted_at", null);
  if (lookupError) {
    console.error("portal login: búsqueda de paciente falló", lookupError.message);
    return { error: "No pudimos conectar con el servidor. Intenta de nuevo en unos minutos." };
  }
  if (!count) return { sent: true };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/portal/callback`,
    },
  });

  if (error) {
    return { error: "No pudimos enviar tu enlace de acceso. Intenta de nuevo." };
  }

  return { sent: true };
}

/** Escapa % y _ para que ilike compare el correo literal (sin comodines). */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
