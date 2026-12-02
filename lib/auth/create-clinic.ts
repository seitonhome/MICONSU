import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { slugify } from "@/lib/utils/slugify";

/**
 * Crea el consultorio del usuario con sesión, consumiendo el token de compra.
 * Reintenta con otro slug solo si el choque es de unicidad (23505); un token
 * inválido o vencido corta de inmediato.
 */
export async function createClinicWithPurchaseToken(
  supabase: SupabaseClient<Database>,
  clinicName: string,
  token: string,
): Promise<{ ok: true } | { ok: false; reason: "token" | "error" }> {
  const baseSlug = slugify(clinicName) || "consultorio";
  let slug = baseSlug;

  for (let attempt = 0; attempt <= 5; attempt += 1) {
    const { error } = await supabase.rpc("create_clinic_and_assign_owner", {
      p_commercial_name: clinicName,
      p_slug: slug,
      p_token: token,
    });
    if (!error) return { ok: true };
    if (error.hint === "purchase_token") return { ok: false, reason: "token" };
    if (error.code !== "23505") {
      console.error("create_clinic_and_assign_owner falló", { code: error.code, message: error.message });
      return { ok: false, reason: "error" };
    }
    slug = `${baseSlug}-${attempt + 1}`;
  }
  return { ok: false, reason: "error" };
}
