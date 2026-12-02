// Clases de color semánticas para <Badge variant="outline" className={...}>,
// según el rediseño visual (design_handoff_visual_redesign/README.md):
// primary = confirmado/en curso/configurado, accent = activo/completado/
// aprobado, outline = pendiente/inactivo/sin configurar, destructive =
// cancelado/no-show/rechazado.
//
// Diciembre 2026 ("Clínico cálido de precisión"): un color por estado, con
// tokens que pasan AA sobre su fondo suave (contrastes en rediseno.md).
export const BADGE_PRIMARY = "border-transparent bg-primary-soft text-primary";
export const BADGE_ACCENT = "border-transparent bg-success-soft text-success";
export const BADGE_OUTLINE = "border-line-strong/50 text-muted-foreground";
export const BADGE_DESTRUCTIVE = "border-transparent bg-danger-soft text-danger";
export const BADGE_WARNING = "border-transparent bg-warning-soft text-warning";
export const BADGE_INFO = "border-transparent bg-info-soft text-info";

// Compartido entre la lista de tickets y el detalle de ticket, para que el
// mismo estado se vea del mismo color sin importar desde dónde se mire.
export const TICKET_STATUS_BADGE_CLASS: Record<string, string> = {
  open: BADGE_OUTLINE,
  in_review: BADGE_PRIMARY,
  waiting_client: BADGE_PRIMARY,
  in_progress: BADGE_PRIMARY,
  resolved: BADGE_ACCENT,
  closed: BADGE_OUTLINE,
  escalated: BADGE_DESTRUCTIVE,
};

// Compartido entre Agenda y la ficha del paciente (pestaña Citas).
export const APPOINTMENT_STATUS_BADGE_CLASS: Record<string, string> = {
  requested: BADGE_WARNING,
  pending_payment: BADGE_WARNING,
  pending_manual_confirmation: BADGE_WARNING,
  confirmed: BADGE_PRIMARY,
  paid: BADGE_PRIMARY,
  checked_in: BADGE_INFO,
  in_progress: BADGE_INFO,
  completed: BADGE_ACCENT,
  cancelled: BADGE_DESTRUCTIVE,
  no_show: BADGE_DESTRUCTIVE,
  rescheduled: BADGE_WARNING,
  expired: BADGE_DESTRUCTIVE,
};

// Bloques de la cuadrícula de la agenda: mismo tono que el badge, con borde
// izquierdo del color fuerte.
export const APPOINTMENT_STATUS_BLOCK_CLASS: Record<string, string> = {
  requested: "border-l-warning bg-warning-soft",
  pending_payment: "border-l-warning bg-warning-soft",
  pending_manual_confirmation: "border-l-warning bg-warning-soft",
  confirmed: "border-l-primary bg-primary-soft",
  paid: "border-l-primary bg-primary-soft",
  checked_in: "border-l-info bg-info-soft",
  in_progress: "border-l-info bg-info-soft",
  completed: "border-l-success bg-success-soft",
  cancelled: "border-l-danger bg-danger-soft line-through decoration-danger/60",
  no_show: "border-l-danger bg-danger-soft",
  rescheduled: "border-l-warning bg-warning-soft",
  expired: "border-l-danger bg-danger-soft line-through decoration-danger/60",
};

// Compartido en la ficha del paciente (pestaña Pagos) y el portal.
export const PAYMENT_STATUS_BADGE_CLASS: Record<string, string> = {
  pending: BADGE_OUTLINE,
  pending_confirmation: BADGE_OUTLINE,
  manual_review: BADGE_OUTLINE,
  approved: BADGE_ACCENT,
  rejected: BADGE_DESTRUCTIVE,
  cancelled: BADGE_DESTRUCTIVE,
  expired: BADGE_DESTRUCTIVE,
  failed: BADGE_DESTRUCTIVE,
  refunded: BADGE_PRIMARY,
  partially_refunded: BADGE_PRIMARY,
};
