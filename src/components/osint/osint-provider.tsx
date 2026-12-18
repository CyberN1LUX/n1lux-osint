import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { activeStamps, checkRate, RATE_LIMIT, RATE_WINDOW_MS } from "@/lib/osint/rate-limit";
import {
  DEFAULT_PREFS,
  loadPrefs,
  recordSearch as addSearch,
  savePrefs,
  toggleFavorite as flipFavorite,
  type Prefs,
} from "@/lib/osint/storage";
import type { ToolId } from "@/lib/osint/tools";

type Launch = { toolId: ToolId; query: string; nonce: number };

type OsintContextValue = {
  /** False until saved preferences have been read from this device. */
  hydrated: boolean;
  prefs: Prefs;
  toggleFavorite: (toolId: string) => void;
  recordSearch: (toolId: string, query: string) => void;
  clearHistory: () => void;
  launch: Launch | null;
  openTool: (toolId: ToolId, query?: string) => void;
  closeTool: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  rateRemaining: number;
  consumeRate: () => { allowed: boolean; retryInSec: number };
};

const OsintContext = createContext<OsintContextValue | null>(null);

export function OsintProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [hydrated, setHydrated] = useState(false);
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [rateRemaining, setRateRemaining] = useState(RATE_LIMIT);
  const stamps = useRef<number[]>([]);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    setPrefs(loadPrefs());
    setHydrated(true);
    const pending = timers.current;
    return () => {
      for (const id of pending) window.clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePrefs(prefs);
  }, [prefs, hydrated]);

  // Ctrl+K / Cmd+K opens the command palette from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleFavorite = useCallback((toolId: string) => {
    setPrefs((current) => flipFavorite(current, toolId));
  }, []);

  const recordSearch = useCallback((toolId: string, query: string) => {
    const at = Date.now();
    setPrefs((current) => addSearch(current, toolId, query, at));
  }, []);

  const clearHistory = useCallback(() => {
    setPrefs((current) => ({ ...current, history: [], usage: {} }));
  }, []);

  const openTool = useCallback((toolId: ToolId, query = "") => {
    setPaletteOpen(false);
    setLaunch({ toolId, query, nonce: Date.now() });
  }, []);

  const closeTool = useCallback(() => setLaunch(null), []);

  const consumeRate = useCallback(() => {
    const result = checkRate(stamps.current, Date.now());
    stamps.current = result.stamps;
    setRateRemaining(result.remaining);
    if (result.allowed) {
      // Hand the lookup back once it leaves the rolling window.
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        stamps.current = activeStamps(stamps.current, Date.now());
        setRateRemaining(RATE_LIMIT - stamps.current.length);
      }, RATE_WINDOW_MS + 50);
      timers.current.add(id);
    }
    return { allowed: result.allowed, retryInSec: result.retryInSec };
  }, []);

  const value = useMemo<OsintContextValue>(
    () => ({
      hydrated,
      prefs,
      toggleFavorite,
      recordSearch,
      clearHistory,
      launch,
      openTool,
      closeTool,
      paletteOpen,
      setPaletteOpen,
      rateRemaining,
      consumeRate,
    }),
    [
      hydrated,
      prefs,
      toggleFavorite,
      recordSearch,
      clearHistory,
      launch,
      openTool,
      closeTool,
      paletteOpen,
      rateRemaining,
      consumeRate,
    ],
  );

  return <OsintContext.Provider value={value}>{children}</OsintContext.Provider>;
}

export function useOsint(): OsintContextValue {
  const value = useContext(OsintContext);
  if (value === null) throw new Error("useOsint must be used inside OsintProvider");
  return value;
}
