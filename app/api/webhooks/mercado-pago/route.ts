import type { NextRequest } from "next/server";
import { handleGatewayWebhook } from "@/lib/payments/handle-gateway-webhook";

export async function POST(request: NextRequest) {
  // ?ref= solo sirve para encontrar la clínica; applyVerifiedPayment exige que
  // coincida con external_reference del pago consultado a la API de MP.
  const ref = new URL(request.url).searchParams.get("ref");
  const payload = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return handleGatewayWebhook("mercado_pago", ref, {
    ...payload,
    __signatureHeader: request.headers.get("x-signature"),
    __requestId: request.headers.get("x-request-id") ?? undefined,
  });
}
