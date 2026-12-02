import { test } from "node:test";
import assert from "node:assert/strict";
import { safeEqual } from "../lib/security/safe-equal.ts";

test("safeEqual: iguales, distintos y vacíos (vacío nunca es válido)", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual("", ""), false);
  assert.equal(safeEqual(null, "abc"), false);
  assert.equal(safeEqual("Bearer undefined", "Bearer undefined"), true); // por eso el cron exige CRON_SECRET antes
});
