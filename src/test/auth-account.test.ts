import { describe, expect, it } from "vitest";

import {
  canClaimDailyBonus,
  classifySpendCoinError,
  DISPLAY_NAME_MAX_LENGTH,
  getInitials,
  getKolkataDateString,
  parseClaimDailyBonusResult,
  PASSWORD_MIN_LENGTH,
  resolveAvatarUrl,
  resolveDisplayName,
  validateDisplayName,
  validatePassword,
} from "@/lib/auth/account";

describe("daily bonus date logic", () => {
  it("formats dates in Asia/Kolkata calendar date", () => {
    // 2026-03-15T20:00:00Z is 2026-03-16T01:30:00+05:30 in IST
    const utcEvening = new Date("2026-03-15T20:00:00.000Z");
    expect(getKolkataDateString(utcEvening)).toBe("2026-03-16");
  });

  it("allows claiming when never claimed or claimed before today in IST", () => {
    const now = new Date("2026-03-16T06:00:00.000Z");
    expect(canClaimDailyBonus(null, now)).toBe(true);
    expect(canClaimDailyBonus("2026-03-15", now)).toBe(true);
    expect(canClaimDailyBonus("2026-03-16", now)).toBe(false);
  });
});

describe("profile resolution and validation", () => {
  it("resolves display name from profile, metadata, or email", () => {
    expect(resolveDisplayName("Asha Rao", { email: "asha@example.com" })).toBe("Asha Rao");
    expect(
      resolveDisplayName("", {
        email: "asha@example.com",
        user_metadata: { full_name: "Asha Google" },
      }),
    ).toBe("Asha Google");
    expect(resolveDisplayName(null, { email: "investigator@example.com" })).toBe("investigator");
    expect(resolveDisplayName(null, null)).toBe("OSINT Member");
  });

  it("resolves avatar URL with OAuth fallback", () => {
    expect(resolveAvatarUrl("data:image/webp;base64,abc", { avatar_url: "https://a" })).toBe(
      "data:image/webp;base64,abc",
    );
    expect(resolveAvatarUrl(null, { avatar_url: "https://example.com/p.png" })).toBe(
      "https://example.com/p.png",
    );
    expect(resolveAvatarUrl(null, {})).toBeNull();
  });

  it("generates initials cleanly", () => {
    expect(getInitials("Asha Rao")).toBe("AR");
    expect(getInitials("Asha")).toBe("AS");
    expect(getInitials("", "n1lux@example.com")).toBe("N1");
  });

  it("validates display name and password limits", () => {
    expect(validateDisplayName("   ").ok).toBe(false);
    expect(validateDisplayName("x".repeat(DISPLAY_NAME_MAX_LENGTH + 1)).ok).toBe(false);
    expect(validateDisplayName("  Vikram  ")).toEqual({ ok: true, value: "Vikram" });

    expect(validatePassword("12345").ok).toBe(false);
    expect(validatePassword("1".repeat(PASSWORD_MIN_LENGTH)).ok).toBe(true);
  });
});

describe("coin RPC parsing and error mapping", () => {
  it("parses claim_daily_bonus JSON payload safely", () => {
    expect(parseClaimDailyBonusResult({ claimed: true, coins: 30 })).toEqual({
      claimed: true,
      coins: 30,
    });
    expect(parseClaimDailyBonusResult({ claimed: "yes", coins: 30 })).toBeNull();
    expect(parseClaimDailyBonusResult(null)).toBeNull();
  });

  it("classifies spend_coin errors", () => {
    expect(classifySpendCoinError({ message: "not_signed_in" }).code).toBe("not_signed_in");
    expect(classifySpendCoinError({ message: "insufficient_coins" }).code).toBe(
      "insufficient_coins",
    );
    expect(classifySpendCoinError({ message: "network timeout" }).code).toBe("unknown");
  });
});
