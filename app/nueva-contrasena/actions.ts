"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { newPasswordSchema } from "@/lib/validation/auth";

export type NewPasswordState = { error?: string };

export async function setNewPassword(_prev: NewPasswordState, formData: FormData): Promise<NewPasswordState> {
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "El enlace venció o ya se usó. Pide uno nuevo en Recuperar contraseña." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "Usa una contraseña distinta a la anterior." };
    if (error.code === "weak_password") return { error: "Esa contraseña es muy fácil de adivinar. Prueba con una más larga." };
    console.error("updateUser(password) falló", error.message);
    return { error: "No pudimos guardar la contraseña. Intenta de nuevo." };
  }
  redirect("/dashboard");
}
