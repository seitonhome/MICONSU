// Simula el servidor de Vercel (UTC) aunque el equipo esté en Bogotá.
process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bogotaDateInputValue,
  bogotaDateTime,
  bogotaTimeValue,
  dayOfWeekFromDateString,
} from "../lib/utils/timezone.ts";
import { reminderWindows } from "../lib/notifications/reminder-windows.ts";

test("las 9:00 de la agenda son las 14:00 UTC, no las 9:00 UTC", () => {
  assert.equal(bogotaDateTime("2026-12-02", "09:00").toISOString(), "2026-12-02T14:00:00.000Z");
  assert.equal(bogotaDateTime("2026-12-02", "09:00:00").toISOString(), "2026-12-02T14:00:00.000Z");
});

test("la hora del slot se lee en Bogotá aunque el servidor esté en UTC", () => {
  assert.equal(bogotaTimeValue(new Date("2026-12-02T14:00:00Z")), "09:00");
  assert.equal(bogotaTimeValue(new Date("2026-12-03T04:30:00Z")), "23:30");
});

test("día de la semana sin depender de la zona del servidor", () => {
  assert.equal(dayOfWeekFromDateString("2026-12-06"), 0); // domingo
  assert.equal(dayOfWeekFromDateString("2026-12-02"), 3); // miércoles
});

test("a las 8 p. m. de Bogotá 'hoy' sigue siendo hoy (antes saltaba al día siguiente)", () => {
  const eightPm = new Date("2026-12-03T01:00:00Z"); // 2 dic 20:00 Bogotá
  assert.equal(bogotaDateInputValue(eightPm), "2026-12-02");
  assert.notEqual(eightPm.toISOString().slice(0, 10), "2026-12-02"); // el bug original
});

test("anticipación mínima: a las 2 p. m. con 2 h, el turno de las 5 p. m. está disponible", () => {
  const now = new Date("2026-12-02T19:00:00Z"); // 14:00 Bogotá
  const minStart = new Date(now.getTime() + 2 * 3600000);
  assert.ok(bogotaDateTime("2026-12-02", "17:00") >= minStart);
  assert.ok(bogotaDateTime("2026-12-02", "15:00") < minStart);
});

test("cron diario: ventanas de hoy y mañana en días calendario de Bogotá", () => {
  const run = new Date("2026-12-02T13:00:00Z"); // 8:00 a. m. Bogotá
  const w = reminderWindows(run);
  assert.equal(w.today.from.toISOString(), "2026-12-02T13:00:00.000Z");
  assert.equal(w.today.to.toISOString(), "2026-12-03T05:00:00.000Z");
  assert.equal(w.tomorrow.from.toISOString(), "2026-12-03T05:00:00.000Z");
  assert.equal(w.tomorrow.to.toISOString(), "2026-12-04T05:00:00.000Z");
  // Una cita mañana a las 7:00 a. m. (antes de la siguiente pasada) entra en "mañana".
  const sevenAm = bogotaDateTime("2026-12-03", "07:00");
  assert.ok(sevenAm >= w.tomorrow.from && sevenAm < w.tomorrow.to);
});
