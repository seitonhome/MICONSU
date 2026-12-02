-- Prueba de la migración 20261202100000 (correr SOLO en un Supabase local o de
-- staging, nunca en producción). Simula llamadas como usuarios autenticados
-- cambiando el rol de Postgres y los claims del JWT. Todo va dentro de una
-- transacción que se revierte al final: no deja datos.
--
-- Resultado esperado: termina con "OK: privilegios" y sin excepciones.

begin;

-- Usuarios de prueba (el trigger handle_new_user crea los perfiles).
insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-0000000000a1', 'atacante@example.test', '{"role":"super_admin","clinic_id":"00000000-0000-0000-0000-0000000000c1"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'comprador@example.test', '{}');

do $$
declare v_role public.app_role; v_clinic uuid;
begin
  select role, clinic_id into v_role, v_clinic from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';
  if v_role <> 'patient' or v_clinic is not null then
    raise exception 'FALLA H-01: metadatos del registro definieron rol/consultorio (%, %)', v_role, v_clinic;
  end if;
end $$;

-- Token de compra válido para el comprador.
insert into public.purchase_tokens (token_hash, email, hotmart_transaction)
values (encode(sha256(convert_to('token-de-prueba-123456789', 'UTF8')), 'hex'), 'comprador@example.test', 'HP-TEST-1');

-- A partir de aquí, como usuario autenticado "atacante".
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

-- H-02: autoescalada por UPDATE directo.
do $$
begin
  begin
    update public.profiles set role = 'super_admin' where id = auth.uid();
    raise exception 'FALLA H-02: el usuario pudo cambiar su propio rol';
  exception when others then
    if sqlerrm like 'FALLA%' then raise; end if;
  end;
end $$;

-- H-06: crear consultorio sin token, o con el token de otro correo.
do $$
begin
  begin
    perform public.create_clinic_and_assign_owner('X', 'x-test', 'token-de-prueba-123456789');
    raise exception 'FALLA H-06: consultorio creado con token de otro correo';
  exception when others then
    if sqlerrm like 'FALLA%' then raise; end if;
  end;
end $$;

-- H-03: is_super_admin() falso aunque el perfil diga super_admin (no está en la lista).
do $$
begin
  if public.is_super_admin() then raise exception 'FALLA H-03: super_admin sin lista blanca'; end if;
end $$;

-- Camino legítimo: el comprador crea su consultorio con su token.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
do $$
declare v_role public.app_role;
begin
  perform public.create_clinic_and_assign_owner('Consultorio Prueba', 'consultorio-prueba-test', 'token-de-prueba-123456789');
  select role into v_role from public.profiles where id = auth.uid();
  if v_role <> 'clinic_owner' then raise exception 'FALLA: el comprador no quedó como clinic_owner'; end if;
  -- El token ya no sirve una segunda vez.
  begin
    perform public.create_clinic_and_assign_owner('Otro', 'otro-test', 'token-de-prueba-123456789');
    raise exception 'FALLA H-06: token reutilizado';
  exception when others then
    if sqlerrm like 'FALLA%' then raise; end if;
  end;
end $$;

select 'OK: privilegios' as resultado;
rollback;
