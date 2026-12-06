import { body, param } from "express-validator";
import { ALLOWED_SHARE_DURATIONS } from "#utils/computeExpirationTimestamp.js";

export const validateDirectoryShare = [
  param("id").isUUID().withMessage("Invalid directory ID."),
  body("isShared")
    .toBoolean()
    .isBoolean()
    .withMessage("isShared must be a boolean."),
  body("duration")
    .if(body("isShared").equals("true"))
    .trim()
    .isIn([...ALLOWED_SHARE_DURATIONS])
    .withMessage("Duration must be one of 1d, 7d, 10d, 30d, 3m, 6m, 1y"),
];

export const validateCreateDirectory = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Directory name cannot be empty.")
    .if(body("name").trim().notEmpty())
    .isLength({ min: 1, max: 100 })
    .withMessage("Directory must be between 1 and 100 characters.")
    .matches(/^[a-zA-Z0-9 _.-]+$/)
    .withMessage("Directory name contains invalid characters."),
  body("parentId")
    .optional()
    .isUUID()
    .withMessage("Invalid parent directory ID."),
];

export const validateRenameFile = [
  param("id").isUUID().withMessage("Invalid file ID."),
  body("name")
    .trim()
    .isLength({ min: 1, max: 150 })
    .withMessage("File name must be between 1 and 150 characters."),
  body("redirectToId").isUUID().withMessage("Invalid directory ID."),
];

export const validateIdParam = [
  param("id").isUUID().withMessage("Invalid resource ID."),
];

export const validateUploadFile = [
  param("directoryId").optional().isUUID().withMessage("Invalid directory ID."),
];

export const validateShareToggle = [
  param("id").isUUID().withMessage("Invalid resource ID."),
  body("isShared")
    .toBoolean()
    .isBoolean()
    .withMessage("isShared must be a boolean."),
];
