import Link from "next/link";
import { cn } from "@/lib/utils";
import { bogotaTimeValue } from "@/lib/utils/timezone";
import { APPOINTMENT_STATUS_LABELS } from "@/lib/domain/labels";
import { APPOINTMENT_STATUS_BLOCK_CLASS } from "@/lib/utils/badge-styles";
import type { Database } from "@/lib/supabase/types";

type Status = Database["public"]["Enums"]["appointment_status"];

export type GridAppointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: Status;
  title: string;
  subtitle: string;
  href: string;
};

export type GridColumn = {
  key: string;
  label: string;
  sublabel?: string;
  isToday?: boolean;
  /** Enlace para crear una cita al tocar un hueco; recibe "HH:MM". */
  newHref: (time: string) => string;
  newLabel: (time: string) => string;
  appointments: GridAppointment[];
};

const HOUR_PX = 80;

function minutesOf(date: Date) {
  const [h, m] = bogotaTimeValue(date).split(":").map(Number);
  return h * 60 + m;
}

/**
 * Cuadrícula horas × columnas (profesionales en Día, días en Semana). Cada
 * bloque lleva el color de su estado; los huecos de 30 min son enlaces para
 * agendar ahí mismo (fuera del orden de tabulación: el botón "Nueva cita"
 * es la vía accesible por teclado).
 */
export function AgendaGrid({ columns, nowMinutes }: { columns: GridColumn[]; nowMinutes: number }) {
  const all = columns.flatMap((c) => c.appointments);
  const startHour = Math.min(7, ...all.map((a) => Math.floor(minutesOf(new Date(a.startsAt)) / 60)));
  const endHour = Math.max(19, ...all.map((a) => Math.ceil(minutesOf(new Date(a.endsAt)) / 60)));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = hours.length * HOUR_PX;
  const top = (min: number) => ((min - startHour * 60) / 60) * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-card border border-line bg-card shadow-card">
      <div className="grid min-w-max" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(9.5rem, 1fr))` }}>
        <div className="sticky left-0 z-20 border-b border-line bg-card" />
        {columns.map((c) => (
          <div key={c.key} className="border-b border-l border-line px-3 py-2.5">
            <p className={cn("truncate text-sm font-semibold", c.isToday ? "text-primary" : "text-foreground")}>{c.label}</p>
            {c.sublabel && <p className="truncate text-xs text-muted-foreground">{c.sublabel}</p>}
          </div>
        ))}

        <div className="sticky left-0 z-20 bg-card" style={{ height }}>
          {hours.map((h) => (
            <p
              key={h}
              className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums"
              style={{ top: top(h * 60) }}
            >
              {h > startHour ? `${String(h).padStart(2, "0")}:00` : ""}
            </p>
          ))}
        </div>

        {columns.map((c) => (
          <div key={c.key} className="relative border-l border-line" style={{ height }}>
            {hours.flatMap((h) =>
              [0, 30].map((m) => {
                const time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
                return (
                  <Link
                    key={time}
                    href={c.newHref(time)}
                    tabIndex={-1}
                    aria-label={c.newLabel(time)}
                    className={cn(
                      "absolute inset-x-0 block hover:bg-primary-soft/60",
                      m === 0 ? "border-t border-line" : "border-t border-dashed border-line/70",
                    )}
                    style={{ top: top(h * 60 + m), height: HOUR_PX / 2 }}
                  />
                );
              }),
            )}

            {c.appointments.map((a) => {
              const start = minutesOf(new Date(a.startsAt));
              const end = Math.max(minutesOf(new Date(a.endsAt)), start + 15);
              const blockHeight = ((end - start) / 60) * HOUR_PX - 2;
              const time = bogotaTimeValue(new Date(a.startsAt));
              return (
                <Link
                  key={a.id}
                  href={a.href}
                  title={`${time} · ${a.title} · ${a.subtitle} · ${APPOINTMENT_STATUS_LABELS[a.status]}`}
                  className={cn(
                    "absolute inset-x-1 z-10 overflow-hidden rounded-control border-l-4 px-2 py-1 text-left shadow-sm transition-shadow hover:shadow-card",
                    APPOINTMENT_STATUS_BLOCK_CLASS[a.status] ?? "border-l-line-strong bg-muted",
                  )}
                  style={{ top: top(start) + 1, height: blockHeight }}
                >
                  <p className="truncate text-xs font-semibold text-foreground">
                    <span className="tabular-nums">{time}</span> · {a.title}
                  </p>
                  {blockHeight >= 38 && <p className="truncate text-xs text-foreground">{a.subtitle}</p>}
                  <span className="sr-only">{APPOINTMENT_STATUS_LABELS[a.status]}</span>
                </Link>
              );
            })}

            {c.isToday && nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60 && (
              <div className="pointer-events-none absolute inset-x-0 z-20" style={{ top: top(nowMinutes) }} aria-hidden>
                <div className="relative h-0.5 bg-danger">
                  <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
