import type { Metadata } from "next";
import { ThemeProvider } from "@/components/themes/theme-provider";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  robots: { index: false, follow: false },
};

export default function RecoverPasswordPage() {
  return (
    <ThemeProvider
      theme="clinico_moderno"
      className="flex min-h-screen items-center justify-center bg-gradient-to-b from-secondary/70 to-background px-4"
    >
      <main className="w-full max-w-[380px] rounded-[20px] border border-black/[0.07] bg-card/95 p-9 shadow-[0_20px_60px_-24px_rgba(20,40,60,0.25)] backdrop-blur-md">
        <div className="mb-6 space-y-2 text-center">
          <h1 className="text-lg font-bold text-foreground">Recupera tu contraseña</h1>
          <p className="text-[13px] text-muted-foreground">Escribe el correo con el que entras al panel y te mandamos un enlace.</p>
        </div>
        <ResetRequestForm />
      </main>
    </ThemeProvider>
  );
}
