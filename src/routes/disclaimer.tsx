import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/disclaimer")({
  head: () => ({
    meta: [
      { title: "Disclaimer | N1LUX OSINT" },
      {
        name: "description",
        content:
          "N1LUX OSINT is for educational and demo purposes only. All results are sample data and describe no real person or record.",
      },
      { property: "og:title", content: "Disclaimer | N1LUX OSINT" },
      {
        property: "og:description",
        content: "For educational and demo purposes only. All results are sample data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Disclaimer,
});

const SECTIONS = [
  {
    title: "For educational/demo purposes only",
    body: "N1LUX OSINT exists to demonstrate an interface. It is not a lookup service and gives no real information about any person, number, document, vehicle, device or website.",
  },
  {
    title: "All results are sample data",
    body: "Every name, carrier, address, date and status shown in a result is invented and stored inside the app. Any resemblance to a real person or record is coincidental.",
  },
  {
    title: "Nothing you type leaves your browser",
    body: "Values you enter are used only to pick a sample result. Favorites and recent searches are saved in this browser and can be cleared from the dashboard at any time.",
  },
  {
    title: "Respect privacy and the law",
    body: "Looking up someone's personal details without a lawful reason and their consent can be illegal. Do not use this demo, or anything modelled on it, to track, profile or harass anyone.",
  },
];

function Disclaimer() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-8 pt-16 sm:px-6 sm:pt-24">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Disclaimer</h1>
      <p className="mt-5 text-lg text-muted-foreground">
        Please read this before using the tools in N1LUX OSINT.
      </p>

      <div className="mt-10 grid gap-4">
        {SECTIONS.map((section) => (
          <section key={section.title} className="glass p-6">
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>

      <Link
        to="/"
        className="mt-8 inline-flex rounded-xl bg-gradient-brand px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Back to the tools
      </Link>
    </div>
  );
}
