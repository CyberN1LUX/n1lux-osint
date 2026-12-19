import { createFileRoute } from "@tanstack/react-router";

import { searchClean } from "@/lib/api/ayushman";
import { apiJson, errorText } from "@/lib/api/http";

/** GET /api/ayushman/pmjay-id?id=<pmjay id>&state=<state> */

export const Route = createFileRoute("/api/ayushman/pmjay-id")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const id = (url.searchParams.get("id") ?? "").trim().toUpperCase();
        const state = (url.searchParams.get("state") ?? "JHARKHAND").trim() || "JHARKHAND";
        if (!/^[A-Z0-9]{6,20}$/.test(id)) return apiJson({ ok: false, error: "Invalid PM-JAY ID" }, 400);
        try {
          return apiJson(await searchClean(id, state, "pmjay"));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error), beneficiaries: [], cards: [] }, 502);
        }
      },
    },
  },
});
