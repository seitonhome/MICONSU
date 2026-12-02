import type { NextRequest } from "next/server";
import { handleGatewayWebhook } from "@/lib/payments/handle-gateway-webhook";

export async function POST(request: NextRequest) {
  const ref = new URL(request.url).searchParams.get("ref");
  // ePayco confirma vía application/x-www-form-urlencoded.
  const form = await request.formData().catch(() => null);
  const payload: Record<string, unknown> = {};
  if (form) {
    for (const [key, value] of form.entries()) payload[key] = value;
  }
  return handleGatewayWebhook("epayco", ref, payload);
}
