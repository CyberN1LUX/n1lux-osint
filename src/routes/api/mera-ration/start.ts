import { createFileRoute } from "@tanstack/react-router";

import { apiJson, errorText } from "@/lib/api/http";
import { start } from "@/lib/api/mera-ration";

/** GET /api/mera-ration/start?aadhaar=<12 digits> — encrypt Aadhaar and send OTP. */

export const Route = createFileRoute("/api/mera-ration/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const aadhaar = new URL(request.url).searchParams.get("aadhaar")?.replace(/[\s-]/g, "") ?? "";
        if (!/^\d{12}$/.test(aadhaar)) {
          return apiJson({ ok: false, error: "aadhaar must be exactly 12 digits" }, 400);
        }
        try {
          return apiJson(await start(aadhaar));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 502);
        }
      },
    },
  },
});
