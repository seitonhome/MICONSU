import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { MapPin, Phone, MessageCircle, Globe } from "lucide-react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { ThemeProvider, type VisualTheme } from "@/components/themes/theme-provider";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ReviewList, type PublicReview } from "@/components/patterns/review-list";
import { WhatsAppFloatingButton } from "@/components/patterns/whatsapp-floating-button";
import { PRACTITIONER_TYPE_LABELS } from "@/lib/auth/roles";
import { MODALITY_LABELS } from "@/lib/domain/labels";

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

  const [{ data: branding }, { data: professionals }, { data: locations }, { data: categories }, { data: services }, { data: reviewRows }] =
    await Promise.all([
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

  return (
    <ThemeProvider
      theme={(branding?.visual_theme as VisualTheme) ?? "clinico_moderno"}
      primaryColor={branding?.primary_color}
      secondaryColor={branding?.secondary_color}
      fontStyle={branding?.font_style}
      className="min-h-screen bg-background"
    >
      <header className="border-b bg-background">
        {branding?.cover_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={branding.cover_image_url} alt="" className="h-40 w-full object-cover sm:h-56" />
        )}
        <div className="mx-auto max-w-3xl px-4 py-10 text-center">
          {branding?.professional_photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.professional_photo_url}
              alt={clinic.commercial_name}
              className="mx-auto mb-4 size-24 rounded-full border-4 border-background object-cover shadow-sm"
            />
          ) : (
            branding?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={branding.logo_url} alt={clinic.commercial_name} className="mx-auto mb-4 size-20 rounded-2xl object-cover" />
            )
          )}
          <h1 className="text-3xl font-semibold tracking-tight">{clinic.commercial_name}</h1>
          {clinic.description && <p className="mt-3 text-muted-foreground">{clinic.description}</p>}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground">
            {clinic.contact_phone && (
              <a href={`tel:${clinic.contact_phone.replace(/[^\d+]/g, "")}`} className="flex min-h-11 items-center gap-1 hover:text-foreground">
                <Phone className="size-4" /> {clinic.contact_phone}
              </a>
            )}
            {clinic.whatsapp_number && (
              <a
                href={`https://wa.me/${clinic.whatsapp_number.replace(/\D/g, "")}`}
                target="_blank"
                className="flex items-center gap-1 hover:text-foreground"
              >
                <MessageCircle className="size-4" /> WhatsApp
              </a>
            )}
            {clinic.website_url && (
              <a href={clinic.website_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground">
                <Globe className="size-4" /> Sitio web
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-12 px-4 py-10">
        {professionals && professionals.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Nuestro equipo</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {professionals.map((p) => (
                <Link
                  key={p.id}
                  href={`/p/${p.slug}`}
                  className="flex items-center gap-3 rounded-xl border p-4 transition-colors hover:border-primary"
                >
                  <Avatar className="size-12">
                    <AvatarImage src={p.photo_url ?? undefined} alt={p.full_name} />
                    <AvatarFallback>{p.full_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.full_name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {p.specialty_label || PRACTITIONER_TYPE_LABELS[p.practitioner_type]}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-4 text-lg font-semibold">Servicios</h2>
          {svcs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Este consultorio aún no tiene servicios publicados.</p>
          ) : (
            <div className="space-y-8">
              {cats.map((cat) => {
                const items = svcs.filter((s) => s.category_id === cat.id);
                if (items.length === 0) return null;
                return <ServiceList key={cat.id} title={cat.name} services={items} slug={slug} />;
              })}
              {uncategorized.length > 0 && <ServiceList title="Otros servicios" services={uncategorized} slug={slug} />}
            </div>
          )}
        </section>

        {locations && locations.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">Sedes</h2>
            <ul className="space-y-3">
              {locations.map((loc) => (
                <li key={loc.id} className="flex items-start gap-2 text-sm">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium">{loc.name}</p>
                    <p className="text-muted-foreground">
                      {loc.is_virtual ? "Modalidad virtual" : [loc.address, loc.city].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ReviewList reviews={reviews} />

        <section className="text-center">
          <Link href={`/c/${slug}/resena`} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            ¿Ya nos visitaste? Déjanos tu reseña
          </Link>
        </section>

        {clinic.legal_disclaimer && (
          <section className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            {clinic.legal_disclaimer}
          </section>
        )}
      </main>

      <WhatsAppFloatingButton
        phone={clinic.whatsapp_number}
        message={`Hola, te escribo desde tu página de ${clinic.commercial_name}. Quiero hacerte una pregunta.`}
      />
    </ThemeProvider>
  );
}

function ServiceList({
  title,
  services,
  slug,
}: {
  title: string;
  services: {
    id: string;
    name: string;
    description: string | null;
    duration_minutes: number;
    price: number;
    price_visible: boolean;
    modality: "in_person" | "virtual" | "both";
  }[];
  slug: string;
}) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <ul className="divide-y rounded-xl border">
        {services.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-4 px-4 py-4">
            <div className="min-w-0">
              <p className="font-medium">{s.name}</p>
              {s.description && <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {s.duration_minutes} min · {MODALITY_LABELS[s.modality]}
                {s.price_visible && s.price > 0 ? ` · $${Number(s.price).toLocaleString("es-CO")}` : ""}
              </p>
            </div>
            <Button render={<Link href={`/c/${slug}/reservar/${s.id}`} />} className="shrink-0">
              Reservar
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
