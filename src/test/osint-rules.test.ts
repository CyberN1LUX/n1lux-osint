import { describe, expect, it } from "vitest";

import { buildMockResult, DEMO_NOTICE } from "@/lib/osint/mock-data";
import { checkRate, RATE_LIMIT, RATE_WINDOW_MS } from "@/lib/osint/rate-limit";
import { DEFAULT_PREFS, HISTORY_LIMIT, recordSearch, toggleFavorite } from "@/lib/osint/storage";
import { filterTools, TOOLS } from "@/lib/osint/tools";
import { validateInput } from "@/lib/osint/validators";

describe("input validation", () => {
  it("accepts a 10-digit mobile number and strips the country code", () => {
    expect(validateInput("number", "+91 98765 43210")).toEqual({ ok: true, value: "9876543210" });
  });

  it("rejects a phone number of the wrong length", () => {
    expect(validateInput("number", "98765").ok).toBe(false);
  });

  it("accepts valid IP addresses and rejects out-of-range ones", () => {
    expect(validateInput("ip", "203.0.113.42").ok).toBe(true);
    expect(validateInput("ip", "2001:db8::1").ok).toBe(true);
    expect(validateInput("ip", "256.1.1.1").ok).toBe(false);
    expect(validateInput("ip", "1.2.3").ok).toBe(false);
  });

  it("checks the email format", () => {
    expect(validateInput("email", "Demo.User@Example.com")).toEqual({
      ok: true,
      value: "demo.user@example.com",
    });
    expect(validateInput("email", "demo.user@").ok).toBe(false);
    expect(validateInput("email", "no-at-sign.example.com").ok).toBe(false);
  });

  it("rejects an empty value for every tool", () => {
    for (const tool of TOOLS) expect(validateInput(tool.id, "   ").ok).toBe(false);
  });

  it("accepts every tool's own example", () => {
    for (const tool of TOOLS) expect(validateInput(tool.id, tool.example).ok).toBe(true);
  });
});

describe("sample results", () => {
  it("marks every result as demo data and repeats for the same input", () => {
    for (const tool of TOOLS) {
      const first = buildMockResult(tool.id, tool.example, "2026-01-01T00:00:00.000Z");
      const second = buildMockResult(tool.id, tool.example, "2026-01-01T00:00:00.000Z");
      expect(first.demo).toBe(true);
      expect(first.notice).toBe(DEMO_NOTICE);
      expect(first.fields.length).toBeGreaterThan(3);
      expect(second).toEqual(first);
    }
  });

  it("never shows the full 12-digit identity number back", () => {
    const result = buildMockResult("aadhaar", "234567890123", "2026-01-01T00:00:00.000Z");
    expect(JSON.stringify(result.fields)).not.toContain("234567890123");
  });
});

describe("mock rate limit", () => {
  it("blocks lookups past the limit and frees them after the window", () => {
    let stamps: number[] = [];
    for (let index = 0; index < RATE_LIMIT; index += 1) {
      const check = checkRate(stamps, 1000 + index);
      expect(check.allowed).toBe(true);
      stamps = check.stamps;
    }
    const blocked = checkRate(stamps, 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryInSec).toBeGreaterThan(0);
    expect(checkRate(stamps, 1000 + RATE_WINDOW_MS + 1).allowed).toBe(true);
  });
});

describe("favorites and history", () => {
  it("toggles a favorite on and off", () => {
    const on = toggleFavorite(DEFAULT_PREFS, "ip");
    expect(on.favorites).toEqual(["ip"]);
    expect(toggleFavorite(on, "ip").favorites).toEqual([]);
  });

  it("keeps newest searches first, capped, and counts usage", () => {
    let prefs = DEFAULT_PREFS;
    for (let index = 0; index < HISTORY_LIMIT + 5; index += 1) {
      prefs = recordSearch(prefs, "ip", `10.0.0.${index}`, index);
    }
    expect(prefs.history).toHaveLength(HISTORY_LIMIT);
    expect(prefs.history[0]?.query).toBe(`10.0.0.${HISTORY_LIMIT + 4}`);
    expect(prefs.usage["ip"]).toBe(HISTORY_LIMIT + 5);
  });
});

describe("live filter", () => {
  it("filters by search text, category and favorites", () => {
    expect(filterTools("whois", "all", []).map((tool) => tool.id)).toEqual(["whois"]);
    expect(filterTools("", "identity", []).map((tool) => tool.id)).toEqual([
      "aadhaar",
      "ration",
      "familyId",
      "abha",
      "pmjayId",
      "rationOtp",
      "email",
    ]);
    expect(filterTools("", "favorites", ["vehicle"]).map((tool) => tool.id)).toEqual(["vehicle"]);
    expect(filterTools("zzz", "all", [])).toEqual([]);
  });
});
