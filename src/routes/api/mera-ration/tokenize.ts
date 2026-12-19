import { createFileRoute } from "@tanstack/react-router";

import { apiJson } from "@/lib/api/http";
import { tokenize } from "@/lib/api/mera-ration";

/** GET /api/mera-ration/tokenize?aadhaar=<12 digits> — just the encrypted Aadhaar token. */

export const Route = createFileRoute("/api/mera-ration/tokenize")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const aadhaar = new URL(request.url).searchParams.get("aadhaar")?.replace(/[\s-]/g, "") ?? "";
        if (!/^\d{12}$/.test(aadhaar)) {
          return apiJson({ ok: false, error: "aadhaar must be exactly 12 digits" }, 400);
        }
        return apiJson(tokenize(aadhaar));
      },
    },
  },
});
