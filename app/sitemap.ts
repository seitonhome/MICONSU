import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/server";

const BASE = process.env.NEXT_PUBLIC_APP_URL || "https://mcpro.seitonhome.com";

export const revalidate = 3600;

// Solo páginas públicas reales: consultorios publicados (sin demos) y sus profesionales activos.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const admin = createAdminClient();
  const { data: clinics, error } = await admin
    .from("clinics")
    .select("id, slug, updated_at")
    .eq("is_published", true)
    .eq("is_demo", false)
    .is("deleted_at", null);
  if (error) {
    console.error("sitemap: consultorios", error.message);
    return [];
  }
  const ids = (clinics ?? []).map((c) => c.id);
  const { data: pros } = ids.length
    ? await admin
        .from("professionals")
        .select("slug, updated_at")
        .in("clinic_id", ids)
        .eq("is_active", true)
        .is("deleted_at", null)
    : { data: [] };

  return [
    ...(clinics ?? []).map((c) => ({ url: `${BASE}/c/${c.slug}`, lastModified: c.updated_at })),
    ...(pros ?? []).map((p) => ({ url: `${BASE}/p/${p.slug}`, lastModified: p.updated_at })),
  ];
}
