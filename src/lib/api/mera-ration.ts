/** Pure TypeScript Mera Ration flow for the worker (same endpoints as mera_ration.py). */

import { rationAadhaarToken } from "./crypto";

const BASE_URL = "https://meraration.nic.in/onorc/v1";
const API_KEY = "1a7a78f970a7a6d0a5042aebc0fbf4a67c999a87c9fde871b17017c82b477396";
const USER_TYPE_BENEFICIARY = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function dataOf(value: unknown): Record<string, unknown> {
  if (!isRecord(value) || !isRecord(value["data"])) return {};
  return value["data"];
}

async function call(
  method: "GET" | "POST",
  path: string,
  payload?: Record<string, unknown>,
  accessToken = "",
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
    language: "en",
    key: API_KEY,
    authorization: accessToken === "" ? "Bearer " : `Bearer ${accessToken}`,
    userid: "",
    "user-agent": "Dart/3.5 (dart:io)",
  };
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Network error" };
  }
  const body = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { success: false, raw: body, httpStatus: response.status };
  }
  if (!isRecord(parsed)) return { success: false, raw: body, httpStatus: response.status };
  if (response.status >= 400 && parsed["httpStatus"] === undefined) {
    return { ...parsed, httpStatus: response.status };
  }
  return parsed;
}

function accessTokenOf(payload: Record<string, unknown>): string {
  const data = dataOf(payload);
  for (const key of ["token", "accessToken", "access_token", "newAccessToken"]) {
    const value = text(data[key]);
    if (value !== "") return value;
  }
  return "";
}

function needsRefresh(details: Record<string, unknown>): boolean {
  return Object.values(details).some((item) => {
    if (!isRecord(item)) return false;
    const status = item["httpStatus"];
    if (status === 401 || status === 403) return true;
    return item["success"] === false && text(item["message"]).toLowerCase().includes("token");
  });
}

export function tokenize(aadhaar: string): Record<string, unknown> {
  return { aadhaar, token: rationAadhaarToken(aadhaar) };
}

export async function start(aadhaar: string): Promise<Record<string, unknown>> {
  const token = rationAadhaarToken(aadhaar);
  const response = await call("POST", "/verifyAadharNumber", {
    aadharNumber: token,
    forceUpdate: "",
  });
  const data = dataOf(response);
  return {
    ok: response["success"] === true,
    step: "verifyAadharNumber",
    token,
    response,
    rationCardNumber: data["rationCardNumber"] ?? "",
    txnId: data["txnId"] ?? "",
    imeiNo: data["imeiNo"] ?? "",
    message: text(response["message"]),
  };
}

export async function finish(
  aadhaar: string,
  otp: string,
  txnId: string,
  imeiNo: string,
  rationCard: string,
): Promise<Record<string, unknown>> {
  const token = rationAadhaarToken(aadhaar);
  const otpResponse = await call("POST", "/verifyAadhaarOTP", {
    aadharCardNumber: token,
    otp,
    imeiNo,
    txnId,
  });
  const out: Record<string, unknown> = { ok: false, step: "verifyAadhaarOTP", response: otpResponse };
  if (otpResponse["success"] !== true) return out;

  const otpData = dataOf(otpResponse);
  const userId = text(otpData["appUserId"]);
  const card = rationCard !== "" ? rationCard : text(otpData["rationCardNumber"]);
  out["appUserId"] = userId;
  out["rationCardNumber"] = card;

  const tokenResponse = await call("POST", "/generateAppToken", {
    userId,
    userType: USER_TYPE_BENEFICIARY,
  });
  out["token_response"] = tokenResponse;
  if (tokenResponse["success"] !== true) {
    out["step"] = "generateAppToken";
    return out;
  }

  const tokenData = dataOf(tokenResponse);
  let access = accessTokenOf(tokenResponse);
  const refresh = text(tokenData["refreshToken"]);
  out["session"] = {
    accessToken: access,
    refreshToken: refresh,
    name: text(tokenData["name"]),
    role: text(tokenData["role"]),
    statecode: text(tokenData["statecode"]),
    distcode: text(tokenData["distcode"]),
  };

  if (access !== "" && card !== "") {
    let details = await fetchDetails(card, access, userId);
    if (needsRefresh(details) && refresh !== "" && userId !== "") {
      const renewed = await call("POST", "/refreshToken", {
        refreshToken: refresh,
        userId,
        userType: USER_TYPE_BENEFICIARY,
      });
      const renewedToken = accessTokenOf(renewed);
      if (renewedToken !== "") {
        access = renewedToken;
        details = await fetchDetails(card, access, userId);
      }
    }
    out["details"] = details;
  }

  out["ok"] = true;
  out["step"] = "done";
  return out;
}

export async function fetchDetails(
  rationCard: string,
  accessToken: string,
  userId: string,
): Promise<Record<string, unknown>> {
  const card = encodeURIComponent(rationCard);
  const user = encodeURIComponent(userId);
  const [rationCardDetails, familyDetails, rationEntitlements] = await Promise.all([
    call("GET", `/getRationCardDetails/${card}`, undefined, accessToken),
    call("GET", `/getFamilyDetails/${card}`, undefined, accessToken),
    call("GET", `/getRationEntitlements?rationCardId=${card}&userId=${user}`, undefined, accessToken),
  ]);
  return {
    ration_card_details: rationCardDetails,
    family_details: familyDetails,
    ration_entitlements: rationEntitlements,
  };
}
