import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { CalendarCheck, ChevronLeft, GraduationCap } from "lucide-react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { ThemeProvider, type VisualTheme } from "@/components/themes/theme-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ReviewList, type PublicReview } from "@/components/patterns/review-list";
import { WhatsAppFloatingButton } from "@/components/patterns/whatsapp-floating-button";
import {
  bookingHref,
  initials,
  PrimaryCta,
  RatingSummary,
  ServiceRows,
  VerifiedBadge,
  WhatsAppButton,
} from "@/components/patterns/public-page";
import { PRACTITIONER_TYPE_LABELS } from "@/lib/auth/roles";

// Profesional activo de un consultorio publicado; una consulta por petición.
const getPublicProfessional = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: professional } = await supabase
    .from("professionals")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (!professional) return null;
  const { data: clinic } = await supabase
    .from("clinics")
    .select("*")
    .eq("id", professional.clinic_id)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();
  return clinic ? { professional, clinic } : null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublicProfessional(slug);
  if (!found) return { title: "Profesional no encontrado", robots: { index: false } };
  const { professional, clinic } = found;
  const role = professional.specialty_label || PRACTITIONER_TYPE_LABELS[professional.practitioner_type];
  const description =
    professional.bio?.slice(0, 160) || `${professional.full_name}, ${role} en ${clinic.commercial_name}. Reserva tu cita en línea.`;
  return {
    title: { absolute: `${professional.full_name} · ${clinic.commercial_name}` },
    description,
    alternates: { canonical: `/p/${professional.slug}` },
    robots: clinic.is_demo ? { index: false } : undefined,
    openGraph: {
      title: professional.full_name,
      description,
      url: `/p/${professional.slug}`,
      type: "profile",
      locale: "es_CO",
      images: professional.photo_url ? [professional.photo_url] : undefined,
    },
  };
}

export default async function ProfessionalPublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const found = await getPublicProfessional(slug);
  if (!found) notFound();
  const { professional, clinic } = found;

  const [{ data: branding }, { data: links }, { data: credentials }, { data: reviewRows }] = await Promise.all([
    supabase.from("clinic_branding").select("*").eq("clinic_id", clinic.id).maybeSingle(),
    supabase.from("professional_services").select("service_id").eq("professional_id", professional.id),
    supabase
      .from("professional_credentials")
      .select("*")
      .eq("professional_id", professional.id)
      .eq("is_public", true)
      .eq("is_verified", true),
    supabase
      .from("reviews")
      .select("id, rating, comment, status, patient_id")
      .eq("professional_id", professional.id)
      .in("status", ["approved", "featured"])
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const sortedReviews = [...(reviewRows ?? [])].sort((a, b) => (a.status === b.status ? 0 : a.status === "featured" ? -1 : 1));
  const reviewPatientIds = Array.from(new Set(sortedReviews.map((r) => r.patient_id).filter((id): id is string => Boolean(id))));

  const admin = createAdminClient();
  const { data: reviewPatients } =
    reviewPatientIds.length > 0
      ? await admin.from("patients").select("id, full_name").in("id", reviewPatientIds)
      : { data: [] as { id: string; full_name: string }[] };
  const reviewPatientNameById = new Map((reviewPatients ?? []).map((p) => [p.id, p.full_name.split(" ")[0]]));

  const reviews: PublicReview[] = sortedReviews.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    status: r.status as "approved" | "featured",
    patientFirstName: r.patient_id ? (reviewPatientNameById.get(r.patient_id) ?? null) : null,
    professionalName: null,
  }));

  let servicesQuery = supabase
    .from("services")
    .select("*")
    .eq("clinic_id", clinic.id)
    .eq("is_active", true)
    .is("deleted_at", null);

  const linkedServiceIds = (links ?? []).map((l) => l.service_id);
  if (linkedServiceIds.length > 0) {
    servicesQuery = servicesQuery.in("id", linkedServiceIds);
  }

  const { data: services } = await servicesQuery;
  const svcs = services ?? [];
  const role = professional.specialty_label || PRACTITIONER_TYPE_LABELS[professional.practitioner_type];
  const ctaHref = bookingHref(clinic.slug, svcs, professional.id);
  const whatsappMessage = `Hola, te escribo desde la página de ${professional.full_name} en ${clinic.commercial_name}. Quiero hacerte una pregunta.`;

  return (
    <ThemeProvider
      theme={(branding?.visual_theme as VisualTheme) ?? "clinico_moderno"}
      primaryColor={branding?.primary_color}
      secondaryColor={branding?.secondary_color}
      fontStyle={branding?.font_style}
      className="min-h-screen bg-background text-foreground"
    >
      <div className="mx-auto max-w-3xl px-4 pb-24 sm:px-6">
        <nav className="pt-4" aria-label="Volver">
          <Link
            href={`/c/${clinic.slug}`}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden /> {clinic.commercial_name}
          </Link>
        </nav>

        <header className="pt-4 pb-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Avatar className="size-24 sm:size-28">
              <AvatarImage src={professional.photo_url ?? undefined} alt="" />
              <AvatarFallback className="bg-primary-soft text-2xl font-semibold text-primary">
                {initials(professional.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-meta font-medium tracking-[0.06em] text-muted-foreground uppercase">{role}</p>
              <h1 className="mt-1 font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
                {professional.full_name}
              </h1>
              {(reviews.length > 0 || (credentials ?? []).length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <RatingSummary ratings={reviews.map((r) => r.rating)} />
                  {(credentials ?? []).length > 0 && <VerifiedBadge>Registro verificado</VerifiedBadge>}
                </div>
              )}
            </div>
          </div>

          {professional.bio && (
            <p className="mt-6 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg">{professional.bio}</p>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <PrimaryCta href={ctaHref} className="w-full sm:w-auto">
              <CalendarCheck className="size-5" aria-hidden /> Reservar cita
            </PrimaryCta>
            <WhatsAppButton phone={clinic.whatsapp_number} message={whatsappMessage} className="w-full sm:w-auto" />
          </div>
        </header>

        <main className="space-y-12">
          {credentials && credentials.length > 0 && (
            <section aria-labelledby="formacion-title">
              <h2 id="formacion-title" className="mb-4 font-display text-xl font-semibold tracking-tight">
                Formación y registro
              </h2>
              <ul className="divide-y divide-line rounded-card border border-line bg-card shadow-card">
                {credentials.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                    <GraduationCap className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-foreground">{c.title}</p>
                      {c.issuing_entity && <p className="text-muted-foreground">{c.issuing_entity}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ReviewList reviews={reviews} title="Lo que dicen sus pacientes" />

          <section id="servicios" aria-labelledby="servicios-title" className="scroll-mt-6">
            <h2 id="servicios-title" className="mb-1 font-display text-xl font-semibold tracking-tight">
              Servicios
            </h2>
            <p className="mb-5 text-sm text-muted-foreground">Toca un servicio para ver los horarios y reservar.</p>
            {svcs.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-strong/50 p-5 text-sm text-muted-foreground">
                Todavía no hay servicios publicados. Escribe por WhatsApp para agendar.
              </p>
            ) : (
              <ServiceRows services={svcs} slug={clinic.slug} professionalId={professional.id} />
            )}
          </section>
        </main>
      </div>

      <WhatsAppFloatingButton phone={clinic.whatsapp_number} message={whatsappMessage} />
    </ThemeProvider>
  );
}
