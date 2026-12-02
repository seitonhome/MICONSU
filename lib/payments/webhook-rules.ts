// Reglas puras (sin dependencias) para aplicar un webhook de pasarela a un
// payment_intent. Se prueban en tests/webhook-rules.test.ts.

export type PaymentStatus =
  | "pending"
  | "pending_confirmation"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "refunded"
  | "partially_refunded"
  | "failed"
  | "manual_review";

const ALL_STATUSES: PaymentStatus[] = [
  "pending",
  "pending_confirmation",
  "approved",
  "rejected",
  "cancelled",
  "expired",
  "refunded",
  "partially_refunded",
  "failed",
  "manual_review",
];

/**
 * Estados desde los que se puede llegar a `to`. Un pago aprobado nunca vuelve
 * a pendiente ni pasa a rechazado por un evento tardío o repetido; solo puede
 * reembolsarse o ir a revisión manual. Un reembolso total es final.
 */
export function allowedFromStatuses(to: PaymentStatus): PaymentStatus[] {
  if (to === "refunded" || to === "partially_refunded") return ["approved", "partially_refunded", "manual_review"];
  if (to === "manual_review") return ALL_STATUSES.filter((s) => s !== "refunded" && s !== "manual_review");
  // approved, rejected, failed, cancelled, expired, pending, pending_confirmation
  return ALL_STATUSES.filter(
    (s) => s !== to && s !== "approved" && s !== "refunded" && s !== "partially_refunded",
  );
}

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return allowedFromStatuses(to).includes(from);
}

/** Compara montos en centavos (evita errores de coma flotante). */
export function amountMatches(
  expected: { amount: number | string; currency: string },
  received: { amountInCents: number | null | undefined; currency: string | null | undefined },
): boolean {
  if (received.amountInCents === null || received.amountInCents === undefined) return false;
  if (!received.currency || received.currency.toUpperCase() !== expected.currency.toUpperCase()) return false;
  return Math.round(Number(expected.amount) * 100) === Math.round(received.amountInCents);
}

/** Convierte "150000.00" / 150000 a centavos; null si no es un número válido. */
export function toCents(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/**
 * Id de deduplicación: la misma transacción puede notificarse varias veces con
 * estados distintos (PENDING → APPROVED). Deduplicar solo por id descartaba el
 * segundo evento; se deduplica por transacción + estado.
 */
export function webhookEventId(transactionId: string, status: string): string {
  return `${transactionId}:${status}`;
}
