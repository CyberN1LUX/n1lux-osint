import { createFileRoute } from "@tanstack/react-router";

import { searchClean } from "@/lib/api/ayushman";
import { apiJson, errorText } from "@/lib/api/http";

/**
 * GET /api/ayushman/pmjay?id=<id>&state=<state>&type=<aadhaar|ration|abha|pmjay>
 * Full PM-JAY eligibility details, including beneficiary photo data URIs.
 */

const ID_TYPES = ["aadhaar", "aadhar", "ration", "abha", "pmjay", "uid", "rc", "abhaid", "pmjayid"];

export const Route = createFileRoute("/api/ayushman/pmjay")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const id = (url.searchParams.get("id") ?? "").trim();
        const state = (url.searchParams.get("state") ?? "JHARKHAND").trim() || "JHARKHAND";
        const type = (url.searchParams.get("type") ?? "aadhaar").trim() || "aadhaar";

        if (id === "") {
          return apiJson({ ok: false, error: "Missing id. Example: ?id=847249580454" }, 400);
        }
        if (!ID_TYPES.includes(type.toLowerCase())) {
          return apiJson({ ok: false, error: "type must be aadhaar, ration, abha or pmjay" }, 400);
        }
        if (!/^[A-Za-z0-9\-/ ]{6,32}$/.test(id)) {
          return apiJson({ ok: false, error: "Invalid id" }, 400);
        }

        try {
          const result = await searchClean(id, state, type);
          return apiJson(result);
        } catch (error) {
          const message = errorText(error);
          const badRequest =
            message.startsWith("Unknown state") ||
            message.startsWith("Unknown state code") ||
            message.startsWith("type must") ||
            message.startsWith("Missing id") ||
            message.startsWith("Aadhaar must");
          return apiJson(
            { ok: false, error: message, beneficiaries: [], cards: [] },
            badRequest ? 400 : 502,
          );
        }
      },
    },
  },
});
