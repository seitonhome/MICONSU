import type { CSSProperties } from "react";
import { contrastTextColor } from "@/lib/utils/contrast-color";

export const VISUAL_THEMES = [
  "clinico_moderno",
  "bienestar_premium",
  "integrativo",
  "terapeutico_emocional",
  "odontologico_premium",
  "personalizado",
] as const;

export type VisualTheme = (typeof VISUAL_THEMES)[number];

export const VISUAL_THEME_LABELS: Record<VisualTheme, string> = {
  clinico_moderno: "Clínico Moderno",
  bienestar_premium: "Bienestar Premium",
  integrativo: "Integrativo",
  terapeutico_emocional: "Terapéutico Emocional",
  odontologico_premium: "Odontológico Premium",
  personalizado: "Personalizado",
};

export const FONT_STYLES = ["default", "serif", "mono"] as const;
export type FontStyle = (typeof FONT_STYLES)[number];

/**
 * Lo que se ofrece al consultorio. El texto siempre va en Geist; solo cambian
 * los titulares de las páginas públicas. "serif" es un valor heredado que
 * equivale a "default"; "mono" ya no pone la página en monoespaciada: deja
 * los titulares en Geist.
 */
export const PICKABLE_FONT_STYLES = ["default", "mono"] as const satisfies readonly FontStyle[];

export const FONT_STYLE_LABELS: Record<FontStyle, string> = {
  default: "Clásica: títulos con serifa",
  serif: "Clásica: títulos con serifa",
  mono: "Moderna: sin serifa",
};

/**
 * Coloca data-theme en un contenedor para activar las variables CSS del tema
 * (ver app/globals.css). Para "personalizado" inyecta primary/secondary de
 * la clínica directamente como variables inline, sin bloque fijo en CSS.
 */
export function ThemeProvider({
  theme,
  primaryColor,
  secondaryColor,
  fontStyle,
  className,
  children,
}: {
  theme: VisualTheme;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  fontStyle?: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  const customStyle: CSSProperties & Record<string, string | undefined> = {};

  if (theme === "personalizado") {
    if (primaryColor) {
      customStyle["--primary"] = primaryColor;
      customStyle["--ring"] = primaryColor;
      customStyle["--primary-foreground"] = contrastTextColor(primaryColor);
    }
    if (secondaryColor) {
      customStyle["--secondary"] = secondaryColor;
      customStyle["--secondary-foreground"] = contrastTextColor(secondaryColor);
    }
  }

  // data-font="default" (ver globals.css) pone --font-display en Geist.
  const sansTitles = fontStyle === "mono";

  return (
    <div data-theme={theme} data-font={sansTitles ? "default" : undefined} style={customStyle} className={className}>
      {children}
    </div>
  );
}
