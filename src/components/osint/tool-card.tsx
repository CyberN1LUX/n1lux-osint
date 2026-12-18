import { ArrowUpRight, Star } from "lucide-react";

import { getCategoryLabel, type Tool } from "@/lib/osint/tools";
import { cn } from "@/lib/utils";
import { useOsint } from "./osint-provider";

export function ToolCard({ tool }: { tool: Tool }) {
  const { prefs, toggleFavorite, openTool } = useOsint();
  const favorite = prefs.favorites.includes(tool.id);
  const Icon = tool.icon;

  return (
    <article className="glass card-lift group relative flex h-full flex-col p-5">
      <button
        type="button"
        onClick={() => toggleFavorite(tool.id)}
        aria-pressed={favorite}
        aria-label={favorite ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
        className="absolute right-3 top-3 z-10 inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Star className={cn("size-4", favorite && "fill-warning text-warning")} />
      </button>

      <button
        type="button"
        onClick={() => openTool(tool.id)}
        className="flex flex-1 cursor-pointer flex-col items-start rounded-[14px] text-left after:absolute after:inset-0 after:rounded-[18px] focus-visible:outline-hidden focus-visible:after:outline-2 focus-visible:after:outline-ring"
      >
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
        <h3 className="mt-4 pr-8 text-base font-semibold tracking-tight">{tool.name}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
        <span className="mt-5 flex w-full items-center justify-between gap-2 pt-1">
          <span className="rounded-full border border-glass-border px-2.5 py-0.5 text-xs text-muted-foreground">
            {getCategoryLabel(tool.category)}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            Open tool
            <ArrowUpRight
              className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </span>
      </button>
    </article>
  );
}

export function ToolCardSkeleton() {
  return (
    <div className="glass flex h-full flex-col p-5" aria-hidden>
      <div className="skeleton-shimmer size-11 rounded-xl" />
      <div className="skeleton-shimmer mt-4 h-4 w-2/3 rounded" />
      <div className="skeleton-shimmer mt-3 h-3 w-full rounded" />
      <div className="skeleton-shimmer mt-2 h-3 w-4/5 rounded" />
    </div>
  );
}
