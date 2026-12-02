import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { CalendarCheck, ExternalLink, Globe, MapPin, Phone, ShieldCheck, Video } from "lucide-react";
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

// Una sola consulta por petición para la página y sus metadatos.
const getPublishedClinic = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("clinics")
    .select("*")
    .eq("slug", slug)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();
  return data;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const clinic = await getPublishedClinic(slug);
  if (!clinic) return { title: "Consultorio no encontrado", robots: { index: false } };
  const description = clinic.description?.slice(0, 160) || `Reserva tu cita en ${clinic.commercial_name} en línea.`;
  return {
    title: { absolute: `${clinic.commercial_name} · Reserva tu cita` },
    description,
    alternates: { canonical: `/c/${clinic.slug}` },
    robots: clinic.is_demo ? { index: false } : undefined,
    openGraph: { title: clinic.commercial_name, description, url: `/c/${clinic.slug}`, type: "website", locale: "es_CO" },
  };
}

export default async function ClinicPublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const clinic = await getPublishedClinic(slug);
  if (!clinic) notFound();

  const [
    { data: branding },
    { data: professionals },
    { data: locations },
    { data: categories },
    { data: services },
    { data: reviewRows },
    { data: verifiedCredentials },
  ] = await Promise.all([
    supabase.from("clinic_branding").select("*").eq("clinic_id", clinic.id).maybeSingle(),
    supabase
      .from("professionals")
      .select("*")
      .eq("clinic_id", clinic.id)
      .eq("is_active", true)
      .is("deleted_at", null),
    supabase
      .from("clinic_locations")
      .select("*")
      .eq("clinic_id", clinic.id)
      .eq("is_active", true)
      .is("deleted_at", null),
    supabase.from("service_categories").select("*").eq("clinic_id", clinic.id).is("deleted_at", null).order("sort_order"),
    supabase
      .from("services")
      .select("*")
      .eq("clinic_id", clinic.id)
      .eq("is_active", true)
      .is("deleted_at", null),
    supabase
      .from("reviews")
      .select("id, rating, comment, status, patient_id, professional_id")
      .eq("clinic_id", clinic.id)
      .in("status", ["approved", "featured"])
      .order("created_at", { ascending: false })
      .limit(8),
    // Mismo filtro público que /p/[slug]: solo credenciales verificadas y visibles.
    supabase
      .from("professional_credentials")
      .select("professional_id")
      .eq("clinic_id", clinic.id)
      .eq("is_public", true)
      .eq("is_verified", true),
  ]);

  const svcs = services ?? [];
  const cats = categories ?? [];
  const uncategorized = svcs.filter((s) => !s.category_id);

  const sortedReviews = [...(reviewRows ?? [])].sort((a, b) => (a.status === b.status ? 0 : a.status === "featured" ? -1 : 1));
  const reviewPatientIds = Array.from(new Set(sortedReviews.map((r) => r.patient_id).filter((id): id is string => Boolean(id))));
  const reviewProfessionalIds = Array.from(new Set(sortedReviews.map((r) => r.professional_id).filter((id): id is string => Boolean(id))));

  // Reseñas son públicas, pero patients no lo es — se resuelve solo el
  // primer nombre con el cliente admin, sin exponer el resto de la ficha.
  const admin = createAdminClient();
  const [{ data: reviewPatients }, { data: reviewProfessionals }] = await Promise.all([
    reviewPatientIds.length > 0
      ? admin.from("patients").select("id, full_name").in("id", reviewPatientIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    reviewProfessionalIds.length > 0
      ? supabase.from("professionals").select("id, full_name").in("id", reviewProfessionalIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ]);
  const reviewPatientNameById = new Map((reviewPatients ?? []).map((p) => [p.id, p.full_name.split(" ")[0]]));
  const reviewProfessionalNameById = new Map((reviewProfessionals ?? []).map((p) => [p.id, p.full_name]));

  const reviews: PublicReview[] = sortedReviews.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    status: r.status as "approved" | "featured",
    patientFirstName: r.patient_id ? (reviewPatientNameById.get(r.patient_id) ?? null) : null,
    professionalName: r.professional_id ? (reviewProfessionalNameById.get(r.professional_id) ?? null) : null,
  }));

  const verifiedByProfessional = new Set((verifiedCredentials ?? []).map((c) => c.professional_id));
  const ctaHref = bookingHref(slug, svcs);
  const whatsappMessage = `Hola, te escribo desde tu página de ${clinic.commercial_name}. Quiero hacerte una pregunta.`;
  const mainLocation = (locations ?? []).find((l) => !l.is_virtual);
  const kicker = [
    clinic.primary_practitioner_type ? PRACTITIONER_TYPE_LABELS[clinic.primary_practitioner_type] : null,
    mainLocation?.city,
  ]
    .filter(Boolean)
    .join(" · ");
  const heroImage = branding?.professional_photo_url || branding?.logo_url;

  return (
    <ThemeProvider
      theme={(branding?.visual_theme as VisualTheme) ?? "clinico_moderno"}
      primaryColor={branding?.primary_color}
      secondaryColor={branding?.secondary_color}
      fontStyle={branding?.font_style}
      className="min-h-screen bg-background text-foreground"
    >
      {branding?.cover_image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.cover_image_url} alt="" className="h-36 w-full object-cover sm:h-52" />
      )}

      <div className="mx-auto grid max-w-6xl gap-x-12 px-4 pb-24 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <header className="pt-8 pb-8 sm:pt-12 lg:pb-10">
          {(heroImage || kicker) && (
            <div className="flex items-center gap-4">
              {heroImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={heroImage}
                  alt=""
                  className={
                    branding?.professional_photo_url
                      ? "size-16 shrink-0 rounded-full object-cover ring-1 ring-line sm:size-20"
                      : "size-16 shrink-0 rounded-card object-cover ring-1 ring-line sm:size-20"
                  }
                />
              )}
              {kicker && <p className="text-meta font-medium tracking-[0.06em] text-muted-foreground uppercase">{kicker}</p>}
            </div>
          )}
          <h1 className="mt-4 font-display text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {clinic.commercial_name}
          </h1>
          <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {clinic.description || "Agenda tu cita en línea, sin llamar."}
          </p>

          {(reviews.length > 0 || verifiedByProfessional.size > 0) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <RatingSummary ratings={reviews.map((r) => r.rating)} />
              {verifiedByProfessional.size > 0 && <VerifiedBadge>Registro profesional verificado</VerifiedBadge>}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row lg:hidden">
            <PrimaryCta href={ctaHref} className="w-full sm:w-auto">
              <CalendarCheck className="size-5" aria-hidden /> Reservar cita
            </PrimaryCta>
            <WhatsAppButton phone={clinic.whatsapp_number} message={whatsappMessage} className="w-full sm:w-auto" />
          </div>
        </header>

        <aside className="hidden lg:row-span-2 lg:block lg:pt-12" aria-label="Reservar">
          <div className="sticky top-6 rounded-feature border border-line bg-card p-6 shadow-card">
            <p className="font-display text-xl font-semibold tracking-tight">Reserva tu cita</p>
            <p className="mt-1 text-sm text-muted-foreground">Eliges el servicio y la hora, y listo.</p>
            <PrimaryCta href={ctaHref} className="mt-5 w-full">
              <CalendarCheck className="size-5" aria-hidden /> Reservar cita
            </PrimaryCta>
            <WhatsAppButton phone={clinic.whatsapp_number} message={whatsappMessage} className="mt-3 w-full" />
            <ContactLines clinic={clinic} location={mainLocation} />
          </div>
        </aside>

        <main className="min-w-0 space-y-12 lg:col-start-1">
          <div className="lg:hidden">
            <ContactLines clinic={clinic} location={mainLocation} />
          </div>

          {reviews.length > 0 && <ReviewList id="resenas" reviews={reviews.slice(0, 2)} />}

          <section id="servicios" aria-labelledby="servicios-title" className="scroll-mt-6">
            <h2 id="servicios-title" className="mb-1 font-display text-xl font-semibold tracking-tight">
              Servicios
            </h2>
            <p className="mb-5 text-sm text-muted-foreground">Toca un servicio para ver los horarios y reservar.</p>
            {svcs.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-strong/50 p-5 text-sm text-muted-foreground">
                Este consultorio todavía no tiene servicios publicados. Escríbele por WhatsApp para agendar.
              </p>
            ) : (
              <div className="space-y-8">
                {cats.map((cat) => {
                  const items = svcs.filter((s) => s.category_id === cat.id);
                  if (items.length === 0) return null;
                  return <ServiceRows key={cat.id} title={cat.name} services={items} slug={slug} />;
                })}
                {uncategorized.length > 0 && (
                  <ServiceRows title={cats.length > 0 ? "Otros servicios" : undefined} services={uncategorized} slug={slug} />
                )}
              </div>
            )}
          </section>

          {professionals && professionals.length > 0 && (
            <section aria-labelledby="equipo-title">
              <h2 id="equipo-title" className="mb-5 font-display text-xl font-semibold tracking-tight">
                Quién te atiende
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {professionals.map((p) => (
                  <Link
                    key={p.id}
                    href={`/p/${p.slug}`}
                    className="flex items-center gap-3 rounded-card border border-line bg-card p-4 shadow-card transition-colors hover:border-primary/40"
                  >
                    <Avatar className="size-12">
                      <AvatarImage src={p.photo_url ?? undefined} alt="" />
                      <AvatarFallback className="bg-primary-soft font-semibold text-primary">{initials(p.full_name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.full_name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {p.specialty_label || PRACTITIONER_TYPE_LABELS[p.practitioner_type]}
                      </p>
                      {verifiedByProfessional.has(p.id) && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success">
                          <ShieldCheck className="size-3.5" aria-hidden /> Registro verificado
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {reviews.length > 2 && <ReviewList reviews={reviews.slice(2)} title="Más reseñas" />}

          {locations && locations.length > 0 && (
            <section aria-labelledby="sedes-title">
              <h2 id="sedes-title" className="mb-5 font-display text-xl font-semibold tracking-tight">
                Dónde atendemos
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {locations.map((loc) => (
                  <li key={loc.id} className="flex items-start gap-3 rounded-card border border-line bg-card p-4">
                    {loc.is_virtual ? (
                      <Video className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    ) : (
                      <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    )}
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-foreground">{loc.name}</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {loc.is_virtual ? "Por videollamada, desde donde estés" : [loc.address, loc.city].filter(Boolean).join(", ")}
                      </p>
                      {loc.google_maps_url && (
                        <a
                          href={loc.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex min-h-11 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Cómo llegar <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="flex flex-col items-center gap-x-6 sm:flex-row sm:justify-center">
            <Link
              href={`/c/${slug}/resena`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4"
            >
              ¿Ya nos visitaste? Cuéntanos cómo te fue
            </Link>
            <Link
              href={`/portal/login?c=${slug}`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4"
            >
              Ver mis citas
            </Link>
          </p>

          {clinic.legal_disclaimer && (
            <p className="rounded-card border border-dashed border-line-strong/50 p-4 text-sm text-muted-foreground">
              {clinic.legal_disclaimer}
            </p>
          )}
        </main>
      </div>

      <WhatsAppFloatingButton phone={clinic.whatsapp_number} message={whatsappMessage} />
    </ThemeProvider>
  );
}

function ContactLines({
  clinic,
  location,
}: {
  clinic: { contact_phone: string | null; website_url: string | null };
  location?: { address: string | null; city: string | null };
}) {
  if (!clinic.contact_phone && !clinic.website_url && !location?.address) return null;
  return (
    <ul className="mt-5 space-y-0.5 border-t border-line pt-3 text-sm text-muted-foreground lg:mt-6">
      {clinic.contact_phone && (
        <li>
          <a
            href={`tel:${clinic.contact_phone.replace(/[^\d+]/g, "")}`}
            className="inline-flex min-h-11 items-center gap-2 hover:text-foreground"
          >
            <Phone className="size-4" aria-hidden /> <span className="tabular-nums">{clinic.contact_phone}</span>
          </a>
        </li>
      )}
      {location?.address && (
        <li className="flex min-h-11 items-center gap-2">
          <MapPin className="size-4 shrink-0" aria-hidden /> {[location.address, location.city].filter(Boolean).join(", ")}
        </li>
      )}
      {clinic.website_url && (
        <li>
          <a
            href={clinic.website_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 hover:text-foreground"
          >
            <Globe className="size-4" aria-hidden /> Sitio web
          </a>
        </li>
      )}
    </ul>
  );
}
