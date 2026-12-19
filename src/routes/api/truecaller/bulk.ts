import { createFileRoute } from "@tanstack/react-router";

import { apiJson } from "@/lib/api/http";
import { bulk } from "@/lib/api/truecaller";

/** GET /api/truecaller/bulk?numbers=<n1,n2>&country=IN (max 10 numbers) */

export const Route = createFileRoute("/api/truecaller/bulk")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const country = (url.searchParams.get("country") ?? "IN").toUpperCase();
        const numbers = (url.searchParams.get("numbers") ?? "")
          .split(",")
          .map((value) => value.replace(/[\s\-().]/g, ""))
          .filter((value) => value !== "");

        if (numbers.length === 0 || numbers.length > 10) {
          return apiJson({ ok: false, error: "supply 1 to 10 comma-separated numbers" }, 400);
        }
        return apiJson(await bulk(numbers, country));
      },
    },
  },
});
