import { useNavigate } from "@tanstack/react-router";
import { Gift, LogIn, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DAILY_BONUS_COINS, LOOKUP_COIN_COST, SIGNUP_BONUS_COINS } from "@/lib/auth/account";
import { isLiveTool } from "@/lib/osint/live-tools";
import { buildMockResult, type MockResult } from "@/lib/osint/mock-data";
import { getTool, type Tool } from "@/lib/osint/tools";
import { validateInput } from "@/lib/osint/validators";
import { LiveToolLookup, RationOtpLookup } from "./live-tool-lookup";
import { useOsint } from "./osint-provider";
import { ResultCard, ResultSkeleton } from "./result-card";

const MOCK_DELAY_MS = 900;

const SHAKE: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: "translateX(-8px)" },
  { transform: "translateX(8px)" },
  { transform: "translateX(-6px)" },
  { transform: "translateX(6px)" },
  { transform: "translateX(0)" },
];

function ToolLookup({
  tool,
  initialQuery,
  onClose,
}: {
  tool: Tool;
  initialQuery: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { consumeRate, recordSearch } = useOsint();
  const { user, coins, dailyBonusAvailable, spendCoin, claimDailyBonus } = useAuth();
  const [input, setInput] = useState(initialQuery);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<MockResult | null>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const Icon = tool.icon;

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const reject = (message: string) => {
    setError(message);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fieldRef.current?.animate(SHAKE, { duration: 380, easing: "ease-in-out" });
    }
  };

  const goToLogin = () => {
    onClose();
    void navigate({ to: "/login" });
  };

  const handleClaimBonus = async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await claimDailyBonus();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.claimed) {
        setError(null);
        toast.success(`+${DAILY_BONUS_COINS} daily bonus coins added!`);
      } else {
        toast.info("Daily bonus already claimed today.");
      }
    } finally {
      setClaiming(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    if (user === null) {
      const message = `Sign in to run a lookup (${SIGNUP_BONUS_COINS} free coins on sign up).`;
      reject(message);
      return;
    }

    const checked = validateInput(tool.id, input);
    if (!checked.ok) {
      reject(checked.error);
      return;
    }

    if (coins < LOOKUP_COIN_COST) {
      const message = dailyBonusAvailable
        ? `You have 0 coins left. Claim your +${DAILY_BONUS_COINS} daily bonus to continue.`
        : "You have 0 coins left. Come back tomorrow for your +5 daily bonus.";
      reject(message);
      toast.error(message);
      return;
    }

    const rate = consumeRate();
    if (!rate.allowed) {
      const message = `Demo rate limit reached. Try again in ${rate.retryInSec}s.`;
      reject(message);
      toast.error(message);
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);

    const spent = await spendCoin();
    if (!spent.ok) {
      setLoading(false);
      reject(spent.error);
      toast.error(spent.error);
      return;
    }

    timer.current = window.setTimeout(() => {
      setResult(buildMockResult(tool.id, checked.value, new Date().toISOString()));
      setLoading(false);
      recordSearch(tool.id, checked.value);
    }, MOCK_DELAY_MS);
  };

  const inputId = `lookup-${tool.id}`;

  return (
    <>
      <DialogHeader className="text-left">
        <div className="flex items-center gap-3 pr-8">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <DialogTitle className="truncate">{tool.name}</DialogTitle>
            <DialogDescription className="mt-1">{tool.description}</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2">
        {user !== null ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-glass px-3 py-1 text-xs font-medium text-foreground">
            <CoinIcon className="w-4 text-[10px]" />
            {coins} coins · {LOOKUP_COIN_COST} coin/lookup
          </span>
        ) : (
          <button
            type="button"
            onClick={goToLogin}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <CoinIcon className="w-4 text-[10px]" />
            Sign in · {SIGNUP_BONUS_COINS} free coins
          </button>
        )}
      </div>

      <form onSubmit={submit} noValidate className="grid gap-2 print-hide">
        <label htmlFor={inputId} className="text-sm font-medium">
          {tool.inputLabel}
        </label>
        <div ref={fieldRef} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input
            id={inputId}
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              if (error !== null) setError(null);
            }}
            placeholder={tool.placeholder}
            inputMode={tool.inputMode}
            autoComplete="off"
            autoFocus
            aria-invalid={error !== null}
            aria-describedby={error !== null ? `${inputId}-error` : undefined}
            className="h-11 rounded-xl bg-glass aria-invalid:border-destructive"
          />
          <Button type="submit" disabled={loading} className="h-11 rounded-xl bg-gradient-brand px-5">
            <Search aria-hidden />
            {loading ? "Searching" : "Search"}
          </Button>
        </div>
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          {error !== null ? (
            <p id={`${inputId}-error`} role="alert" className="text-destructive">
              {error}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setInput(tool.example)}
              className="cursor-pointer rounded text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              Use example: {tool.example}
            </button>
          )}
        </div>

        {user === null && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-glass-border bg-glass px-3.5 py-2.5 text-xs">
            <span className="text-muted-foreground">
              Sign in required to spend 1 coin per lookup.
            </span>
            <Button type="button" size="sm" onClick={goToLogin} className="h-8 rounded-lg bg-gradient-brand">
              <LogIn aria-hidden />
              Sign in
            </Button>
          </div>
        )}

        {user !== null && coins < LOOKUP_COIN_COST && dailyBonusAvailable && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
            <span className="text-foreground">Out of coins. Claim today&apos;s free bonus!</span>
            <Button
              type="button"
              size="sm"
              disabled={claiming}
              onClick={handleClaimBonus}
              className="h-8 rounded-lg bg-gradient-brand"
            >
              <Gift aria-hidden />
              {claiming ? "Claiming..." : `Claim +${DAILY_BONUS_COINS}`}
            </Button>
          </div>
        )}
      </form>

      <div aria-live="polite">
        {loading && <ResultSkeleton />}
        {!loading && result !== null && <ResultCard key={result.generatedAt} result={result} />}
        {!loading && result === null && (
          <p className="rounded-[18px] border border-dashed border-glass-border p-5 text-center text-sm text-muted-foreground">
            Enter a value and press Search to see a sample result ({LOOKUP_COIN_COST} coin).
          </p>
        )}
      </div>
    </>
  );
}

/** The lookup dialog. Rendered once in the root layout; any page can open a tool. */
export function ToolModal() {
  const { launch, closeTool } = useOsint();
  const tool = launch === null ? undefined : getTool(launch.toolId);

  return (
    <Dialog
      open={tool !== undefined}
      onOpenChange={(open) => {
        if (!open) closeTool();
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        {tool !== undefined && launch !== null && (
          <>
            {tool.otpFlow === true ? (
              <RationOtpLookup
                key={`${tool.id}-${launch.nonce}`}
                tool={tool}
                initialQuery={launch.query}
                onClose={closeTool}
              />
            ) : isLiveTool(tool.id) ? (
              <LiveToolLookup
                key={`${tool.id}-${launch.nonce}`}
                tool={tool}
                initialQuery={launch.query}
                onClose={closeTool}
              />
            ) : (
              <ToolLookup
                key={`${tool.id}-${launch.nonce}`}
                tool={tool}
                initialQuery={launch.query}
                onClose={closeTool}
              />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
