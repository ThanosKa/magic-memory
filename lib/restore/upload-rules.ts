const MB = 1024 * 1024;

const ACCEPTED_TYPES = {
  "image/jpeg": { label: "JPG", extensions: [".jpg", ".jpeg"] },
  "image/png": { label: "PNG", extensions: [".png"] },
  "image/webp": { label: "WebP", extensions: [".webp"] },
} as const;

type AcceptedType = keyof typeof ACCEPTED_TYPES;

export const DROPZONE_MAX_BYTES = 20 * MB;

export const COMPRESSION_TARGET = {
  maxDimension: 1536,
  maxBytes: 3.5 * MB,
} as const;

const SERVER_MAX_BYTES = 10 * MB;
const SERVER_MAX_PNG_DIMENSION = 4000;
export const PNG_HEADER_BYTES = 24;

const labels = Object.values(ACCEPTED_TYPES).map((type) => type.label);
const megabytes = (bytes: number) => `${bytes / MB}MB`;

export const DROPZONE_ACCEPT: Record<string, string[]> = Object.fromEntries(
  Object.entries(ACCEPTED_TYPES).map(([mime, type]) => [
    mime,
    [...type.extensions],
  ]),
);

export const DROPZONE_TEXT = {
  hint: `${labels.join(", ")} up to ${megabytes(DROPZONE_MAX_BYTES)}`,
  tooLarge: `The file you selected is too large. Please upload an image under ${megabytes(DROPZONE_MAX_BYTES)}.`,
  invalidType: `Please upload a valid image file (${labels.slice(0, -1).join(", ")}, or ${labels.at(-1)}).`,
} as const;

type UploadRejection =
  | { kind: "invalid_type"; type: string }
  | { kind: "too_large"; size: number }
  | { kind: "png_too_large"; width: number; height: number };

type UploadCheck =
  | { ok: true }
  | { ok: false; rejection: UploadRejection; message: string };

function isAcceptedType(type: string): type is AcceptedType {
  return Object.hasOwn(ACCEPTED_TYPES, type);
}

function pngDimensions(
  head: Uint8Array,
): { width: number; height: number } | null {
  if (head[0] !== 0x89 || head[1] !== 0x50) return null;
  if (head.byteLength < PNG_HEADER_BYTES) return null;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function rejectionMessage(rejection: UploadRejection): string {
  switch (rejection.kind) {
    case "invalid_type":
      return `Invalid file type. Supported: ${labels.join(", ")}`;
    case "too_large":
      return `File too large. Maximum size: ${megabytes(SERVER_MAX_BYTES)}`;
    case "png_too_large":
      return `Image dimensions ${rejection.width}x${rejection.height} exceed maximum ${SERVER_MAX_PNG_DIMENSION}x${SERVER_MAX_PNG_DIMENSION}`;
    default: {
      const _exhaustive: never = rejection;
      return _exhaustive;
    }
  }
}

function rejectionOf({
  type,
  size,
  head,
}: {
  type: string;
  size: number;
  head: Uint8Array;
}): UploadRejection | null {
  if (!isAcceptedType(type)) return { kind: "invalid_type", type };
  if (size > SERVER_MAX_BYTES) return { kind: "too_large", size };
  const png = pngDimensions(head);
  if (
    png &&
    (png.width > SERVER_MAX_PNG_DIMENSION ||
      png.height > SERVER_MAX_PNG_DIMENSION)
  ) {
    return { kind: "png_too_large", ...png };
  }
  return null;
}

export function checkUpload(file: {
  type: string;
  size: number;
  head: Uint8Array;
}): UploadCheck {
  const rejection = rejectionOf(file);
  if (!rejection) return { ok: true };
  return { ok: false, rejection, message: rejectionMessage(rejection) };
}
