import { useNavigate } from "@tanstack/react-router";
import { KeyRound, Search, Send } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DAILY_BONUS_COINS,
  LOOKUP_COIN_COST,
  SIGNUP_BONUS_COINS,
} from "@/lib/auth/account";
import {
  fetchStates,
  finishRationOtp,
  runLiveLookup,
  startRationOtp,
  type RationOtpStart,
  type StateOption,
} from "@/lib/osint/live-tools";
import type { LookupResult } from "@/lib/osint/mock-data";
import type { Tool } from "@/lib/osint/tools";
import { validateInput } from "@/lib/osint/validators";
import { useOsint } from "./osint-provider";
import { ResultCard, ResultSkeleton } from "./result-card";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback;
}

function useLookupGate() {
  const { consumeRate, recordSearch } = useOsint();
  const { user, coins, dailyBonusAvailable, spendCoin, claimDailyBonus } = useAuth();
  const [claiming, setClaiming] = useState(false);

  const claim = async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      const result = await claimDailyBonus();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.claimed) {
        toast.success(`+${DAILY_BONUS_COINS} daily bonus coins added!`);
      } else {
        toast.info("Daily bonus already claimed today.");
      }
    } finally {
      setClaiming(false);
    }
  };

  /** Called only after the API returned data, so failed lookups do not cost a coin. */
  const charge = async (): Promise<string | null> => {
    const rate = consumeRate();
    if (!rate.allowed) return `Demo rate limit reached. Try again in ${rate.retryInSec}s.`;
    const spent = await spendCoin();
    return spent.ok ? null : spent.error;
  };

  return {
    user,
    coins,
    dailyBonusAvailable,
    claiming,
    claim,
    charge,
    recordSearch,
  };
}

type LookupProps = {
  tool: Tool;
  initialQuery: string;
  onClose: () => void;
};

function GateNotice({
  user,
  coins,
  dailyBonusAvailable,
  claiming,
  onClaim,
  onLogin,
}: {
  user: ReturnType<typeof useAuth>["user"];
  coins: number;
  dailyBonusAvailable: boolean;
  claiming: boolean;
  onClaim: () => void;
  onLogin: () => void;
}) {
  if (user === null) {
    return (
      <button
        type="button"
        onClick={onLogin}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
      >
        <CoinIcon className="w-4 text-[10px]" />
        Sign in · {SIGNUP_BONUS_COINS} free coins
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-glass px-3 py-1 text-xs font-medium text-foreground">
        <CoinIcon className="w-4 text-[10px]" />
        {coins} coins · {LOOKUP_COIN_COST} coin/lookup
      </span>
      {coins < LOOKUP_COIN_COST && dailyBonusAvailable && (
        <Button type="button" size="sm" disabled={claiming} onClick={onClaim} className="h-8">
          Claim +{DAILY_BONUS_COINS}
        </Button>
      )}
    </div>
  );
}

/** Live lookup for Truecaller, PM-JAY (Aadhaar/Ration/ABHA/PM-JAY ID) and UMANG family info. */
export function LiveToolLookup({ tool, initialQuery, onClose }: LookupProps) {
  const navigate = useNavigate();
  const gate = useLookupGate();
  const [input, setInput] = useState(initialQuery);
  const [state, setState] = useState("JHARKHAND");
  const [states, setStates] = useState<StateOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);

  useEffect(() => {
    if (tool.needsState !== true) return;
    let cancelled = false;
    void fetchStates()
      .then((options) => {
        if (!cancelled) setStates(options);
      })
      .catch(() => {
        if (!cancelled) setStates([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tool.needsState]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    if (gate.user === null) {
      setError(`Sign in to run a lookup (${SIGNUP_BONUS_COINS} free coins on sign up).`);
      return;
    }
    const checked = validateInput(tool.id, input);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const live = await runLiveLookup(tool.id, checked.value, { state });
      const chargeError = await gate.charge();
      if (chargeError !== null) {
        setError(chargeError);
        toast.error(chargeError);
        return;
      }
      setResult(live);
      gate.recordSearch(tool.id, checked.value);
    } catch (caught) {
      const message = errorMessage(caught, "The live lookup failed.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const inputId = `live-${tool.id}`;

  return (
    <>
      <DialogHeader className="text-left">
        <DialogTitle>{tool.name}</DialogTitle>
        <DialogDescription className="mt-1">{tool.description}</DialogDescription>
      </DialogHeader>
      <GateNotice
        user={gate.user}
        coins={gate.coins}
        dailyBonusAvailable={gate.dailyBonusAvailable}
        claiming={gate.claiming}
        onClaim={() => void gate.claim()}
        onLogin={() => {
          onClose();
          void navigate({ to: "/login" });
        }}
      />
      <form onSubmit={submit} noValidate className="grid gap-2 print-hide">
        <label htmlFor={inputId} className="text-sm font-medium">
          {tool.inputLabel}
        </label>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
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
            className="h-11 rounded-xl bg-glass aria-invalid:border-destructive"
          />
          <Button type="submit" disabled={loading} className="h-11 rounded-xl bg-gradient-brand px-5">
            <Search aria-hidden />
            {loading ? "Searching" : "Search"}
          </Button>
        </div>

        {tool.needsState === true && (
          <div className="mt-1 grid gap-1">
            <label htmlFor={`${inputId}-state`} className="text-xs font-medium text-muted-foreground">
              State
            </label>
            <select
              id={`${inputId}-state`}
              value={state}
              onChange={(event) => setState(event.target.value)}
              className="h-10 rounded-xl border border-glass-border bg-glass px-3 text-sm"
            >
              {states.length === 0 && <option value={state}>{state}</option>}
              {states.map((option) => (
                <option key={option.code} value={option.state}>
                  {option.state}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          {error !== null ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setInput(tool.example)}
              className="cursor-pointer rounded text-primary underline-offset-4 hover:underline"
            >
              Use example: {tool.example}
            </button>
          )}
          <span className="text-muted-foreground">Live data · coin charged only on success</span>
        </div>
      </form>

      <div aria-live="polite">
        {loading && <ResultSkeleton />}
        {!loading && result !== null && <ResultCard key={result.generatedAt} result={result} />}
        {!loading && result === null && (
          <p className="rounded-[18px] border border-dashed border-glass-border p-5 text-center text-sm text-muted-foreground">
            Enter a value and press Search to query the connected API.
          </p>
        )}
      </div>
    </>
  );
}

/** Two-step Mera Ration flow: Aadhaar -> OTP -> details. */
export function RationOtpLookup({ initialQuery, onClose }: LookupProps) {
  const navigate = useNavigate();
  const gate = useLookupGate();
  const [aadhaar, setAadhaar] = useState(initialQuery);
  const [otp, setOtp] = useState("");
  const [start, setStart] = useState<RationOtpStart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);

  const sendOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (gate.user === null) {
      setError(`Sign in to run a lookup (${SIGNUP_BONUS_COINS} free coins on sign up).`);
      return;
    }
    const checked = validateInput("rationOtp", aadhaar);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await startRationOtp(checked.value);
      if (!response.ok && response.txnId === "") {
        throw new Error(response.message !== "" ? response.message : "Could not send OTP.");
      }
      setStart(response);
      if (response.message !== "") toast.success(response.message);
    } catch (caught) {
      const message = errorMessage(caught, "Could not send OTP.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (loading || start === null) return;
    if (otp.trim().length < 4) {
      setError("Enter the OTP you received.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const live = await finishRationOtp(aadhaar.replace(/[\s-]/g, ""), otp.trim(), start);
      const chargeError = await gate.charge();
      if (chargeError !== null) {
        setError(chargeError);
        toast.error(chargeError);
        return;
      }
      setResult(live);
      gate.recordSearch("rationOtp", aadhaar.replace(/[\s-]/g, ""));
    } catch (caught) {
      const message = errorMessage(caught, "OTP verification failed.");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <DialogHeader className="text-left">
        <DialogTitle>Mera Ration (Aadhaar OTP)</DialogTitle>
        <DialogDescription className="mt-1">
          Step 1 sends OTP to the Aadhaar-linked mobile. Step 2 verifies OTP and shows ration details.
        </DialogDescription>
      </DialogHeader>
      <GateNotice
        user={gate.user}
        coins={gate.coins}
        dailyBonusAvailable={gate.dailyBonusAvailable}
        claiming={gate.claiming}
        onClaim={() => void gate.claim()}
        onLogin={() => {
          onClose();
          void navigate({ to: "/login" });
        }}
      />

      <form onSubmit={start === null ? sendOtp : verifyOtp} noValidate className="grid gap-2 print-hide">
        <label htmlFor="ration-aadhaar" className="text-sm font-medium">12-digit Aadhaar</label>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input
            id="ration-aadhaar"
            value={aadhaar}
            onChange={(event) => setAadhaar(event.target.value)}
            placeholder="e.g. 2345 6789 0123"
            inputMode="numeric"
            autoComplete="off"
            disabled={start !== null}
            className="h-11 rounded-xl bg-glass"
          />
          {start === null ? (
            <Button type="submit" disabled={loading} className="h-11 rounded-xl bg-gradient-brand px-5">
              <Send aria-hidden />
              {loading ? "Sending" : "Send OTP"}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStart(null);
                setOtp("");
                setResult(null);
              }}
              className="h-11 rounded-xl"
            >
              Change
            </Button>
          )}
        </div>

        {start !== null && (
          <>
            <label htmlFor="ration-otp" className="text-sm font-medium">OTP</label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Input
                id="ration-otp"
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                placeholder="Enter OTP"
                inputMode="numeric"
                autoComplete="one-time-code"
                className="h-11 rounded-xl bg-glass"
              />
              <Button type="submit" disabled={loading} className="h-11 rounded-xl bg-gradient-brand px-5">
                <KeyRound aria-hidden />
                {loading ? "Verifying" : "Verify"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              OTP requested{start.rationCardNumber !== "" ? ` · card ${start.rationCardNumber}` : ""}.
            </p>
          </>
        )}

        <div className="min-h-5 text-xs">
          {error !== null ? <p role="alert" className="text-destructive">{error}</p> : <span className="text-muted-foreground">Live data · coin charged only after OTP verification returns data.</span>}
        </div>
      </form>

      <div aria-live="polite">
        {loading && <ResultSkeleton />}
        {!loading && result !== null && <ResultCard key={result.generatedAt} result={result} />}
        {!loading && result === null && (
          <p className="rounded-[18px] border border-dashed border-glass-border p-5 text-center text-sm text-muted-foreground">
            {start === null ? "Enter Aadhaar and send OTP." : "Enter OTP to fetch ration details."}
          </p>
        )}
      </div>
    </>
  );
}
