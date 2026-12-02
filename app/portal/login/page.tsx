import type { Metadata } from "next";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { ThemeProvider, type VisualTheme } from "@/components/themes/theme-provider";
import { PatientLoginForm } from "./patient-login-form";

export const metadata: Metadata = {
  title: "Acceso al portal del paciente",
};

/**
 * Si llega ?c=<slug> (enlace desde la página del consultorio), se muestra su
 * marca. Solo se leen datos públicos de un consultorio publicado.
 */
export default async function PatientLoginPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c: slug } = await searchParams;
  let clinic: { commercial_name: string } | null = null;
  let branding: { logo_url: string | null; visual_theme: string; primary_color: string; secondary_color: string } | null = null;

  if (slug && /^[a-z0-9-]{1,80}$/.test(slug)) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("clinics")
      .select("id, commercial_name")
      .eq("slug", slug)
      .eq("is_published", true)
      .is("deleted_at", null)
      .maybeSingle();
    if (data) {
      clinic = data;
      const { data: b } = await supabase
        .from("clinic_branding")
        .select("logo_url, visual_theme, primary_color, secondary_color")
        .eq("clinic_id", data.id)
        .maybeSingle();
      branding = b;
    }
  }

  return (
    <ThemeProvider
      theme={(branding?.visual_theme as VisualTheme) ?? "clinico_moderno"}
      primaryColor={branding?.primary_color}
      secondaryColor={branding?.secondary_color}
      className="flex min-h-screen items-center justify-center bg-background px-4 py-10"
    >
      <main className="w-full max-w-[400px] rounded-feature border border-line bg-card p-7 shadow-pop sm:p-9">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          {branding?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt="" className="size-14 rounded-card object-cover ring-1 ring-line" />
          ) : (
            <Image src="/logo.png" alt="" width={52} height={52} priority className="rounded-xl object-cover" />
          )}
          <div>
            <p className="text-meta font-medium text-muted-foreground">{clinic?.commercial_name ?? "Mi Consultorio Pro"}</p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">Tu portal de paciente</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Entra con el correo que usaste al reservar y verás tus citas, pagos y documentos.
          </p>
        </div>
        <PatientLoginForm />
      </main>
    </ThemeProvider>
  );
}
