"use server";

import { headers } from "next/headers";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAvailableSlots } from "@/lib/booking/slots";
import { getPaymentProvider } from "@/lib/payments/provider-factory";
import { notifyAppointment } from "@/lib/notifications/notify";
import { checkRateLimit, getClientIp, rateLimitMessage } from "@/lib/security/rate-limit";
import type { Database } from "@/lib/supabase/types";
import { bogotaDateTime } from "@/lib/utils/timezone";
import { publicBookingSchema } from "@/lib/validation/booking";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { ensureDataAuthorization } from "@/lib/booking/data-authorization";

export type BookingActionState = { error?: string; token?: string; checkoutUrl?: string };

export async function fetchSlotsAction(params: {
  clinicId: string;
  professionalId: string;
  durationMinutes: number;
  date: string;
  minAdvanceHours: number;
}): Promise<string[]> {
  const supabase = await createClient();
  return getAvailableSlots(supabase, params);
}

export async function createBookingAction(
  _prev: BookingActionState | undefined,
  formData: FormData,
): Promise<BookingActionState> {
  const admin = createAdminClient();

  const parsed = publicBookingSchema.safeParse({
    clinic_slug: formData.get("clinic_slug"),
    service_id: formData.get("service_id"),
    professional_id: formData.get("professional_id"),
    location_id: formData.get("location_id"),
    date: formData.get("date"),
    time: formData.get("time"),
    modality: formData.get("modality"),
    payment_provider_key: formData.get("payment_provider_key"),
    full_name: formData.get("full_name") ?? "",
    document_number: formData.get("document_number"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Completa todos los campos obligatorios." };
  }
  const {
    clinic_slug: clinicSlug,
    service_id: serviceId,
    professional_id: professionalId,
    location_id: locationId,
    date,
    time,
    modality,
    payment_provider_key: paymentProviderKey,
    full_name: fullName,
    document_number: documentNumber,
    email,
    phone,
  } = parsed.data;
  const acceptedDocumentIds = formData.getAll("accepted_document_ids").map(String);

  const ip = await getClientIp();
  const rate = await checkRateLimit(`booking:ip:${ip}`, { max: 15, windowSeconds: 3600 });
  if (rate !== "ok") {
    return {
      error:
        rate === "limited"
          ? "Demasiados intentos de reserva desde este dispositivo. Espera un momento e intenta de nuevo."
          : rateLimitMessage(rate),
    };
  }
  if (!(await verifyTurnstile(formData, ip))) {
    return { error: "No pudimos verificar que eres una persona. Recarga la página e intenta de nuevo." };
  }

  const { data: clinic } = await admin
    .from("clinics")
    .select("id, is_published")
    .eq("slug", clinicSlug)
    .single();
  if (!clinic || !clinic.is_published) return { error: "Este consultorio no está disponible." };

  const { data: service } = await admin
    .from("services")
    .select("*")
    .eq("id", serviceId)
    .eq("clinic_id", clinic.id)
    .eq("is_active", true)
    .single();
  if (!service) return { error: "Este servicio ya no está disponible." };

  const { data: professional } = await admin
    .from("professionals")
    .select("id")
    .eq("id", professionalId)
    .eq("clinic_id", clinic.id)
    .eq("is_active", true)
    .single();
  if (!professional) return { error: "El profesional seleccionado ya no está disponible." };

  if (locationId) {
    const { data: location } = await admin
      .from("clinic_locations")
      .select("id")
      .eq("id", locationId)
      .eq("clinic_id", clinic.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!location) return { error: "La sede seleccionada ya no está disponible." };
  }

  // Sin autorización de datos no se guarda nada (Ley 1581).
  const authorization = await ensureDataAuthorization(admin, clinic.id);
  if (!authorization.ok) return { error: "No pudimos cargar la autorización de datos. Intenta de nuevo." };

  const { data: requiredDocs } = await admin
    .from("consent_documents")
    .select("id, version")
    .eq("clinic_id", clinic.id)
    .eq("is_active", true)
    .or(`service_id.is.null,service_id.eq.${serviceId}`);

  const requiredIds = (requiredDocs ?? []).map((d) => d.id);
  const missingConsent = requiredIds.some((id) => !acceptedDocumentIds.includes(id));
  if (missingConsent) {
    return { error: "Debes aceptar todas las políticas y consentimientos para continuar." };
  }

  // La hora pedida debe ser una de las que el sistema ofrece: horario del
  // profesional, anticipación mínima, sin choques ni bloqueos.
  const available = await getAvailableSlots(admin, {
    clinicId: clinic.id,
    professionalId,
    durationMinutes: service.duration_minutes,
    date,
    minAdvanceHours: service.min_advance_hours ?? 0,
  });
  if (!available.includes(time)) return { error: "Ese horario ya no está disponible. Elige otro." };

  const startsAt = bogotaDateTime(date, time);
  const endsAt = new Date(startsAt.getTime() + service.duration_minutes * 60000);

  let patientId: string;
  const { data: existingPatient } = email
    ? await admin.from("patients").select("id").eq("clinic_id", clinic.id).eq("email", email).maybeSingle()
    : { data: null };

  if (existingPatient) {
    patientId = existingPatient.id;
  } else {
    const { data: newPatient, error: patientError } = await admin
      .from("patients")
      .insert({
        clinic_id: clinic.id,
        full_name: fullName,
        document_number: documentNumber,
        email,
        phone,
      })
      .select("id")
      .single();
    if (patientError || !newPatient) return { error: "No pudimos registrar tus datos. Intenta de nuevo." };
    patientId = newPatient.id;
  }

  const status: Database["public"]["Enums"]["appointment_status"] = service.requires_payment
    ? paymentProviderKey === "manual_transfer"
      ? "pending_manual_confirmation"
      : "pending_payment"
    : "confirmed";

  const { data: appointment, error: appointmentError } = await admin
    .from("appointments")
    .insert({
      clinic_id: clinic.id,
      patient_id: patientId,
      professional_id: professionalId,
      service_id: serviceId,
      location_id: locationId,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      modality,
      status,
      price: service.price,
      deposit_required: service.deposit_amount ?? 0,
    })
    .select("id, booking_token")
    .single();

  if (appointmentError || !appointment) return { error: "No pudimos crear tu reserva. Intenta de nuevo." };

  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent");

  if (requiredIds.length > 0) {
    const { error: consentError } = await admin.from("consent_records").insert(
      (requiredDocs ?? []).map((doc) => ({
        clinic_id: clinic.id,
        patient_id: patientId,
        document_id: doc.id,
        document_version: doc.version,
        appointment_id: appointment.id,
        acceptance_method: "web_form" as const,
        ip_address: ip !== "unknown" ? ip : null,
        user_agent: userAgent,
      })),
    );
    if (consentError) {
      console.error("consent_records: insert falló", consentError.message);
      await admin.from("appointments").update({ status: "cancelled", cancellation_reason: "Error guardando consentimiento" }).eq("id", appointment.id);
      return { error: "No pudimos guardar tu autorización. Intenta de nuevo." };
    }
  }

  let checkoutUrl: string | undefined;

  if (service.requires_payment) {
    const amount = service.payment_type === "deposit" ? (service.deposit_amount ?? service.price) : service.price;
    let providerRow: Database["public"]["Tables"]["payment_providers"]["Row"] | null = null;
    if (paymentProviderKey) {
      const { data } = await admin
        .from("payment_providers")
        .select("*")
        .eq("clinic_id", clinic.id)
        .eq("provider_key", paymentProviderKey as Database["public"]["Tables"]["payment_providers"]["Row"]["provider_key"])
        .maybeSingle();
      providerRow = data;
    }

    const { data: paymentIntent } = await admin
      .from("payment_intents")
      .insert({
        clinic_id: clinic.id,
        appointment_id: appointment.id,
        patient_id: patientId,
        service_id: serviceId,
        payment_provider_id: providerRow?.id ?? null,
        kind: service.payment_type === "deposit" ? "deposit" : "full",
        amount,
        status: "pending",
      })
      .select("id")
      .single();

    if (providerRow && providerRow.provider_key !== "manual_transfer" && providerRow.provider_key !== "in_person" && paymentIntent) {
      const provider = getPaymentProvider(providerRow);
      if (provider?.createCheckoutSession) {
        const session = await provider.createCheckoutSession({
          reference: paymentIntent.id,
          amount,
          currency: "COP",
          redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL}/reserva/${appointment.booking_token}`,
          customerEmail: email,
          customerFullName: fullName,
        });
        checkoutUrl = session.checkoutUrl;
        await admin.from("payment_intents").update({ checkout_url: checkoutUrl }).eq("id", paymentIntent.id);
      }
    }
  }

  // No bloquea la respuesta si el correo falla; queda registrado en
  // notification_logs para poder diagnosticarlo desde el panel.
  if (!checkoutUrl) {
    await notifyAppointment(admin, appointment.id, "appointment_confirmation");
  }

  return { token: appointment.booking_token, checkoutUrl };
}
