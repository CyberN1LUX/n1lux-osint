import { createFileRoute } from "@tanstack/react-router";

import { apiJson, errorText } from "@/lib/api/http";
import { finish } from "@/lib/api/mera-ration";

/**
 * GET /api/mera-ration/finish?aadhaar=<12>&otp=<code>&txn=<txnId>&imei=<imeiNo>&rcn=<card>
 * Verifies OTP, creates a session and returns card/family/entitlement details.
 */

export const Route = createFileRoute("/api/mera-ration/finish")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const aadhaar = (url.searchParams.get("aadhaar") ?? "").replace(/[\s-]/g, "");
        const otp = (url.searchParams.get("otp") ?? "").trim();
        const txn = (url.searchParams.get("txn") ?? "").trim();
        const imei = (url.searchParams.get("imei") ?? "").trim();
        const rcn = (url.searchParams.get("rcn") ?? "").trim();

        if (!/^\d{12}$/.test(aadhaar) || otp === "" || txn === "") {
          return apiJson(
            { ok: false, error: "aadhaar (12 digits), otp and txn are required" },
            400,
          );
        }

        try {
          return apiJson(await finish(aadhaar, otp, txn, imei, rcn));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 502);
        }
      },
    },
  },
});
