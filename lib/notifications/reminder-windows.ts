import { bogotaStartOfDay } from "../utils/timezone.ts";

const DAY_MS = 24 * 3600000;

/**
 * Ventanas del cron diario de recordatorios (vercel.json: 13:00 UTC = 8:00 a. m.
 * Bogotá, compatible con el plan Hobby). En cada pasada:
 * - "today": citas de hoy (hora de Bogotá) que aún no empiezan → recordatorio del día.
 * - "tomorrow": citas de mañana (día calendario de Bogotá) → recordatorio de 24 h.
 * notifyAppointment es idempotente por cita + plantilla, así que repetir la
 * pasada el mismo día no duplica correos.
 */
export function reminderWindows(now: Date = new Date()) {
  const todayStart = bogotaStartOfDay(now);
  const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);
  const dayAfterStart = new Date(todayStart.getTime() + 2 * DAY_MS);
  return {
    today: { from: now, to: tomorrowStart },
    tomorrow: { from: tomorrowStart, to: dayAfterStart },
  };
}
