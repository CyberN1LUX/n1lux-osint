import type { ToolId } from "./tools";

export type ValidationResult = { ok: true; value: string } | { ok: false; error: string };

type Validator = (raw: string) => ValidationResult;

const fail = (error: string): ValidationResult => ({ ok: false, error });
const pass = (value: string): ValidationResult => ({ ok: true, value });

function isIpv4(value: string): boolean {
  const parts = value.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255 && String(Number(part)) === part)
  );
}

function isIpv6(value: string): boolean {
  if (!/^[0-9a-f:]+$/i.test(value) || !value.includes(":")) return false;
  const halves = value.split("::");
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half === "" ? [] : half.split(":")));
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return false;
  return halves.length === 2 ? groups.length < 8 : groups.length === 8;
}

const VALIDATORS: Record<ToolId, Validator> = {
  number: (raw) => {
    const digits = raw.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "");
    if (!/^\d+$/.test(digits)) return fail("Use digits only, for example 9876543210.");
    if (digits.length !== 10) return fail("A mobile number has 10 digits.");
    if (!/^[6-9]/.test(digits)) return fail("Indian mobile numbers start with 6, 7, 8 or 9.");
    return pass(digits);
  },
  aadhaar: (raw) => {
    const digits = raw.replace(/[\s-]/g, "");
    if (!/^\d+$/.test(digits)) return fail("Use digits only.");
    if (digits.length !== 12) return fail("Aadhaar has exactly 12 digits.");
    if (/^[01]/.test(digits)) return fail("The number cannot start with 0 or 1.");
    return pass(digits);
  },
  ration: (raw) => {
    const value = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-Z0-9]+$/.test(value)) return fail("Use letters and digits only.");
    if (value.length < 8 || value.length > 20) return fail("A ration card number has 8 to 20 characters.");
    return pass(value);
  },
  familyId: (raw) => {
    const value = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-Z0-9]+$/.test(value)) return fail("Use letters and digits only.");
    if (value.length < 4 || value.length > 32) return fail("Family/ration card number looks invalid.");
    return pass(value);
  },
  abha: (raw) => {
    const value = raw.replace(/[\s-]/g, "");
    if (!/^\d{14,17}$/.test(value)) return fail("Enter a valid ABHA ID (14-17 digits).");
    return pass(value);
  },
  pmjayId: (raw) => {
    const value = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(value)) return fail("Enter a valid PM-JAY ID (6-20 letters/digits).");
    return pass(value);
  },
  rationOtp: (raw) => {
    const digits = raw.replace(/[\s-]/g, "");
    if (!/^\d+$/.test(digits)) return fail("Use digits only.");
    if (digits.length !== 12) return fail("Aadhaar has exactly 12 digits.");
    if (/^[01]/.test(digits)) return fail("The number cannot start with 0 or 1.");
    return pass(digits);
  },
  ip: (raw) => {
    const value = raw.trim().toLowerCase();
    if (isIpv4(value) || isIpv6(value)) return pass(value);
    return fail("Enter a valid IPv4 or IPv6 address, for example 203.0.113.42.");
  },
  email: (raw) => {
    const value = raw.trim().toLowerCase();
    if (value.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(value)) {
      return fail("Enter a valid email address, for example demo.user@example.com.");
    }
    return pass(value);
  },
  whois: (raw) => {
    const value = raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "");
    if (value.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(value)) {
      return fail("Enter a domain such as example.com.");
    }
    return pass(value);
  },
  vehicle: (raw) => {
    const value = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}$/.test(value)) {
      return fail("Use the plate format, for example MH12AB1234.");
    }
    return pass(value);
  },
  username: (raw) => {
    const value = raw.trim().replace(/^@/, "").toLowerCase();
    if (value.length < 3 || value.length > 30) return fail("A username has 3 to 30 characters.");
    if (!/^[a-z0-9._]+$/.test(value)) return fail("Use letters, digits, dots and underscores only.");
    return pass(value);
  },
};

/** Checks the input for one tool and returns the cleaned value to look up. */
export function validateInput(toolId: ToolId, raw: string): ValidationResult {
  if (raw.trim() === "") return fail("Enter a value to search.");
  return VALIDATORS[toolId](raw);
}
