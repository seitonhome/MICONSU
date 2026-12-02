import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Tokens de compra de un solo uso: el webhook de Hotmart (repo seiton) pide
 * uno a /api/admin/purchase-token y el correo al comprador enlaza a
 * /register?t=<token>. En la base solo se guarda el SHA-256; el consumo real
 * ocurre dentro de create_clinic_and_assign_owner() (atómico).
 */
export function hashPurchaseToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generatePurchaseToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Devuelve el correo de la compra si el token existe, no se usó y no venció. */
export async function findValidPurchaseToken(token: string | undefined | null): Promise<{ email: string } | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("purchase_tokens")
    .select("email, used_at, expires_at")
    .eq("token_hash", hashPurchaseToken(token))
    .maybeSingle();
  if (error || !data || data.used_at || new Date(data.expires_at).getTime() <= Date.now()) return null;
  return { email: data.email };
}
