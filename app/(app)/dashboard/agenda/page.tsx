import Link from "next/link";
import { ChevronLeft, ChevronRight, CalendarPlus } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AppointmentDialog } from "./appointment-dialog";
import { AppointmentActions } from "./appointment-actions";
import { AgendaFilters } from "./agenda-filters";
import { AgendaGrid, type GridAppointment, type GridColumn } from "./agenda-grid";
import { APPOINTMENT_STATUS_LABELS } from "@/lib/domain/labels";
import {
  bogotaDateInputValue,
  bogotaMidnightFromDateString,
  bogotaTimeValue,
  dayOfWeekFromDateString,
} from "@/lib/utils/timezone";
import { cn } from "@/lib/utils";
import { APPOINTMENT_STATUS_BADGE_CLASS, BADGE_OUTLINE } from "@/lib/utils/badge-styles";
import type { Database } from "@/lib/supabase/types";

type Status = Database["public"]["Enums"]["appointment_status"];

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    professional?: string;
    patient?: string;
    status?: string;
    view?: string;
    nueva?: string;
    time?: string;
    for?: string;
  }>;
}) {
  const profile = await requireRole(["clinic_owner", "assistant", "receptionist", "professional"]);
  const supabase = await createClient();
  const params = await searchParams;

  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : bogotaDateInputValue(new Date());
  const professionalFilter = params.professional ?? "";
  const patientFilter = params.patient ?? "";
  const statusFilter = (params.status ?? "") as Status | "";

  // Cuando se filtra por paciente, se muestran todas sus citas (pasadas y
  // futuras) en vez de limitarlo a un solo día — si no, para ver el
  // historial de un paciente había que ir día por día abriendo cita por cita.
  const filteringByPatient = Boolean(patientFilter);
  // Sin vista elegida: cuadrícula por profesional en escritorio y lista en celular.
  const view = (["lista", "dia", "semana"].includes(params.view ?? "") ? params.view : "auto") as
    | "lista"
    | "dia"
    | "semana"
    | "auto";
  const isWeek = view === "semana" && !filteringByPatient;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const dayStart = bogotaMidnightFromDateString(date);
  // Semana de lunes a domingo (Bogotá no tiene horario de verano: 24 h exactas).
  const weekStart = new Date(dayStart.getTime() - ((dayOfWeekFromDateString(date) + 6) % 7) * DAY_MS);
  const rangeStart = isWeek ? weekStart : dayStart;
  const rangeEnd = new Date(rangeStart.getTime() + (isWeek ? 7 : 1) * DAY_MS);
  const stepMs = (isWeek ? 7 : 1) * DAY_MS;
  const prevDate = bogotaDateInputValue(new Date(dayStart.getTime() - stepMs));
  const nextDate = bogotaDateInputValue(new Date(dayStart.getTime() + stepMs));
  const viewParam = view === "auto" ? "" : `&view=${view}`;
  const agendaHref = (extra: string) =>
    `/dashboard/agenda?professional=${professionalFilter}&status=${statusFilter}${extra}`;

  const [{ data: professionals }, { data: services }, { data: locations }, { data: patients }] =
    await Promise.all([
      supabase
        .from("professionals")
        .select("*")
        .eq("clinic_id", profile.clinicId!)
        .is("deleted_at", null)
        .eq("is_active", true),
      supabase
        .from("services")
        .select("*")
        .eq("clinic_id", profile.clinicId!)
        .is("deleted_at", null)
        .eq("is_active", true),
      supabase.from("clinic_locations").select("*").eq("clinic_id", profile.clinicId!).is("deleted_at", null),
      supabase.from("patients").select("*").eq("clinic_id", profile.clinicId!).order("full_name"),
    ]);

  let appointmentsQuery = supabase
    .from("appointments")
    .select("*")
    .eq("clinic_id", profile.clinicId!)
    .is("deleted_at", null);

  if (filteringByPatient) {
    appointmentsQuery = appointmentsQuery.eq("patient_id", patientFilter).order("starts_at", { ascending: false }).limit(100);
  } else {
    appointmentsQuery = appointmentsQuery
      .gte("starts_at", rangeStart.toISOString())
      .lt("starts_at", rangeEnd.toISOString())
      .order("starts_at");
  }

  if (professionalFilter) {
    appointmentsQuery = appointmentsQuery.eq("professional_id", professionalFilter);
  }
  if (statusFilter) {
    appointmentsQuery = appointmentsQuery.eq("status", statusFilter);
  }

  const { data: appointments } = await appointmentsQuery;

  const professionalById = new Map((professionals ?? []).map((p) => [p.id, p]));
  const serviceById = new Map((services ?? []).map((s) => [s.id, s]));
  const patientById = new Map((patients ?? []).map((p) => [p.id, p]));

  const isToday = date === bogotaDateInputValue(new Date());
  // La lista del día muestra todos los estados (incluida canceladas), pero el
  // titular "Hoy tienes X citas" debe coincidir con el mismo criterio que
  // usa Inicio (excluye canceladas/expiradas) para no mostrar dos números
  // distintos del mismo día.
  const activeAppointmentsCount = (appointments ?? []).filter((a) => !["cancelled", "expired"].includes(a.status)).length;

  const todayStr = bogotaDateInputValue(new Date());
  const nowMinutes = (() => {
    const [h, m] = bogotaTimeValue(new Date()).split(":").map(Number);
    return h * 60 + m;
  })();
  const toGrid = (a: NonNullable<typeof appointments>[number]): GridAppointment => ({
    id: a.id,
    startsAt: a.starts_at,
    endsAt: a.ends_at,
    status: a.status,
    title: patientById.get(a.patient_id)?.full_name ?? "Paciente",
    subtitle: `${serviceById.get(a.service_id)?.name ?? "Servicio"}${isWeek ? ` · ${professionalById.get(a.professional_id)?.full_name ?? ""}` : ""}`,
    href: `/dashboard/pacientes/${a.patient_id}`,
  });
  const gridProfessionals = (professionals ?? []).filter((p) => !professionalFilter || p.id === professionalFilter);
  const gridColumns: GridColumn[] = isWeek
    ? Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart.getTime() + i * DAY_MS);
        const dStr = bogotaDateInputValue(d);
        const label = d.toLocaleDateString("es-CO", { timeZone: "America/Bogota", weekday: "short", day: "numeric" });
        return {
          key: dStr,
          label: label.charAt(0).toUpperCase() + label.slice(1),
          isToday: dStr === todayStr,
          newHref: (t: string) => agendaHref(`&view=semana&date=${dStr}&nueva=1&time=${t}`),
          newLabel: (t: string) => `Agendar el ${label} a las ${t}`,
          appointments: (appointments ?? []).filter((a) => bogotaDateInputValue(new Date(a.starts_at)) === dStr).map(toGrid),
        };
      })
    : gridProfessionals.map((p) => ({
        key: p.id,
        label: p.full_name,
        sublabel: p.specialty_label ?? undefined,
        isToday: date === todayStr,
        newHref: (t: string) => `/dashboard/agenda?date=${date}${viewParam}&status=${statusFilter}&professional=${professionalFilter}&nueva=1&time=${t}&for=${p.id}`,
        newLabel: (t: string) => `Agendar a las ${t} con ${p.full_name}`,
        appointments: (appointments ?? []).filter((a) => a.professional_id === p.id).map(toGrid),
      }));
  const weekLabel = `${weekStart.toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short" })} – ${new Date(
    weekStart.getTime() + 6 * DAY_MS,
  ).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short" })}`;
  const views = [
    { key: "lista", label: "Lista" },
    { key: "dia", label: "Día" },
    { key: "semana", label: "Semana" },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Agenda</h1>
          <p className="mt-1 text-muted-foreground">
            {filteringByPatient
              ? `${appointments?.length ?? 0} citas de ${patientById.get(patientFilter)?.full_name ?? "este paciente"}.`
              : isWeek
                ? `Semana del ${weekLabel}: ${activeAppointmentsCount} citas.`
                : isToday
                  ? `Hoy tienes ${activeAppointmentsCount} citas.`
                  : `Citas del ${new Date(dayStart).toLocaleDateString("es-CO", { timeZone: "America/Bogota", weekday: "long", day: "numeric", month: "long" })}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" render={<Link href="/dashboard/lista-espera" />}>
            Lista de espera
          </Button>
          <Button variant="outline" render={<Link href="/dashboard/configuracion/horarios" />}>
            Horarios
          </Button>
          <AppointmentDialog
            professionals={professionals ?? []}
            services={services ?? []}
            patients={patients ?? []}
            locations={locations ?? []}
            defaultDate={date}
            defaultTime={params.time && /^\d{2}:\d{2}$/.test(params.time) ? params.time : undefined}
            defaultProfessionalId={params.for ?? (professionalFilter || undefined)}
            defaultPatientId={patientFilter || undefined}
            defaultOpen={params.nueva === "1"}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <AgendaFilters
          date={date}
          professionalId={professionalFilter}
          patientId={patientFilter}
          status={statusFilter}
          professionals={professionals ?? []}
          patients={patients ?? []}
        />
        {!filteringByPatient && (
          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Vista de la agenda" className="inline-flex rounded-control border border-line bg-card p-0.5">
              {views.map((v) => {
                const active = view === v.key || (view === "auto" && v.key === "dia");
                return (
                  <Link
                    key={v.key}
                    href={agendaHref(`&date=${date}&view=${v.key}`)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium pointer-coarse:h-10",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                      view === "auto" && v.key === "dia" && "max-md:bg-transparent max-md:text-muted-foreground",
                      view === "auto" && v.key === "lista" && "max-md:bg-primary max-md:text-primary-foreground",
                    )}
                  >
                    {v.label}
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" aria-label={isWeek ? "Semana anterior" : "Día anterior"} render={<Link href={agendaHref(`&date=${prevDate}${viewParam}`)} />}>
                <ChevronLeft className="size-4" />
              </Button>
              <Button variant="outline" size="sm" render={<Link href={agendaHref(`&date=${todayStr}${viewParam}`)} />}>
                Hoy
              </Button>
              <Button variant="ghost" size="icon" aria-label={isWeek ? "Semana siguiente" : "Día siguiente"} render={<Link href={agendaHref(`&date=${nextDate}${viewParam}`)} />}>
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {!filteringByPatient && view !== "lista" && gridColumns.length > 0 && (
        <div className={cn(view === "auto" && "hidden md:block")}>
          <AgendaGrid columns={gridColumns} nowMinutes={nowMinutes} />
        </div>
      )}

      <div className={cn((view === "dia" || isWeek) && !filteringByPatient && "hidden", view === "auto" && !filteringByPatient && "md:hidden")}>
      {!appointments || appointments.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong/50 bg-card p-10 text-center">
          <CalendarPlus className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium">
            {filteringByPatient ? "Este paciente no tiene citas registradas." : "No tienes citas para este día."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {filteringByPatient
              ? "Ajusta los filtros para ver otras citas."
              : "Comparte tu link de reserva o activa la lista de espera para llenar espacios libres."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
          {appointments.map((appt) => {
            const professional = professionalById.get(appt.professional_id);
            const service = serviceById.get(appt.service_id);
            const patient = patientById.get(appt.patient_id);
            const time = filteringByPatient
              ? new Date(appt.starts_at).toLocaleString("es-CO", { timeZone: "America/Bogota",
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : new Date(appt.starts_at).toLocaleTimeString("es-CO", { timeZone: "America/Bogota",
                  hour: "2-digit",
                  minute: "2-digit",
                });

            return (
              <li key={appt.id} className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="w-22 shrink-0 text-sm font-bold whitespace-nowrap tabular-nums text-foreground">{time}</span>
                    <Link href={`/dashboard/pacientes/${appt.patient_id}`} className="truncate text-sm font-semibold text-foreground hover:underline">
                      {patient?.full_name ?? "Paciente"}
                    </Link>
                    <Badge variant="outline" className={APPOINTMENT_STATUS_BADGE_CLASS[appt.status] ?? BADGE_OUTLINE}>
                      {APPOINTMENT_STATUS_LABELS[appt.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-meta text-muted-foreground">
                    {service?.name ?? "Servicio"} · {professional?.full_name ?? "Profesional"} ·{" "}
                    {appt.modality === "virtual" ? "Virtual" : "Presencial"}
                  </p>
                </div>
                <AppointmentActions id={appt.id} status={appt.status} />
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </div>
  );
}
