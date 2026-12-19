import { getTool, type ToolId } from "./tools";

/**
 * Sample results. Nothing here is looked up anywhere: every value is picked from the
 * made-up lists below, using a hash of the input so the same input shows the same
 * sample. No real person, device or record is described.
 */

export type ResultField = { label: string; value: string };

export type LookupResult = {
  demo: boolean;
  notice: string;
  toolId: ToolId;
  tool: string;
  query: string;
  generatedAt: string;
  fields: ResultField[];
  /** Beneficiary images returned by a live API, as URLs or data URIs. */
  photos?: string[];
  /** Unflattened API response for Download JSON. */
  raw?: unknown;
};

export type MockResult = LookupResult & { demo: true };

export const DEMO_NOTICE = "Demo Mode, sample data only";

const NAMES = ["Sample Person A", "Sample Person B", "Demo User 01", "Demo User 02", "Test Holder X"];
const CARRIERS = ["DemoTel", "SampleCom", "MockMobile", "TestNet Wireless"];
const CIRCLES = ["Demo Circle North", "Demo Circle South", "Demo Circle East", "Demo Circle West"];
const STATES = ["Sample State", "Demo Pradesh", "Mock Territory", "Testland"];
const CITIES = ["Sampleville", "Demo Nagar", "Mockpur", "Testabad"];
const ISPS = ["DemoNet Broadband", "SampleFiber Ltd", "Mock Cloud Hosting", "TestLink ISP"];
const REGISTRARS = ["Demo Registrar Inc.", "SampleNames LLC", "MockDomains Co."];
const MAKES = ["Demo Motors Swift-X", "Sample Auto City-S", "Mock Wheels Rider 150", "Test Cars Nexa-T"];
const FUELS = ["Petrol", "Diesel", "CNG", "Electric"];
const COLOURS = ["Pearl White", "Graphite Grey", "Midnight Blue", "Signal Red"];
const CARD_TYPES = ["Priority Household (sample)", "Non-Priority (sample)", "Antyodaya (sample)"];
const PLATFORMS = ["SampleGram", "DemoTube", "MockBook", "TestHub", "Chirp (demo)", "PinSample"];

function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) {
    value ^= char.codePointAt(0) ?? 0;
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function pick(list: readonly string[], seed: number, offset = 0): string {
  return list[(seed + offset) % list.length] ?? "Sample";
}

function sampleDate(seed: number, baseYear: number, span: number): string {
  const year = baseYear + (seed % span);
  const month = String((seed % 12) + 1).padStart(2, "0");
  const day = String((seed % 27) + 1).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type Builder = (query: string, seed: number) => ResultField[];

const BUILDERS: Record<ToolId, Builder> = {
  number: (query, seed) => [
    { label: "Number", value: `+91 ${query.slice(0, 5)} ${query.slice(5)}` },
    { label: "Registered name", value: pick(NAMES, seed) },
    { label: "Carrier", value: pick(CARRIERS, seed, 1) },
    { label: "Telecom circle", value: pick(CIRCLES, seed, 2) },
    { label: "Line type", value: seed % 3 === 0 ? "Postpaid" : "Prepaid" },
    { label: "Ported", value: seed % 2 === 0 ? "No" : "Yes" },
    { label: "Spam score", value: `${seed % 40}/100 (low)` },
  ],
  aadhaar: (query, seed) => [
    { label: "Aadhaar", value: `XXXX XXXX ${query.slice(-4)}` },
    { label: "Beneficiary", value: pick(NAMES, seed) },
    { label: "PM-JAY status", value: seed % 3 === 0 ? "Eligible (sample)" : "Not found (sample)" },
    { label: "State", value: pick(STATES, seed, 1) },
    { label: "Photo", value: "Sample only - live API adds a photo" },
  ],
  ration: (query, seed) => [
    { label: "Ration card", value: query },
    { label: "Beneficiary", value: pick(NAMES, seed) },
    { label: "PM-JAY status", value: seed % 3 === 0 ? "Eligible (sample)" : "Not found (sample)" },
    { label: "State", value: pick(STATES, seed, 2) },
    { label: "Photo", value: "Sample only - live API adds a photo" },
  ],
  familyId: (query, seed) => [
    { label: "Family / card number", value: query },
    { label: "Head of household", value: pick(NAMES, seed) },
    { label: "Card type", value: pick(CARD_TYPES, seed) },
    { label: "Members", value: String((seed % 5) + 2) },
    { label: "Fair price shop", value: `FPS-${String(seed % 900).padStart(3, "0")}, ${pick(CITIES, seed, 1)}` },
    { label: "State", value: pick(STATES, seed, 2) },
    { label: "Status", value: "Active (sample)" },
  ],
  abha: (query, seed) => [
    { label: "ABHA ID", value: query },
    { label: "Beneficiary", value: pick(NAMES, seed) },
    { label: "PM-JAY status", value: seed % 3 === 0 ? "Eligible (sample)" : "Not found (sample)" },
    { label: "State", value: pick(STATES, seed, 1) },
    { label: "Photo", value: "Sample only - live API adds a photo" },
  ],
  pmjayId: (query, seed) => [
    { label: "PM-JAY ID", value: query },
    { label: "Beneficiary", value: pick(NAMES, seed) },
    { label: "PM-JAY status", value: seed % 3 === 0 ? "Eligible (sample)" : "Not found (sample)" },
    { label: "State", value: pick(STATES, seed, 1) },
    { label: "Photo", value: "Sample only - live API adds a photo" },
  ],
  rationOtp: (query, seed) => [
    { label: "Aadhaar", value: `XXXX XXXX ${query.slice(-4)}` },
    { label: "OTP sent to", value: `XXXXX${String(seed % 10)}X${query.slice(-2)}` },
    { label: "Card type", value: pick(CARD_TYPES, seed) },
    { label: "Members", value: String((seed % 5) + 2) },
    { label: "Status", value: "Verify OTP to see live details" },
  ],
  ip: (query, seed) => [
    { label: "IP address", value: query },
    { label: "Version", value: query.includes(":") ? "IPv6" : "IPv4" },
    { label: "City", value: pick(CITIES, seed) },
    { label: "Region", value: pick(STATES, seed, 1) },
    { label: "ISP", value: pick(ISPS, seed, 2) },
    { label: "ASN", value: `AS${64512 + (seed % 1000)}` },
    { label: "Proxy / VPN", value: seed % 4 === 0 ? "Likely" : "Not detected" },
    { label: "Timezone", value: "UTC+05:30" },
  ],
  email: (query, seed) => [
    { label: "Email", value: query },
    { label: "Mailbox provider", value: query.split("@")[1] ?? "example.com" },
    { label: "Deliverable", value: seed % 5 === 0 ? "Unknown" : "Yes" },
    { label: "Disposable address", value: seed % 6 === 0 ? "Yes" : "No" },
    { label: "Known breaches", value: `${seed % 4} (sample count)` },
    { label: "First seen", value: sampleDate(seed, 2014, 9) },
  ],
  whois: (query, seed) => [
    { label: "Domain", value: query },
    { label: "Registrar", value: pick(REGISTRARS, seed) },
    { label: "Registered on", value: sampleDate(seed, 2008, 12) },
    { label: "Expires on", value: sampleDate(seed + 7, 2027, 4) },
    { label: "Name servers", value: `ns1.demo-dns.example, ns2.demo-dns.example` },
    { label: "Registrant", value: "Redacted for privacy (sample)" },
    { label: "DNSSEC", value: seed % 2 === 0 ? "Signed" : "Unsigned" },
  ],
  vehicle: (query, seed) => [
    { label: "Registration", value: query },
    { label: "Owner", value: pick(NAMES, seed) },
    { label: "Model", value: pick(MAKES, seed, 1) },
    { label: "Fuel", value: pick(FUELS, seed, 2) },
    { label: "Colour", value: pick(COLOURS, seed, 3) },
    { label: "Registered on", value: sampleDate(seed, 2012, 12) },
    { label: "Insurance", value: `Valid until ${sampleDate(seed + 3, 2027, 2)}` },
    { label: "RTO", value: `${query.slice(0, 4)} - ${pick(CITIES, seed)}` },
  ],
  username: (query, seed) => {
    const found = PLATFORMS.filter((_, index) => ((seed >> index) & 1) === 1);
    const missing = PLATFORMS.filter((platform) => !found.includes(platform));
    return [
      { label: "Username", value: `@${query}` },
      { label: "Profiles found", value: `${found.length} of ${PLATFORMS.length}` },
      { label: "Found on", value: found.length > 0 ? found.join(", ") : "None" },
      { label: "Not found on", value: missing.length > 0 ? missing.join(", ") : "None" },
      { label: "Oldest profile", value: sampleDate(seed, 2011, 12) },
    ];
  },
};

/** Builds the sample result for a validated input. `generatedAt` is an ISO time. */
export function buildMockResult(toolId: ToolId, query: string, generatedAt: string): MockResult {
  const seed = hash(`${toolId}:${query}`);
  return {
    demo: true,
    notice: DEMO_NOTICE,
    toolId,
    tool: getTool(toolId)?.name ?? toolId,
    query,
    generatedAt,
    fields: [...BUILDERS[toolId](query, seed), { label: "Data source", value: "Built-in sample data" }],
  };
}

export function resultToText(result: LookupResult): string {
  const lines = result.fields.map((field) => `${field.label}: ${field.value}`);
  return [`${result.tool} (${result.notice})`, ...lines].join("\n");
}
