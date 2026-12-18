import { Link } from "@tanstack/react-router";
import { History, Trash2 } from "lucide-react";
import { useMemo } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import { SIGNUP_BONUS_COINS } from "@/lib/auth/account";
import { getTool, TOOLS } from "@/lib/osint/tools";
import { useOsint } from "./osint-provider";
import { UsageChart } from "./usage-chart";

const timeFormat = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

export function Dashboard() {
  const { hydrated, prefs, openTool, clearHistory } = useOsint();
  const { user, coins, dailyBonusAvailable } = useAuth();

  const bars = useMemo(
    () =>
      TOOLS.map((tool) => ({
        label: tool.name.split(" ")[0] ?? tool.name,
        value: prefs.usage[tool.id] ?? 0,
      })),
    [prefs.usage],
  );
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);
  const top = TOOLS.reduce<{ name: string; count: number } | null>((best, tool) => {
    const count = prefs.usage[tool.id] ?? 0;
    return count > 0 && (best === null || count > best.count) ? { name: tool.name, count } : best;
  }, null);

  if (!hydrated) {
    return (
      <div className="grid gap-4 lg:grid-cols-2" aria-hidden>
        <div className="skeleton-shimmer h-72 rounded-[18px]" />
        <div className="skeleton-shimmer h-72 rounded-[18px]" />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to={user !== null ? "/profile" : "/login"}
          className="glass card-lift flex items-center justify-between gap-3 p-4 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              {user !== null ? "Coin balance" : "Get started"}
            </p>
            <p className="mt-1 truncate text-xl font-semibold tracking-tight">
              {user !== null ? `${coins} Coins` : `${SIGNUP_BONUS_COINS} free coins`}
            </p>
            <p className="mt-0.5 truncate text-xs text-primary">
              {user !== null
                ? dailyBonusAvailable
                  ? "Daily +5 bonus ready"
                  : "View profile & packs"
                : "Sign in to claim"}
            </p>
          </div>
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning/10">
            <CoinIcon className="w-8" />
          </span>
        </Link>
        <Stat label="Lookups run" value={String(total)} />
        <Stat label="Favorite tools" value={String(prefs.favorites.length)} />
        <Stat label="Most used tool" value={top?.name ?? "None yet"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass p-5" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between gap-3">
            <h3 id="recent-heading" className="text-base font-semibold">
              Recent searches
            </h3>
            {prefs.history.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={clearHistory}>
                <Trash2 aria-hidden /> Clear
              </Button>
            )}
          </div>
          {prefs.history.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <History className="size-6" aria-hidden />
              <p>Your recent searches will appear here.</p>
            </div>
          ) : (
            <ul className="mt-3 max-h-64 divide-y divide-glass-border overflow-y-auto">
              {prefs.history.map((entry) => {
                const tool = getTool(entry.toolId);
                if (tool === undefined) return null;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => openTool(tool.id, entry.query)}
                      className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <tool.icon className="size-4 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{entry.query}</span>
                        <span className="block truncate text-xs text-muted-foreground">{tool.name}</span>
                      </span>
                      <time className="text-xs text-muted-foreground" dateTime={new Date(entry.at).toISOString()}>
                        {timeFormat.format(entry.at)}
                      </time>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="glass p-5" aria-labelledby="usage-heading">
          <h3 id="usage-heading" className="text-base font-semibold">
            Tool usage
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">Lookups per tool on this device.</p>
          <div className="mt-3">
            <UsageChart bars={bars} />
          </div>
        </section>
      </div>
    </div>
  );
}
