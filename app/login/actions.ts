"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation/auth";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createClinicWithPurchaseToken } from "@/lib/auth/create-clinic";
import { checkRateLimit, getClientIp, rateLimitMessage, worstRateLimit } from "@/lib/security/rate-limit";

export type AuthActionState = { error?: string };

export async function login(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };
  }

  const ip = await getClientIp();
  const rate = worstRateLimit(...(await Promise.all([
    checkRateLimit(`login:ip:${ip}`, { max: 15, windowSeconds: 300 }),
    checkRateLimit(`login:email:${parsed.data.email.toLowerCase()}`, { max: 6, windowSeconds: 900 }),
  ])));
  if (rate !== "ok") {
    return { error: rateLimitMessage(rate) };
  }

  if (!(await verifyTurnstile(formData, ip))) {
    return { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." };
  }

  const supabase = await createClient();
  const { data: signInData, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Solo las credenciales malas se reportan como tales; una caída de red o
    // un 5xx no debe hacer creer al usuario que olvidó su contraseña.
    if (error.code === "email_not_confirmed") {
      return { error: "Confirma tu correo con el enlace que te enviamos antes de ingresar." };
    }
    if (error.code === "invalid_credentials" || error.status === 400) {
      return { error: "Correo o contraseña incorrectos." };
    }
    console.error("login: Supabase Auth falló", { status: error.status, code: error.code, message: error.message });
    return { error: "No pudimos conectar con el servidor. Intenta de nuevo en unos minutos." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("clinic_id, role")
    .eq("id", signInData.user.id)
    .maybeSingle();

  // El equipo del producto no tiene consultorio propio. El layout de /admin
  // vuelve a exigir la lista blanca (platform_admins).
  if (profile?.role === "super_admin") {
    redirect("/admin");
  }

  // Si el registro se detuvo en "confirma tu correo", la creación del
  // consultorio quedó pendiente: este es el primer login con sesión real.
  const metadata = signInData.user.user_metadata ?? {};
  const pendingClinicName = typeof metadata.clinic_name === "string" ? metadata.clinic_name : null;
  const pendingToken = typeof metadata.purchase_token === "string" ? metadata.purchase_token : null;
  if (profile && !profile.clinic_id && pendingClinicName && pendingToken) {
    const result = await createClinicWithPurchaseToken(supabase, pendingClinicName, pendingToken);
    if (result.ok) redirect("/onboarding/1");
  }

  redirect("/dashboard");
}
