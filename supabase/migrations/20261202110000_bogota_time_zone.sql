-- ── Zona horaria: los bloqueos recurrentes se evalúan en hora de Bogotá ──
-- Hasta ahora las citas se guardaban con la hora de pared tratada como UTC
-- (new Date("YYYY-MM-DDTHH:MM") en un servidor UTC), y is_range_blocked
-- comparaba day_of_week/start_time/end_time contra p_starts_at::time en la
-- zona de la sesión (UTC en Supabase). La app ahora guarda el instante real
-- (lib/utils/timezone.ts → bogotaDateTime), así que la comparación de día y
-- hora de un bloqueo recurrente debe hacerse en America/Bogota.
--
-- Datos existentes: las citas creadas antes de este cambio quedaron 5 horas
-- "adelantadas" (09:00 Bogotá guardada como 09:00 UTC = 04:00 Bogotá). Ver
-- docs/aplicar-migraciones-2026-12.md, paso 2, para revisarlas antes de
-- corregirlas: no se corrigen automáticamente aquí.

create or replace function public.is_range_blocked(
  p_professional_id uuid,
  p_clinic_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocked_times bt
    where (bt.professional_id = p_professional_id or bt.professional_id is null)
      and bt.clinic_id = p_clinic_id
      and (
        (
          not bt.is_recurring
          and tstzrange(bt.starts_at, bt.ends_at) && tstzrange(p_starts_at, p_ends_at)
        )
        or
        (
          bt.is_recurring
          and extract(dow from (p_starts_at at time zone 'America/Bogota')) = bt.day_of_week
          and (p_starts_at at time zone 'America/Bogota')::time < bt.end_time
          and (p_ends_at at time zone 'America/Bogota')::time > bt.start_time
          and p_starts_at >= bt.starts_at
          and (bt.recurrence_ends_at is null
               or (p_starts_at at time zone 'America/Bogota')::date <= bt.recurrence_ends_at)
        )
      )
  );
$$;
