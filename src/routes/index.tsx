import { createFileRoute } from "@tanstack/react-router";
import { SearchX, Star } from "lucide-react";
import { z } from "zod";

import { useOsint } from "@/components/osint/osint-provider";
import { Reveal } from "@/components/osint/reveal";
import { ToolCard, ToolCardSkeleton } from "@/components/osint/tool-card";
import { Button } from "@/components/ui/button";
import { CATEGORIES, filterTools, TOOLS } from "@/lib/osint/tools";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  cat: z.string().optional(),
});

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "N1LUX OSINT: demo directory of lookup tools" },
      {
        name: "description",
        content:
          "Browse phone, identity, network, domain, social and vehicle lookup tools. Every result is sample data, for education and demos only.",
      },
      { property: "og:title", content: "N1LUX OSINT: demo directory of lookup tools" },
      {
        property: "og:description",
        content: "A glassy, searchable directory of lookup tools running on sample data only.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const TABS = [{ id: "all", label: "All" }, { id: "favorites", label: "Favorites" }, ...CATEGORIES];

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { hydrated, prefs } = useOsint();

  const category = TABS.some((tab) => tab.id === search.cat) ? (search.cat ?? "all") : "all";
  const waitingForFavorites = category === "favorites" && !hydrated;
  const tools = filterTools("", category, prefs.favorites);

  const selectCategory = (id: string) => {
    void navigate({
      to: ".",
      search: (prev: { cat?: string | undefined }) => ({ ...prev, cat: id === "all" ? undefined : id }),
      replace: true,
      resetScroll: false,
    });
  };

  const clearFilters = () => {
    void navigate({ to: ".", search: {}, replace: true, resetScroll: false });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <section id="categories" className="scroll-mt-28 pt-6" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="sr-only">
          Categories
        </h2>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectCategory(tab.id)}
                aria-pressed={category === tab.id}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  category === tab.id
                    ? "border-transparent bg-gradient-brand text-primary-foreground"
                    : "border-glass-border bg-glass text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.id === "favorites" && <Star className="size-3.5" aria-hidden />}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="tools" className="scroll-mt-28 pt-6" aria-labelledby="tools-heading">
        <div className="flex items-end justify-between gap-4">
          <h1 id="tools-heading" className="text-2xl font-semibold tracking-tight">
            Tools
          </h1>
          <p className="text-sm text-muted-foreground" role="status">
            {waitingForFavorites ? "Loading favorites" : `${tools.length} of ${TOOLS.length} shown`}
          </p>
        </div>

        {waitingForFavorites ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {["a", "b", "c", "d"].map((key) => (
              <ToolCardSkeleton key={key} />
            ))}
          </div>
        ) : tools.length === 0 ? (
          <div className="glass mt-6 flex flex-col items-center gap-3 px-6 py-14 text-center">
            <SearchX className="size-7 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              {category === "favorites" ? "No favorites yet" : "No tools in this category"}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {category === "favorites"
                ? "Tap the star on any tool to keep it here."
                : "Try selecting another category."}
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
              Show all tools
            </Button>
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tools.map((tool) => (
              <li key={tool.id}>
                <Reveal className="h-full">
                  <ToolCard tool={tool} />
                </Reveal>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}


