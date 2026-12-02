"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { registerSchema } from "@/lib/validation/auth";
import { checkRateLimit, getClientIp, rateLimitMessage } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { findValidPurchaseToken } from "@/lib/auth/purchase-token";
import { createClinicWithPurchaseToken } from "@/lib/auth/create-clinic";
import type { AuthActionState } from "@/app/login/actions";

const INVALID_LINK =
  "Este enlace de registro ya se usó o venció. Escríbenos desde el correo de tu compra y te enviamos uno nuevo.";

export async function register(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    clinicName: formData.get("clinicName"),
    email: formData.get("email"),
    password: formData.get("password"),
    token: formData.get("token"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const { fullName, clinicName, email, password, token } = parsed.data;

  const ip = await getClientIp();
  const rate = await checkRateLimit(`register:ip:${ip}`, { max: 5, windowSeconds: 3600 });
  if (rate !== "ok") return { error: rateLimitMessage(rate) };
  if (!(await verifyTurnstile(formData, ip))) {
    return { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." };
  }

  // La compra manda: el token debe existir, estar vigente y ser del mismo correo.
  const purchase = await findValidPurchaseToken(token);
  if (!purchase) return { error: INVALID_LINK };
  if (purchase.email.toLowerCase() !== email.toLowerCase()) {
    return { error: "Usa el mismo correo con el que hiciste la compra." };
  }

  const supabase = await createClient();

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // purchase_token se usa en el primer login si Supabase pide confirmar el
      // correo antes de dar sesión. No da privilegios: la RPC lo valida.
      data: { full_name: fullName, clinic_name: clinicName, purchase_token: token },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/login`,
    },
  });

  if (signUpError) {
    return {
      error:
        signUpError.message === "User already registered"
          ? "Ya existe una cuenta con este correo."
          : "No pudimos crear tu cuenta. Intenta de nuevo.",
    };
  }

  if (!signUpData.session) {
    redirect("/login?checkEmail=1");
  }

  const result = await createClinicWithPurchaseToken(supabase, clinicName, token);
  if (!result.ok) {
    return { error: result.reason === "token" ? INVALID_LINK : "No pudimos crear tu consultorio. Contacta a soporte." };
  }

  redirect("/onboarding/1");
}
