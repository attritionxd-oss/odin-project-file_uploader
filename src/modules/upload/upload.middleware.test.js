import { jest, describe, beforeAll, it, expect } from "@jest/globals";

jest.unstable_mockModule("multer", () => {
  const multerMock = jest.fn(() => ({
    single: jest.fn(() => (_req, _res, next) => next()),
  }));
  multerMock.memoryStorage = jest.fn(() => ({}));
  multerMock.MulterError = class MulterError extends Error {};
  return { default: multerMock };
});

jest.unstable_mockModule("#modules/renderer/renderHelper.js", () => ({
  renderWithLayout: jest.fn(),
}));

let startsWithBytes;
let asciiAt;
let isPlainTextSafe;
let detectMagicByteMime;
let isMagicByteValidForMime;
let sanitizeUploadFilename;

beforeAll(async () => {
  const mod = await import("./upload.middleware.js");
  ({
    startsWithBytes,
    asciiAt,
    isPlainTextSafe,
    detectMagicByteMime,
    isMagicByteValidForMime,
    sanitizeUploadFilename,
  } = mod);
});

describe("startsWithBytes", () => {
  it("should return true when buffer begins with exact byte sequence and false on mismatch or short buffer", () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01]);
    expect(startsWithBytes(pngHeader, [0x89, 0x50, 0x4e, 0x47])).toBe(true);
    expect(startsWithBytes(pngHeader, [0x89, 0x50, 0x00, 0x47])).toBe(false);
    expect(startsWithBytes(pngHeader, [0x89, [0x89, 0x50]])).toBe(false);
    expect(startsWithBytes("not-a-buffer", [0x89])).toBe(false);
  });
});

describe("asciiAt", () => {
  it("should match ASCII string at given byte offset and rejects out-of-range or non-matching slices", () => {
    const riffWebp = Buffer.from("RIFF1234WEBPextra", "ascii");
    expect(asciiAt(riffWebp, 0, "RIFF")).toBe(true);
    expect(asciiAt(riffWebp, 8, "WEBP")).toBe(true);
    expect(asciiAt(riffWebp, 8, "MP4!")).toBe(false);
    expect(asciiAt(Buffer.from("WEB", "ascii"), 0, "WEBP")).toBe(false);
  });
});

describe("isPlainTextSafe", () => {
  it("should accept safe text with allowed whitespace and rejects null bytes, control chars, or HTML/script payloads", () => {
    let testString = "hello, world\t\r\nline 2";
    expect(isPlainTextSafe(Buffer.from(testString, "utf8"))).toBe(true);
    testString = "abc\0def";
    expect(isPlainTextSafe(Buffer.from(testString, "utf8"))).toBe(false);
    testString = "abc\x01def";
    expect(isPlainTextSafe(Buffer.from(testString, "utf8"))).toBe(false);
    testString = "<!doctype html><html></html>";
    expect(isPlainTextSafe(Buffer.from(testString, "utf8"))).toBe(false);
    testString = "<script>alert(1)</script>";
    expect(isPlainTextSafe(Buffer.from(testString, "utf8"))).toBe(false);
    expect(isPlainTextSafe(Buffer.alloc(0))).toBe(false);
  });
});

describe("detectMagicByteMime", () => {
  it("should identify binary signatures, JSON, and plain text whil returning null for unknown bytes", () => {
    let testBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectMagicByteMime(testBuf)).toBe("image/png");
    testBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    expect(detectMagicByteMime(testBuf)).toBe("image/jpeg");
    testBuf = Buffer.from("GIF89a...", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("image/gif");
    testBuf = Buffer.from("RIFFxxxxWEBP", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("image/webp");
    testBuf = Buffer.from("%PDF-1.7", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("application/pdf");
    testBuf = Buffer.from("0000ftypmp42", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("video/mp4");
    testBuf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01]);
    expect(detectMagicByteMime(testBuf)).toBe("video/webm");
    testBuf = Buffer.from("Oggs...", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("video/ogg");
    testBuf = Buffer.from('{"ok":true}', "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("application/json");
    testBuf = Buffer.from("a,b,c\n1,2,3", "ascii");
    expect(detectMagicByteMime(testBuf)).toBe("text/plain");
    testBuf = Buffer.from([0x00, 0x01, 0x02, 0x03]);
    expect(detectMagicByteMime(testBuf)).toBeNull();
  });
});

describe("isMagicByteValidForMime", () => {
  it("should validate matching signatures and rejects spoofed MIME types", () => {
    const pngBuf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const csvBuf = Buffer.from("name,score\nalice,10", "utf8");

    expect(isMagicByteValidForMime(pngBuf, "image/png")).toBe(true);
    expect(isMagicByteValidForMime(pngBuf, "image/jpeg")).toBe(false);
    expect(isMagicByteValidForMime(csvBuf, "text/csv")).toBe(true);
    expect(isMagicByteValidForMime(csvBuf, "application/pdf")).toBe(false);
  });
});

describe("sanitizeUploadFilename - chained steps", () => {
  it("1. should strip NUL characters anywhere in the string", () => {
    expect(sanitizeUploadFilename("rep\0ort.pdf")).toBe("report.pdf");
  });

  it("2-3. should discard leading directory/traversal segments and keeps basename", () => {
    expect(sanitizeUploadFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeUploadFilename("folder\\sub\\doc.txt")).toBe("doc.txt");
  });

  it("4. should remove ASCII control characters and DEL", () => {
    expect(sanitizeUploadFilename("file\x07\x1b\x7fname.txt")).toBe(
      "filename.txt",
    );
  });

  it("5. should replace disallowed symbols and spaces with underscores", () => {
    expect(
      sanitizeUploadFilename(
        "my photo\
      (final)@2026!.png\
    ",
      ),
    ).toBe("my_photo_final_2026_.png");
  });

  it("6. collapses consecutive dots into a single dot", () => {
    expect(sanitizeUploadFilename("archive...tar.gz")).toBe("archive.tar.gz");
  });

  it("7. should collapse consecutive underscores into a single underscore", () => {
    expect(sanitizeUploadFilename("draft___v1____final.pdf")).toBe(
      "draft_v1_final.pdf",
    );
  });

  it("8. trims leading and trailing dots, underscores, and hyphens", () => {
    expect(sanitizeUploadFilename(".-_report-_.")).toBe("report");
  });

  it("9. fallback: should return `file` when sanitized result is empty", () => {
    expect(sanitizeUploadFilename("...___---")).toBe("file");
  });
});
