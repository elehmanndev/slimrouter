import { cn } from "@/lib/utils";

// Logos in public/logos (LobeHub Icons, MIT). Full-colour marks render as images; single-colour
// marks use currentColor, so they are drawn through a CSS mask to follow the theme's text colour.
const COLOR = new Set(["claude", "codex", "antigravity", "gemini-cli", "gemini"]);
const MONO = new Set(["anthropic", "openai", "openrouter", "openai-compatible"]);

export function ProviderLogo({ provider, fallback, color, className }: { provider: string; fallback?: string; color?: string; className?: string }) {
  const box = cn("flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background", className);
  const src = `/logos/${provider}.svg`;
  if (COLOR.has(provider)) {
    return (
      <span className={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="size-[60%]" />
      </span>
    );
  }
  if (MONO.has(provider)) {
    return (
      <span className={box}>
        <span aria-hidden className="size-[60%] bg-foreground" style={{ mask: `url(${src}) center / contain no-repeat`, WebkitMask: `url(${src}) center / contain no-repeat` }} />
      </span>
    );
  }
  return (
    <span className={cn(box, "border-0 text-sm font-semibold text-white")} style={{ background: color || "#888" }}>
      {(fallback || provider).slice(0, 2).toUpperCase()}
    </span>
  );
}
