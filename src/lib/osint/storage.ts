import { z } from "zod";

/** Everything the app remembers on this device: favourites, history, usage. */

export const HISTORY_LIMIT = 20;
const STORAGE_KEY = "osint-hub:v1";

const historyEntrySchema = z.object({
  id: z.string(),
  toolId: z.string(),
  query: z.string(),
  at: z.number(),
});

const prefsSchema = z.object({
  favorites: z.array(z.string()).catch([]),
  history: z.array(historyEntrySchema).catch([]),
  usage: z.record(z.string(), z.number()).catch({}),
});

export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export type Prefs = z.infer<typeof prefsSchema>;

export const DEFAULT_PREFS: Prefs = {
  favorites: [],
  history: [],
  usage: {},
};

/** Browser only: call from an effect or a handler. */
export function loadPrefs(): Prefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_PREFS;
    const parsed = prefsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Browser only. Storage can be full or blocked; the app keeps working without it. */
export function savePrefs(prefs: Prefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Nothing to do: preferences simply last for this visit only.
  }
}

export function toggleFavorite(prefs: Prefs, toolId: string): Prefs {
  const favorites = prefs.favorites.includes(toolId)
    ? prefs.favorites.filter((id) => id !== toolId)
    : [...prefs.favorites, toolId];
  return { ...prefs, favorites };
}

export function recordSearch(prefs: Prefs, toolId: string, query: string, at: number): Prefs {
  const withoutRepeat = prefs.history.filter(
    (entry) => !(entry.toolId === toolId && entry.query === query),
  );
  const history = [{ id: `${at}-${toolId}`, toolId, query, at }, ...withoutRepeat].slice(
    0,
    HISTORY_LIMIT,
  );
  const usage = { ...prefs.usage, [toolId]: (prefs.usage[toolId] ?? 0) + 1 };
  return { ...prefs, history, usage };
}
