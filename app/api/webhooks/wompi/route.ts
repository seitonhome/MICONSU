import type { NextRequest } from "next/server";
import { handleGatewayWebhook } from "@/lib/payments/handle-gateway-webhook";

export async function POST(request: NextRequest) {
  const payload = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  // payment_intents.id es la referencia que enviamos a Wompi al crear el checkout.
  const reference = (payload.data as { transaction?: { reference?: string } } | undefined)?.transaction?.reference;
  return handleGatewayWebhook("wompi", reference, payload);
}
