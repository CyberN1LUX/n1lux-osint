import type { LookupResult, ResultField } from "./mock-data";
import { getTool, type ToolId } from "./tools";

/** Browser-side adapters for the JSON APIs under /api/... */

const LIVE_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>([
  "number",
  "aadhaar",
  "ration",
  "familyId",
  "abha",
  "pmjayId",
  "rationOtp",
]);

const HIDDEN_KEYS: ReadonlySet<string> = new Set([
  "raw",
  "token",
  "tokens",
  "accessToken",
  "access_token",
  "refreshToken",
  "refresh_token",
  "authorization",
  "key",
  "userid",
]);

export type LiveOptions = {
  state: string;
};

export type StateOption = { state: string; code: string };

export type RationOtpStart = {
  ok: boolean;
  token: string;
  txnId: string;
  imeiNo: string;
  rationCardNumber: string;
  message: string;
  raw: Record<string, unknown>;
};

export function isLiveTool(toolId: ToolId): boolean {
  return LIVE_TOOLS.has(toolId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(`The API returned an invalid response (${response.status}).`);
  }
  if (!response.ok) {
    const message = isRecord(body) ? readString(body, "error") : "";
    throw new Error(message !== "" ? message : `The API request failed (${response.status}).`);
  }
  return body;
}

async function fetchRecord(url: string): Promise<Record<string, unknown>> {
  const body = await fetchJson(url);
  if (!isRecord(body)) throw new Error("The API returned an unexpected response.");
  return body;
}

function label(path: string): string {
  return path
    .replace(/\[(\d+)\]/g, " $1")
    .replace(/[._-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  return JSON.stringify(value) ?? "";
}

function flatten(value: unknown, prefix = "", depth = 0): ResultField[] {
  if (depth > 5) return [];
  if (Array.isArray(value)) {
    if (value.length === 0) return prefix === "" ? [] : [{ label: label(prefix), value: "None" }];
    return value.flatMap((item, index) => flatten(item, `${prefix}[${index + 1}]`, depth + 1));
  }
  if (isRecord(value)) {
    return Object.entries(value).flatMap(([key, item]) => {
      if (HIDDEN_KEYS.has(key) || item === null || item === "") return [];
      const path = prefix === "" ? key : `${prefix}.${key}`;
      if (Array.isArray(item) || isRecord(item)) return flatten(item, path, depth + 1);
      return [{ label: label(path), value: asText(item) }];
    });
  }
  return prefix === "" ? [] : [{ label: label(prefix), value: asText(value) }];
}

function photosFrom(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(photosFrom);
  if (!isRecord(value)) return [];
  const direct = readString(value, "photo_url") || readString(value, "photo_data_uri");
  const nested = Object.entries(value)
    .filter(([key]) => key !== "photo_url" && key !== "photo_data_uri")
    .flatMap(([, item]) => photosFrom(item));
  return direct === "" ? nested : [direct, ...nested];
}

function resultBase(toolId: ToolId, query: string): LookupResult {
  return {
    demo: false,
    notice: "Live API result",
    toolId,
    tool: getTool(toolId)?.name ?? toolId,
    query,
    generatedAt: new Date().toISOString(),
    fields: [],
  };
}

function payloadOf(body: Record<string, unknown>): unknown {
  return isRecord(body["data"]) ? body["data"] : body;
}

export async function fetchStates(): Promise<StateOption[]> {
  const body = await fetchJson("/api/ayushman/states");
  if (!Array.isArray(body)) return [];
  return body.flatMap((item) => {
    if (!isRecord(item)) return [];
    const state = readString(item, "state");
    const code = readString(item, "code");
    return state === "" || code === "" ? [] : [{ state, code }];
  });
}

export async function runLiveLookup(
  toolId: ToolId,
  query: string,
  options: LiveOptions,
): Promise<LookupResult> {
  const base = resultBase(toolId, query);
  let body: Record<string, unknown>;

  switch (toolId) {
    case "number":
      body = await fetchRecord(
        `/api/truecaller/search?number=${encodeURIComponent(query)}&country=IN`,
      );
      break;
    case "aadhaar":
      body = await fetchRecord(
        `/api/ayushman/pmjay?id=${encodeURIComponent(query)}&type=aadhaar&state=${encodeURIComponent(options.state)}`,
      );
      break;
    case "ration":
      body = await fetchRecord(
        `/api/ayushman/pmjay?id=${encodeURIComponent(query)}&type=ration&state=${encodeURIComponent(options.state)}`,
      );
      break;
    case "familyId":
      body = await fetchRecord(`/api/family-info/lookup?card=${encodeURIComponent(query)}`);
      break;
    case "abha":
      body = await fetchRecord(
        `/api/ayushman/pmjay?id=${encodeURIComponent(query)}&type=abha&state=${encodeURIComponent(options.state)}`,
      );
      break;
    case "pmjayId":
      body = await fetchRecord(
        `/api/ayushman/pmjay?id=${encodeURIComponent(query)}&type=pmjay&state=${encodeURIComponent(options.state)}`,
      );
      break;
    case "rationOtp":
      throw new Error("Use the OTP steps to look up Mera Ration details.");
    default:
      throw new Error(`${getTool(toolId)?.name ?? toolId} is not connected to a live API.`);
  }

  if (body["ok"] === false) {
    const error = readString(body, "error");
    throw new Error(error !== "" ? error : "The lookup did not return any data.");
  }

  const payload = payloadOf(body);
  return {
    ...base,
    fields: flatten(payload),
    photos: [...new Set(photosFrom(payload))],
    raw: body,
  };
}

export async function startRationOtp(aadhaar: string): Promise<RationOtpStart> {
  const body = await fetchRecord(`/api/mera-ration/start?aadhaar=${encodeURIComponent(aadhaar)}`);
  const inner = isRecord(body["response"]) ? body["response"] : body;
  return {
    ok: body["ok"] !== false,
    token: readString(body, "token"),
    txnId: readString(body, "txnId") || readString(inner, "txnId"),
    imeiNo: readString(body, "imeiNo") || readString(inner, "imeiNo"),
    rationCardNumber:
      readString(body, "rationCardNumber") || readString(inner, "rationCardNumber"),
    message: readString(body, "message") || readString(inner, "message"),
    raw: body,
  };
}

export async function finishRationOtp(
  aadhaar: string,
  otp: string,
  start: RationOtpStart,
): Promise<LookupResult> {
  const params = new URLSearchParams({
    aadhaar,
    otp,
    txn: start.txnId,
  });
  if (start.imeiNo !== "") params.set("imei", start.imeiNo);
  if (start.rationCardNumber !== "") params.set("rcn", start.rationCardNumber);

  const body = await fetchRecord(`/api/mera-ration/finish?${params.toString()}`);
  if (body["ok"] !== true) {
    const response = isRecord(body["response"]) ? body["response"] : body;
    const message =
      readString(body, "error") ||
      readString(response, "message") ||
      "OTP could not be verified.";
    throw new Error(message);
  }

  const base = resultBase("rationOtp", aadhaar);
  return {
    ...base,
    notice: "Live Mera Ration result",
    fields: flatten(body["details"] ?? body),
    photos: [...new Set(photosFrom(body["details"] ?? body))],
    raw: body,
  };
}
