import { createFileRoute } from "@tanstack/react-router";

import { searchClean } from "@/lib/api/ayushman";
import { apiJson, errorText } from "@/lib/api/http";

/** GET /api/ayushman/ration?id=<ration card>&state=<state> */

export const Route = createFileRoute("/api/ayushman/ration")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const id = (url.searchParams.get("id") ?? "").trim();
        const state = (url.searchParams.get("state") ?? "JHARKHAND").trim() || "JHARKHAND";
        if (!/^[A-Za-z0-9\-/ ]{6,32}$/.test(id)) return apiJson({ ok: false, error: "Invalid ration card number" }, 400);
        try {
          return apiJson(await searchClean(id, state, "ration"));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error), beneficiaries: [], cards: [] }, 502);
        }
      },
    },
  },
});
