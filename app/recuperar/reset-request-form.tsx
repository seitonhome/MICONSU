"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/patterns/turnstile-widget";
import { requestPasswordReset, type ResetRequestState } from "./actions";

const initialState: ResetRequestState = {};

export function ResetRequestForm() {
  const [state, formAction, isPending] = useActionState(requestPasswordReset, initialState);

  if (state.sent) {
    return (
      <div role="status" className="space-y-4 text-sm">
        <p>Si ese correo tiene una cuenta, te llegará un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.</p>
        <Link href="/login" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
          Volver a ingresar
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input id="email" name="email" type="email" placeholder="tu@correo.com" required autoComplete="email" className="h-11" />
      </div>
      <TurnstileWidget />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full font-bold" disabled={isPending}>
        {isPending ? "Enviando..." : "Enviarme el enlace"}
      </Button>
      <p className="text-center text-xs">
        <Link href="/login" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
          Volver a ingresar
        </Link>
      </p>
    </form>
  );
}
