"use server";

import { createClient } from "@/lib/supabase/server";
import { passwordResetRequestSchema } from "@/lib/validation/auth";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { checkRateLimit, getClientIp, rateLimitMessage, worstRateLimit } from "@/lib/security/rate-limit";

export type ResetRequestState = { error?: string; sent?: boolean };

export async function requestPasswordReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const parsed = passwordResetRequestSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  const email = parsed.data.email.toLowerCase();

  const ip = await getClientIp();
  const rate = worstRateLimit(
    ...(await Promise.all([
      checkRateLimit(`reset:ip:${ip}`, { max: 10, windowSeconds: 3600 }),
      checkRateLimit(`reset:email:${email}`, { max: 3, windowSeconds: 3600 }),
    ])),
  );
  if (rate !== "ok") return { error: rateLimitMessage(rate) };
  if (!(await verifyTurnstile(formData, ip))) {
    return { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." };
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl}/auth/callback?next=/nueva-contrasena`,
  });
  // Si el correo no existe, Supabase no da error: la respuesta es la misma para no revelar cuentas.
  if (error?.status === 429) return { error: "Ya pediste varios correos. Espera unos minutos antes de pedir otro." };
  if (error) {
    console.error("resetPasswordForEmail falló", error.message);
    return { error: "No pudimos conectar con el servidor. Intenta de nuevo en unos minutos." };
  }
  return { sent: true };
}
