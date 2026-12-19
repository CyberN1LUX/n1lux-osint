import { createFileRoute } from "@tanstack/react-router";

import { lookup } from "@/lib/api/family-info";
import { apiJson, errorText } from "@/lib/api/http";

/** GET /api/family-info/lookup?card=<ration card number>&refresh=1 */

export const Route = createFileRoute("/api/family-info/lookup")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const card = (url.searchParams.get("card") ?? "").trim();
        if (card === "" || !/^[A-Za-z0-9\-/ ]{4,32}$/.test(card)) {
          return apiJson({ ok: false, error: "card must be a valid ration card number" }, 400);
        }
        try {
          return apiJson(await lookup(card, url.searchParams.get("refresh") === "1"));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 502);
        }
      },
    },
  },
});
