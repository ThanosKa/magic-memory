// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  COMPRESSION_TARGET,
  DROPZONE_ACCEPT,
  DROPZONE_MAX_BYTES,
  DROPZONE_TEXT,
  checkUpload,
} from "@/lib/restore/upload-rules";

const MB = 1024 * 1024;
const JPEG_HEAD = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

function pngHead({ width, height }: { width: number; height: number }) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpegClaimingDimensions({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  const bytes = pngHead({ width, height });
  bytes.set(JPEG_HEAD);
  return bytes;
}

describe("checkUpload", () => {
  it.each([
    { name: "a JPEG", type: "image/jpeg", size: 1, head: JPEG_HEAD },
    { name: "a WebP", type: "image/webp", size: 1, head: JPEG_HEAD },
    {
      name: "a PNG",
      type: "image/png",
      size: 1,
      head: pngHead({ width: 10, height: 10 }),
    },
    {
      name: "exactly 10MB",
      type: "image/jpeg",
      size: 10 * MB,
      head: JPEG_HEAD,
    },
    {
      name: "a PNG of exactly 4000x4000",
      type: "image/png",
      size: 1,
      head: pngHead({ width: 4000, height: 4000 }),
    },
    {
      name: "a JPEG past 4000px, since only a PNG header is read",
      type: "image/jpeg",
      size: 1,
      head: jpegClaimingDimensions({ width: 9000, height: 9000 }),
    },
  ])("accepts $name", ({ type, size, head }) => {
    expect(checkUpload({ type, size, head })).toEqual({ ok: true });
  });

  it.each([
    {
      name: "a GIF",
      type: "image/gif",
      size: 1,
      head: JPEG_HEAD,
      kind: "invalid_type",
      message: "Invalid file type. Supported: JPG, PNG, WebP",
    },
    {
      name: "a file with no type",
      type: "",
      size: 1,
      head: JPEG_HEAD,
      kind: "invalid_type",
      message: "Invalid file type. Supported: JPG, PNG, WebP",
    },
    {
      name: "one byte over 10MB",
      type: "image/jpeg",
      size: 10 * MB + 1,
      head: JPEG_HEAD,
      kind: "too_large",
      message: "File too large. Maximum size: 10MB",
    },
    {
      name: "a PNG 4001px wide",
      type: "image/png",
      size: 1,
      head: pngHead({ width: 4001, height: 10 }),
      kind: "png_too_large",
      message: "Image dimensions 4001x10 exceed maximum 4000x4000",
    },
    {
      name: "a PNG 4001px tall",
      type: "image/png",
      size: 1,
      head: pngHead({ width: 10, height: 4001 }),
      kind: "png_too_large",
      message: "Image dimensions 10x4001 exceed maximum 4000x4000",
    },
  ])("rejects $name", ({ type, size, head, kind, message }) => {
    expect(checkUpload({ type, size, head })).toMatchObject({
      ok: false,
      rejection: { kind },
      message,
    });
  });
});

describe("dropzone and compression rules", () => {
  it("accepts JPG, PNG and WebP up to 20MB, and says 20MB", () => {
    expect(DROPZONE_ACCEPT).toEqual({
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"],
      "image/webp": [".webp"],
    });
    expect(DROPZONE_MAX_BYTES).toBe(20 * MB);
    expect(DROPZONE_TEXT).toEqual({
      hint: "JPG, PNG, WebP up to 20MB",
      tooLarge:
        "The file you selected is too large. Please upload an image under 20MB.",
      invalidType: "Please upload a valid image file (JPG, PNG, or WebP).",
    });
  });

  it("compresses to a JPEG of 1536px and 3.5MB that the server accepts", () => {
    expect(COMPRESSION_TARGET).toEqual({
      maxDimension: 1536,
      maxBytes: 3.5 * MB,
    });
    expect(
      checkUpload({
        type: "image/jpeg",
        size: COMPRESSION_TARGET.maxBytes,
        head: JPEG_HEAD,
      }),
    ).toEqual({ ok: true });
  });
});
