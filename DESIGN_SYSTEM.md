# Sistema de diseño de Mi Consultorio Pro

Dirección vigente desde diciembre de 2026: **«Clínico cálido de precisión»**. Es un producto de salud, así que se ve sereno y exacto (cifras alineadas, estados claros) y a la vez cálido (lienzo marfil, títulos con serifa en lo que ve el paciente). La guía completa y su porqué están en `auditorias/2026-12-02/miconsu/diseno.md` (fuera del repo). Este archivo describe lo que hay en el código.

## 1. Principios

- **Una acción principal por pantalla.** En la página pública es «Reservar cita»; en la ficha del paciente, «Agendar cita»; en el panel, «Nueva cita» (siempre visible en la barra lateral y, en celular, en el botón + de la cabecera). WhatsApp siempre es secundario.
- **Tokens, no valores sueltos.** Colores, radios, sombras, alturas de control y tamaños de texto salen de `app/globals.css`. Si necesitas un valor nuevo, agrégalo como token.
- **Celular primero.** Todo se verifica a 360, 390, 768, 1024 y 1440 px, sin scroll horizontal. Los controles miden 40 px con mouse y 44 px en pantallas táctiles (`--control-h`, `pointer-coarse:`).
- **Vocabulario según la práctica.** Por ejemplo, «sesión» en vez de «cita» para psicología (`DEFAULT_LABELS_BY_PRACTITIONER_TYPE` en `lib/auth/roles.ts`).

## 2. Tokens (`app/globals.css`)

### Color del producto (`:root` y tema `clinico_moderno`)

| Token | Valor | Uso |
|---|---|---|
| `--background` | `#f7f7f4` | Lienzo marfil de todas las pantallas |
| `--card` | `#ffffff` | Tarjetas, barra lateral, controles |
| `--foreground` | `#14212b` | Texto (tinta) |
| `--muted-foreground` | `#5c6b77` | Texto secundario |
| `--primary` / `--primary-hover` / `--primary-soft` | `#1a4f5e` / `#143f4b` / `#e6f0f1` | Petróleo: acción principal, hover, fondos suaves |
| `--line` / `--line-strong` | `#e3e8ec` / `#7d8c98` | Divisores (decorativos) / bordes de controles (3:1) |
| `--success`, `--warning`, `--danger`, `--info` (+ `-soft`) | `#1e7a52`, `#a15c07`, `#b42318`, `#1d5fa8` | Estados, siempre texto fuerte sobre su fondo suave |
| `--gold` / `--gold-soft` | `#8a6420` / `#f6eedd` | Destacados: estrellas, reseña destacada |
| `--color-whatsapp` | `#25d366` | Solo el botón flotante, con texto tinta |

En Tailwind: `bg-primary-soft`, `text-success`, `border-line`, `bg-gold-soft`, etc. Los temas de cada consultorio (`[data-theme]`) solo cambian primario, acento, gráficos y línea; `--primary-soft` y `--primary-hover` se derivan del primario con `color-mix` en un bloque genérico `[data-theme]`, así también funcionan con el tema «personalizado».

### Forma, profundidad y texto

| Token | Valor | Clase |
|---|---|---|
| `--radius-control` | 10 px | `rounded-control` (botones, campos) |
| `--radius-card` | 16 px | `rounded-card` |
| `--radius-feature` | 20 px | `rounded-feature` (cabeceras, tarjetas destacadas) |
| `--shadow-card` / `--shadow-pop` | sombras tintadas con la tinta | `shadow-card` / `shadow-pop` |
| `--control-h` | 2.5rem, 2.75rem en táctil | `h-(--control-h)` |
| `--text-meta` | 13 px | `text-meta` (metadatos) |
| `--text-kpi` | 36 px | `text-kpi` (cifras grandes, siempre con `tabular-nums`) |

## 3. Tipografía

- **Geist** (sans, `next/font`) para todo el producto. Las cifras van con `tabular-nums`.
- **Fraunces** (serifa, `next/font/google`, autoalojada: no requiere cambiar la CSP) solo como `font-display` en lo que ve el paciente: títulos de `/c/[slug]`, `/p/[slug]`, el asistente de reserva, el portal y la demo.
- El consultorio elige en Configuración > Marca entre «Clásica: títulos con serifa» (por defecto) y «Moderna: sin serifa». La segunda pone `data-font="default"`, que cambia `--display-face` a Geist. Nunca definas una variable de fuente que se referencie a sí misma (ver `AGENTS.md`).

## 4. Componentes

Base shadcn/ui sobre Tailwind 4 en `components/ui/` (ya con los tokens: botón, input, select, textarea, tabs, calendar en español con celdas de 44 px en táctil). Patrones propios en `components/patterns/`:

- `public-page.tsx`: `PrimaryCta`, `WhatsAppButton`, `RatingSummary`, `VerifiedBadge`, `ServiceRows` y utilidades (`bookingHref`, `formatCop`, `initials`) de las páginas públicas.
- `review-list.tsx`: reseñas con cita, estrellas en oro y reseña destacada.
- `dashboard-shell.tsx`: barra lateral agrupada, «Nueva cita», «Ver mi página pública» y la rama móvil con `Sheet` (no la quites).
- `app/(app)/dashboard/agenda/agenda-grid.tsx`: cuadrícula horas × columnas (profesionales en Día, días en Semana).
- Estados de cita: `lib/utils/badge-styles.ts` define un color por estado para badges (`APPOINTMENT_STATUS_BADGE_CLASS`) y bloques de la agenda (`APPOINTMENT_STATUS_BLOCK_CLASS`): pendiente ámbar, confirmada petróleo, en curso azul, completada verde, cancelada o no asistió rojo.

## 5. Los temas visuales

`components/themes/theme-provider.tsx` pone `data-theme` en un contenedor (enum `visual_theme` de `clinic_branding`). Primarios medidos con texto blanco: clínico moderno `#1a4f5e` 9,04:1; bienestar `oklch(0.47 0.07 135)` 6,27:1; integrativo `oklch(0.5 0.11 162)` 5,35:1; terapéutico `oklch(0.48 0.13 275)` 6,38:1; odontológico `oklch(0.5 0.09 225)` 5,52:1. «Personalizado» toma `primary_color` de la base y calcula el texto con `contrastTextColor()` (`lib/utils/contrast-color.ts`).

## 6. Accesibilidad

- Contraste AA medido (tabla completa en `rediseno.md` de la auditoría): gris secundario 5,49:1 sobre blanco y 4,84:1 sobre `muted`; estados sobre su fondo suave entre 4,64 y 5,75:1; tinta sobre el verde de WhatsApp 8,26:1.
- Foco visible global: `:focus-visible` con contorno de 2 px en `--ring`.
- `prefers-reduced-motion` desactiva animaciones y transiciones.
- Íconos de solo ícono llevan `aria-label`; los filtros de la agenda tienen nombre accesible.
- Cada pantalla tocada pasa axe sin violaciones a 390 y 1440 px.
