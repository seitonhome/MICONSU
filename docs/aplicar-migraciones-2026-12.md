# Aplicar las correcciones de seguridad de diciembre 2026

Producción (Vercel + Supabase `hmmnmkuubysplmnlckaf`) quedó pausada a propósito el 2026-12-02. Antes de reactivar, en este orden:

## 1. Antes de tocar nada: ¿alguien ya escaló privilegios? (solo lectura)

Pega esto en el **SQL Editor** con el proyecto recién reactivado y **antes** de aplicar las migraciones. Si algo sale distinto de lo esperado, trátalo como incidente (no sigas con el paso 2 hasta revisarlo).

```sql
-- 1) Reparto de roles. Esperado: casi todo clinic_owner/staff/patient y 1-2 super_admin conocidos.
select role, count(*) from public.profiles group by role order by 2 desc;

-- 2) Cuentas de plataforma. Cada fila debe ser alguien del equipo.
select id, email, role, created_at from public.profiles
where role in ('super_admin', 'support_agent') order by created_at;

-- 3) Usuarios que se registraron mandando un rol o un consultorio en los metadatos (H-01).
--    Esperado: 0 filas, salvo pacientes con role = 'patient' del portal.
select id, email, created_at, raw_user_meta_data->>'role' as rol_pedido,
       raw_user_meta_data->>'clinic_id' as clinica_pedida
from auth.users
where (raw_user_meta_data ? 'role' and raw_user_meta_data->>'role' <> 'patient')
   or raw_user_meta_data ? 'clinic_id'
order by created_at;

-- 4) Consultorios con más de un clinic_owner (señal de alguien que se metió a uno ajeno, H-01/H-02).
select clinic_id, count(*) as owners, array_agg(email) as correos
from public.profiles where role = 'clinic_owner' and clinic_id is not null
group by clinic_id having count(*) > 1;

-- 5) Perfiles de staff/owner cuyo usuario nunca pasó por el registro normal
--    (sin clinic_name en metadatos): revisar uno por uno.
select p.id, p.email, p.role, p.clinic_id, u.created_at
from public.profiles p join auth.users u on u.id = p.id
where p.role in ('clinic_owner', 'professional', 'assistant', 'receptionist', 'finance_user')
  and coalesce(u.raw_user_meta_data->>'clinic_name', '') = ''
order by u.created_at;

-- 6) Consultorios creados sin compra (H-06): compara con las ventas de Hotmart.
select c.id, c.commercial_name, c.created_at, p.email as owner
from public.clinics c left join public.profiles p on p.clinic_id = c.id and p.role = 'clinic_owner'
order by c.created_at;

-- 7) Versión desplegada de las funciones sensibles (para comparar con las migraciones).
select proname, prosrc from pg_proc
where proname in ('handle_new_user', 'prevent_self_privilege_escalation', 'is_super_admin',
                  'current_role', 'create_clinic_and_assign_owner');

-- 8) Logos o archivos que no son imágenes en el bucket público (H-15).
select name, metadata->>'mimetype' as tipo from storage.objects
where bucket_id = 'branding' and coalesce(metadata->>'mimetype', '') not in ('image/png', 'image/jpeg', 'image/webp');
```

## 2. Migraciones nuevas, en este orden

Cada archivo se pega completo en el SQL Editor y se ejecuta una sola vez.

| Orden | Archivo | Qué hace |
|---|---|---|
| 1 | `supabase/migrations/20261202100000_security_privileges.sql` | Lista blanca `platform_admins`; `handle_new_user` siempre crea `patient`; trigger que bloquea cambios de rol/consultorio; `purchase_tokens`; `create_clinic_and_assign_owner(nombre, slug, token)` (y `DROP` de la versión de 2 argumentos); tipos MIME y tamaños de Storage. |
| 2 | `supabase/migrations/20261202110000_bogota_time_zone.sql` | `is_range_blocked` evalúa los bloqueos recurrentes en hora de Bogotá (la app ahora guarda el instante real de cada cita). |

Inmediatamente después de la migración 1, **carga la lista blanca** (sin esto nadie entra a `/admin`, falla cerrado):

```sql
-- Reemplaza el correo por el de cada persona del equipo.
insert into public.platform_admins (user_id, role, note)
select id, 'super_admin', 'Cesar' from auth.users where email = 'CORREO_DEL_ADMIN';
```

Si el paso 1 mostró cuentas `super_admin`/`support_agent` que no reconoces, no las metas a la lista: con la migración aplicada quedan sin poderes (se tratan como `patient`). Bórralas o cámbialas a `patient` desde el SQL Editor.

### Citas guardadas antes del arreglo de zona horaria

Hasta este cambio, una cita a las 9:00 a. m. de Bogotá creada desde el servidor de Vercel (UTC) se guardó como 09:00 UTC, que en realidad son las 4:00 a. m. de Bogotá. Ahora la app muestra y guarda en hora de Bogotá, así que esas citas viejas aparecerían 5 horas antes. Primero mira cuántas hay (solo lectura):

```sql
-- Citas futuras creadas antes del despliegue con estos cambios (ajusta la fecha).
select count(*), min(starts_at), max(starts_at) from public.appointments
where created_at < '2026-12-02' and starts_at > now() and deleted_at is null;
-- Señal típica del corrimiento: horas "de madrugada" en Bogotá.
select extract(hour from starts_at at time zone 'America/Bogota') as hora_bogota, count(*)
from public.appointments where created_at < '2026-12-02' group by 1 order by 1;
```

Si la mayoría cae entre la 1 y las 4 a. m. de Bogotá, corrígelas sumando 5 horas **solo a las creadas antes del despliegue** (decisión de Cesar, no se hace sola):

```sql
-- update public.appointments set starts_at = starts_at + interval '5 hours', ends_at = ends_at + interval '5 hours'
-- where created_at < '<fecha y hora del despliegue>';
-- update public.blocked_times set starts_at = starts_at + interval '5 hours', ends_at = ends_at + interval '5 hours'
-- where not is_recurring and created_at < '<fecha y hora del despliegue>';
```

## 3. Variables en Vercel (proyecto `miconsu`)

| Variable | Valor | Nota |
|---|---|---|
| `CRON_SECRET` | `openssl rand -hex 32` nuevo | El cron ahora falla cerrado si no está. **Rotar** (el repo fue público). |
| `RENEWAL_WEBHOOK_SECRET` | `openssl rand -hex 32` nuevo | Igual a `MICONSU_RENEWAL_SECRET` en seiton. **Rotar**. También protege `/api/admin/purchase-token`. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare → Turnstile → Add site (`mcpro.seitonhome.com`) | Sin ellas Turnstile se omite y solo queda el rate limit. |
| `APP_ENCRYPTION_KEY` | La misma de antes | **No la cambies**: descifra las credenciales de pasarela ya guardadas. |
| `SUPABASE_SERVICE_ROLE_KEY` | Rotar en Supabase → Settings → API (JWT secret) si hubo cualquier señal de incidente en el paso 1 | Si rotas el JWT secret, actualiza también `NEXT_PUBLIC_SUPABASE_ANON_KEY`. |

## 4. Supabase → Authentication

- *Confirm email*: activo.
- *Email OTP Expiration*: 3600 s o menos.
- *Redirect URLs*: agrega `https://mcpro.seitonhome.com/auth/callback` (recuperar contraseña) además de `/portal/callback`.
- *Rate limits*: revisa los valores por defecto.

## 5. Seiton (webhook de Hotmart) — pendiente en el otro repo

Hoy el correo de compra enlaza a `/register` sin token, y eso ya no funciona. En el webhook `self_register` de seiton:

1. `POST https://mcpro.seitonhome.com/api/admin/purchase-token` con cabecera `x-renewal-secret: <MICONSU_RENEWAL_SECRET>` y cuerpo `{"email": "<correo del comprador>", "transaction": "<id de transacción de Hotmart>"}`.
2. Usar el `registerUrl` de la respuesta en el correo al comprador.
3. Si responde 409, la compra ya creó un consultorio: mandar el enlace de `/login`.

## 6. Pasarelas

Pide a cada consultorio con Wompi o Mercado Pago que vuelva a guardar sus credenciales con el *events secret* / *webhook secret*: ahora son obligatorios y los webhooks sin secreto se rechazan.

## 7. Recordatorios

`vercel.json` corre el cron una vez al día (13:00 UTC = 8:00 a. m. Bogotá) y ahora envía todos los recordatorios de las próximas 24 h en esa pasada. No hace falta plan Pro.
