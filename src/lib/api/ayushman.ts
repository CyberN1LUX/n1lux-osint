/**
 * Pure TypeScript PM-JAY client for the Cloudflare worker.
 * Mirrors api/ayushman/ayushman.py — same NHA endpoints and crypto, no Python runtime.
 */

import { aesUtilEncrypt, bisDecrypt, bisEncrypt } from "./crypto";

const BASE_URL = "https://apisprod.nha.gov.in/pmjay";
const PROD_PREFIX = "/prodbis";
const TOKEN_PATH = "/configbis/bis/token/data";
const ELIGIBILITY_PATH = "/sourcebissearch/V2/ben/checkEligibility";

const JUMBLE = "JLX9WML7d/5tjjPT8OtpByeWs2rIU2tdN9nPgk+zYb49ncqm7hHUSFMNcltgrZOY";
const JUMBLE1 = "bnHFiOtL8GYehNFcxfZ3JMHjU1CsG0wwnQt5AyxswZEP6h8PGHDElmOrFustMvhU";
const JUMBLE3 = "9xHNYm+waAGvK9jYOQlsVNoWnvue5SVOUOgaGf7Y/+SJM0D0dfug3Jz1GKtP7vn0";

const APP_PACKAGE = "com.beneficiaryapp";
const APP_VERSION = "5.1.3";
const TOKEN_TTL_MS = 210_000;

const STATES: Readonly<Record<string, string>> = {
  "ANDAMAN AND NICOBAR ISLANDS": "35", "ANDHRA PRADESH": "28",
  "ARUNACHAL PRADESH": "12", "ASSAM": "18", "BIHAR": "10",
  CHANDIGARH: "4", CHHATTISGARH: "22", DELHI: "7", GOA: "30",
  GUJARAT: "24", HARYANA: "6", "HIMACHAL PRADESH": "2",
  "JAMMU AND KASHMIR": "1", JHARKHAND: "20", KARNATAKA: "29",
  KERALA: "32", LADAKH: "37", LAKSHADWEEP: "31",
  "MADHYA PRADESH": "23", MAHARASHTRA: "27", MANIPUR: "14",
  MEGHALAYA: "17", MIZORAM: "15", NAGALAND: "13", ODISHA: "21",
  PUDUCHERRY: "34", PUNJAB: "3", RAJASTHAN: "8", SIKKIM: "11",
  TAMILNADU: "33", TELANGANA: "36",
  "THE DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "38", TRIPURA: "16",
  "UTTAR PRADESH": "9", UTTARAKHAND: "5",
};

const ID_TYPES: Readonly<Record<string, string>> = {
  aadhaar: "U", aadhar: "U", uid: "U", u: "U",
  ration: "R", rationcard: "R", rc: "R", r: "R",
  abha: "A", abhaid: "A", a: "A",
  pmjay: "P", pmjayid: "P", card: "P", p: "P",
};

const DEVICE_ID = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
  byte.toString(16).padStart(2, "0"),
).join("");

let cachedToken = "";
let tokenTime = 0;

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

function encryptField(value: string): string {
  return bisEncrypt(JUMBLE3, value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pick(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

export function listStates(): Array<{ state: string; code: string }> {
  return Object.entries(STATES)
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([state, code]) => ({ state, code }));
}

export function resolveState(value: string): { state: string; code: string } {
  const raw = value.trim();
  if (/^\d+$/.test(raw)) {
    const found = Object.entries(STATES).find(([, code]) => code === raw);
    if (found !== undefined) return { state: found[0], code: found[1] };
    throw new Error(`Unknown state code: ${raw}`);
  }
  const key = raw.toUpperCase().replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const code = STATES[key];
  if (code !== undefined) return { state: key, code };
  const compact = key.replace(/[^A-Z]/g, "");
  const found = Object.entries(STATES).find(
    ([state]) => state.replace(/[^A-Z]/g, "") === compact,
  );
  if (found !== undefined) return { state: found[0], code: found[1] };
  throw new Error(`Unknown state: ${value}`);
}

export function resolveIdType(value: string): string {
  const code = ID_TYPES[value.trim().toLowerCase()];
  if (code === undefined) throw new Error("type must be aadhaar, ration, abha or pmjay");
  return code;
}

function nonce(): string {
  const now = new Date();
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const day = days[now.getDay()]?.slice(0, 2) ?? "MO";
  return `${day}${pad(now.getMonth() + 1)}${now.getFullYear()}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${pad(now.getMilliseconds(), 3)}`;
}

function headers(contentType: string, token = ""): Record<string, string> {
  const result: Record<string, string> = {
    accept: "application/json, text/plain, */*",
    "content-type": contentType,
    "request-agent": "mobile",
    deviceuniqueid: aesUtilEncrypt(JUMBLE1, DEVICE_ID),
    apppackagename: aesUtilEncrypt(JUMBLE1, APP_PACKAGE),
    appversion: APP_VERSION,
    appOS: "Android",
    appname: "BIS",
  };
  if (token !== "") result["authorization"] = `Bearer ${token}`;
  return result;
}

async function refreshToken(force = false): Promise<string> {
  if (!force && cachedToken !== "" && Date.now() - tokenTime < TOKEN_TTL_MS) return cachedToken;
  const response = await fetch(`${BASE_URL}${PROD_PREFIX}${TOKEN_PATH}`, {
    method: "POST",
    headers: headers("text/plain"),
    body: aesUtilEncrypt(JUMBLE, DEVICE_ID + nonce()),
    signal: AbortSignal.timeout(45_000),
  });
  const body = await response.text();
  if (response.status >= 400) throw new Error(`Token endpoint HTTP ${response.status}`);
  let token = body.trim();
  if (token.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(token);
      if (isRecord(parsed)) {
        token = text(pick(parsed, "data", "token", "IDMToken"));
      }
    } catch {
      token = "";
    }
  }
  token = token.replace(/^"|"$/g, "").trim();
  if (token === "") throw new Error("Empty IDMToken returned");
  cachedToken = token;
  tokenTime = Date.now();
  return token;
}

function photoUri(value: unknown): string {
  const raw = text(value);
  if (raw === "") return "";
  return raw.startsWith("data:") ? raw : `data:image/jpeg;base64,${raw}`;
}

function beneficiary(record: Record<string, unknown>): Record<string, unknown> {
  const photo = photoUri(pick(record, "photo", "benImage", "profilePhoto"));
  return {
    name: text(pick(record, "beneficiaryName", "name", "benName")),
    pmjay_id: text(pick(record, "pmjaycardNumber", "pmjayCardNumber", "pmjayID")),
    eligible: text(pick(record, "isPMJAYEligibleBenefeciary", "isPMJAYEligibleBeneficiary")),
    card_holder: text(pick(record, "isPMJAYCardHolder")),
    abha_id: text(pick(record, "abhaID", "abhaId", "abha_id")),
    aadhaar_last_six: text(pick(record, "aadhaarlastsixdigit", "aadhaarLastSixDigit")),
    gender: text(pick(record, "gender", "benGender")),
    age: pick(record, "age", "benAge"),
    year_of_birth: pick(record, "benYob", "yob", "yearOfBirth", "dob"),
    relation_with_head: text(pick(record, "relationWithHead", "relation", "benRelation")),
    family_id: text(pick(record, "familyID", "familyId")),
    address: text(pick(record, "address")),
    scheme: text(pick(record, "scheme", "benMasterScheme")),
    photo_data_uri: photo,
    photo_url:
      photo === "" ? "" : `/api/ayushman/photo?data=${encodeURIComponent(photo)}`,
  };
}

function parseResponse(data: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {
    search_status: text(pick(data, "searchStatus", "status")).toUpperCase() || "UNKNOWN",
    error_code: pick(data, "error_code", "errorCode"),
    error_desc: pick(data, "error_desc", "errorDesc", "message"),
    transaction_id: pick(data, "transactionid", "transactionId", "txnId"),
    cards: [],
    beneficiaries: [],
  };
  const cards = data["rationDetails"];
  const allBeneficiaries: Record<string, unknown>[] = [];
  const allCards: Record<string, unknown>[] = [];

  if (Array.isArray(cards)) {
    for (const item of cards) {
      if (!isRecord(item)) continue;
      const members = item["beneficiaryDetails"] ?? item["beneficiaries"] ?? [];
      const cardMembers: Record<string, unknown>[] = [];
      if (Array.isArray(members)) {
        for (const member of members) {
          if (!isRecord(member)) continue;
          const ben = beneficiary(member);
          cardMembers.push(ben);
          allBeneficiaries.push(ben);
        }
      }
      allCards.push({
        ration_card_number: text(pick(item, "rationCardNumber", "rationcardNumber", "ration_card_number")),
        state_name: text(pick(item, "stateName")),
        search_details: pick(item, "searchDetails", "search_details"),
        beneficiaries: cardMembers,
      });
    }
  }

  result["cards"] = allCards;
  result["beneficiaries"] = allBeneficiaries;
  return result;
}

export async function searchClean(
  identifier: string,
  stateValue: string,
  idTypeValue: string,
): Promise<Record<string, unknown>> {
  const { state, code } = resolveState(stateValue);
  const idType = resolveIdType(idTypeValue);
  const id = identifier.trim();
  if (id === "") throw new Error("Missing id");
  if (idType === "U" && !/^\d{12}$/.test(id)) throw new Error("Aadhaar must be 12 digits");

  const payload: Record<string, string> = {
    id_type: encryptField(idType),
    state_code: encryptField(code),
    aadhaar_number: idType === "U" ? encryptField(id) : "",
    rationcard_number: idType === "R" ? encryptField(id) : "",
    mobile_number: "",
    abha_id: idType === "A" ? encryptField(id) : "",
    pmjay_id: idType === "P" ? encryptField(id) : "",
    scheme: encryptField("PMJAY"),
  };

  const token = await refreshToken();
  const url = `${BASE_URL}${PROD_PREFIX}${ELIGIBILITY_PATH}`;
  let response: Response | undefined;
  let body = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    response = await fetch(url, {
      method: "POST",
      headers: headers("application/json; charset=UTF-8", token),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
    body = (await response.text()).trim();
    if ((response.status === 401 || response.status === 403) && attempt === 1) {
      await refreshToken(true);
      continue;
    }
    break;
  }
  if (response === undefined) throw new Error("No response from NHA");
  if (response.status >= 400) throw new Error(`checkEligibility HTTP ${response.status}`);
  if (body === "") throw new Error("Empty checkEligibility response");

  let blob = body;
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === "string") blob = parsed;
  } catch {
    // Already a raw BIS blob.
  }
  let decrypted = "";
  try {
    decrypted = bisDecrypt(JUMBLE3, blob);
  } catch {
    if (!blob.trimStart().startsWith("{")) throw new Error("Could not decrypt NHA reply");
    decrypted = blob;
  }
  let data: unknown;
  try {
    data = JSON.parse(decrypted);
  } catch {
    throw new Error("Invalid JSON after decrypting NHA reply");
  }
  if (!isRecord(data)) throw new Error("Unexpected NHA response shape");

  const parsed = parseResponse(data);
  const beneficiaries = parsed["beneficiaries"];
  return {
    ...parsed,
    query: { identifier: id, id_type: idTypeValue, type_code: idType, state, state_code: code },
    ok: Array.isArray(beneficiaries) && beneficiaries.length > 0 && parsed["search_status"] === "SUCCESS",
  };
}
