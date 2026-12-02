import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Rate limiting basado en Postgres (tabla rate_limit_attempts), sin
 * dependencias externas. No es tan eficiente como Redis a gran escala, pero
 * cierra el hueco real: protege login, registro y reservas públicas contra
 * abuso automatizado con lo que ya está disponible en el stack.
 */
export async function checkRateLimit(
  bucketKey: string,
  opts: { max: number; windowSeconds: number },
): Promise<RateLimitResult> {
  const admin = createAdminClient();
  const windowStart = new Date(Date.now() - opts.windowSeconds * 1000).toISOString();

  const { count, error } = await admin
    .from("rate_limit_attempts")
    .select("id", { count: "exact", head: true })
    .eq("bucket_key", bucketKey)
    .gte("created_at", windowStart);

  // Falla cerrado: si no podemos contar (base caída, error de red), no dejamos pasar.
  if (error || count === null) {
    console.error("rate limit: no se pudo consultar", { bucketKey, error: error?.message });
    return "unavailable";
  }
  if (count >= opts.max) return "limited";

  const { error: insertError } = await admin.from("rate_limit_attempts").insert({ bucket_key: bucketKey });
  if (insertError) {
    console.error("rate limit: no se pudo registrar el intento", { bucketKey, error: insertError.message });
    return "unavailable";
  }

  // Limpieza oportunista de intentos viejos (best-effort, no bloquea la respuesta).
  void admin.from("rate_limit_attempts").delete().lt("created_at", new Date(Date.now() - 24 * 3600000).toISOString());

  return "ok";
}

export type RateLimitResult = "ok" | "limited" | "unavailable";

/** Combina varios resultados: el peor gana (unavailable > limited > ok). */
export function worstRateLimit(...results: RateLimitResult[]): RateLimitResult {
  if (results.includes("unavailable")) return "unavailable";
  if (results.includes("limited")) return "limited";
  return "ok";
}

/** Mensaje para el usuario; no confunde una caída con "demasiados intentos". */
export function rateLimitMessage(result: Exclude<RateLimitResult, "ok">): string {
  return result === "unavailable"
    ? "No pudimos conectar con el servidor. Intenta de nuevo en unos minutos."
    : "Demasiados intentos. Espera unos minutos antes de volver a intentar.";
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwardedFor = h.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}
