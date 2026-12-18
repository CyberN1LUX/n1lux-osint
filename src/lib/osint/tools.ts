import {
  AtSign,
  Car,
  Fingerprint,
  Globe,
  IdCard,
  Mail,
  Network,
  Phone,
  type LucideIcon,
} from "lucide-react";

/**
 * The tool directory. To add a tool: add one entry to TOOLS, one validator in
 * validators.ts and one sample builder in mock-data.ts (both are keyed by ToolId,
 * so the typecheck fails until they exist).
 */

export type CategoryId = "phone" | "identity" | "network" | "domain" | "social" | "vehicle";

export type ToolId =
  | "number"
  | "ration"
  | "aadhaar"
  | "ip"
  | "email"
  | "whois"
  | "vehicle"
  | "username";

export type Category = { id: CategoryId; label: string };

export type Tool = {
  id: ToolId;
  name: string;
  category: CategoryId;
  description: string;
  icon: LucideIcon;
  inputLabel: string;
  placeholder: string;
  /** A made-up value that passes validation, offered as "Use example". */
  example: string;
  inputMode: "text" | "numeric" | "tel" | "email" | "url";
  keywords: string[];
};

export const CATEGORIES: readonly Category[] = [
  { id: "phone", label: "Phone" },
  { id: "identity", label: "Identity" },
  { id: "network", label: "Network" },
  { id: "domain", label: "Domain" },
  { id: "social", label: "Social" },
  { id: "vehicle", label: "Vehicle" },
];

export const TOOLS: readonly Tool[] = [
  {
    id: "number",
    name: "Number to Info",
    category: "phone",
    description: "Carrier, circle and line type for a mobile number.",
    icon: Phone,
    inputLabel: "Mobile number",
    placeholder: "e.g. 9876543210",
    example: "9876543210",
    inputMode: "tel",
    keywords: ["mobile", "phone", "sim", "carrier"],
  },
  {
    id: "ration",
    name: "Ration Card to Info",
    category: "identity",
    description: "Card type, household size and fair price shop.",
    icon: IdCard,
    inputLabel: "Ration card number",
    placeholder: "e.g. RC1234567890",
    example: "RC1234567890",
    inputMode: "text",
    keywords: ["ration", "pds", "household"],
  },
  {
    id: "aadhaar",
    name: "Aadhaar to Info",
    category: "identity",
    description: "Masked ID status, state and linked services.",
    icon: Fingerprint,
    inputLabel: "12-digit number",
    placeholder: "e.g. 2345 6789 0123",
    example: "2345 6789 0123",
    inputMode: "numeric",
    keywords: ["uid", "identity", "id"],
  },
  {
    id: "ip",
    name: "IP to Info",
    category: "network",
    description: "Location, ISP and network details for an IP address.",
    icon: Network,
    inputLabel: "IP address",
    placeholder: "e.g. 203.0.113.42",
    example: "203.0.113.42",
    inputMode: "text",
    keywords: ["ipv4", "ipv6", "geolocation", "isp"],
  },
  {
    id: "email",
    name: "Email to Info",
    category: "identity",
    description: "Deliverability, provider and breach exposure summary.",
    icon: Mail,
    inputLabel: "Email address",
    placeholder: "e.g. demo.user@example.com",
    example: "demo.user@example.com",
    inputMode: "email",
    keywords: ["mail", "breach", "inbox"],
  },
  {
    id: "whois",
    name: "Domain WHOIS",
    category: "domain",
    description: "Registrar, key dates and name servers for a domain.",
    icon: Globe,
    inputLabel: "Domain name",
    placeholder: "e.g. example.com",
    example: "example.com",
    inputMode: "url",
    keywords: ["whois", "registrar", "dns", "website"],
  },
  {
    id: "vehicle",
    name: "Vehicle to Info",
    category: "vehicle",
    description: "Make, fuel type and registration status from a plate.",
    icon: Car,
    inputLabel: "Registration number",
    placeholder: "e.g. MH12AB1234",
    example: "MH12AB1234",
    inputMode: "text",
    keywords: ["rc", "plate", "rto", "car", "bike"],
  },
  {
    id: "username",
    name: "Username Search",
    category: "social",
    description: "Where a handle appears across social platforms.",
    icon: AtSign,
    inputLabel: "Username",
    placeholder: "e.g. demo_user",
    example: "demo_user",
    inputMode: "text",
    keywords: ["handle", "social", "profile", "account"],
  },
];

export function getTool(id: string): Tool | undefined {
  return TOOLS.find((tool) => tool.id === id);
}

export function getCategoryLabel(id: CategoryId): string {
  return CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

/** Live filter used by the hero search box and the category tabs. */
export function filterTools(query: string, category: string, favorites: readonly string[]): Tool[] {
  const needle = query.trim().toLowerCase();
  return TOOLS.filter((tool) => {
    if (category === "favorites" && !favorites.includes(tool.id)) return false;
    if (category !== "all" && category !== "favorites" && tool.category !== category) return false;
    if (needle === "") return true;
    const haystack = [tool.name, tool.description, getCategoryLabel(tool.category), ...tool.keywords]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}
