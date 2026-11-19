export function formatBytes(size: number | null | undefined): string {
  if (size === null || size === undefined || Number.isNaN(size)) return "0 B";
  if (size <= 0) return "0 B";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10240 ? 1 : 0)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatTimeAgo(timestampMs: number): string {
  if (!timestampMs) return "Just now";
  const minutes = Math.max(0, Math.floor((Date.now() - timestampMs) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

export function sanitizeFileName(fileName: string): string {
  const cleaned = fileName.replace(/[\\/:*?"<>|]/g, "_").trim();
  return (cleaned || "vault-file").slice(0, 240);
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFileName(fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = sanitizeFileName(fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function openExternalLinkSafe(url: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = "application/octet-stream"): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mime = mimeMatch?.[1] || fallbackMime;

  if (header.includes(";base64")) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  return new Blob([decodeURIComponent(payload)], { type: mime });
}

async function encodeCanvasJpegSafe(
  canvas: HTMLCanvasElement,
  initialQuality = 0.82,
  maxDataUrlLength = 320_000,
): Promise<{ dataUrl: string; blob: Blob }> {
  let q = initialQuality;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  while (dataUrl.length > maxDataUrlLength && q > 0.45) {
    q = Math.max(0.45, Math.round((q - 0.1) * 100) / 100);
    dataUrl = canvas.toDataURL("image/jpeg", q);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Could not encode image."))),
      "image/jpeg",
      q,
    );
  });
  return { dataUrl, blob };
}

/** Center-crops an image file to the given dimensions and returns a compact JPEG data URL + Blob. */
export async function compressImageToCover(
  file: File,
  width: number,
  height: number,
  quality = 0.82,
): Promise<{ dataUrl: string; blob: Blob }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Selected file could not be decoded as an image."));
      image.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image processing is unavailable in this browser.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.max(width / img.width, height / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    return await encodeCanvasJpegSafe(canvas, quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Renders a LinkedIn-standard 1584x396 (4:1) cover banner with user zoom and normalized pan offsets (-1..1).
 * offsetX = 0, offsetY = 0 means centered; -1/+1 shifts to full left/top or right/bottom overflow edge.
 */
export async function renderBanner1584x396(params: {
  imageSrc: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
}): Promise<{ dataUrl: string; blob: Blob }> {
  const { imageSrc, zoom, offsetX, offsetY } = params;
  const TARGET_W = 1584;
  const TARGET_H = 396;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    if (/^https?:\/\//i.test(imageSrc)) {
      image.crossOrigin = "anonymous";
    }
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(
        new Error(
          "Could not load image for repositioning. Please select the banner image from your device.",
        ),
      );
    image.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = TARGET_W;
  canvas.height = TARGET_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas image processing is unavailable in this browser.");

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, TARGET_W, TARGET_H);

  const clampedZoom = Math.min(3, Math.max(1, zoom));
  const baseScale = Math.max(TARGET_W / img.width, TARGET_H / img.height);
  const scale = baseScale * clampedZoom;
  const drawW = img.width * scale;
  const drawH = img.height * scale;

  const maxShiftX = Math.max(0, (drawW - TARGET_W) / 2);
  const maxShiftY = Math.max(0, (drawH - TARGET_H) / 2);
  const clampedOffsetX = Math.min(1, Math.max(-1, offsetX));
  const clampedOffsetY = Math.min(1, Math.max(-1, offsetY));

  const drawX = (TARGET_W - drawW) / 2 + clampedOffsetX * maxShiftX;
  const drawY = (TARGET_H - drawH) / 2 + clampedOffsetY * maxShiftY;

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  return await encodeCanvasJpegSafe(canvas, 0.84, 320_000);
}

