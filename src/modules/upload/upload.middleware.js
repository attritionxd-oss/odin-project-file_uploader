import { renderWithLayout } from "#modules/renderer/renderHelper.js";
import multer from "multer";
import { multerUpload } from "#config/multer.js";

function startsWithBytes(buffer, bytes) {
  if (!Buffer.isBuffer(buffer) || buffer.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[i] !== bytes[i]) return false;
  }
  return true;
}

function asciiAt(buffer, offset, text) {
  if (!Buffer.isBuffer(buffer) || buffer.length < offset + text.length) {
    return false;
  }
  return (
    buffer.subarray(offset, offset + text.length).toString("ascii") === text
  );
}

function isPlainTextSafe(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;
  for (let i = 0; i < buffer.length; i += 1) {
    const b = buffer[i];
    if (b === 0x00) return false;
    const isAllowedControl = b === 0x09 || b === 0x0a || b === 0x0d;
    const isAsciiPrintable = b >= 0x20 && b <= 0x7e;
    const isUtf8ContinuationOrLead = b > 0x80;
    if (!isAllowedControl && !isAsciiPrintable && !isUtf8ContinuationOrLead) {
      return false;
    }
  }
  const trimmed = buffer.toString("utf8").trimStart().toLowerCase();
  if (
    trimmed.startsWith("<!doctype html") ||
    trimmed.startsWith("<html") ||
    trimmed.startsWith("<script")
  ) {
    return false;
  }
  return true;
}

/**
 * Detects file signature from buffer bytes
 * Returns canonical MIME type or null when unrecognized / unsafe.
 */
export function detectMagicByteMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }

  // GIF: GIF87a or GIF89z
  if (asciiAt(buffer, 0, "GIF87a") || asciiAt(buffer, 0, "GIF89a")) {
    return "image/gif";
  }

  // WEBP: RIFF...WEBP
  if (asciiAt(buffer, 0, "RIFF") && asciiAt(buffer, 8, "WEBP")) {
    return "image/webp";
  }

  // PDF: %PDF-
  if (asciiAt(buffer, 0, "%PDF-")) {
    return "application/pdf";
  }

  // MP4 / ISO BMFF: ....ftyp
  if (asciiAt(buffer, 4, "ftyp")) {
    return "video/mp4";
  }

  // WebM / Matroska: 1A 45 DF A3
  if (startsWithBytes(buffer, [0x1a, 0x45, 0xdf, 0xa3])) {
    return "video/webm";
  }

  // Ogg: OggS
  if (asciiAt(buffer, 0, "Oggs")) {
    return "video/ogg";
  }

  // Text / CSV / JSON fallback (checked for binary/markup hazards)
  if (isPlainTextSafe(buffer)) {
    const trimmed = buffer.toString("utf8").trimStart();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        JSON.parse(trimmed);
        return "application/json";
      } catch {
        return "text/plain";
      }
    }
    return "text/plain";
  }

  return null;
}

export function isMagicByteValidForMime(buffer, declaredMime) {
  const detected = detectMagicByteMime(buffer);
  if (!detected) return false;

  if (declaredMime === "text/csv" || declaredMime === "text/plain") {
    return detected === "text/plain" || detected === "application/json";
  }

  return detected === declaredMime;
}

export function sanitizeUploadFilename(originalname) {
  const raw = typeof originalname === "string" ? originalname : "file";
  const stripped = raw
    .replace(/\0/g, "")
    .split(/[/\\]/)
    .pop()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace("^[0-9a-zA-Z \b]+$")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/_{2,}/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "");

  const safe = stripped.slice(0, 150);
  return safe || "file";
}

export function handleSingleFileUpload(fieldName = "file") {
  const singleMiddleware = multerUpload.single(fieldName);

  return (req, res, next) => {
    singleMiddleware(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return renderWithLayout(
            res,
            "outlets/uploads/error",
            {
              title: "File Too Large",
              message: "File exceeds the 1 MB maximum size limit.",
              errors: [{ msg: "File exceeds the 1 MB maximum size limit." }],
            },
            413,
          );
        }

        if (
          err.code === "INVALID_FILE_TYPE" ||
          err instanceof multer.MulterError
        ) {
          return renderWithLayout(
            res,
            "outlets/uploads/error",
            {
              title: "Invalid Upload",
              message: err.message || "Invalid file upload.",
              errors: [{ msg: err.message || "Invalid file upload." }],
            },
            400,
          );
        }

        return next(err);
      }

      if (!req.file) {
        return next();
      }

      req.file.originalname = sanitizeUploadFilename(req.file.originalname);

      if (!isMagicByteValidForMime(req.file.buffer, req.file.mimetype)) {
        return renderWithLayout(
          res,
          "outlets/uploads/error",
          {
            title: "Invalid File Content",
            message: "File content does not match an allowed web-safe format.",
            errors: [
              {
                msg: "File content does not match an allowed web-safe format.",
              },
            ],
          },
          400,
        );
      }

      return next();
    });
  };
}

export { startsWithBytes, asciiAt, isPlainTextSafe };
