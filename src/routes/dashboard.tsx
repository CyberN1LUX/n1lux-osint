import { createFileRoute } from "@tanstack/react-router";

import { Dashboard } from "@/components/osint/dashboard";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | N1LUX OSINT" },
      {
        name: "description",
        content: "View your coin balance, recent searches, and tool usage on N1LUX OSINT.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Your recent searches and tool usage, saved in this browser, plus your coin balance.
      </p>
      <div className="mt-6">
        <Dashboard />
      </div>
    </div>
  );
}
