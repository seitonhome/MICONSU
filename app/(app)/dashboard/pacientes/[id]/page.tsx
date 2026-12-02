import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, ShieldAlert } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PatientDialog } from "../patient-dialog";
import { NotesForm } from "./notes-form";
import { DocumentUploadForm } from "./document-upload-form";
import { APPOINTMENT_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/domain/labels";
import { APPOINTMENT_STATUS_BADGE_CLASS, PAYMENT_STATUS_BADGE_CLASS, BADGE_OUTLINE, BADGE_DESTRUCTIVE } from "@/lib/utils/badge-styles";
import { buildWhatsAppLink } from "@/lib/utils/whatsapp";
import { WhatsAppIcon } from "@/components/patterns/whatsapp-icon";

export default async function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireRole(["clinic_owner", "assistant", "receptionist", "professional"]);
  const supabase = await createClient();

  const { data: patient } = await supabase
    .from("patients")
    .select("*")
    .eq("id", id)
    .eq("clinic_id", profile.clinicId!)
    .is("deleted_at", null)
    .single();

  if (!patient) notFound();

  const { data: clinic } = await supabase.from("clinics").select("commercial_name").eq("id", profile.clinicId!).maybeSingle();
  const whatsappHref = buildWhatsAppLink(
    patient.phone,
    `Hola ${patient.full_name.split(" ")[0]}, te escribimos de ${clinic?.commercial_name ?? "tu consultorio"}.`,
  );

  const [
    { data: appointments },
    { data: paymentIntents },
    { data: consentRecords },
    { data: documents },
  ] = await Promise.all([
    supabase.from("appointments").select("*").eq("patient_id", id).order("starts_at", { ascending: false }),
    supabase.from("payment_intents").select("*").eq("patient_id", id).order("created_at", { ascending: false }),
    supabase.from("consent_records").select("*").eq("patient_id", id).order("accepted_at", { ascending: false }),
    supabase.from("patient_documents").select("*").eq("patient_id", id).is("deleted_at", null).order("created_at", { ascending: false }),
  ]);

  const serviceIds = Array.from(new Set((appointments ?? []).map((a) => a.service_id)));
  const professionalIds = Array.from(new Set((appointments ?? []).map((a) => a.professional_id)));
  const documentIds = Array.from(new Set((consentRecords ?? []).map((c) => c.document_id)));

  const [{ data: services }, { data: professionals }, { data: consentDocs }] = await Promise.all([
    serviceIds.length > 0
      ? supabase.from("services").select("id, name").in("id", serviceIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    professionalIds.length > 0
      ? supabase.from("professionals").select("id, full_name").in("id", professionalIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    documentIds.length > 0
      ? supabase.from("consent_documents").select("id, title").in("id", documentIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  const serviceById = new Map((services ?? []).map((s) => [s.id, s.name]));
  const professionalById = new Map((professionals ?? []).map((p) => [p.id, p.full_name]));
  const consentDocById = new Map((consentDocs ?? []).map((d) => [d.id, d.title]));

  const documentsWithUrls = await Promise.all(
    (documents ?? []).map(async (doc) => {
      const { data } = await supabase.storage.from("clinical-documents").createSignedUrl(doc.file_url, 3600);
      return {
        id: doc.id,
        file_name: doc.file_name,
        created_at: doc.created_at,
        is_clinical: doc.is_clinical,
        signedUrl: data?.signedUrl ?? null,
      };
    }),
  );

  const canManage = profile.role !== "professional";

  // Resumen de arriba: lo que se necesita saber antes de atender o llamar.
  const now = Date.now();
  const dateFmt = (iso: string, withTime = false) =>
    new Date(iso).toLocaleString("es-CO", {
      timeZone: "America/Bogota",
      day: "numeric",
      month: "short",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : { year: "numeric" }),
    });
  const activeStatuses = ["cancelled", "expired", "no_show", "rescheduled"];
  const nextAppt = (appointments ?? [])
    .filter((a) => new Date(a.starts_at).getTime() >= now && !activeStatuses.includes(a.status))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const lastVisit = (appointments ?? []).find((a) => a.status === "completed" && new Date(a.starts_at).getTime() < now);
  const pendingBalance = (paymentIntents ?? [])
    .filter((pi) => ["pending", "pending_confirmation", "manual_review"].includes(pi.status))
    .reduce((sum, pi) => sum + Number(pi.amount), 0);
  const activeConsents = (consentRecords ?? []).filter((c) => !c.revoked_at).length;
  const age = patient.birth_date
    ? Math.floor((now - new Date(`${patient.birth_date}T12:00:00-05:00`).getTime()) / (365.25 * 24 * 3600 * 1000))
    : null;
  const initials = patient.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const summary = [
    {
      label: "Próxima cita",
      value: nextAppt ? dateFmt(nextAppt.starts_at, true) : "Sin agendar",
      hint: nextAppt ? serviceById.get(nextAppt.service_id) : undefined,
    },
    { label: "Última visita", value: lastVisit ? dateFmt(lastVisit.starts_at) : "Ninguna aún" },
    {
      label: "Saldo pendiente",
      value: pendingBalance > 0 ? `$${pendingBalance.toLocaleString("es-CO")}` : "Al día",
      tone: pendingBalance > 0 ? "text-warning" : undefined,
    },
    {
      label: "Consentimientos",
      value: activeConsents > 0 ? `${activeConsents} vigente${activeConsents === 1 ? "" : "s"}` : "Ninguno firmado",
      tone: activeConsents === 0 ? "text-warning" : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" render={<Link href="/dashboard/pacientes" />}>
        <ArrowLeft className="size-4" /> Pacientes
      </Button>

      <section className="rounded-feature border border-line bg-card p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">{patient.full_name}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {[
                  age !== null ? `${age} años` : null,
                  patient.document_number ? `${patient.document_type ?? "Doc."} ${patient.document_number}` : null,
                  patient.phone,
                  patient.email,
                  patient.city,
                  patient.insurance_provider ? `EPS: ${patient.insurance_provider}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Sin datos de contacto"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button render={<Link href={`/dashboard/agenda?nueva=1&patient=${id}`} />}>
              <CalendarPlus className="size-4" />
              Agendar cita
            </Button>
            {whatsappHref && (
              <Button variant="outline" render={<a href={whatsappHref} target="_blank" rel="noopener noreferrer" />}>
                <WhatsAppIcon className="size-4 text-[#128c4a]" />
                WhatsApp
              </Button>
            )}
            {(profile.role === "clinic_owner" || profile.role === "professional") && (
              <Button variant="outline" render={<Link href={`/dashboard/clinico/${id}`} />}>
                <ShieldAlert className="size-4" />
                Historia clínica
              </Button>
            )}
            {canManage && <PatientDialog patient={patient} />}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
          {summary.map((item) => (
            <div key={item.label} className="bg-card px-4 py-3">
              <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
              <dd className={`mt-1 text-base font-semibold tabular-nums ${item.tone ?? "text-foreground"}`}>{item.value}</dd>
              {item.hint && <dd className="truncate text-xs text-muted-foreground">{item.hint}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <Tabs defaultValue="citas">
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="citas">Citas</TabsTrigger>
          <TabsTrigger value="pagos">Pagos</TabsTrigger>
          <TabsTrigger value="consentimientos">Consentimientos</TabsTrigger>
          <TabsTrigger value="documentos">Documentos</TabsTrigger>
          {canManage && <TabsTrigger value="notas">Notas</TabsTrigger>}
        </TabsList>

        <TabsContent value="citas" className="mt-4">
          {!appointments || appointments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin citas todavía.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
              {appointments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{serviceById.get(a.service_id) ?? "Servicio"}</p>
                    <p className="text-xs text-muted-foreground">
                      {dateFmt(a.starts_at, true)} · {professionalById.get(a.professional_id) ?? "Profesional"}
                    </p>
                  </div>
                  <Badge variant="outline" className={APPOINTMENT_STATUS_BADGE_CLASS[a.status] ?? BADGE_OUTLINE}>
                    {APPOINTMENT_STATUS_LABELS[a.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="pagos" className="mt-4">
          {!paymentIntents || paymentIntents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin pagos registrados.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
              {paymentIntents.map((pi) => (
                <li key={pi.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">${Number(pi.amount).toLocaleString("es-CO")}</p>
                    <p className="text-xs text-muted-foreground">
                      {pi.kind === "deposit" ? "Anticipo" : "Pago completo"} · {new Date(pi.created_at).toLocaleDateString("es-CO", { timeZone: "America/Bogota" })}
                    </p>
                  </div>
                  <Badge variant="outline" className={PAYMENT_STATUS_BADGE_CLASS[pi.status] ?? BADGE_OUTLINE}>
                    {PAYMENT_STATUS_LABELS[pi.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="consentimientos" className="mt-4">
          {!consentRecords || consentRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin consentimientos registrados.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
              {consentRecords.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{consentDocById.get(c.document_id) ?? "Documento"}</p>
                    <p className="text-xs text-muted-foreground">
                      Aceptado el {new Date(c.accepted_at).toLocaleString("es-CO")} (v{c.document_version})
                    </p>
                  </div>
                  {c.revoked_at && (
                    <Badge variant="outline" className={BADGE_DESTRUCTIVE}>
                      Retirado el {new Date(c.revoked_at).toLocaleDateString("es-CO", { timeZone: "America/Bogota" })}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="documentos" className="mt-4">
          <DocumentUploadForm patientId={id} documents={documentsWithUrls} />
        </TabsContent>

        {canManage && (
          <TabsContent value="notas" className="mt-4">
            <NotesForm patientId={id} initialNotes={patient.administrative_notes ?? ""} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
