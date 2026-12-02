import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { generatePurchaseToken, hashPurchaseToken } from "@/lib/auth/purchase-token";
import { safeEqual } from "@/lib/security/safe-equal";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  transaction: z.string().trim().min(1).max(200),
});

/**
 * Emite un token de compra de un solo uso para /register?t=<token>. Lo llama
 * el webhook de Hotmart en seiton (servidor a servidor) tras una compra nueva
 * aprobada, con el mismo secreto compartido de la renovación.
 *
 * Idempotente por transacción: si Hotmart reintenta, se rota el token
 * pendiente (solo se guarda el hash, así que no se puede devolver el viejo).
 * Si el token de esa transacción ya se usó, responde 409.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.RENEWAL_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "RENEWAL_WEBHOOK_SECRET no configurado." }, { status: 500 });
  }
  if (!safeEqual(request.headers.get("x-renewal-secret"), secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "email y transaction son obligatorios." }, { status: 400 });
  }
  const { email, transaction } = parsed.data;

  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from("purchase_tokens")
    .select("token_hash, used_at")
    .eq("hotmart_transaction", transaction)
    .maybeSingle();
  if (readError) {
    console.error("purchase-token: lectura falló", readError.message);
    return NextResponse.json({ error: "No se pudo emitir el token." }, { status: 500 });
  }
  if (existing?.used_at) {
    return NextResponse.json({ error: "Esta compra ya se usó para crear un consultorio." }, { status: 409 });
  }

  const token = generatePurchaseToken();
  const row = {
    token_hash: hashPurchaseToken(token),
    email,
    hotmart_transaction: transaction,
    expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
  };
  const { error } = existing
    ? await admin.from("purchase_tokens").update(row).eq("hotmart_transaction", transaction).is("used_at", null)
    : await admin.from("purchase_tokens").insert(row);
  if (error) {
    console.error("purchase-token: escritura falló", error.message);
    return NextResponse.json({ error: "No se pudo emitir el token." }, { status: 500 });
  }

  const registerUrl = `${process.env.NEXT_PUBLIC_APP_URL}/register?t=${token}`;
  return NextResponse.json({ token, registerUrl, expiresAt: row.expires_at });
}
