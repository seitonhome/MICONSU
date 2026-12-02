"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/patterns/turnstile-widget";
import { login, type AuthActionState } from "./actions";

const initialState: AuthActionState = {};

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input id="email" name="email" type="email" placeholder="tu@correo.com" required autoComplete="email" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput id="password" name="password" required autoComplete="current-password" />
        <Link href="/recuperar" className="inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4">
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
      <TurnstileWidget />
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="mt-1 h-11 w-full font-bold" disabled={isPending}>
        {isPending ? "Ingresando..." : "Ingresar"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        ¿Eres paciente?{" "}
        <Link href="/portal/login" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
          Ingresa a tu portal
        </Link>
      </p>
    </form>
  );
}
