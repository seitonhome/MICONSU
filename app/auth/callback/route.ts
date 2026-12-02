import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Solo rutas internas conocidas: evita redirecciones abiertas con ?next=.
const ALLOWED_NEXT = new Set(["/nueva-contrasena", "/dashboard"]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "";
  const next = ALLOWED_NEXT.has(nextParam) ? nextParam : "/dashboard";

  if (!code) return NextResponse.redirect(`${origin}/recuperar`);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/nueva-contrasena`);

  return NextResponse.redirect(`${origin}${next}`);
}
