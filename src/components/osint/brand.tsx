import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden
      className={cn(
        "size-9 shrink-0 rounded-xl border border-glass-border object-cover",
        className,
      )}
    />
  );
}
