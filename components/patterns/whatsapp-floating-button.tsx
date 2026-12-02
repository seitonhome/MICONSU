import { buildWhatsAppLink } from "@/lib/utils/whatsapp";
import { WhatsAppIcon } from "./whatsapp-icon";

/**
 * Verde de marca de WhatsApp fijo (no el --primary del tema del consultorio)
 * a propósito: el reconocimiento visual del botón depende de ese color
 * específico — un botón "correcto para el branding" pero de otro color deja
 * de leerse como "acá se abre WhatsApp" a primera vista. El ícono va en
 * tinta (#14212b, 8,3:1 sobre el verde): blanco daba 1,98:1.
 */
export function WhatsAppFloatingButton({ phone, message }: { phone: string | null | undefined; message?: string }) {
  const href = buildWhatsAppLink(phone, message);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contactar por WhatsApp"
      className="fixed right-4 bottom-4 z-50 flex size-14 items-center justify-center rounded-full bg-whatsapp text-[#14212b] shadow-pop ring-1 ring-black/10 transition-colors hover:bg-[#1fbe5b] sm:right-6 sm:bottom-6"
    >
      <WhatsAppIcon className="size-7" />
    </a>
  );
}
