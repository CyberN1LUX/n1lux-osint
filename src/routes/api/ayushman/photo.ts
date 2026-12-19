import { createFileRoute } from "@tanstack/react-router";

import { apiJson } from "@/lib/api/http";

/** GET /api/ayushman/photo?data=<base64 or data URI> — safe image proxy for <img> tags. */

function photoFromDataUri(uri: string): { bytes: Uint8Array; mime: string } | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(uri);
  if (match === null) return null;
  let raw: string;
  try {
    raw = atob(match[2] ?? "");
  } catch {
    return null;
  }
  const out = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    out[index] = raw.charCodeAt(index);
  }
  return { bytes: out, mime: match[1] || "image/jpeg" };
}

export const Route = createFileRoute("/api/ayushman/photo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const data = url.searchParams.get("data") ?? "";
        const photo = photoFromDataUri(
          data.startsWith("data:") ? data : `data:image/jpeg;base64,${data}`,
        );
        if (photo === null || photo.bytes.length === 0) {
          return apiJson({ error: "Invalid photo data" }, 400);
        }
        const buffer = new ArrayBuffer(photo.bytes.byteLength);
        new Uint8Array(buffer).set(photo.bytes);
        return new Response(buffer, {
          status: 200,
          headers: {
            "content-type": photo.mime,
            "cache-control": "public, max-age=3600",
            "content-length": String(photo.bytes.length),
          },
        });
      },
    },
  },
});
