/**
 * Pure TypeScript UMANG family-info client for the Cloudflare worker.
 * Mirrors api/family-info/umang.py — same endpoints, envelope and signing.
 */

import {
  importUmangPrivateKeys,
  md5Hex,
  publicKeyFromPrivate,
  sha256Hex,
  umangEnvelope,
  umangUnseal,
} from "./crypto";

const API_BASE = "https://apigw.umangapp.in";
const CORE_WS1 = `${API_BASE}/core-profile/ws1`;
const ONORC_WS1 = `${API_BASE}/onorcApi/ws1`;

const LOGIN_URL = `${CORE_WS1}/lgv1`;
const PROFILE_URL = `${CORE_WS1}/fetchprofile`;
const RSER_URL = `${CORE_WS1}/rser`;
const RATION_URL = `${ONORC_WS1}/getrationcard`;

const X_API_KEY = "VKE9PnbY5k1ZYapR5PyYQ33I26sXTX569Ed7eqyg";
const MPIN_SALT = "56$f@D8H2x^";
const CHECKSUM_SALT = "R%d&Wst676#(Na";
const CONTROL_SALT = "$f%GY#JX^9H@";
const DEPT_ID = "317";
const SRV_ID = "1519";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36";

type Session = {
  mobile: string;
  lid: string;
  tkn: string;
  uid: string;
  profile: Record<string, unknown>;
  savedAt: number;
};

type UmangKeys = {
  publicKey: CryptoKey;
  privateKeys: CryptoKey[];
};

let cachedSession: Session | undefined;
let keysPromise: Promise<UmangKeys> | undefined;
const cookies: Record<string, string> = {};

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getKeys(): Promise<UmangKeys> {
  if (keysPromise === undefined) {
    keysPromise = (async () => {
      const pem = env("UMANG_RSA_PRIVATE_KEY").replace(/\\n/g, "\n");
      if (pem === "") throw new Error("UMANG_RSA_PRIVATE_KEY is not configured");
      const privateKeys = await importUmangPrivateKeys(pem);
      const firstKey = privateKeys[0];
      if (firstKey === undefined) throw new Error("UMANG_RSA_PRIVATE_KEY is invalid");
      return { publicKey: await publicKeyFromPrivate(firstKey), privateKeys };
    })().catch((error: unknown) => {
      keysPromise = undefined;
      throw error;
    });
  }
  return keysPromise;
}

function utcStamp(): string {
  return new Date().toISOString().replace(/\D/g, "").slice(0, 14);
}

function signedHeaders(plaintext: string): Record<string, string> {
  const stamp = utcStamp();
  return {
    "X-REQUEST-TSTAMP": stamp,
    "X-REQUEST-CONTROL": sha256Hex(`|${stamp}|${CONTROL_SALT}|`),
    "X-REQUEST-VALUE": md5Hex(`${plaintext}|${CHECKSUM_SALT}`),
  };
}

function randomSessionId(): string {
  const digits = new Uint8Array(15);
  crypto.getRandomValues(digits);
  return Array.from(digits, (digit) => String(digit % 10)).join("");
}

function cookieHeader(): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function storeCookies(response: Response): void {
  const values = response.headers.getSetCookie?.() ?? [];
  if (values.length === 0) {
    const combined = response.headers.get("set-cookie");
    if (combined !== null && combined !== "") values.push(...combined.split(/,(?=\s*[^;,=]+=)/));
  }
  for (const value of values) {
    const pair = value.split(";")[0] ?? "";
    const separator = pair.indexOf("=");
    if (separator <= 0) continue;
    cookies[pair.slice(0, separator).trim()] = pair.slice(separator + 1).trim();
  }
}

async function post(
  url: string,
  plaintext: string,
  headers: Record<string, string>,
): Promise<Record<string, unknown>> {
  const { publicKey, privateKeys } = await getKeys();
  const envelope = await umangEnvelope(plaintext, publicKey);
  const requestHeaders: Record<string, string> = {
    Accept: "text/plain",
    "Content-Type": "text/plain",
    "x-api-key": X_API_KEY,
    "user-agent": UA,
    Origin: "https://web.umang.gov.in",
    Referer: "https://web.umang.gov.in/",
    "Accept-Encoding": "gzip, deflate",
    "Accept-Language": "en-GB,en;q=0.9",
    ...headers,
  };
  const cookie = cookieHeader();
  if (cookie !== "") requestHeaders["Cookie"] = cookie;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: requestHeaders,
      body: `${envelope.encryptedKey}:${envelope.encryptedIv}:${envelope.ciphertext}`,
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new Error(`UMANG request failed: ${error instanceof Error ? error.message : "network error"}`, {
      cause: error,
    });
  }
  storeCookies(response);
  const raw = (await response.text()).trim();
  if (response.status >= 400) throw new Error(`HTTP ${response.status} from UMANG: ${raw.slice(0, 200)}`);
  if (raw === "") throw new Error(`Empty response from UMANG: ${url}`);
  if (raw.startsWith("{") || raw.startsWith("[")) {
    try {
      const json: unknown = JSON.parse(raw);
      if (isRecord(json)) return json;
    } catch {
      // Fall through to envelope decoding.
    }
  }
  const parts = raw.split(":");
  const [encryptedKey = "", encryptedIv = "", ciphertext = ""] = parts;
  if (parts.length !== 3 || encryptedKey === "" || encryptedIv === "" || ciphertext === "") {
    throw new Error(`Unexpected UMANG response from ${url}`);
  }
  const decrypted = await umangUnseal({ encryptedKey, encryptedIv, ciphertext }, privateKeys);
  const json: unknown = JSON.parse(decrypted);
  if (!isRecord(json)) throw new Error(`Unexpected UMANG payload from ${url}`);
  return json;
}

function payloadOf(data: Record<string, unknown>): Record<string, unknown> {
  const payload = data["pd"];
  return isRecord(payload) ? payload : {};
}

function profileOf(payload: Record<string, unknown>): Record<string, unknown> {
  const profile = payload["generalpd"];
  return isRecord(profile) ? profile : {};
}

async function login(): Promise<Record<string, unknown>> {
  const mobile = env("UMANG_MOBILE");
  const mpin = env("UMANG_MPIN");
  if (mobile === "" || mpin === "") {
    throw new Error("Set UMANG_MOBILE and UMANG_MPIN in Lovable Secrets");
  }
  const lid = sha256Hex(`|${mpin}|${MPIN_SALT}|`);
  const payload = {
    tkn: null,
    hmd: "Windows",
    os: "",
    mcc: "",
    imei: "",
    pkg: "",
    clid: "",
    lat: "",
    lon: "",
    hmk: "Chrome",
    ver: "",
    mnc: "",
    acc: "",
    lac: "",
    peml: "",
    did: "",
    imsi: "",
    mod: "web",
    lang: "en",
    rot: "",
    ccode: "",
    node: null,
    type: "mobm",
    mno: mobile,
    lid,
  };
  const plaintext = JSON.stringify(payload);
  const data = await post(LOGIN_URL, plaintext, signedHeaders(plaintext));
  if (data["rs"] !== "S") {
    throw new Error(`UMANG login failed: rc=${text(data["rc"])} rd=${text(data["rd"])}`);
  }
  const pd = payloadOf(data);
  const tkn = text(pd["tkn"]);
  if (tkn === "") throw new Error("UMANG login response carried no token");
  const profile = profileOf(pd);
  cachedSession = {
    mobile,
    lid,
    tkn,
    uid: text(profile["uid"]),
    profile,
    savedAt: Date.now(),
  };
  return data;
}

async function fetchProfile(): Promise<Record<string, unknown>> {
  const session = cachedSession;
  if (session === undefined) throw new Error("UMANG session is not available");
  const plaintext = JSON.stringify({ tkn: session.tkn, lang: "en", mod: "web" });
  return post(PROFILE_URL, plaintext, signedHeaders(plaintext));
}

async function validate(): Promise<boolean> {
  try {
    const data = await fetchProfile();
    if (data["rs"] !== "S") return false;
    const profile = profileOf(payloadOf(data));
    const session = cachedSession;
    if (session === undefined) return false;
    if (Object.keys(profile).length > 0) {
      session.profile = profile;
      session.uid = text(profile["uid"]) || session.uid;
      session.savedAt = Date.now();
    }
    return true;
  } catch {
    return false;
  }
}

async function ensureSession(force = false): Promise<void> {
  if (!force && cachedSession !== undefined && (await validate())) return;
  await login();
}

async function rser(): Promise<Record<string, unknown>> {
  const session = cachedSession;
  if (session === undefined) throw new Error("UMANG session is not available");
  const payload = {
    uid: session.uid,
    tkn: session.tkn,
    lang: "en",
    sid: DEPT_ID,
    udf1: "",
    udf: "",
    mod: "web",
  };
  const plaintext = JSON.stringify(payload);
  return post(RSER_URL, plaintext, signedHeaders(plaintext));
}

async function getRationCard(cardNumber: string, retry = true): Promise<Record<string, unknown>> {
  const session = cachedSession;
  if (session === undefined) throw new Error("UMANG session is not available");
  const payload = {
    tkn: session.tkn,
    trkr: "213132",
    lang: "en",
    lat: "21",
    lon: "90",
    lac: "90",
    usag: "90",
    apitrkr: "123234",
    usrid: session.uid,
    mode: "web",
    pltfrm: "windows",
    did: "123234",
    deptid: DEPT_ID,
    formtrkr: "0",
    srvid: SRV_ID,
    subsid: "0",
    subsid2: "0",
    id: cardNumber,
    sessionId: randomSessionId(),
    userName: "umang",
    idType: "R",
    token: "Um@93259@",
  };
  const plaintext = JSON.stringify(payload);
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "x-api-key": X_API_KEY,
    deptid: DEPT_ID,
    srvid: SRV_ID,
    formtrkr: "0",
    subsid: "0",
    subsid2: "0",
    tenantId: "",
  };
  const data = await post(RATION_URL, plaintext, headers);
  if (data["rs"] !== "S") {
    const rc = text(data["rc"]).toUpperCase();
    const rd = text(data["rd"]).toLowerCase();
    const sessionDead =
      ["PE00", "SE00", "TOKEN", "SESSION"].some((key) => rc.includes(key)) ||
      rd.includes("session") ||
      rd.includes("token");
    if (retry && sessionDead) {
      await login();
      await rser();
      return getRationCard(cardNumber, false);
    }
    throw new Error(`UMANG ration lookup failed: rc=${rc} rd=${rd}`);
  }
  return data;
}

export async function lookup(card: string, refresh = false): Promise<Record<string, unknown>> {
  const clean = card.trim();
  if (clean === "") throw new Error("Empty ration card number");
  await ensureSession(refresh);
  await rser();
  const data = await getRationCard(clean);
  return { ok: data["rs"] === "S", data };
}

export function status(): Record<string, unknown> {
  return {
    ok: true,
    api: API_BASE,
    cache: "worker memory",
    mobile_set: env("UMANG_MOBILE") !== "",
    mpin_set: env("UMANG_MPIN") !== "",
    private_key_set: env("UMANG_RSA_PRIVATE_KEY") !== "",
    hint:
      env("UMANG_MOBILE") === "" ||
      env("UMANG_MPIN") === "" ||
      env("UMANG_RSA_PRIVATE_KEY") === ""
        ? "Set UMANG_MOBILE, UMANG_MPIN and UMANG_RSA_PRIVATE_KEY in Lovable Secrets."
        : "",
  };
}
