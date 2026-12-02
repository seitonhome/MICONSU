import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import type { Database } from "@/lib/supabase/types";

const VALID_VERTICALS = ["medico", "odontologo", "psicologo", "alternativa", "bienestar"] as const;
type VerticalKey = Database["public"]["Tables"]["demo_data_profiles"]["Row"]["vertical_key"];

function isValidVertical(v: string): v is VerticalKey {
  return (VALID_VERTICALS as readonly string[]).includes(v);
}

const VERTICAL_LABELS: Record<string, string> = {
  medico: "Médicos",
  odontologo: "Odontólogos",
  psicologo: "Psicólogos y psiquiatras",
  alternativa: "Medicina alternativa",
  bienestar: "Bienestar",
};

export default async function DemoVerticalPage({ params }: { params: Promise<{ vertical: string }> }) {
  const { vertical } = await params;
  const supabase = await createClient();

  const { data: profile, error: profileError } = isValidVertical(vertical)
    ? await supabase
        .from("demo_data_profiles")
        .select("clinic_id, display_name")
        .eq("vertical_key", vertical)
        .eq("is_active", true)
        .maybeSingle()
    : { data: null, error: null };
  if (profileError) console.error("demo: demo_data_profiles", profileError.message);

  if (!profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p className="text-meta font-medium text-muted-foreground">Mi Consultorio Pro</p>
        <h1 className="max-w-lg font-display text-3xl font-semibold tracking-tight text-balance text-foreground">
          La demo para {VERTICAL_LABELS[vertical]?.toLowerCase() ?? "esta especialidad"} está en camino
        </h1>
        <p className="max-w-md text-muted-foreground">
          {vertical === "alternativa"
            ? "Estamos preparando la demo. Mientras tanto, puedes comprar Mi Consultorio Pro con garantía de 7 días."
            : "Por ahora puedes ver el sistema completo funcionando en nuestra demo de medicina alternativa."}
        </p>
        <div className="flex w-full max-w-md flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
          {/* Sin enlace a sí misma: si la demo de alternativa tampoco existe, no se muestra. */}
          {vertical !== "alternativa" && (
            <Button size="lg" className="whitespace-normal" render={<Link href="/demo/alternativa" />}>
              Ver demo de medicina alternativa
            </Button>
          )}
          <Button
            variant="outline"
            size="lg"
            className="whitespace-normal"
            render={<a href="https://pay.hotmart.com/M107069141P" target="_blank" rel="noopener noreferrer" />}
          >
            Comprar Mi Consultorio Pro
          </Button>
        </div>
      </main>
    );
  }

  const { data: clinic } = await supabase.from("clinics").select("slug").eq("id", profile.clinic_id).single();

  if (clinic) {
    const admin = createAdminClient();
    const requestHeaders = await headers();
    await admin.from("sales_demo_sessions").insert({
      vertical_key: vertical,
      referrer: requestHeaders.get("referer"),
    });
    redirect(`/c/${clinic.slug}`);
  }

  redirect("/");
}
