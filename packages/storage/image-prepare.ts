import {
  assertImageTypeSupported,
  IMAGE_TRANSPORT_MAX_BYTES,
  validateImageFile,
} from "./image-validation";

const KB = 1024;
const MB = 1024 * KB;

export type EncodingStep = {
  readonly maxEdgePx: number;
  readonly quality: number;
};

export type PreparedImage = {
  readonly file: File;
  readonly originalBytes: number;
  readonly optimized: boolean;
};

/**
 * Tried in order: sharper first, then smaller and more compressed. The
 * original feeds the player's cromo (264x317 CSS px, `object-cover`), so a
 * landscape photo needs about 1600 px on its long edge to stay sharp at 3x.
 * Avatars use a server-side thumbnail and never download this file.
 */
const ENCODING_STEPS: readonly EncodingStep[] = [
  { maxEdgePx: 2048, quality: 0.85 },
  { maxEdgePx: 2048, quality: 0.75 },
  { maxEdgePx: 1600, quality: 0.8 },
  { maxEdgePx: 1280, quality: 0.75 },
];

const UNREDUCIBLE_MESSAGE =
  "No pudimos reducir esta foto lo suficiente. Prueba con otra imagen.";

/** Shown when the upload request itself fails (network, timeout, server error). */
export const UPLOAD_FAILED_MESSAGE =
  "No se pudo subir la foto. Revisa tu conexión e inténtalo de nuevo.";

export function scaleToFit(
  width: number,
  height: number,
  maxEdgePx: number
): { width: number; height: number } {
  const longestEdge = Math.max(width, height);
  if (longestEdge <= maxEdgePx) {
    return { width, height };
  }

  const ratio = maxEdgePx / longestEdge;
  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio),
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes >= MB) {
    return `${(bytes / MB).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;
  }

  return `${Math.round(bytes / KB).toLocaleString("es-ES")} KB`;
}

export async function encodeWithinBudget({
  budgetBytes,
  steps,
  encode,
}: {
  readonly budgetBytes: number;
  readonly steps: readonly EncodingStep[];
  readonly encode: (step: EncodingStep) => Promise<Blob>;
}): Promise<Blob> {
  for (const step of steps) {
    const blob = await encode(step);
    if (blob.size <= budgetBytes) {
      return blob;
    }
  }

  throw new Error(UNREDUCIBLE_MESSAGE);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function drawScaled(
  bitmap: ImageBitmap,
  maxEdgePx: number,
  background: string | null
): HTMLCanvasElement {
  const { width, height } = scaleToFit(bitmap.width, bitmap.height, maxEdgePx);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No pudimos procesar esta imagen. Prueba con otra.");
  }

  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

async function encodeStep(
  bitmap: ImageBitmap,
  step: EncodingStep
): Promise<Blob> {
  // WebP keeps transparency, so club logos stay transparent.
  const webp = await canvasToBlob(
    drawScaled(bitmap, step.maxEdgePx, null),
    "image/webp",
    step.quality
  );
  if (webp?.type === "image/webp") {
    return webp;
  }

  // Some browsers (older Safari) silently return PNG for WebP. JPEG has no
  // alpha and would turn transparent pixels black, so paint white first.
  const jpeg = await canvasToBlob(
    drawScaled(bitmap, step.maxEdgePx, "#ffffff"),
    "image/jpeg",
    step.quality
  );
  if (!jpeg) {
    throw new Error("No pudimos procesar esta imagen. Prueba con otra.");
  }

  return jpeg;
}

const FILE_EXTENSION_PATTERN = /\.[^.]+$/;

function optimizedFileName(originalName: string, mimeType: string): string {
  const baseName =
    originalName.replace(FILE_EXTENSION_PATTERN, "").trim() || "foto";
  const extension = mimeType === "image/webp" ? "webp" : "jpg";
  return `${baseName}.${extension}`;
}

/**
 * Makes a picked image fit the upload body limit. Images under the limit go
 * through unchanged after the same checks the server runs. Larger images are
 * decoded, scaled to fit, and re-encoded in the browser.
 */
export async function prepareImageForUpload(
  file: File
): Promise<PreparedImage> {
  if (!file || file.size === 0) {
    throw new Error("Selecciona una imagen válida.");
  }

  assertImageTypeSupported(file);

  if (file.size <= IMAGE_TRANSPORT_MAX_BYTES) {
    await validateImageFile(file);
    return { file, originalBytes: file.size, optimized: false };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No pudimos leer esta imagen. Prueba con JPG o PNG.");
  }

  try {
    const blob = await encodeWithinBudget({
      budgetBytes: IMAGE_TRANSPORT_MAX_BYTES,
      steps: ENCODING_STEPS,
      encode: (step) => encodeStep(bitmap, step),
    });

    return {
      file: new File([blob], optimizedFileName(file.name, blob.type), {
        type: blob.type,
        lastModified: Date.now(),
      }),
      originalBytes: file.size,
      optimized: true,
    };
  } finally {
    bitmap.close();
  }
}
