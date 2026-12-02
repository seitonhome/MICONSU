# Decisiones (formato ADR corto)

Decisiones tomadas en las correcciones de diciembre de 2026 (auditoría del 2026-12-02). Las marcadas **[Cesar]** son razonables pero de negocio: confírmalas o cámbialas.

## 2026-12-02 — Alta de consultorio solo con token de compra
- **Contexto:** `/register` creaba un consultorio con licencia completa para cualquiera (H-06).
- **Decisión:** el webhook de Hotmart (repo seiton) pide un token de un solo uso a `/api/admin/purchase-token` y lo pone en el enlace del correo (`/register?t=...`). El token vence a los 30 días y solo sirve con el correo del comprador. El campo de correo aparece bloqueado en el formulario.
- **[Cesar]** Si un comprador quiere usar otro correo, hoy soporte debe generar un token nuevo con ese correo (POST manual al endpoint). Alternativa: permitir cambiar el correo, a cambio de perder el control de quién usa la compra.
- `RENEWAL_WEBHOOK_SECRET` protege también este endpoint (mismo canal de confianza seiton → miconsu), para no añadir otra variable.

## 2026-12-02 — Lista blanca de plataforma
- `super_admin` y `support_agent` solo cuentan si el usuario está en `platform_admins`. Sin filas, nadie entra a `/admin` (falla cerrado). El rol en `profiles` deja de ser suficiente.

## 2026-12-02 — Turnstile opcional, límite de peticiones obligatorio
- Sin `TURNSTILE_SECRET_KEY` el captcha se omite; el límite de peticiones sigue activo y ahora **falla cerrado** (si la base no responde, se rechaza con un mensaje de conexión, no de "demasiados intentos").

## 2026-12-02 — Portal del paciente
- Solo se envía el enlace de acceso si el correo ya está en `patients`. La respuesta es la misma exista o no, para no revelar quién es paciente.

## 2026-12-02 — Autorización de datos automática por consultorio **[Cesar + legal]**
- Si un consultorio no tiene documento de autorización de datos activo, la reserva pública crea uno con un texto base (`lib/booking/data-authorization.ts`). Sin autorización aceptada no se guarda la cita. El texto debe revisarlo un abogado.
- No se agregó casilla de términos en `/register`: Mi Consultorio Pro no tiene todavía términos ni política de privacidad propios del producto. Queda pendiente.

## 2026-12-02 — Zona horaria fija America/Bogota
- Colombia no tiene horario de verano: se usa `-05:00` fijo para construir fechas en el servidor y `timeZone: "America/Bogota"` para mostrarlas. No se puede fijar `TZ` en Vercel.
- **[Cesar]** Las citas creadas antes del cambio quedaron guardadas 5 horas antes. Corregirlas o no es decisión tuya (SQL comentado en `docs/aplicar-migraciones-2026-12.md`).

## 2026-12-02 — Recordatorios con un cron diario
- Plan Hobby de Vercel = un cron al día. A las 8:00 a. m. de Bogotá se envía el recordatorio de las citas de mañana y un "hoy tienes cita" para las de hoy que aún no empiezan. El recordatorio "2 horas antes" deja de existir como tal (la clave interna `appointment_reminder_2h` se conserva para no migrar datos).

## 2026-12-02 — Webhooks de pago
- Wompi y Mercado Pago exigen secreto; sin él el webhook se rechaza. Se compara monto, moneda y referencia contra el `payment_intent`; si no cuadra, la intención pasa a `manual_review`.
- Mercado Pago y ePayco consultan el pago a la API del proveedor en vez de confiar en el cuerpo. El endpoint de validación de ePayco (`secure.epayco.co/validation/v1/reference/{ref}`) **no se ha probado en sandbox**.
- La deduplicación usa `transacción:estado` con el índice único que ya existía; no hizo falta migración.

## 2026-12-02 — CSP en modo Report-Only
- La CSP se publica como `Content-Security-Policy-Report-Only` con `'unsafe-inline'` en scripts (Next lo necesita sin nonces). Tras reactivar, revisar la consola; si no hay violaciones, pasarla a `Content-Security-Policy`.

## 2026-12-02 — postcss forzado con `overrides`
- `next@15.5.29` trae `postcss@8.4.31` con avisos altos. Se fuerza `postcss@^8.5.34` con `overrides` en `package.json` para dejar `npm audit --omit=dev` en cero sin saltar a Next 16. Quitar el override cuando Next 15 lo actualice o al migrar a 16.
