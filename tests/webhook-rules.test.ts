import { test } from "node:test";
import assert from "node:assert/strict";
import { amountMatches, canTransition, toCents, webhookEventId } from "../lib/payments/webhook-rules.ts";

test("un pago aprobado no vuelve a pendiente ni pasa a rechazado", () => {
  assert.equal(canTransition("approved", "rejected"), false);
  assert.equal(canTransition("approved", "pending"), false);
  assert.equal(canTransition("approved", "approved"), false);
  assert.equal(canTransition("approved", "refunded"), true);
});

test("pendiente puede aprobarse o rechazarse; un rechazo puede reintentarse", () => {
  assert.equal(canTransition("pending", "approved"), true);
  assert.equal(canTransition("pending", "rejected"), true);
  assert.equal(canTransition("rejected", "approved"), true);
  assert.equal(canTransition("refunded", "approved"), false);
});

test("monto y moneda se comparan en centavos", () => {
  assert.equal(amountMatches({ amount: 150000, currency: "COP" }, { amountInCents: 15000000, currency: "COP" }), true);
  assert.equal(amountMatches({ amount: "150000.00", currency: "COP" }, { amountInCents: 15000000, currency: "cop" }), true);
  assert.equal(amountMatches({ amount: 150000, currency: "COP" }, { amountInCents: 100, currency: "COP" }), false);
  assert.equal(amountMatches({ amount: 150000, currency: "COP" }, { amountInCents: 15000000, currency: "USD" }), false);
  assert.equal(amountMatches({ amount: 150000, currency: "COP" }, { amountInCents: null, currency: "COP" }), false);
});

test("toCents tolera texto de ePayco y números de Mercado Pago", () => {
  assert.equal(toCents("80000.00"), 8000000);
  assert.equal(toCents(80000.5), 8000050);
  assert.equal(toCents("abc"), null);
  assert.equal(toCents(undefined), null);
});

test("deduplicación por transacción + estado deja pasar PENDING → APPROVED", () => {
  assert.notEqual(webhookEventId("t1", "PENDING"), webhookEventId("t1", "APPROVED"));
});
