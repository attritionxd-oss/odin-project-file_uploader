import { renderWithLayout } from "#modules/renderer/renderHelper.js";
import multer from "multer";
import { multerUpload } from "#config/multer.js";

export function handleSingleFileUpload(fieldName = "file") {
  const singleMiddleware = multerUpload.single(fieldName);

  return (req, res, next) => {
    singleMiddleware(req, res, (err) => {
      if (!err) return next();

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
    });
  };
}
