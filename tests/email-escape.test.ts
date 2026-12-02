import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, renderTemplate } from "../lib/notifications/templates.ts";

const data = {
  clinicName: "Salud & Vida",
  patientFirstName: '<a/href=https://phish.test>Paga_aquí</a>',
  dateLabel: "miércoles, 2 de diciembre",
  timeLabel: "9:00 a. m.",
  managementUrl: "https://app.test/reserva/abc",
  portalUrl: "https://app.test/portal/login",
  amountLabel: "$80.000",
};

test("escapeHtml neutraliza etiquetas y comillas", () => {
  assert.equal(escapeHtml(`<b>"x"&'y'</b>`), "&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;");
});

test("el nombre del paciente no inyecta HTML en el correo", () => {
  const { html, subject } = renderTemplate("appointment_confirmation", data);
  assert.ok(!html.includes("<a/href=https://phish.test>"));
  assert.ok(html.includes("&lt;a/href=https://phish.test&gt;"));
  assert.ok(html.includes("Salud &amp; Vida"));
  // El asunto es texto plano: sin entidades.
  assert.ok(subject.includes("Salud & Vida"));
});
