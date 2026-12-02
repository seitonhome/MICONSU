"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/patterns/turnstile-widget";
import { register } from "./actions";
import type { AuthActionState } from "@/app/login/actions";

const initialState: AuthActionState = {};

export function RegisterForm({ token, email }: { token: string; email: string }) {
  const [state, formAction, isPending] = useActionState(register, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-2">
        <Label htmlFor="fullName">Tu nombre completo</Label>
        <Input id="fullName" name="fullName" placeholder="Ej. Mariana Duarte" required autoComplete="name" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="clinicName">Nombre de tu consultorio</Label>
        <Input id="clinicName" name="clinicName" placeholder="Ej. Sanación Integral" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input id="email" name="email" type="email" value={email} readOnly required autoComplete="email" aria-describedby="email-hint" />
        <p id="email-hint" className="text-xs text-muted-foreground">Es el correo de tu compra.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" aria-describedby="password-hint" />
        <p id="password-hint" className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
      </div>
      <TurnstileWidget />
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={isPending}>
        {isPending ? "Creando tu consultorio..." : "Crear mi consultorio"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tienes una cuenta?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Ingresa aquí
        </Link>
      </p>
    </form>
  );
}
