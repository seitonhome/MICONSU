import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getPaymentProvider } from "@/lib/payments/provider-factory";
import type { Json } from "@/lib/supabase/types";
import { INTENT_WEBHOOK_COLUMNS, applyVerifiedPayment, rejectWebhook, type IntentForWebhook } from "./apply-webhook";

const NAMES = { wompi: "Wompi", mercado_pago: "Mercado Pago", epayco: "ePayco" } as const;

/**
 * Flujo común de los webhooks de pasarela: resolver el intent por la
 * referencia, cargar las credenciales de esa clínica, verificar la firma y
 * aplicar el evento con applyVerifiedPayment().
 */
export async function handleGatewayWebhook(
  providerKey: keyof typeof NAMES,
  reference: string | null | undefined,
  payload: Record<string, unknown>,
): Promise<NextResponse> {
  const admin = createAdminClient();
  const payloadJson = payload as unknown as Json;

  const { data: intent } = reference
    ? await admin.from("payment_intents").select(INTENT_WEBHOOK_COLUMNS).eq("id", reference).maybeSingle()
    : { data: null };
  if (!intent) {
    return rejectWebhook(admin, providerKey, null, payloadJson, "No se encontró payment_intent para la referencia recibida.");
  }

  const { data: providerRow } = await admin
    .from("payment_providers")
    .select("*")
    .eq("clinic_id", intent.clinic_id)
    .eq("provider_key", providerKey)
    .maybeSingle();
  const provider = providerRow ? getPaymentProvider(providerRow) : null;
  if (!provider) {
    return rejectWebhook(admin, providerKey, intent.clinic_id, payloadJson, `${NAMES[providerKey]} no está configurado para esta clínica.`);
  }

  const result = await provider.handleWebhook(payload);
  if (!result.signatureValid) {
    return rejectWebhook(admin, providerKey, intent.clinic_id, payloadJson, "Firma inválida o secreto no configurado.");
  }
  if (!result.status || !result.externalEventId) {
    // Firma válida pero no pudimos confirmar el pago con la pasarela: que reintente.
    await rejectWebhook(admin, providerKey, intent.clinic_id, payloadJson, "No se pudo confirmar el estado con la pasarela.", true);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  return applyVerifiedPayment(admin, providerKey, intent as IntentForWebhook, {
    eventId: result.externalEventId,
    status: result.status,
    externalReference: result.externalReference,
    amountInCents: result.amountInCents,
    currency: result.currency,
    externalTransactionId: result.externalTransactionId,
    payload: payloadJson,
  });
}
