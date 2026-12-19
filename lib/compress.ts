// Browser-only helpers that shrink attachments before they are uploaded.
//
// Photos of bills are the bulk of uploads: they are downscaled to at most
// 1600px on the long edge and re-encoded as WebP (JPEG where WebP encoding is
// unavailable) at ~70% quality — typically 3–6 MB phone photos become 150–400 KB
// while the text on a receipt stays readable. Other files (PDFs etc.) are
// uploaded as-is but capped in size.

export const MAX_IMAGE_EDGE = 1600;
export const IMAGE_QUALITY = 0.7;
export const MAX_OTHER_BYTES = 5 * 1024 * 1024; // 5 MB for PDFs and documents
export const MAX_FILES = 8;

export const ACCEPT = "image/*,application/pdf,.heic,.heif,.xlsx,.xls,.csv,.doc,.docx";

const RASTER = /^image\/(jpeg|jpg|png|webp|heic|heif|bmp|tiff)$/i;

export type PreparedFile = {
  file: Blob;
  name: string;
  type: string;
  originalSize: number;
  size: number;
  compressed: boolean;
};

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

function swapExtension(name: string, ext: string) {
  const base = name.replace(/\.[^.]+$/, "") || "receipt";
  return `${base}.${ext}`;
}

async function compressImage(file: File): Promise<PreparedFile | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null; // e.g. HEIC on browsers that can't decode it
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff"; // flatten transparency (PNG screenshots) onto white
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let blob = await canvasToBlob(canvas, "image/webp", IMAGE_QUALITY);
  let type = "image/webp";
  let ext = "webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await canvasToBlob(canvas, "image/jpeg", IMAGE_QUALITY);
    type = "image/jpeg";
    ext = "jpg";
  }
  if (!blob) return null;
  if (blob.size >= file.size && file.size <= MAX_OTHER_BYTES && /jpe?g|webp/.test(file.type)) {
    // Already small and in a web format: keep the original.
    return { file, name: file.name, type: file.type, originalSize: file.size, size: file.size, compressed: false };
  }
  return { file: blob, name: swapExtension(file.name, ext), type, originalSize: file.size, size: blob.size, compressed: true };
}

export async function prepareFile(file: File): Promise<PreparedFile> {
  const looksLikeImage = RASTER.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  if (looksLikeImage) {
    const out = await compressImage(file);
    if (out) return out;
  }
  if (file.size > MAX_OTHER_BYTES) {
    throw new Error(`“${file.name}” is ${(file.size / 1024 / 1024).toFixed(1)} MB. Files other than photos must be under 5 MB.`);
  }
  return { file, name: file.name, type: file.type || "application/octet-stream", originalSize: file.size, size: file.size, compressed: false };
}

export function safeStorageName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(-80);
  return cleaned || "file";
}
