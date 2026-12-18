const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_SIZE = 256;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img), { once: true });
    img.addEventListener("error", () => reject(new Error("Could not read that image file.")), {
      once: true,
    });
    img.src = url;
  });
}

/**
 * Validates, center-crops, and resizes an uploaded profile photo to a compact 256x256 data URL
 * so it saves cleanly into `profiles.avatar_path` without needing external storage buckets.
 */
export async function prepareAvatarDataUrl(
  file: File,
): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, error: "Choose a PNG, JPG, WebP, or GIF image." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width === 0 || height === 0) {
      return { ok: false, error: "That image appears to be empty." };
    }

    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);

    const canvas = document.createElement("canvas");
    canvas.width = TARGET_SIZE;
    canvas.height = TARGET_SIZE;
    const ctx = canvas.getContext("2d");
    if (ctx === null) {
      return { ok: false, error: "Image processing is unavailable in this browser." };
    }

    ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);
    const webp = canvas.toDataURL("image/webp", 0.82);
    const dataUrl = webp.startsWith("data:image/webp")
      ? webp
      : canvas.toDataURL("image/jpeg", 0.84);
    return { ok: true, dataUrl };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not process that photo.",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
