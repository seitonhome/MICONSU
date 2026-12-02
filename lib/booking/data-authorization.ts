import "server-only";
import type { createAdminClient } from "@/lib/supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

const AUTHORIZATION_TYPES = ["data_authorization", "privacy_policy", "sensitive_data_authorization"] as const;

/** Texto base de la plataforma (Ley 1581 de 2012, art. 6 y 12). Pendiente de revisión legal. */
export function platformDataAuthorizationText(clinic: {
  commercial_name: string;
  contact_email: string | null;
  contact_phone: string | null;
}) {
  const contact = clinic.contact_email ?? clinic.contact_phone ?? "los datos de contacto del consultorio";
  return {
    title: "Autorización para el tratamiento de tus datos",
    body:
      `Autorizo a ${clinic.commercial_name} a usar mis datos personales (nombre, documento, correo, teléfono y la ` +
      `información de mis citas y pagos) para agendar, atenderme, cobrar y enviarme recordatorios. ` +
      `Algunos de estos datos, como los de salud, son sensibles: entregarlos es voluntario y solo se usan para ` +
      `atenderme. Puedo pedir en cualquier momento conocer, corregir o borrar mis datos, o retirar esta ` +
      `autorización, escribiendo a ${contact}. (Ley 1581 de 2012)`,
  };
}

/**
 * La reserva nunca recoge datos sin autorización: si el consultorio no tiene
 * activo un documento general de tratamiento de datos, se le crea uno con el
 * texto de la plataforma (el consultorio puede editarlo después en
 * Consentimientos). Se llama tanto al mostrar el asistente como al guardar la
 * reserva, así que no se puede saltar enviando el formulario a mano.
 */
export async function ensureDataAuthorization(admin: Admin, clinicId: string): Promise<{ ok: boolean }> {
  const { data: existing, error } = await admin
    .from("consent_documents")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .is("service_id", null)
    .in("document_type", [...AUTHORIZATION_TYPES])
    .limit(1);
  if (error) {
    console.error("ensureDataAuthorization: lectura falló", error.message);
    return { ok: false };
  }
  if (existing && existing.length > 0) return { ok: true };

  const { data: clinic } = await admin
    .from("clinics")
    .select("commercial_name, contact_email, contact_phone")
    .eq("id", clinicId)
    .single();
  if (!clinic) return { ok: false };

  const { error: insertError } = await admin.from("consent_documents").insert({
    clinic_id: clinicId,
    document_type: "data_authorization",
    ...platformDataAuthorizationText(clinic),
  });
  if (insertError) {
    console.error("ensureDataAuthorization: no se pudo crear el documento", insertError.message);
    return { ok: false };
  }
  return { ok: true };
}
