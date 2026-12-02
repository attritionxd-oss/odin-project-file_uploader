import multer from "multer";

export const MAX_FILE_BYTES = 1024 * 1024;

export const WEB_SAFE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
]);

export const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (!WEB_SAFE_MIME_TYPES.has(file.mimetype)) {
      const err = new Error(`Unsupported file type: ${file.mimetype}`);
      err.code = "INVALID_FILE_TYPE";
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});
