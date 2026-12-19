import { createFileRoute } from "@tanstack/react-router";

import { apiJson, errorText } from "@/lib/api/http";
import { start } from "@/lib/api/mera-ration";

/** GET /api/mera-ration/lookup?aadhaar=<12 digits> - triggers backend lookup and returns available details. */

export const Route = createFileRoute("/api/mera-ration/lookup")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const aadhaar = new URL(request.url).searchParams.get("aadhaar")?.replace(/[\s-]/g, "") ?? "";
        if (!/^\d{12}$/.test(aadhaar)) {
          return apiJson({ ok: false, error: "aadhaar must be exactly 12 digits" }, 400);
        }
        try {
          const response = await start(aadhaar);
          return apiJson({
            ok: response["ok"] === true,
            aadhaar,
            rationCardNumber: response["rationCardNumber"] ?? "",
            message: response["message"] ?? "",
            details: {
              ration_card_number: response["rationCardNumber"] ?? "",
              message: response["message"] ?? "",
              status: response["ok"] === true ? "Details fetched" : "Lookup failed",
            },
            response,
          });
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 502);
        }
      },
    },
  },
});
