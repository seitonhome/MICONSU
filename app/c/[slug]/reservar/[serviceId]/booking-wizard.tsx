"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Loader2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/patterns/turnstile-widget";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { fetchSlotsAction, createBookingAction, type BookingActionState } from "./actions";
import { PRACTITIONER_TYPE_LABELS } from "@/lib/auth/roles";
import type { Database } from "@/lib/supabase/types";

type Service = Database["public"]["Tables"]["services"]["Row"];
type Professional = Database["public"]["Tables"]["professionals"]["Row"];
type Location = Database["public"]["Tables"]["clinic_locations"]["Row"];
type ConsentDoc = Database["public"]["Tables"]["consent_documents"]["Row"];
type PaymentProvider = Database["public"]["Views"]["payment_providers_public"]["Row"];

const initialState: BookingActionState = {};

// Fecha elegida en el calendario (medianoche local del navegador): se usan sus
// componentes locales; toISOString() la corría al día siguiente desde las 7 p. m.
const STEP_LABELS: Record<string, string> = {
  professional: "Profesional",
  datetime: "Fecha y hora",
  data: "Tus datos",
  consent: "Autorización",
  payment: "Pago",
  review: "Confirmar",
};

// Fecha del calendario (local del navegador), sin zona: es un día, no un instante.
function formatLongDate(d: Date) {
  return d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
}

function toDateInputValue(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function BookingWizard({
  clinicSlug,
  clinicId,
  service,
  professionals,
  locations,
  consentDocuments,
  paymentProviders,
  manualTransferInstructions,
  preselectedProfessionalId,
}: {
  clinicSlug: string;
  clinicId: string;
  service: Service;
  professionals: Professional[];
  locations: Location[];
  consentDocuments: ConsentDoc[];
  paymentProviders: PaymentProvider[];
  manualTransferInstructions: string | null;
  preselectedProfessionalId?: string;
}) {
  const router = useRouter();
  const needsProfessionalStep = professionals.length > 1;
  const [step, setStep] = useState(0);

  const [professionalId, setProfessionalId] = useState(
    preselectedProfessionalId ?? professionals[0]?.id ?? "",
  );
  const [modality, setModality] = useState<"in_person" | "virtual">(
    service.modality === "virtual" ? "virtual" : "in_person",
  );
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [date, setDate] = useState<Date>(new Date());
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, startSlotsTransition] = useTransition();

  const [fullName, setFullName] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [acceptedDocs, setAcceptedDocs] = useState<string[]>([]);
  const [paymentProviderKey, setPaymentProviderKey] = useState(paymentProviders[0]?.provider_key ?? "");

  const [state, formAction, isPending] = useActionState(createBookingAction, initialState);

  useEffect(() => {
    if (state?.checkoutUrl) {
      window.location.href = state.checkoutUrl;
    } else if (state?.token) {
      router.push(`/reserva/${state.token}`);
    }
  }, [state, router]);

  useEffect(() => {
    if (!professionalId) return;
    startSlotsTransition(async () => {
      const result = await fetchSlotsAction({
        clinicId,
        professionalId,
        durationMinutes: service.duration_minutes,
        date: toDateInputValue(date),
        minAdvanceHours: service.min_advance_hours,
      });
      setSlots(result);
      setTime((prev) => (result.includes(prev) ? prev : ""));
    });
  }, [professionalId, date, clinicId, service.duration_minutes, service.min_advance_hours]);

  const allDocsAccepted = useMemo(
    () => consentDocuments.every((d) => acceptedDocs.includes(d.id)),
    [consentDocuments, acceptedDocs],
  );

  const steps = [
    needsProfessionalStep ? "professional" : null,
    "datetime",
    "data",
    consentDocuments.length > 0 ? "consent" : null,
    service.requires_payment ? "payment" : null,
    "review",
  ].filter(Boolean) as string[];

  const currentKey = steps[step] ?? steps[0];
  const currentIndex = Math.max(steps.indexOf(currentKey), 0);
  const selectedProfessional = professionals.find((p) => p.id === professionalId);
  const showPrice = service.price_visible && service.price > 0;
  const stepHeading = "font-display text-2xl font-semibold tracking-tight";

  function goNext() {
    setStep((s) => Math.min(s + 1, steps.length - 1));
  }
  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-meta font-medium text-muted-foreground" aria-live="polite">
          Paso {currentIndex + 1} de {steps.length} · {STEP_LABELS[currentKey]}
        </p>
        <div className="mt-2 flex gap-1.5" aria-hidden>
          {steps.map((k, i) => (
            <span key={k} className={`h-1.5 flex-1 rounded-full ${i <= currentIndex ? "bg-primary" : "bg-line"}`} />
          ))}
        </div>
      </div>

      <section aria-label="Resumen de tu reserva" className="rounded-card border border-line bg-card p-4 shadow-card sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-meta text-muted-foreground">Estás reservando</p>
            <p className="font-semibold text-foreground">{service.name}</p>
          </div>
          {showPrice && (
            <p className="shrink-0 font-semibold text-foreground tabular-nums">${Number(service.price).toLocaleString("es-CO")}</p>
          )}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-3 text-meta text-muted-foreground">
          <li className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden /> {service.duration_minutes} min · {modality === "virtual" ? "Virtual" : "Presencial"}
          </li>
          {selectedProfessional && (currentKey !== "professional" || !needsProfessionalStep) && (
            <li className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5" aria-hidden /> {selectedProfessional.full_name}
            </li>
          )}
          {time && (
            <li className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <CalendarDays className="size-3.5" aria-hidden /> <span className="first-letter:uppercase">{formatLongDate(date)}</span> · {time}
            </li>
          )}
        </ul>
      </section>

      {currentKey === "professional" && (
        <div className="space-y-4">
          <h1 className={stepHeading}>¿Con quién quieres tu cita?</h1>
          <div className="grid gap-3">
            {professionals.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setProfessionalId(p.id);
                  goNext();
                }}
                className="flex min-h-16 flex-col justify-center rounded-card border border-line bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary-soft/50"
              >
                <p className="font-semibold">{p.full_name}</p>
                <p className="text-sm text-muted-foreground">
                  {p.specialty_label || PRACTITIONER_TYPE_LABELS[p.practitioner_type]}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {currentKey === "datetime" && (
        <div className="space-y-4">
          <h1 className={stepHeading}>Elige el día y la hora</h1>
          {(service.modality === "both" || locations.length > 0) && (
            <div className="flex gap-2">
              {service.modality !== "virtual" && (
                <Button type="button" className="h-11 px-4" variant={modality === "in_person" ? "default" : "outline"} onClick={() => setModality("in_person")}>
                  Presencial
                </Button>
              )}
              {service.modality !== "in_person" && (
                <Button type="button" className="h-11 px-4" variant={modality === "virtual" ? "default" : "outline"} onClick={() => setModality("virtual")}>
                  Virtual
                </Button>
              )}
            </div>
          )}
          {modality === "in_person" && locations.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {locations.map((l) => (
                <Button
                  key={l.id}
                  type="button"
                  className="h-11 px-4"
                  variant={locationId === l.id ? "default" : "outline"}
                  onClick={() => setLocationId(l.id)}
                >
                  {l.name}
                </Button>
              ))}
            </div>
          )}
          <Calendar
            mode="single"
            selected={date}
            onSelect={(d) => d && setDate(d)}
            disabled={{ before: new Date() }}
            className="mx-auto rounded-card border border-line bg-card sm:mx-0"
          />
          <div>
            {loadingSlots ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Buscando horarios…
              </p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay horarios disponibles ese día. Prueba otra fecha.</p>
            ) : (
              <div role="group" aria-label={`Horarios del ${formatLongDate(date)}`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    className="h-11 text-base tabular-nums"
                    aria-pressed={time === s}
                    variant={time === s ? "default" : "outline"}
                    onClick={() => setTime(s)}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-between gap-3 border-t border-line pt-4">
            {needsProfessionalStep && (
              <Button type="button" size="lg" variant="outline" onClick={goBack}>
                <ChevronLeft className="size-4" /> Atrás
              </Button>
            )}
            <Button type="button" size="lg" disabled={!time} onClick={goNext} className="ml-auto">
              Continuar <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {currentKey === "data" && (
        <div className="space-y-4">
          <h1 className={stepHeading}>Tus datos</h1>
          <p className="text-sm text-muted-foreground">Los usamos solo para tu cita y para avisarte si algo cambia.</p>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="full_name">Nombre completo</Label>
              <Input id="full_name" name="name" autoComplete="name" autoCapitalize="words" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="document_number">Documento (opcional)</Label>
              <Input id="document_number" inputMode="numeric" autoComplete="off" value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                name="email"
                inputMode="email"
                autoComplete="email"
                aria-describedby="email-hint"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <p id="email-hint" className="text-xs text-muted-foreground">
                Ahí te mandamos la confirmación y el enlace para cambiar o cancelar la cita. Si no lo escribes, no te llega nada.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Celular</Label>
              <Input id="phone" name="tel" type="tel" inputMode="tel" autoComplete="tel" aria-describedby="phone-hint" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              <p id="phone-hint" className="text-xs text-muted-foreground">
                Por si el consultorio necesita avisarte algo de tu cita.
              </p>
            </div>
          </div>
          <div className="flex justify-between gap-3 border-t border-line pt-4">
            <Button type="button" size="lg" variant="outline" onClick={goBack}>
              <ChevronLeft className="size-4" /> Atrás
            </Button>
            <Button type="button" size="lg" disabled={!fullName || !phone} onClick={goNext}>
              Continuar <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {currentKey === "consent" && (
        <div className="space-y-4">
          <h1 className={stepHeading}>Antes de confirmar</h1>
          <ul className="space-y-3">
            {consentDocuments.map((doc) => (
              <li key={doc.id} className="rounded-card border border-line bg-card p-4">
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <Checkbox
                    checked={acceptedDocs.includes(doc.id)}
                    onCheckedChange={(checked) =>
                      setAcceptedDocs((prev) => (checked ? [...prev, doc.id] : prev.filter((id) => id !== doc.id)))
                    }
                  />
                  <span>
                    <span className="font-semibold">{doc.title}</span>
                    <span className="mt-1 block text-meta leading-relaxed text-muted-foreground">{doc.body}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex justify-between gap-3 border-t border-line pt-4">
            <Button type="button" size="lg" variant="outline" onClick={goBack}>
              <ChevronLeft className="size-4" /> Atrás
            </Button>
            <Button type="button" size="lg" disabled={!allDocsAccepted} onClick={goNext}>
              Continuar <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {currentKey === "payment" && (
        <div className="space-y-4">
          <h1 className={stepHeading}>¿Cómo quieres pagar?</h1>
          {paymentProviders.length === 0 ? (
            <p className="rounded-card border border-dashed border-line-strong/50 p-4 text-sm text-muted-foreground">
              El consultorio coordinará contigo el pago de este servicio después de confirmar tu reserva.
            </p>
          ) : (
            <div className="space-y-2">
              {paymentProviders.map((p) => (
                <label
                  key={p.id}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-card border border-line bg-card px-4 py-3 text-sm font-medium has-checked:border-primary has-checked:bg-primary-soft/60"
                >
                  <input
                    type="radio"
                    name="payment_choice"
                    checked={paymentProviderKey === p.provider_key}
                    onChange={() => setPaymentProviderKey(p.provider_key)}
                    className="size-4 accent-primary"
                  />
                  {p.display_name}
                </label>
              ))}
              {paymentProviderKey === "manual_transfer" && manualTransferInstructions && (
                <p className="rounded-card bg-muted p-3 text-meta text-muted-foreground">{manualTransferInstructions}</p>
              )}
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-line pt-4">
            <Button type="button" size="lg" variant="outline" onClick={goBack}>
              <ChevronLeft className="size-4" /> Atrás
            </Button>
            <Button type="button" size="lg" onClick={goNext}>
              Continuar <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {currentKey === "review" && (
        <form action={formAction} className="space-y-4">
          <h1 className={stepHeading}>Revisa y confirma</h1>
          <dl className="divide-y divide-line rounded-card border border-line bg-card text-sm">
            {[
              ["Servicio", service.name],
              ["Día y hora", `${formatLongDate(date)} · ${time}`],
              ["Con", selectedProfessional?.full_name],
              ["Modalidad", modality === "virtual" ? "Virtual" : "Presencial"],
              ["A nombre de", fullName],
              ["Valor", showPrice ? `$${Number(service.price).toLocaleString("es-CO")}` : null],
            ]
              .filter(([, v]) => Boolean(v))
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium text-foreground tabular-nums first-letter:uppercase">{v}</dd>
                </div>
              ))}
          </dl>

          <input type="hidden" name="clinic_slug" value={clinicSlug} />
          <input type="hidden" name="service_id" value={service.id} />
          <input type="hidden" name="professional_id" value={professionalId} />
          <input type="hidden" name="location_id" value={locationId} />
          <input type="hidden" name="date" value={toDateInputValue(date)} />
          <input type="hidden" name="time" value={time} />
          <input type="hidden" name="modality" value={modality} />
          <input type="hidden" name="full_name" value={fullName} />
          <input type="hidden" name="document_number" value={documentNumber} />
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="phone" value={phone} />
          <input type="hidden" name="payment_provider_key" value={paymentProviderKey} />
          {acceptedDocs.map((id) => (
            <input key={id} type="hidden" name="accepted_document_ids" value={id} />
          ))}

          <TurnstileWidget />
          {state?.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}

          <div className="flex justify-between gap-3 border-t border-line pt-4">
            <Button type="button" size="lg" variant="outline" onClick={goBack}>
              <ChevronLeft className="size-4" /> Atrás
            </Button>
            <Button type="submit" size="lg" disabled={isPending}>
              {isPending ? "Confirmando…" : "Confirmar reserva"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
