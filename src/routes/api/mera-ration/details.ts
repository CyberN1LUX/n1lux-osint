import { createFileRoute } from "@tanstack/react-router";

import { apiJson, errorText } from "@/lib/api/http";
import { fetchDetails } from "@/lib/api/mera-ration";

/** GET /api/mera-ration/details?token=<accessToken>&rcn=<card>&user=<appUserId> */

export const Route = createFileRoute("/api/mera-ration/details")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = (url.searchParams.get("token") ?? "").trim();
        const rcn = (url.searchParams.get("rcn") ?? "").trim();
        const user = (url.searchParams.get("user") ?? "").trim();

        if (token === "" || rcn === "") {
          return apiJson({ ok: false, error: "token and rcn are required" }, 400);
        }

        try {
          return apiJson(await fetchDetails(rcn, token, user));
        } catch (error) {
          return apiJson({ ok: false, error: errorText(error) }, 502);
        }
      },
    },
  },
});
