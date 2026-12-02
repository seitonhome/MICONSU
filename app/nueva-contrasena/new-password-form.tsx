"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { setNewPassword, type NewPasswordState } from "./actions";

const initialState: NewPasswordState = {};

export function NewPasswordForm() {
  const [state, formAction, isPending] = useActionState(setNewPassword, initialState);
  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña nueva</Label>
        <PasswordInput
          id="password"
          name="password"
          required
          minLength={8}
          autoComplete="new-password"
          aria-describedby="password-hint"
        />
        <p id="password-hint" className="text-xs text-muted-foreground">
          Mínimo 8 caracteres.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">Repítela</Label>
        <PasswordInput id="confirm" name="confirm" required minLength={8} autoComplete="new-password" />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full font-bold" disabled={isPending}>
        {isPending ? "Guardando..." : "Guardar y entrar"}
      </Button>
    </form>
  );
}
