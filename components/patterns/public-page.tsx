import Link from "next/link";
import { ChevronRight, Clock, ShieldCheck, Star } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/utils/whatsapp";
import { MODALITY_LABELS } from "@/lib/domain/labels";
import { WhatsAppIcon } from "./whatsapp-icon";
import { cn } from "@/lib/utils";

/**
 * Piezas compartidas por /c/[slug] y /p/[slug] (dirección "Clínico cálido de
 * precisión"): un solo botón principal por vista, servicios como filas
 * clicables y la confianza (reseñas, registro verificado) arriba.
 */

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price: number;
  price_visible: boolean;
  modality: "in_person" | "virtual" | "both";
};

/** Iniciales para el avatar, sin el "Dra." o "Dr." delante. */
export function initials(name: string) {
  return name
    .replace(/^(dra?|lic|psic)\.\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function formatCop(value: number) {
  return `$${Number(value).toLocaleString("es-CO")}`;
}

/** Destino del botón "Reservar cita": directo si hay un solo servicio. */
export function bookingHref(slug: string, services: PublicService[], professionalId?: string) {
  if (services.length === 1) {
    return `/c/${slug}/reservar/${services[0].id}${professionalId ? `?professional=${professionalId}` : ""}`;
  }
  return "#servicios";
}

export function RatingSummary({ ratings, className }: { ratings: number[]; className?: string }) {
  if (ratings.length === 0) return null;
  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  const label = avg.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <p className={cn("inline-flex items-center gap-1.5 text-sm text-foreground", className)}>
      <Star className="size-4 fill-gold text-gold" aria-hidden />
      <span className="font-semibold tabular-nums">{label}</span>
      <span className="text-muted-foreground">
        · {ratings.length} {ratings.length === 1 ? "reseña" : "reseñas"}
      </span>
    </p>
  );
}

export function VerifiedBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-meta font-medium text-success">
      <ShieldCheck className="size-3.5" aria-hidden />
      {children}
    </span>
  );
}

/** Botón secundario de WhatsApp: ícono verde de marca, texto en tinta (8,3:1). */
export function WhatsAppButton({
  phone,
  message,
  label = "Escribir por WhatsApp",
  className,
}: {
  phone: string | null | undefined;
  message?: string;
  label?: string;
  className?: string;
}) {
  const href = buildWhatsAppLink(phone, message);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line-strong/60 bg-card px-5 text-base font-medium text-foreground transition-colors hover:bg-muted",
        className,
      )}
    >
      <WhatsAppIcon className="size-5 text-[#128c4a]" />
      {label}
    </a>
  );
}

export function PrimaryCta({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-control bg-primary px-6 text-base font-semibold text-primary-foreground shadow-card transition-colors hover:bg-primary-hover",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function ServiceRows({
  title,
  services,
  slug,
  professionalId,
}: {
  title?: string;
  services: PublicService[];
  slug: string;
  professionalId?: string;
}) {
  return (
    <div>
      {title && <h3 className="mb-3 text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">{title}</h3>}
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card shadow-card">
        {services.map((s) => (
          <li key={s.id}>
            <Link
              href={`/c/${slug}/reservar/${s.id}${professionalId ? `?professional=${professionalId}` : ""}`}
              className="group flex items-center justify-between gap-4 px-4 py-4 transition-colors hover:bg-primary-soft/60 sm:px-5"
            >
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{s.name}</p>
                {s.description && <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>}
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-meta text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden /> {s.duration_minutes} min
                  </span>
                  <span aria-hidden>·</span>
                  <span>{MODALITY_LABELS[s.modality]}</span>
                  {s.price_visible && s.price > 0 && (
                    <>
                      <span aria-hidden>·</span>
                      <span className="font-medium text-foreground tabular-nums">{formatCop(s.price)}</span>
                    </>
                  )}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-primary">
                Reservar
                <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
