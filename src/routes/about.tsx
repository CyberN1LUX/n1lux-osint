import { createFileRoute, Link } from "@tanstack/react-router";
import { Command, Database, ShieldCheck, Star } from "lucide-react";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About | N1LUX OSINT" },
      {
        name: "description",
        content:
          "What N1LUX OSINT is: a design and interaction demo of a lookup tool directory, built on sample data.",
      },
      { property: "og:title", content: "About | N1LUX OSINT" },
      {
        property: "og:description",
        content: "A design and interaction demo of a lookup tool directory, built on sample data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: About,
});

const POINTS = [
  {
    icon: Database,
    title: "Sample data only",
    body: "Results come from a built-in set of made-up values. Nothing is sent anywhere and no real record is looked up.",
  },
  {
    icon: Command,
    title: "Built for speed",
    body: "Press Ctrl K to jump to any tool, re-run a recent search or open your profile without touching the mouse.",
  },
  {
    icon: Star,
    title: "Remembers your setup",
    body: "Favorites and recent searches are saved in this browser, while your profile and coins stay synced to your account.",
  },
  {
    icon: ShieldCheck,
    title: "Checks before it searches",
    body: "Each tool checks the format of what you type, so you see how real validation would feel.",
  },
];

function About() {
  return (
    <div className="mx-auto max-w-4xl px-4 pb-8 pt-16 sm:px-6 sm:pt-24">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">About N1LUX OSINT</h1>
      <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
        N1LUX OSINT is a demo directory of lookup tools. It shows how such a directory can look and
        feel: fast search, clear categories and tidy result cards.
      </p>

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        {POINTS.map((point) => (
          <div key={point.title} className="glass p-6">
            <span className="inline-flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <point.icon className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{point.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{point.body}</p>
          </div>
        ))}
      </div>

      <div className="glass mt-4 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Read how this demo may and may not be used.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/disclaimer"
            className="rounded-xl border border-glass-border bg-glass px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            Disclaimer
          </Link>
          <Link
            to="/"
            hash="tools"
            className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Browse tools
          </Link>
        </div>
      </div>
    </div>
  );
}
