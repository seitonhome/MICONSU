import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { notifyAppointment } from "@/lib/notifications/notify";
import { reminderWindows } from "@/lib/notifications/reminder-windows";
import { safeEqual } from "@/lib/security/safe-equal";

const ACTIVE_STATUSES = ["confirmed", "paid", "pending_manual_confirmation"] as const;

/**
 * Job diario de recordatorios (vercel.json, 8:00 a. m. Bogotá). Envía el
 * recordatorio de 24 h a las citas de mañana y el del día a las de hoy que aún
 * no empiezan. Ver lib/notifications/reminder-windows.ts.
 */
export async function GET(request: NextRequest) {
  // Falla cerrado: sin CRON_SECRET nadie puede dispararlo.
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || !safeEqual(authHeader, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const admin = createAdminClient();
  const windows = reminderWindows(new Date());
  const jobs = [
    { templateKey: "appointment_reminder_24h" as const, range: windows.tomorrow },
    { templateKey: "appointment_reminder_2h" as const, range: windows.today },
  ];

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of jobs) {
    const { data: appointments, error } = await admin
      .from("appointments")
      .select("id")
      .in("status", ACTIVE_STATUSES)
      .is("deleted_at", null)
      .gte("starts_at", job.range.from.toISOString())
      .lt("starts_at", job.range.to.toISOString());
    if (error) {
      console.error("cron reminders: consulta falló", error.message);
      return NextResponse.json({ ok: false, error: "No se pudieron leer las citas." }, { status: 500 });
    }

    for (const appointment of appointments ?? []) {
      const result = await notifyAppointment(admin, appointment.id, job.templateKey);
      if (result.skipped) skipped += 1;
      else if (result.ok) sent += 1;
      else failed += 1;
    }
  }

  return NextResponse.json({ ok: true, sent, skipped, failed });
}
