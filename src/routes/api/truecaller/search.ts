import { createFileRoute } from "@tanstack/react-router";

import { apiJson } from "@/lib/api/http";
import { search } from "@/lib/api/truecaller";

/** GET /api/truecaller/search?number=<phone>&country=IN */

export const Route = createFileRoute("/api/truecaller/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const number = (url.searchParams.get("number") ?? "").replace(/[\s\-().]/g, "");
        const country = (url.searchParams.get("country") ?? "IN").toUpperCase();

        if (number.length < 8 || number.length > 15) {
          return apiJson({ ok: false, error: "number must have 8-15 digits" }, 400);
        }
        return apiJson(await search(number, country));
      },
    },
  },
});
