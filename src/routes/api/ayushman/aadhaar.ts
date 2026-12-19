import { createFileRoute } from "@tanstack/react-router";

import { searchClean } from "@/lib/api/ayushman";
import { apiJson, errorText } from "@/lib/api/http";

/** GET /api/ayushman/aadhaar?id=<12 digits>&state=<state> */

export const Route = createFileRoute("/api/ayushman/aadhaar")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const id = (url.searchParams.get("id") ?? "").replace(/[\s-]/g, "");
        const state = (url.searchParams.get("state") ?? "JHARKHAND").trim() || "JHARKHAND";
        if (!/^\d{12}$/.test(id)) return apiJson({ ok: false, error: "Aadhaar must be 12 digits" }, 400);
        try {
          return apiJson(await searchClean(id, state, "aadhaar"));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error), beneficiaries: [], cards: [] }, 502);
        }
      },
    },
  },
});
