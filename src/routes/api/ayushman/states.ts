import { createFileRoute } from "@tanstack/react-router";

import { listStates } from "@/lib/api/ayushman";
import { apiJson } from "@/lib/api/http";

/** GET /api/ayushman/states — state names and NHA state codes for the PM-JAY form. */

export const Route = createFileRoute("/api/ayushman/states")({
  server: {
    handlers: {
      GET: async () => apiJson(listStates()),
    },
  },
});
