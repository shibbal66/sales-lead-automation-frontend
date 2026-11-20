import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  compact?: boolean;
}

const sizes = {
  sm: { mark: "h-7 w-7", text: "text-xs" },
  md: { mark: "h-9 w-9", text: "text-sm" },
  lg: { mark: "h-14 w-14", text: "text-xl" },
};

export function Logo({ className, showWordmark = true, size = "md", compact = false }: LogoProps) {
  const s = sizes[size];
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img src="/4e-marketing.png" alt="4Esports Marketing" className={cn("shrink-0 rounded-lg shadow-card", s.mark)} />
      {showWordmark && (
        <span className={cn("font-display font-bold leading-tight text-foreground", s.text)}>
          {compact ? "4E" : "4Esports"}<span className="block text-brand-text">Marketing</span>
        </span>
      )}
    </div>
  );
}
