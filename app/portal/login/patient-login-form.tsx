"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/patterns/turnstile-widget";
import { requestPatientLink, type PatientAuthActionState } from "./actions";

const initialState: PatientAuthActionState = {};

export function PatientLoginForm() {
  const [state, formAction, isPending] = useActionState(requestPatientLink, initialState);

  if (state?.sent) {
    return (
      <p role="status" className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground">
        Si ese correo tiene citas reservadas con algún consultorio, te llegará un enlace para entrar. Ábrelo desde este
        mismo dispositivo. Si en unos minutos no ves nada, revisa la carpeta de spam o pídele al consultorio que
        confirme el correo con el que reservaste.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input id="email" name="email" type="email" placeholder="tu@correo.com" required autoComplete="email" />
      </div>
      <TurnstileWidget />
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={isPending}>
        {isPending ? "Enviando enlace..." : "Enviarme mi enlace de acceso"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Sin contraseñas. Te enviamos un enlace seguro de un solo uso a tu correo.
      </p>
    </form>
  );
}
