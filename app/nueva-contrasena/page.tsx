import type { Metadata } from "next";
import Link from "next/link";
import { ThemeProvider } from "@/components/themes/theme-provider";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = {
  title: "Nueva contraseña",
  robots: { index: false, follow: false },
};

export default async function NewPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <ThemeProvider
      theme="clinico_moderno"
      className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary/70 to-background px-4"
    >
      <main className="w-full max-w-[380px] rounded-[20px] border border-black/[0.07] bg-card/95 p-9 shadow-[0_20px_60px_-24px_rgba(20,40,60,0.25)] backdrop-blur-md">
        <h1 className="mb-6 text-center text-lg font-bold text-foreground">Crea tu contraseña nueva</h1>
        {user ? (
          <NewPasswordForm />
        ) : (
          <div className="space-y-4 text-center text-sm">
            <p>Este enlace venció o ya se usó.</p>
            <Link href="/recuperar" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
              Pedir un enlace nuevo
            </Link>
          </div>
        )}
      </main>
    </ThemeProvider>
  );
}
