import type { Metadata } from "next";
import Link from "next/link";
import { ThemeProvider } from "@/components/themes/theme-provider";
import { findValidPurchaseToken } from "@/lib/auth/purchase-token";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Crea tu consultorio",
  robots: { index: false, follow: false },
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const purchase = await findValidPurchaseToken(t);

  return (
    <ThemeProvider theme="clinico_moderno" className="flex min-h-screen items-center justify-center px-4 py-10">
      <main className="w-full max-w-sm rounded-2xl border bg-background/95 p-8 shadow-lg backdrop-blur-sm">
        {purchase && t ? (
          <>
            <div className="mb-6 text-center">
              <h1 className="text-xl font-semibold">Configura tu consultorio en pocos pasos</h1>
              <p className="text-sm text-muted-foreground">
                Agenda, pagos, pacientes y página pública en un solo sistema.
              </p>
            </div>
            <RegisterForm token={t} email={purchase.email} />
          </>
        ) : (
          <div className="space-y-3 text-center">
            <h1 className="text-xl font-semibold">Este enlace ya no funciona</h1>
            <p className="text-sm text-muted-foreground">
              Para crear tu consultorio necesitas el enlace que te llegó al correo después de la compra. Puede que ya
              lo hayas usado o que haya vencido.
            </p>
            <p className="text-sm text-muted-foreground">
              Si ya creaste tu cuenta,{" "}
              <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
                ingresa aquí
              </Link>
              . Si no, responde al correo de tu compra y te mandamos uno nuevo.
            </p>
          </div>
        )}
      </main>
    </ThemeProvider>
  );
}
