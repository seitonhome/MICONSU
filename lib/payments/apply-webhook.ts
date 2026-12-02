import "server-only";
import { NextResponse } from "next/server";
import type { createAdminClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { notifyAppointment } from "@/lib/notifications/notify";
import { allowedFromStatuses, amountMatches, type PaymentStatus } from "./webhook-rules";

type Admin = ReturnType<typeof createAdminClient>;
type ProviderKey = "wompi" | "mercado_pago" | "epayco";

export type IntentForWebhook = {
  id: string;
  clinic_id: string;
  appointment_id: string | null;
  amount: number;
  currency: string;
};

export const INTENT_WEBHOOK_COLUMNS = "id, clinic_id, appointment_id, amount, currency";

/** Guarda un webhook que no se pudo aplicar y responde 200 (la pasarela no debe reintentar). */
export async function rejectWebhook(
  admin: Admin,
  providerKey: ProviderKey,
  clinicId: string | null,
  payload: Json,
  error: string,
  signatureValid = false,
) {
  const { error: insertError } = await admin.from("payment_webhooks").insert({
    clinic_id: clinicId,
    provider_key: providerKey,
    payload,
    signature_valid: signatureValid,
    processed: false,
    error,
  });
  if (insertError) console.error("payment_webhooks: no se pudo guardar el rechazo", insertError.message);
  return NextResponse.json({ ok: true });
}

/**
 * Aplica un evento ya verificado (firma válida) a su payment_intent:
 * 1. Monto, moneda y referencia deben coincidir con el intent; si no, el
 *    intent pasa a revisión manual y la cita no se confirma.
 * 2. Deduplicación por (pasarela, transacción:estado) con el índice único.
 * 3. Transición de estado condicional (UPDATE ... WHERE status IN (...)): un
 *    evento tardío nunca saca a un pago de "approved".
 * 4. Solo se confirma la cita si seguía esperando el pago.
 */
export async function applyVerifiedPayment(
  admin: Admin,
  providerKey: ProviderKey,
  intent: IntentForWebhook,
  event: {
    eventId: string;
    status: PaymentStatus;
    externalReference: string | null | undefined;
    amountInCents: number | null | undefined;
    currency: string | null | undefined;
    externalTransactionId: string | null | undefined;
    payload: Json;
  },
) {
  const referenceOk = event.externalReference === intent.id;
  const amountOk = amountMatches(intent, { amountInCents: event.amountInCents, currency: event.currency });

  const { error: dedupeError } = await admin.from("payment_webhooks").insert({
    clinic_id: intent.clinic_id,
    provider_key: providerKey,
    external_event_id: event.eventId,
    payload: event.payload,
    signature_valid: true,
    processed: referenceOk && amountOk,
    error: referenceOk && amountOk ? null : "Monto, moneda o referencia no coinciden con el intento de pago.",
  });
  if (dedupeError) {
    if (dedupeError.code === "23505") return NextResponse.json({ ok: true, deduplicated: true });
    console.error("payment_webhooks: insert falló", dedupeError.message);
    // 500 para que la pasarela reintente: no aplicamos nada sin dejar rastro.
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  if (!referenceOk || !amountOk) {
    await admin
      .from("payment_intents")
      .update({ status: "manual_review" })
      .eq("id", intent.id)
      .in("status", allowedFromStatuses("manual_review"));
    return NextResponse.json({ ok: true });
  }

  const { data: updated, error: updateError } = await admin
    .from("payment_intents")
    .update({ status: event.status })
    .eq("id", intent.id)
    .in("status", allowedFromStatuses(event.status))
    .select("id");
  if (updateError) {
    console.error("payment_intents: update falló", updateError.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  // Transición no permitida (p. ej. DECLINED tardío sobre un pago aprobado): se ignora.
  if (!updated || updated.length === 0) return NextResponse.json({ ok: true, ignored: true });

  const { error: paymentError } = await admin.from("payments").insert({
    clinic_id: intent.clinic_id,
    payment_intent_id: intent.id,
    amount: intent.amount,
    currency: intent.currency,
    method: providerKey,
    external_transaction_id: event.externalTransactionId ?? null,
    status: event.status,
    paid_at: event.status === "approved" ? new Date().toISOString() : null,
    raw_provider_response: event.payload,
  });
  if (paymentError) console.error("payments: insert falló", paymentError.message);

  if (intent.appointment_id && event.status === "approved") {
    const { data: confirmed } = await admin
      .from("appointments")
      .update({ status: "confirmed" })
      .eq("id", intent.appointment_id)
      .in("status", ["requested", "pending_payment", "pending_manual_confirmation"])
      .select("id");
    if (confirmed && confirmed.length > 0) {
      await notifyAppointment(admin, intent.appointment_id, "payment_approved");
    }
  }

  return NextResponse.json({ ok: true });
}
