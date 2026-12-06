import { Router } from "express";
import { handleSingleFileUpload } from "./upload.middleware.js";
import { validate } from "#modules/formValidation/validate.js";
import {
  validateCreateDirectory,
  validateDirectoryShare,
  validateIdParam,
  validateRenameFile,
  validateShareToggle,
  validateUploadFile,
} from "./upload.validation.js";
import { requireActive, requireAuth } from "#modules/auth/auth.middleware.js";
import { createUploadController } from "./upload.controller.js";
import { prisma } from "#lib/prisma.js";
import { renderWithLayout } from "#modules/renderer/renderHelper.js";

const router = Router();
const controller = createUploadController({ prisma });

router.post(
  "/files/:id/rename",
  requireActive,
  requireAuth,
  validate(validateRenameFile),
  controller.renameFile,
);

router.post(
  "/files/:id/share",
  requireActive,
  requireAuth,
  validate(validateShareToggle),
  controller.setFileShared,
);

router.post(
  "/directories/:id/share",
  requireAuth,
  requireActive,
  validate(validateDirectoryShare),
  controller.setDirectoryShared,
);

router.post(
  "/files/:id",
  requireActive,
  requireAuth,
  validate(validateIdParam),
  controller.deleteFile,
);

router.get(
  "/files/:id/share",
  validate(validateIdParam),
  controller.viewSharedFile,
);

router.get(
  "/files/:id/download",
  validate(validateIdParam),
  controller.downloadFile,
);

router.post(
  "/files",
  requireActive,
  requireAuth,
  validate(validateUploadFile),
  handleSingleFileUpload("file"),
  controller.uploadFile,
);

router.post(
  "/directories",
  requireActive,
  requireAuth,
  validate(validateCreateDirectory),
  controller.createDirectory,
);

router.get("/directories/:id/share", controller.viewSharedDirectory);

router.get("/", requireAuth, requireActive, controller.listWorkspace);

router.use((err, _req, res, _next) => {
  const status = err.status || 500;
  renderWithLayout(
    res,
    "outlets/uploads/error",
    {
      title: "Server Error",
      message: err.message || "An unexpected error occurred.",
      errors: [],
    },
    status,
  );
});

export default router;
