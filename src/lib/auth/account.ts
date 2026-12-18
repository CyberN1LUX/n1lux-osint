import type { Tables } from "@/integrations/supabase/types";

export type ProfileRow = Tables<"profiles">;
export type WalletRow = Tables<"wallets">;

export const SIGNUP_BONUS_COINS = 25;
export const DAILY_BONUS_COINS = 5;
export const LOOKUP_COIN_COST = 1;
export const DISPLAY_NAME_MAX_LENGTH = 60;
export const PASSWORD_MIN_LENGTH = 6;

export type CoinPackPreview = {
  id: string;
  name: string;
  coins: number;
  bonusLabel: string;
};

/** Planned coin packs shown until real payment checkout and pricing are configured. */
export const PLANNED_COIN_PACKS: readonly CoinPackPreview[] = [
  { id: "starter", name: "Starter Pack", coins: 100, bonusLabel: "Popular for casual lookups" },
  { id: "pro", name: "Analyst Pack", coins: 350, bonusLabel: "Best for regular research" },
  { id: "team", name: "Investigator Pack", coins: 1000, bonusLabel: "Built for heavy workflows" },
];

/** Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata to match claim_daily_bonus(). */
export function getKolkataDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Checks whether the user can claim today's daily coin bonus. */
export function canClaimDailyBonus(lastDailyClaim: string | null, now: Date = new Date()): boolean {
  if (lastDailyClaim === null || lastDailyClaim === "") return true;
  return lastDailyClaim < getKolkataDateString(now);
}

function readStringField(
  record: Record<string, unknown> | undefined,
  key: string,
): string | null {
  if (record === undefined) return null;
  const value = record[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Resolves the display name from the profile row, auth metadata, or email fallback. */
export function resolveDisplayName(
  profileName: string | null | undefined,
  user: { email?: string | null | undefined; user_metadata?: Record<string, unknown> | undefined } | null,
): string {
  const fromProfile = typeof profileName === "string" ? profileName.trim() : "";
  if (fromProfile !== "") return fromProfile;

  const meta = user?.user_metadata;
  const fromMeta =
    readStringField(meta, "display_name") ??
    readStringField(meta, "full_name") ??
    readStringField(meta, "name");
  if (fromMeta !== null) return fromMeta.slice(0, DISPLAY_NAME_MAX_LENGTH);

  const email = user?.email ?? "";
  const localPart = email.split("@")[0]?.trim() ?? "";
  if (localPart !== "") return localPart.slice(0, DISPLAY_NAME_MAX_LENGTH);

  return "OSINT Member";
}

/** Resolves the avatar URL from the stored profile path or OAuth metadata. */
export function resolveAvatarUrl(
  avatarPath: string | null | undefined,
  userMetadata: Record<string, unknown> | undefined,
): string | null {
  const stored = typeof avatarPath === "string" ? avatarPath.trim() : "";
  if (stored !== "") return stored;
  return readStringField(userMetadata, "avatar_url") ?? readStringField(userMetadata, "picture");
}

/** Computes 1-2 uppercase initials for avatar fallbacks. */
export function getInitials(name: string, email?: string | null): string {
  const source = name.trim() !== "" ? name.trim() : (email ?? "").trim();
  if (source === "") return "U";
  const parts = source.split(/\s+/).filter((part) => part !== "");
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : (parts[0]?.[1] ?? "");
  const combined = `${first}${second}`.toUpperCase();
  return combined !== "" ? combined : "U";
}

/** Validates and normalizes a user's display name to match the 60-char database limit. */
export function validateDisplayName(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Enter a name to show on your profile." };
  }
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

/** Validates a password against the minimum length rule. */
export function validatePassword(
  password: string,
): { ok: true; value: string } | { ok: false; error: string } {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }
  return { ok: true, value: password };
}

/** Parses the JSON response returned by the claim_daily_bonus() RPC. */
export function parseClaimDailyBonusResult(
  data: unknown,
): { claimed: boolean; coins: number } | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  if (!("claimed" in data) || !("coins" in data)) return null;
  const claimed = data.claimed;
  const coins = data.coins;
  if (typeof claimed !== "boolean" || typeof coins !== "number" || !Number.isFinite(coins)) {
    return null;
  }
  return { claimed, coins };
}

export type SpendCoinErrorCode = "not_signed_in" | "insufficient_coins" | "unknown";

/** Classifies RPC errors thrown by spend_coin(). */
export function classifySpendCoinError(error: { message?: string } | null | undefined): {
  code: SpendCoinErrorCode;
  message: string;
} {
  const raw = (error?.message ?? "").toLowerCase();
  if (raw.includes("not_signed_in") || raw.includes("jwt") || raw.includes("unauthorized")) {
    return {
      code: "not_signed_in",
      message: "Sign in to run a lookup. New accounts start with 25 free coins.",
    };
  }
  if (raw.includes("insufficient_coins")) {
    return {
      code: "insufficient_coins",
      message: "You have 0 coins left. Claim your +5 daily bonus or check your profile.",
    };
  }
  return {
    code: "unknown",
    message: error?.message ? error.message : "Could not spend a coin right now. Try again.",
  };
}
