import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ThemeProvider } from "@/components/themes/theme-provider";
import { CalendarSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutPortal } from "./[patientId]/actions";

export const metadata: Metadata = {
  title: "Tu portal — Mi Consultorio Pro",
};

export default async function PortalIndexPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/portal/login");

  const { data: patients } = await supabase
    .from("patients")
    .select("id, clinic_id")
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (!patients || patients.length === 0) {
    return (
      <ThemeProvider theme="clinico_moderno" className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <main className="w-full max-w-[420px] rounded-feature border border-line bg-card p-7 text-center shadow-pop sm:p-9">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <CalendarSearch className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight">Todavía no vemos citas con este correo</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Apenas reserves con este correo, tu cita aparece aquí. Si reservaste con otro, entra con ese.
          </p>
          <form action={signOutPortal} className="mt-6">
            <Button type="submit" size="lg" className="w-full">
              Entrar con otro correo
            </Button>
          </form>
        </main>
      </ThemeProvider>
    );
  }

  if (patients.length === 1) {
    redirect(`/portal/${patients[0].id}`);
  }

  const clinicIds = Array.from(new Set(patients.map((p) => p.clinic_id)));
  const { data: clinics } = await supabase.from("clinics").select("id, commercial_name").in("id", clinicIds);
  const clinicById = new Map((clinics ?? []).map((c) => [c.id, c.commercial_name]));

  return (
    <ThemeProvider theme="clinico_moderno" className="min-h-screen bg-background">
      <main className="mx-auto max-w-md space-y-4 px-4 py-16">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Elige tu consultorio</h1>
        <p className="text-sm text-muted-foreground">Tienes historial en más de un consultorio con este correo.</p>
        <div className="space-y-2">
          {patients.map((p) => (
            <Button
              key={p.id}
              variant="outline"
              size="lg"
              className="w-full justify-start"
              render={<Link href={`/portal/${p.id}`} />}
            >
              {clinicById.get(p.clinic_id) ?? "Consultorio"}
            </Button>
          ))}
        </div>
      </main>
    </ThemeProvider>
  );
}
