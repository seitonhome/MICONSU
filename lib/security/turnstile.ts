import "server-only";

/**
 * Verificación de Cloudflare Turnstile en el servidor. El widget del cliente
 * (components/patterns/turnstile-widget.tsx) agrega el campo
 * `cf-turnstile-response` al formulario.
 *
 * Sin TURNSTILE_SECRET_KEY la verificación se omite (desarrollo, o mientras
 * se crean las llaves): el rate limit sigue activo y falla cerrado. Con la
 * llave puesta, cualquier error de red o respuesta inválida rechaza.
 */
export async function verifyTurnstile(formData: FormData, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;

  const token = formData.get("cf-turnstile-response");
  if (typeof token !== "string" || !token) return false;

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "unknown") body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error("Turnstile no respondió", error);
    return false;
  }
}
