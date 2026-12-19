import { createFileRoute } from "@tanstack/react-router";

import { status } from "@/lib/api/family-info";
import { apiJson } from "@/lib/api/http";

/** GET /api/family-info/status */

export const Route = createFileRoute("/api/family-info/status")({
  server: {
    handlers: {
      GET: async () => apiJson(status()),
    },
  },
});
