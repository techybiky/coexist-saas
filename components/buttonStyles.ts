type Variant = "primary" | "accent" | "outline" | "ghost";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:bg-ink/90",
  accent: "bg-copper text-paper hover:bg-copper/90",
  outline: "border border-ink/20 hover:border-ink/40 bg-transparent",
  ghost: "text-ink/50 hover:text-ink",
};

const sizeClasses: Record<Size, string> = {
  sm: "text-xs px-3 py-1.5",
  md: "text-sm px-5 py-2.5",
  lg: "px-6 py-3",
};

const base =
  "lift inline-flex items-center justify-center gap-2 font-medium rounded-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:opacity-40 disabled:pointer-events-none disabled:hover:translate-y-0 disabled:hover:shadow-none";

export function buttonClass(variant: Variant = "primary", size: Size = "lg", extra = ""): string {
  return `${base} ${variantClasses[variant]} ${sizeClasses[size]} ${extra}`;
}
