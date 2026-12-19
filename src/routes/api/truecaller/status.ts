import { createFileRoute } from "@tanstack/react-router";

import { apiJson } from "@/lib/api/http";
import { status } from "@/lib/api/truecaller";

/** GET /api/truecaller/status — shows whether the Truecaller token is configured. */

export const Route = createFileRoute("/api/truecaller/status")({
  server: {
    handlers: {
      GET: async () => apiJson(status()),
    },
  },
});
