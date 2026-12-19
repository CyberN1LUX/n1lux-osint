/** Pure TypeScript Truecaller caller-id client for the worker. */

const SEARCH_URL = "https://search5-noneu.truecaller.com/v2/search";
const BULK_URL = "https://search5-noneu.truecaller.com/v2/bulk";
const UA = "Truecaller/26.43.5 (Android;10)";

const COUNTRY_DIAL: Readonly<Record<string, readonly [string, number]>> = {
  IN: ["91", 10], US: ["1", 10], CA: ["1", 10], GB: ["44", 10],
  AE: ["971", 9], SA: ["966", 9], QA: ["974", 8], KW: ["965", 8],
  OM: ["968", 8], BH: ["973", 8], PK: ["92", 10], BD: ["880", 10],
  NP: ["977", 10], LK: ["94", 9], MY: ["60", 9], SG: ["65", 8],
  ID: ["62", 10], PH: ["63", 10], TH: ["66", 9], VN: ["84", 9],
  CN: ["86", 11], JP: ["81", 10], KR: ["82", 10], HK: ["852", 8],
  TW: ["886", 9], AU: ["61", 9], NZ: ["64", 9], DE: ["49", 11],
  FR: ["33", 9], IT: ["39", 10], ES: ["34", 9], PT: ["351", 9],
  NL: ["31", 9], BE: ["32", 9], CH: ["41", 9], AT: ["43", 10],
  SE: ["46", 9], NO: ["47", 8], DK: ["45", 8], FI: ["358", 10],
  PL: ["48", 9], CZ: ["420", 9], RO: ["40", 9], HU: ["36", 9],
  GR: ["30", 10], TR: ["90", 10], RU: ["7", 10], UA: ["380", 9],
  IL: ["972", 9], EG: ["20", 10], NG: ["234", 10], KE: ["254", 9],
  ZA: ["27", 9], MA: ["212", 9], BR: ["55", 11], MX: ["52", 10],
  AR: ["54", 10], CL: ["56", 9], CO: ["57", 10], PE: ["51", 9],
  VE: ["58", 10], IR: ["98", 10], IQ: ["964", 10], AF: ["93", 9],
  MM: ["95", 10], KH: ["855", 9], LA: ["856", 10], MN: ["976", 8],
  KZ: ["7", 10], UZ: ["998", 9], AZ: ["994", 9], GE: ["995", 9],
  AM: ["374", 8], BY: ["375", 9], MD: ["373", 8], BG: ["359", 9],
  RS: ["381", 9], HR: ["385", 9], SI: ["386", 8], SK: ["421", 9],
  LT: ["370", 8], LV: ["371", 8], EE: ["372", 8], IE: ["353", 9],
  IS: ["354", 7], LU: ["352", 9], MT: ["356", 8], CY: ["357", 8],
  JO: ["962", 9], LB: ["961", 8], SY: ["963", 9], YE: ["967", 9],
  TZ: ["255", 9], UG: ["256", 9], GH: ["233", 9], ET: ["251", 9],
};

export type Phone = {
  countryCode: string;
  dialingCode: number | null;
  national: string;
  e164: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function token(): string {
  return (process.env["TRUECALLER_TOKEN"] ?? "").trim();
}

export function status(): Record<string, unknown> {
  return {
    ok: true,
    enabled: token() !== "",
    token_set: token() !== "",
    countries: Object.keys(COUNTRY_DIAL).length,
    hint: token() === "" ? "Set TRUECALLER_TOKEN in Lovable Secrets." : "",
  };
}

export function normalizePhone(raw: string, iso2 = "IN"): Phone {
  const countryCode = iso2.toUpperCase();
  const country = COUNTRY_DIAL[countryCode];
  const digits = raw.replace(/\D/g, "");
  if (digits === "") throw new Error("Invalid phone number: no digits found");
  let national = digits.replace(/^0+/, "");
  if (national === "") national = digits;
  if (country !== undefined) {
    const [dial, length] = country;
    if (national.startsWith(dial) && national.length === dial.length + length) {
      national = national.slice(dial.length);
    }
  }
  return {
    countryCode,
    dialingCode: country === undefined ? null : Number(country[0]),
    national,
    e164: `+${country?.[0] ?? ""}${national}`,
  };
}

async function request(url: string): Promise<Record<string, unknown>> {
  const bearer = token();
  if (bearer === "") {
    return { ok: false, error: "TRUECALLER_TOKEN is not configured" };
  }
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        authorization: `Bearer ${bearer}`,
        accept: "application/json",
        "user-agent": UA,
      },
      signal: AbortSignal.timeout(40_000),
    });
  } catch (error) {
    return {
      ok: false,
      error: `Truecaller request failed: ${error instanceof Error ? error.message : "network error"}`,
    };
  }
  const body = await response.text();
  let data: unknown;
  try {
    data = body === "" ? null : JSON.parse(body);
  } catch {
    data = body;
  }
  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      status: response.status,
      error: "Truecaller token invalid or expired. Update TRUECALLER_TOKEN.",
      data,
    };
  }
  if (response.status !== 200) {
    return { ok: false, status: response.status, error: "Truecaller search failed", data };
  }
  return { ok: true, status: response.status, data };
}

export async function search(number: string, country = "IN"): Promise<Record<string, unknown>> {
  let phone: Phone;
  try {
    phone = normalizePhone(number, country);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid number" };
  }
  const query = new URLSearchParams({
    q: phone.national,
    countryCode: phone.countryCode,
    type: "4",
    locAddr: "",
    placement: "SEARCHRESULTS,HISTORY,DETAILS",
    encoding: "json",
  });
  return request(`${SEARCH_URL}?${query.toString()}`);
}

export async function bulk(numbers: string[], country = "IN"): Promise<Record<string, unknown>> {
  const clean = numbers.map((value) => value.trim()).filter((value) => value !== "");
  if (clean.length === 0) return { ok: false, error: "No numbers supplied" };
  if (clean.length > 10) return { ok: false, error: "Max 10 numbers per request" };
  let phones: Phone[];
  try {
    phones = clean.map((value) => normalizePhone(value, country));
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid number" };
  }
  const first = phones[0];
  if (first === undefined) return { ok: false, error: "No numbers supplied" };
  const query = new URLSearchParams({
    q: phones.map((phone) => phone.e164).join(","),
    countryCode: first.countryCode,
    type: "14",
    placement: "SEARCHRESULTS,HISTORY,DETAILS",
    encoding: "json",
  });
  return request(`${BULK_URL}?${query.toString()}`);
}

export function payloadOf(body: Record<string, unknown>): unknown {
  if (!isRecord(body["data"])) return body["data"] ?? body;
  const data = body["data"];
  if (!isRecord(data)) return data;
  return data["data"] ?? data;
}
