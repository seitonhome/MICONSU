-- ── Seguridad: cierre de escaladas de privilegios (auditoría 2026-12-02) ──
-- H-01: handle_new_user() copiaba role/clinic_id desde raw_user_meta_data,
--       que decide quien se registra con la clave anon (pública).
-- H-02: prevent_self_privilege_escalation() dejaba pasar cualquier cambio de
--       rol/consultorio cuando old.clinic_id era null (fix de 20260804120000).
-- H-03: super_admin/support_agent dependían solo de profiles.role; un owner
--       podía convertir a su staff en super_admin.
-- H-06: create_clinic_and_assign_owner() la podía llamar cualquier usuario
--       autenticado sin consultorio (licencia anual gratis). Ahora exige un
--       token de compra de un solo uso emitido por el webhook de Hotmart.
--
-- Reglas que quedan:
-- * Todo usuario nuevo nace 'patient' y sin consultorio.
-- * role/clinic_id solo cambian dentro de una función security definer que
--   marca app.privileged, por service_role/postgres, por un super_admin de la
--   lista blanca, o por un owner moviendo a su staff entre roles de staff.
-- * super_admin y support_agent existen solo si están en platform_admins
--   (lista blanca sin políticas RLS: se edita solo desde el SQL Editor).

-- ── Lista blanca de equipo de plataforma ───────────────────────────────

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'super_admin'
    check (role in ('super_admin', 'support_agent')),
  note text,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
-- Sin políticas a propósito: ni anon ni authenticated la leen ni la escriben.
revoke all on table public.platform_admins from anon, authenticated;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid() and role = 'super_admin'
  );
$$;

-- current_role() falla cerrado: un perfil que dice super_admin/support_agent
-- pero no está en la lista blanca se trata como 'patient' en todas las
-- políticas que ya usan current_role().
create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p.role in ('super_admin', 'support_agent')
      and not exists (
        select 1 from public.platform_admins a
        where a.user_id = p.id and a.role = p.role
      )
    then 'patient'::public.app_role
    else p.role
  end
  from public.profiles p
  where p.id = auth.uid();
$$;

-- ── Alta de usuarios: nunca confiar en metadatos del cliente ──────────

alter table public.profiles alter column role set default 'patient';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, clinic_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'patient',
    null
  );
  return new;
end;
$$;

-- ── Cambios de rol/consultorio: bloqueados salvo camino autorizado ─────

create or replace function public.prevent_self_privilege_escalation()
returns trigger
language plpgsql
as $$
begin
  if new.role is not distinct from old.role
     and new.clinic_id is not distinct from old.clinic_id then
    return new;
  end if;

  -- Funciones security definer autorizadas (create_clinic_and_assign_owner).
  if coalesce(current_setting('app.privileged', true), '') = 'on' then
    return new;
  end if;

  -- SQL Editor / service_role (el trigger corre con el rol de quien llama).
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if public.is_super_admin() then
    return new;
  end if;

  -- Owner moviendo a alguien de su staff entre roles de staff, sin sacarlo
  -- del consultorio ni darle rol de owner o de plataforma.
  if public.current_role() = 'clinic_owner'
     and old.id <> auth.uid()
     and old.clinic_id = public.current_clinic_id()
     and new.clinic_id is not distinct from old.clinic_id
     and old.role in ('professional', 'assistant', 'receptionist', 'finance_user')
     and new.role in ('professional', 'assistant', 'receptionist', 'finance_user') then
    return new;
  end if;

  raise exception 'Cambio de rol o consultorio no permitido.';
end;
$$;

drop policy if exists "profiles_owner_manage_staff" on public.profiles;
create policy "profiles_owner_manage_staff" on public.profiles
  for update using (
    public.current_role() = 'clinic_owner'
    and clinic_id = public.current_clinic_id()
    and id <> auth.uid()
  ) with check (
    clinic_id = public.current_clinic_id()
    and role in ('professional', 'assistant', 'receptionist', 'finance_user')
  );

-- ── Tokens de compra (Hotmart → /register?t=...) ───────────────────────
-- Se guarda solo el hash SHA-256 del token; el token en claro solo viaja en
-- el correo al comprador. Sin políticas RLS: solo service_role lo toca.

create table if not exists public.purchase_tokens (
  token_hash text primary key,
  email text not null,
  hotmart_transaction text unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_purchase_tokens_email on public.purchase_tokens (lower(email));

alter table public.purchase_tokens enable row level security;
revoke all on table public.purchase_tokens from anon, authenticated;

-- La versión sin token queda retirada: era la puerta a la licencia gratis.
drop function if exists public.create_clinic_and_assign_owner(text, text);

create or replace function public.create_clinic_and_assign_owner(
  p_commercial_name text,
  p_slug text,
  p_token text
)
returns public.clinics
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clinic public.clinics;
  v_support_plan_id uuid;
  v_module public.module_key;
  v_email text;
  v_token_hash text;
begin
  if auth.uid() is null then
    raise exception 'Se requiere sesión activa.';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid() and clinic_id is not null) then
    raise exception 'El usuario ya pertenece a un consultorio.';
  end if;

  select email into v_email from auth.users where id = auth.uid();

  -- Consume el token (si algo falla más abajo, la transacción lo revierte).
  update public.purchase_tokens
  set used_at = now(), used_by = auth.uid()
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and used_at is null
    and expires_at > now()
    and lower(email) = lower(v_email)
  returning token_hash into v_token_hash;

  if v_token_hash is null then
    raise exception 'Compra no válida o enlace vencido.' using errcode = 'P0001', hint = 'purchase_token';
  end if;

  insert into public.clinics (commercial_name, slug)
  values (p_commercial_name, p_slug)
  returning * into v_clinic;

  perform set_config('app.privileged', 'on', true);
  update public.profiles
  set clinic_id = v_clinic.id, role = 'clinic_owner'
  where id = auth.uid();
  perform set_config('app.privileged', 'off', true);

  insert into public.clinic_branding (clinic_id)
  values (v_clinic.id);

  insert into public.licenses (
    clinic_id, license_type, professionals_allowed, locations_allowed, status, purchased_at, ends_at
  ) values (
    v_clinic.id, 'centro', 50, 20, 'active', now(), now() + interval '1 year'
  );

  select id into v_support_plan_id from public.support_plans where plan_key = 'centro';
  if v_support_plan_id is not null then
    insert into public.support_subscriptions (clinic_id, support_plan_id, status, started_at, ends_at)
    values (v_clinic.id, v_support_plan_id, 'active', current_date, (current_date + interval '1 year')::date);
  end if;

  for v_module in select unnest(enum_range(null::public.module_key)) loop
    insert into public.enabled_modules (clinic_id, module_key, is_active, activated_at)
    values (v_clinic.id, v_module, true, now())
    on conflict (clinic_id, module_key) do nothing;
  end loop;

  return v_clinic;
end;
$$;

revoke all on function public.create_clinic_and_assign_owner(text, text, text) from public, anon;
grant execute on function public.create_clinic_and_assign_owner(text, text, text) to authenticated;

-- ── Storage: tipos de archivo permitidos (H-15) ───────────────────────
-- branding es público: solo imágenes rasterizadas (nada de SVG ni HTML).
update storage.buckets
set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'],
    file_size_limit = 5242880
where id = 'branding';

-- clinical-documents guarda documentos de pacientes (15 MB en la app) y la
-- biblioteca de recursos (audio/video hasta 25 MB): el bucket usa el mayor.
update storage.buckets
set allowed_mime_types = array[
      'application/pdf',
      'image/png', 'image/jpeg', 'image/webp',
      'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav',
      'video/mp4', 'video/quicktime',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    ],
    file_size_limit = 26214400
where id = 'clinical-documents';
