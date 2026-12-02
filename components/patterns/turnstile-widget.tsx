"use client";

import Script from "next/script";

/**
 * Widget de Cloudflare Turnstile. Se renderiza solo si existe
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY; dentro de un <form> agrega el campo oculto
 * `cf-turnstile-response` que verifica lib/security/turnstile.ts.
 */
export function TurnstileWidget() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return null;

  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" async defer />
      <div className="cf-turnstile" data-sitekey={siteKey} data-language="es" data-size="flexible" />
    </>
  );
}
