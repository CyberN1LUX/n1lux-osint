import { createFileRoute } from "@tanstack/react-router";

import { apiJson, errorText } from "@/lib/api/http";
import { normalizePhone } from "@/lib/api/truecaller";

/** GET /api/truecaller/normalize?number=<phone>&country=IN */

export const Route = createFileRoute("/api/truecaller/normalize")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const number = (url.searchParams.get("number") ?? "").replace(/[\s\-().]/g, "");
        const country = (url.searchParams.get("country") ?? "IN").toUpperCase();
        if (number === "") {
          return apiJson({ ok: false, error: "number is required" }, 400);
        }
        try {
          return apiJson({ ok: true, data: normalizePhone(number, country) });
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 400);
        }
      },
    },
  },
});
