import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export type PublicReview = {
  id: string;
  rating: number;
  comment: string | null;
  status: "approved" | "featured";
  patientFirstName: string | null;
  professionalName: string | null;
};

export function ReviewList({
  reviews,
  title = "Lo que dicen nuestros pacientes",
  id,
}: {
  reviews: PublicReview[];
  title?: string;
  id?: string;
}) {
  if (reviews.length === 0) return null;

  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined}>
      <h2 id={id ? `${id}-title` : undefined} className="mb-4 font-display text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {reviews.map((r) => (
          <figure
            key={r.id}
            className={cn(
              "rounded-card border border-line bg-card p-4 shadow-card sm:p-5",
              r.status === "featured" && "border-gold/30 bg-gold-soft/60",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5" role="img" aria-label={`${r.rating} de 5 estrellas`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    aria-hidden
                    className={cn("size-4", n <= r.rating ? "fill-gold text-gold" : "text-line-strong/60")}
                  />
                ))}
              </div>
              {r.status === "featured" && (
                <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold">Destacada</span>
              )}
            </div>
            {r.comment && (
              <blockquote className="mt-3 text-[0.9375rem] leading-relaxed text-foreground">«{r.comment}»</blockquote>
            )}
            <figcaption className="mt-3 text-meta text-muted-foreground">
              <span className="font-medium text-foreground">{r.patientFirstName ?? "Paciente"}</span>
              {r.professionalName ? ` · con ${r.professionalName}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
